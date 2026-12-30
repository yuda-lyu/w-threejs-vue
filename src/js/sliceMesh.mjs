import { ShapeUtils, Vector2 } from 'three'
import calcMeshSection from 'w-gis/src/calcMeshSection.mjs'
import buildCalcMeshSection from 'w-gis/src/buildCalcMeshSection.mjs'


//剖面之純計算: 平面參數、切面之三角化與自檢、多個模型之上下層; 網格切割、輪廓歸組與減點由w-gis提供
//座標:
//  模型座標, 使用者所給與所得之座標
//  切割座標, 正規化座標(atTransform之後), 為(模型座標 - fr.c) * fr.r; fr為模型載入後第一次正規化時之值, 其後resetView重新正規化時切割座標不變, 故不須重算
//  切面座標[u,v], 以剖面範圍中心於平面上之投影為原點, 沿局部軸u、v, 長度單位同切割座標
//名詞:
//  range, 剖面範圍, 全部非空模型(含隱藏者)範圍盒之聯集, 模型座標{ x:[小,大], y:[小,大], z:[小,大] }
//  offset, 平面沿法向n距剖面範圍中心之距離, 模型座標


let toRad = Math.PI / 180
let dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


//平面判定容許值與減點容許值, 皆為相對於尺度之倍率
let ratioPlane = 1e-6
let ratioSimplify = 1e-5
let ratioMerge = 1e-5


//單精度浮點數於x處之間距
let ulp32 = (x) => {
    let v = Math.abs(Math.fround(x))
    return 2 ** (Math.max(Math.floor(Math.log2(v)), -126) - 23)
}


/**
 * 計算剖面範圍
 *
 * @param {Array} boxes 輸入各非空模型(含隱藏者)之範圍盒陣列, 模型座標, 各為{ min: [x,y,z], max: [x,y,z] }
 * @returns {Object|null} 回傳{ x: [小,大], y: [小,大], z: [小,大] }, 無模型回傳null
 */
let calcRange = (boxes) => {
    if (boxes.length === 0) {
        return null
    }
    let axis = (k) => [
        boxes.reduce((r, box) => Math.min(r, box.min[k]), Infinity),
        boxes.reduce((r, box) => Math.max(r, box.max[k]), -Infinity),
    ]
    return { x: axis(0), y: axis(1), z: axis(2) }
}


let getSpan = ([lo, hi]) => hi - lo
let getMid = ([lo, hi]) => lo + (hi - lo) / 2
let getCenter = (range) => [getMid(range.x), getMid(range.y), getMid(range.z)]
let getMaxSpan = (range) => Math.max(getSpan(range.x), getSpan(range.y), getSpan(range.z))


/**
 * 計算剖面之局部軸u(水平)、v(向上)、法向n = u × v
 *
 * @param {Object} slice 輸入剖面, 讀取type、num、dip、azimuth
 * @param {Object} [place={}] 輸入已決定之位置, 單一斜剖面須有a與b, 預設{}
 * @returns {Object} 回傳{ u, v, n }, 皆為單位向量
 */
let getAxes = (slice, place = {}) => {
    if (slice.type === 'x') {
        return { u: [0, 1, 0], v: [0, 0, 1], n: [1, 0, 0] }
    }
    if (slice.type === 'y') {
        return { u: [-1, 0, 0], v: [0, 0, 1], n: [0, 1, 0] }
    }
    let ux
    let uy
    if (slice.num === null) {
        let dx = place.b[0] - place.a[0]
        let dy = place.b[1] - place.a[1]
        let len = Math.hypot(dx, dy)
        ux = len > 0 ? dx / len : 1 //範圍於水平兩向皆為0者兩預設點重合, 走向取+x
        uy = len > 0 ? dy / len : 0
    }
    else {
        ux = Math.sin(slice.azimuth * toRad)
        uy = Math.cos(slice.azimuth * toRad)
    }
    let c = slice.dip === 90 ? 0 : Math.cos(slice.dip * toRad)
    let s = slice.dip === 90 ? 1 : Math.sin(slice.dip * toRad)
    let r = [uy, -ux] //走向之右側
    return { u: [ux, uy, 0], v: [-c * r[0], -c * r[1], s], n: [s * r[0], s * r[1], c] }
}


//單一斜剖面之預設兩點: 走向+x, 以剖面範圍中心為中點, 間距為水平較大邊長之一半
let getDefPoints = (range) => {
    let [cx, cy] = getCenter(range)
    let w = Math.max(getSpan(range.x), getSpan(range.y))
    return { a: [cx - w / 4, cy], b: [cx + w / 4, cy] }
}


//兩點之水平距離是否足以決定走向
let isApart = (a, b, range) => Math.hypot(b[0] - a[0], b[1] - a[1]) > getMaxSpan(range) * ratioPlane


/**
 * 決定剖面之位置鍵: 明確給過者照用, 未定者(null)依剖面範圍決定
 *
 * @param {Object} slice 輸入剖面之內部定義
 * @param {Object|null} range 輸入剖面範圍, null代表無模型, 此時未定者仍為null
 * @param {Function} getExtent 輸入取得全部頂點沿法向之範圍之函數, 格式為(n)=>[小,大], 為距剖面範圍中心之距離, 模型座標; 只有等分斜剖面用到
 * @returns {Object} 回傳該種類之位置鍵: pos; a、b、z; from、to; z、from、to
 */
let getPlace = (slice, range, getExtent) => {
    let isLine = slice.type === 'line'
    let isMulti = slice.num !== null
    let { pos, a, b, z, from, to } = slice
    if (range === null) {
        if (isLine) {
            return isMulti ? { z, from, to } : { a, b, z }
        }
        return isMulti ? { from, to } : { pos }
    }
    if (isLine) {
        z = z === null ? getMid(range.z) : z
    }
    if (!isMulti) {
        if (!isLine) {
            return { pos: pos === null ? getMid(range[slice.type]) : pos }
        }
        let def = getDefPoints(range)
        a = a === null ? def.a : a
        b = b === null ? def.b : b
        return isApart(a, b, range) ? { a, b, z } : { ...def, z }
    }
    if (!isLine) {
        let [lo, hi] = range[slice.type]
        return { from: from === null ? lo : from, to: to === null ? hi : to }
    }
    if (from === null || to === null) { //以全部頂點沿法向之投影為界, 換為距基準點(中心x、中心y、z)之距離, 故z不影響各片位置
        let { n } = getAxes(slice)
        let base = getBaseOffset(slice, z, range, n)
        let [lo, hi] = getExtent(n)
        from = from === null ? lo - base : from
        to = to === null ? hi - base : to
    }
    return { z, from, to }
}


//等分斜剖面之基準點(中心x、中心y、z)沿法向距剖面範圍中心之距離
let getBaseOffset = (slice, z, range, n) => n[2] * (z - getMid(range.z))


//等分之各片於from與to之間之位置, 兩端不取
let getParts = (num, from, to) => Array.from({ length: num }, (_, i) => from + (to - from) * (i + 1) / (num + 1))


/**
 * 計算剖面各片之平面
 *
 * @param {Object} slice 輸入剖面之內部定義
 * @param {Object} place 輸入已決定之位置(getPlace之結果)
 * @param {Object} range 輸入剖面範圍
 * @returns {Object} 回傳{ axes, offsets }, axes為共用之{ u, v, n }, offsets為各片之offset; 計算結果超出浮點數範圍之片視為在模型範圍外, 不列入
 */
let getPlanes = (slice, place, range) => {
    let axes = getAxes(slice, place)
    let c = getCenter(range)
    let isLine = slice.type === 'line'
    let offsets
    if (slice.num === null) {
        let p = isLine ? [...place.a, place.z] : c.map((v, k) => axes.n[k] === 1 ? place.pos : v)
        offsets = [dot(axes.n, p.map((v, k) => v - c[k]))]
    }
    else {
        let base = isLine ? getBaseOffset(slice, place.z, range, axes.n) : -c['xy'.indexOf(slice.type)]
        offsets = getParts(slice.num, place.from, place.to).map((d) => d + base)
    }
    let isUnit = Math.abs(dot(axes.n, axes.n) - 1) < 1e-6 //兩點之距離溢位者, 法向不是單位向量
    return { axes, offsets: offsets.filter((d) => isUnit && Number.isFinite(d)) }
}


/**
 * 沿法向移動斜剖面之兩點: 沿走向之右側水平移動 delta / sin(dip), 高程、傾角與兩點間距不變
 *
 * @param {Object} line 輸入斜剖面{ a, b, dip }
 * @param {Number} delta 輸入沿法向之移動量, 模型座標
 * @returns {Object} 回傳移動後之{ a, b }
 */
let moveLine = (line, delta) => {
    let { a, b, dip } = line
    let { u } = getAxes({ type: 'line', num: null, dip }, { a, b })
    let d = delta / Math.sin(dip * toRad)
    let move = (p) => [p[0] + u[1] * d, p[1] - u[0] * d]
    return { a: move(a), b: move(b) }
}


/**
 * 將等分剖面拆為各片位置相同之單一剖面
 *
 * @param {Object} slice 輸入等分剖面之內部定義
 * @param {Object} place 輸入已決定之位置(getPlace之結果)
 * @param {Object} range 輸入剖面範圍
 * @param {String} name 輸入原名稱, 各片為原名稱加序號, 至多60字
 * @returns {Array} 回傳剖面物件陣列, 可供setSlices、addSlice使用; 只含明確給過之樣式鍵
 */
let explodeSlice = (slice, place, range, name) => {
    let style = Object.fromEntries(Object.entries(slice.style).filter(([, v]) => v !== null))
    let gen = (d, i) => {
        if (slice.type !== 'line') {
            return { pos: d }
        }
        let { u } = getAxes(slice)
        let [cx, cy] = getCenter(range)
        let w = Math.max(getSpan(range.x), getSpan(range.y)) / 4
        let line = { a: [cx - u[0] * w, cy - u[1] * w], b: [cx + u[0] * w, cy + u[1] * w], dip: slice.dip }
        return { ...line, ...moveLine(line, d), z: place.z }
    }
    return getParts(slice.num, place.from, place.to).map((d, i) => {
        let no = ` ${i + 1}`
        return { type: slice.type, name: [...name].slice(0, 60 - no.length).join('') + no, visible: slice.visible, ...style, ...gen(d, i) }
    })
}


/**
 * 計算頂點沿法向之範圍
 *
 * @param {Float32Array} positions 輸入頂點座標, 切割座標
 * @param {Array} n 輸入法向
 * @param {Array} o 輸入剖面範圍中心, 切割座標
 * @returns {Array} 回傳[小,大], 為距o之距離, 切割座標
 */
let calcExtent = (positions, n, o) => {
    let lo = Infinity
    let hi = -Infinity
    for (let i = 0; i < positions.length; i += 3) {
        let d = positions[i] * n[0] + positions[i + 1] * n[1] + positions[i + 2] * n[2]
        lo = d < lo ? d : lo
        hi = d > hi ? d : hi
    }
    let s = dot(n, o)
    return [lo - s, hi - s]
}


/**
 * 決定切割某模型所用之平面位置: 平面貼在模型邊界者朝模型內移2倍平面判定容許值, 使邊界面得以填滿
 *
 * @param {Number} d 輸入平面沿法向之位置, 切割座標
 * @param {Array} extent 輸入模型沿法向之範圍[小,大], 切割座標
 * @param {Number} tol 輸入平面判定容許值, 以全部模型之尺度計
 * @returns {Object|null} 回傳{ d, touch }, touch為0代表平面穿過模型, 1為模型全在平面之正側而只以邊界接觸, -1為全在負側; 平面在模型範圍外回傳null
 */
let fitOffset = (d, [lo, hi], tol) => {
    if (d < lo - tol || d > hi + tol) {
        return null
    }
    let t = Math.min(2 * tol, (hi - lo) / 2) //較4倍容許值更薄者取其中間
    if (d < lo + t) {
        return { d: lo + t, touch: 1 }
    }
    if (d > hi - t) {
        return { d: hi - t, touch: -1 }
    }
    return { d, touch: 0 }
}


/**
 * 計算切割某模型之容許值, 供w-gis使用
 *
 * 平面判定與合點用w-gis之預設(依該網格之尺度); 切割座標之數值已縮小, w-gis無從得知原始座標之單精度間距, 該間距較大時才明給合點容許值
 *
 * @param {Object} box 輸入模型之範圍盒, 模型座標{ min, max }
 * @param {Object} range 輸入剖面範圍
 * @param {Number} r 輸入正規化倍率
 * @returns {Object} 回傳{ tolSimplify }或{ tolSimplify, tolMerge }
 */
let getTols = (box, range, r) => {
    let tolSimplify = Math.hypot(getSpan(range.x), getSpan(range.y), getSpan(range.z)) * r * ratioSimplify
    let base = Math.max(...box.max.map((v, k) => v - box.min[k])) * r * ratioMerge
    let ulps = box.max.map((v, k) => 1.01 * ulp32(Math.max(Math.abs(v), Math.abs(box.min[k]))) * r)
    return ulps.some((v) => v > base) ? { tolSimplify, tolMerge: ulps.map((v) => Math.max(v, base)) } : { tolSimplify }
}


//環之有號面積(首尾同點), 以首點為原點
let calcArea = (ring) => {
    let [x0, y0] = ring[0]
    let s = 0
    for (let i = 1; i < ring.length - 1; i++) {
        s += (ring[i][0] - x0) * (ring[i + 1][1] - y0) - (ring[i + 1][0] - x0) * (ring[i][1] - y0)
    }
    return s / 2
}


/**
 * 將切面各塊三角化, 並以面積自檢
 *
 * @param {Array} polygons 輸入各塊[[外環, 內環, ...], ...], 各環首尾同點
 * @param {Function} [triangulate] 輸入三角化函數, 格式同THREE.ShapeUtils.triangulateShape, 為其預設
 * @returns {Object} 回傳{ tris, area, mismatch }, tris為三角形頂點[u0,v0,u1,v1,u2,v2,...], area為其面積和, mismatch為三角形面積和與輪廓面積不符之塊數, 該塊不填滿
 */
let fillPolygons = (polygons, triangulate = ShapeUtils.triangulateShape) => {
    let tris = []
    let area = 0
    let mismatch = 0
    for (let rings of polygons) {
        let [outer, ...holes] = rings.map((ring) => ring.map((p) => new Vector2(p[0], p[1])))
        let faces = triangulate(outer, holes)
        let ps = [outer, ...holes].flat() //triangulateShape會移除各環重複之尾點, 故於呼叫後才取
        let sum = 0
        let ts = []
        for (let [i, j, k] of faces) {
            let [a, b, c] = [ps[i], ps[j], ps[k]]
            sum += Math.abs((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y)) / 2
            ts.push(a.x, a.y, b.x, b.y, c.x, c.y)
        }
        let want = rings.reduce((r, ring, i) => i === 0 ? Math.abs(calcArea(ring)) : r - Math.abs(calcArea(ring)), 0)
        if (!(Math.abs(sum - want) <= Math.abs(want) * 1e-6)) {
            mismatch++
            continue
        }
        area += sum
        for (let t of ts) {
            tris.push(t)
        }
    }
    return { tris, area, mismatch }
}


//折線轉為線段[u0,v0,u1,v1,...]
let toSegs = (paths) => {
    let r = []
    for (let path of paths) {
        for (let i = 1; i < path.length; i++) {
            r.push(path[i - 1][0], path[i - 1][1], path[i][0], path[i][1])
        }
    }
    return r
}


/**
 * 計算一片剖面與一個模型之切面
 *
 * @param {Function} getSection 輸入切割函數, 格式為(plane, opt)=>切面, 即w-gis之buildCalcMeshSection所建者之getSection
 * @param {Object} axes 輸入局部軸{ u, v, n }
 * @param {Array} o 輸入剖面範圍中心, 切割座標
 * @param {Number} d 輸入平面沿法向之位置, 切割座標
 * @param {Object} tols 輸入容許值(getTols之結果)
 * @returns {Object} 回傳{ tris, segs, polygons, area, open, codes }, tris與segs為切面座標, polygons為各塊[[外環, 內環, ...], ...], area為填滿面積(重疊處重複計), open為開放線條數, codes為須告知使用端之情形
 */
let calcSection = (getSection, axes, o, d, tols) => {
    let s = getSection({ origin: o.map((v, k) => v + axes.n[k] * d), normal: axes.n, u: axes.u }, tols)
    let { tris, area, mismatch } = fillPolygons(s.polygons)
    let codes = []
    if (s.openLines.length > 0) {
        codes.push('slice-open-mesh')
    }
    if (s.repeated) {
        codes.push('slice-repeated-face')
    }
    if (mismatch > 0) {
        codes.push('slice-fill-mismatch')
    }
    return { tris, segs: toSegs([...s.polygons.flat(), ...s.openLines]), polygons: s.polygons, area, open: s.openLines.length, codes }
}


/**
 * 建立一個模型之切割器, 同一模型之投影範圍與分塊只算一次
 *
 * @param {Object} model 輸入模型{ getPositions, indices, box }, getPositions為取得頂點座標(切割座標)之函數, box為範圍盒(模型座標)
 * @param {Object} range 輸入剖面範圍
 * @param {Object} fr 輸入切割座標{ c: [x,y,z], r }
 * @returns {Object} 回傳{ getExtent, cut, keep }: getExtent(n)回傳頂點沿法向距剖面範圍中心之[小,大](切割座標), 同一法向只算一次; cut(axes, offset)回傳calcSection之結果另加touch, 平面在模型範圍外者回傳null; keep(ns)移除ns以外各法向之範圍, 避免連續改變傾角時累積
 */
let createCutter = (model, range, fr) => {
    let o = getCenter(range).map((v, k) => (v - fr.c[k]) * fr.r)
    let tol = getMaxSpan(range) * fr.r * ratioPlane
    let tols = getTols(model.box, range, fr.r)
    let build = null
    let extents = new Map()

    let getExtent = (n) => {
        let key = n.join()
        if (!extents.has(key)) {
            extents.set(key, calcExtent(model.getPositions(), n, o))
        }
        return extents.get(key)
    }

    let keep = (ns) => {
        let keys = new Set(ns.map((n) => n.join()))
        extents.forEach((_, key) => {
            if (!keys.has(key)) {
                extents.delete(key)
            }
        })
    }

    let cut = (axes, offset) => {
        let fit = fitOffset(offset * fr.r, getExtent(axes.n), tol)
        if (fit === null) {
            return null
        }
        if (build === null) {
            let Build = buildCalcMeshSection
            build = new Build()
            build.init({ positions: model.getPositions(), indices: model.indices })
        }
        return { ...calcSection(build.getSection, axes, o, fit.d, tols), touch: fit.touch }
    }

    return { getExtent, cut, keep }
}


/**
 * 計算外框: 剖面範圍盒由中心放大0.4%後與平面之交線
 *
 * @param {Object} range 輸入剖面範圍
 * @param {Number} r 輸入正規化倍率
 * @param {Object} axes 輸入局部軸{ u, v, n }
 * @param {Number} d 輸入平面沿法向之位置, 切割座標
 * @returns {Object|null} 回傳{ segs, corner }, segs為外框線段, corner為左上角[u,v], 皆為切面座標; 平面未經過範圍盒回傳null
 */
let calcFrame = (range, r, axes, d) => {
    let pad = getMaxSpan(range) * r * 0.002 //某向厚度為0者仍有外框
    let [x, y, z] = [range.x, range.y, range.z].map((rg) => Math.max(getSpan(rg) * r / 2 * 1.004, pad))
    let positions = [-x, -y, -z, x, -y, -z, x, y, -z, -x, y, -z, -x, -y, z, x, -y, z, x, y, z, -x, y, z]
    let indices = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7]
    let { polygons } = calcMeshSection({ positions, indices }, { origin: axes.n.map((v) => v * d), normal: axes.n, u: axes.u }, { tolSimplify: pad * 1e-4 })
    if (polygons.length === 0) {
        return null
    }
    let ring = polygons[0][0]
    let corner = ring.reduce((c, p) => p[1] - p[0] > c[1] - c[0] ? p : c)
    return { segs: toSegs([ring]), corner }
}


//各環之範圍[小u,小v,大u,大v]
let calcBox = (rings) => {
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
    for (let ring of rings) {
        for (let [x, y] of ring) {
            x0 = Math.min(x0, x)
            y0 = Math.min(y0, y)
            x1 = Math.max(x1, x)
            y1 = Math.max(y1, y)
        }
    }
    return [x0, y0, x1, y1]
}


//環之邊依v分組之組數上限
let binsMax = 64


/**
 * 將環之各邊依v分組, 使判定一點之位置時只查同組之邊, 不逐一走訪全部邊
 *
 * @param {Array} ring 輸入環, 首尾同點
 * @param {Number} tol 輸入判定為在邊上之容許值
 * @returns {Object} 回傳{ ring, getEdges }, getEdges(v)回傳可能距該v處2倍容許值以內, 或跨過該v之各邊之終點索引
 */
let indexRing = (ring, tol) => {
    let [, lo, , hi] = calcBox([ring])
    let n = Math.max(Math.min(ring.length - 1, binsMax), 1)
    let w = (hi - lo) / n || 1
    let toBin = (y) => Math.min(Math.max(Math.floor((y - lo) / w), 0), n - 1) //隨y不減, 故邊之兩端所在組之間即為其全部組
    let bins = Array.from({ length: n }, () => [])
    for (let i = 1; i < ring.length; i++) {
        let [y0, y1] = [ring[i - 1][1], ring[i][1]]
        let end = toBin(Math.max(y0, y1) + 2 * tol)
        for (let k = toBin(Math.min(y0, y1) - 2 * tol); k <= end; k++) {
            bins[k].push(i)
        }
    }
    return { ring, getEdges: (y) => bins[toBin(y)] }
}


//點對環(indexRing之結果)之位置: 1為在內, 0為距邊tol以內, -1為在外
let locate = ([x, y], { ring, getEdges }, tol) => {
    let isIn = false
    for (let i of getEdges(y)) {
        let [x0, y0] = ring[i - 1]
        let [x1, y1] = ring[i]
        let [dx, dy] = [x1 - x0, y1 - y0]
        let t = Math.min(Math.max(((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy), 0), 1)
        if (Math.hypot(x0 + dx * t - x, y0 + dy * t - y) <= tol) {
            return 0
        }
        if ((y0 > y) !== (y1 > y) && x < x0 + (y - y0) * dx / dy) {
            isIn = !isIn
        }
    }
    return isIn ? 1 : -1
}


//點對切面填滿區之位置, 值同locate; 填滿區為各塊(外環內且不在內環內)之聯集
let locateFill = (p, polygons, tol) => {
    let r = -1
    for (let rings of polygons) {
        let v = locate(p, rings[0], tol)
        for (let i = 1; i < rings.length && v >= 0; i++) {
            v = Math.min(v, -locate(p, rings[i], tol))
        }
        r = Math.max(r, v)
    }
    return r
}


//取樣點之上限, 輪廓之點數再多亦只查此數(均勻取), 使判定之時間有上限
let samplesMax = 500


/**
 * 沿各環均勻取點, 合計至多samplesMax點: 邊少者每邊等分取多點, 使橫越孔洞或凹處之長邊亦被察覺; 邊多者每隔數邊取一點
 *
 * @param {Array} rings 輸入各環, 首尾同點
 * @param {Number} ratio 輸入點於其所屬小段內之位置, 0為起點(含環之頂點), 0.5為中央
 * @param {Number} inset 輸入朝環內偏移之距離
 * @returns {Array} 回傳點陣列
 */
let genSamples = (rings, ratio, inset) => {
    let n = rings.reduce((r, ring) => r + ring.length - 1, 0)
    let step = Math.ceil(n / samplesMax)
    let parts = Math.max(Math.floor(samplesMax / n), 1)
    let ps = []
    let no = 0
    for (let ring of rings) {
        let side = Math.sign(calcArea(ring)) * inset
        for (let i = 1; i < ring.length; i++) {
            if (no++ % step !== 0) {
                continue
            }
            let [x, y] = ring[i - 1]
            let [dx, dy] = [ring[i][0] - x, ring[i][1] - y]
            let k = side / (Math.hypot(dx, dy) || 1)
            for (let j = 0; j < parts; j++) {
                let t = (j + ratio) / parts
                ps.push([x + dx * t - dy * k, y + dy * t + dx * k])
            }
        }
    }
    return ps
}


/**
 * A之切面是否被B之切面包住: A之外環全在B之填滿區內, 且B沒有孔洞落在A之填滿區內
 *
 * 皆以取樣點判定(見genSamples)
 *
 * @param {Object} A 輸入切面{ polygons, samples, holes, box }, polygons之各環為indexRing之結果, samples為外環之取樣點, holes為各孔洞{ ring, box }
 * @param {Object} B 輸入切面, 同A
 * @param {Number} tol 輸入判定為在內之容許值, 切割座標
 * @returns {Boolean} 回傳是否被包住
 */
let isInside = (A, B, tol) => {
    if (!(A.box[0] >= B.box[0] - tol && A.box[1] >= B.box[1] - tol && A.box[2] <= B.box[2] + tol && A.box[3] <= B.box[3] + tol)) {
        return false
    }
    if (A.samples.some((p) => locateFill(p, B.polygons, tol) < 0)) {
        return false
    }

    //取B各孔洞邊緣內側之點, 使孔洞與A之邊界重合者亦能分辨
    let holes = B.holes.filter(({ box }) => box[0] < A.box[2] && A.box[0] < box[2] && box[1] < A.box[3] && A.box[1] < box[3])
    return !genSamples(holes.map(({ ring }) => ring), 0.5, 2 * tol).some((p) => locateFill(p, A.polygons, tol) > 0 && locateFill(p, B.polygons, tol) < 0)
}


/**
 * 決定同一片剖面上各模型切面之上下層: 被包住者在上; 其餘依模型順序, 後者在上
 *
 * 穿過或蓋住孔洞者不算被包住. 是否包住以輪廓上至多500個取樣點判定, 小於取樣間距之突出處可能不被察覺, 只影響重疊處之顏色
 *
 * @param {Array} sections 輸入各模型切面之各塊[[外環, 內環, ...], ...], 依模型順序, 無切面者為空陣列
 * @param {Number} tol 輸入判定為在內之容許值, 切割座標
 * @returns {Array} 回傳由下至上之索引陣列
 */
let orderSections = (sections, tol) => {
    let vs = sections.map((polygons) => {
        let outers = polygons.map((rings) => rings[0])
        return {
            polygons: polygons.map((rings) => rings.map((ring) => indexRing(ring, tol))),
            samples: genSamples(outers, 0, 0),
            holes: polygons.flatMap((rings) => rings.slice(1)).map((ring) => ({ ring, box: calcBox([ring]) })),
            box: calcBox(outers),
        }
    })

    //holders, 包住各模型切面之模型; 互相包住(即相同)者不算
    let isIns = vs.map((A, i) => vs.map((B, j) => i !== j && sections[i].length > 0 && isInside(A, B, tol)))
    let holders = vs.map((_, i) => vs.flatMap((_, j) => isIns[i][j] && !isIns[j][i] ? [j] : []))

    //依模型順序取出, 包住它者皆已取出才輪到它; 部分重疊者因此為後面之模型在上, 只在與包住之關係成環時不成立
    let rest = new Set(vs.keys())
    let r = []
    while (rest.size > 0) {
        let is = [...rest]
        let i = is.find((k) => !holders[k].some((j) => rest.has(j)))
        i = i === undefined ? is[0] : i //容許值使包住之關係成環者
        r.push(i)
        rest.delete(i)
    }
    return r
}


export {
    ratioPlane,
    calcRange,
    getCenter,
    getMaxSpan,
    getAxes,
    getDefPoints,
    isApart,
    getPlace,
    getBaseOffset,
    getPlanes,
    moveLine,
    explodeSlice,
    calcExtent,
    fitOffset,
    getTols,
    fillPolygons,
    calcSection,
    createCutter,
    calcFrame,
    orderSections
}
