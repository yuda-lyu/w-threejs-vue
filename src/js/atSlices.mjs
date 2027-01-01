import isEqual from 'lodash-es/isEqual.js'
import oc from 'wsemi/src/color.mjs'
import * as THREE from 'three'
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js'
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js'
import { LineMaterial } from 'three/addons/lines/LineMaterial.js'
import { createLabel, disposeLabel } from './atLabel.mjs'
import { keepOriginal, getOriginal, calcPositions } from './atTransform.mjs'
import { isEmptyMesh } from './getCsrdFromMeshs.mjs'
import { normSlice, normSlices, patchSlice, fillId, nameSlices, renameSlices, getKind, getSliceName, getSliceStyle, outSlice } from './normSlices.mjs'
import { ratioPlane, calcRange, getCenter, getMaxSpan, getAxes, isApart, getPlace, getPlanes, explodeSlice, createCutter, calcFrame, orderSections } from './sliceMesh.mjs'


//剖面之清單、計算時機與場景物件
//清單以本模組為準, 對外只給副本; 各操作只標記待更新, 於繪製前由prepare一次算完, 故同一輪多次變更只算最後一次
//場景物件: root(切割座標換為現行之正規化座標) > 各剖面之group > 各片之group(切面座標u、v、n) > 填滿、交線、外框、標註


//等分之標註至多顯示之片數
let numLabelMax = 12


//切除平面朝保留側內縮之倍率(乘以平面判定容許值): 與切面共面之模型表面由裁切去除, 不與切面爭深度; 切面自身改為朝外放寬, 使位置與切除側皆相同之剖面不互相切除
let ratioClip = 10


//有剖面時模型表面深度後推之倍率: 裁切與反鋸齒使相接之表面於邊緣像素內超出其邊緣, 不後推則於交線上蓋出斑點; 同一像素內兩點至多相距√2像素, 而polygonOffset取兩向坡度之較大者, 至多再差√2倍, 故為2
let factorModel = 2


//繪製次序, 小於模型(0), 使半透明之切面先於半透明之模型畫出, 不隨視角消失
let renderOrder = -1


let toVector = (v) => new THREE.Vector3(v[0], v[1], v[2])


/**
 * 建立剖面管理物件
 *
 * @param {Object} ctx 輸入環境物件
 * @param {Object} ctx.scene 輸入場景
 * @param {Function} ctx.getRenderer 輸入取得WebGLRenderer之函數
 * @param {Function} ctx.getMeshs 輸入取得現行模型陣列之函數
 * @param {Function} ctx.getCsr 輸入取得現行正規化參數之函數
 * @param {Function} ctx.getLabelStyle 輸入取得標註樣式{ textColor, textFontSize, textFontFamily }之函數
 * @param {Function} ctx.render 輸入提出重繪要求之函數
 * @param {Function} ctx.onChange 輸入清單內容由操作改變時之函數, 格式為(slices, done)=>{}, done於拖曳過程為false, 其餘為true
 * @param {Function} [ctx.warn] 輸入值無效時之提示函數, 格式為(key, desc)=>{}
 * @param {Function} ctx.logError 輸入所接住之錯誤之提示函數, 格式為(msg, err)=>{}, msg為固定文字
 * @param {Object} ctx.sliceStyle 輸入sliceStyle之正規化結果
 * @param {Object} ctx.sliceTexts 輸入sliceTexts之正規化結果
 * @param {Function} [ctx.genCutter] 輸入建立切割器之函數, 格式同sliceMesh之createCutter, 為其預設
 * @returns {Object} 回傳操作函數物件
 */
let createSlices = (ctx) => {
    let { scene, getRenderer, getMeshs, getCsr, getLabelStyle, render, onChange, warn, logError, genCutter = createCutter } = ctx
    let { sliceStyle, sliceTexts } = ctx

    //slices, 清單, id對內部定義; views, id對場景物件與計算結果; rev, 清單內容之版次, 有變即加1
    let slices = new Map()
    let views = new Map()
    let rev = 0

    //watchers, 清單、範圍或計算結果可能有變時所呼叫之函數, 供面板同步
    let watchers = new Set()
    let notifyWatchers = () => {
        watchers.forEach((fun) => {
            fun()
        })
    }

    //模型: models為現行各非空模型之切割器, range為剖面範圍, fr為切割座標, csrCut為切割座標所用之正規化參數
    let models = []
    let range = null
    let fr = null
    let csrCut = null

    let root = null
    let dirty = false
    let disposed = false

    //clips, 現行之切除平面{ id, model, slice }, model為套用於模型者, slice為套用於其他剖面者
    let clips = []

    //touch, 標記待更新並提出重繪
    let touch = () => {
        dirty = true
        render()
        notifyWatchers()
    }

    //stencil, 每個物件用不同之值, 同一物件重疊處只畫第一次; 用盡時清除重來
    let stencilRef = 0
    let nextStencil = (material) => {
        stencilRef++
        if (stencilRef > 255) {
            getRenderer().clearStencil()
            stencilRef = 1
        }
        material.stencilRef = stencilRef
    }
    let optStencil = {
        stencilWrite: true,
        stencilFunc: THREE.NotEqualStencilFunc,
        stencilZPass: THREE.ReplaceStencilOp,
    }

    //toCut, 正規化座標換為切割座標之參數: 切割座標 = (正規化座標 - t) / s
    let toCut = () => {
        let csr = getCsr()
        let s = csr.rx / fr.r
        return { s, t: [csr.xc, csr.yc, csr.zc].map((c, k) => (fr.c[k] - c) * csr.rx) }
    }

    //getPositions, 模型頂點之切割座標; resetView重新正規化後才第一次切割者, 由原始頂點重算
    let getPositions = (mesh) => {
        let { s, t } = toCut()
        return s === 1 && t.every((v) => v === 0) ? mesh.geometry.attributes.position.array : calcPositions(csrCut, mesh)
    }

    //refit, 模型增刪、換檔並正規化後呼叫, 全部重算
    let refit = () => {
        let meshs = getMeshs().filter((mesh) => !isEmptyMesh(mesh))
        let getBox = (mesh) => getOriginal(mesh).box
        csrCut = getCsr()
        range = calcRange(meshs.map(getBox))
        fr = range === null ? null : { c: [csrCut.xc, csrCut.yc, csrCut.zc], r: csrCut.rx }
        models = meshs.map((mesh) => ({
            mesh,
            cutter: genCutter({ getPositions: () => getPositions(mesh), indices: mesh.geometry.index.array, box: getBox(mesh) }, range, fr),
        }))
        views.forEach((view) => {
            clearPieces(view)
            view.codes = [] //隱藏者至重新顯示時才再判, 不留舊模型之情形
        })
        touch()
    }

    //getExtent, 全部頂點沿法向距剖面範圍中心之[小,大], 模型座標
    let getExtent = (n) => {
        let es = models.map(({ cutter }) => cutter.getExtent(n))
        return [Math.min(...es.map((e) => e[0])) / fr.r, Math.max(...es.map((e) => e[1])) / fr.r]
    }
    let placeOf = (slice) => getPlace(slice, range, getExtent)
    let out = (slice) => outSlice(slice, sliceStyle, placeOf(slice), sliceTexts)
    let getSlices = () => disposed ? [] : [...slices.values()].map(out)

    //setList, 以新清單取代, 不在新清單內者釋放
    let setList = (vs) => {
        nameSlices(vs, sliceTexts)
        if (!isEqual([...slices.values()], vs)) {
            rev++
        }
        slices = new Map(vs.map((slice) => [slice.id, slice]))
        views.forEach((view, id) => {
            if (!slices.has(id)) {
                disposeView(view, id)
            }
        })
        touch()
    }

    //change, 執行會改變清單之操作, 回傳改變後之清單, 有效內容未變者為null
    let change = (fun) => {
        let before = getSlices()
        fun()
        let after = getSlices()
        return isEqual(before, after) ? null : after
    }

    //operate, 執行會改變清單之操作, 有變更時告知; done於拖曳過程為false; 回傳是否有變更
    let operate = (fun, done = true) => {
        let vs = change(fun)
        if (vs !== null) {
            onChange(vs, done)
        }
        return vs !== null
    }

    //keepNo, 同id且種類相同而皆為自動名稱者沿用流水號
    let keepNo = (slice) => {
        let old = slices.get(slice.id)
        if (old && slice.name === null && getKind(old) === getKind(slice)) {
            slice.no = old.no
        }
        return slice
    }

    //setOptSlices, 套用opt.slices, 不告知變更
    let setOptSlices = (vs) => {
        if (!disposed) {
            setList(normSlices(vs, warn).map(keepNo))
        }
    }

    //setSlices, 以vs整份取代清單: 無效之元素略過而不影響其餘, 全部無效或vs不為陣列者即為空清單, 不保留原有者; opt.debug為true時逐一提示
    let setSlices = (vs) => {
        if (!disposed) {
            operate(() => setOptSlices(vs))
        }
    }

    let addSlice = (v) => {
        let slice = disposed ? null : normSlice(v, warn)
        if (slice === null) {
            return null
        }
        fillId(slice, (id) => slices.has(id))
        operate(() => setList([...slices.values(), slice]))
        return slice.id
    }

    //isValidLine, 斜剖面之兩點依現行模型是否可用
    let isValidLine = (slice) => {
        if (range === null) {
            return true
        }
        let { a, b } = getPlace({ ...slice, a: null, b: null }, range, getExtent)
        return isApart(slice.a === null ? a : slice.a, slice.b === null ? b : slice.b, range)
    }

    //patchList, 以patch更新ids所列之剖面
    let patchList = (ids, patch) => {
        setList([...slices.values()].map((slice) => ids.includes(slice.id) ? patchSlice(slice, patch, { warn, isValidLine }) : slice))
    }

    let updateSlice = (id, patch) => {
        if (disposed || !slices.has(id)) {
            return false
        }
        operate(() => patchList([id], patch))
        return true
    }

    let removeSlice = (id) => {
        if (disposed || !slices.has(id)) {
            return false
        }
        operate(() => setList([...slices.values()].filter((v) => v.id !== id)))
        return true
    }

    //explode, 將等分剖面拆為單一剖面, 取代原位置, 任一片之位置不是有限數者不拆
    let explode = (id) => {
        let slice = slices.get(id)
        if (disposed || !slice || slice.num === null || range === null) {
            return false
        }
        let place = placeOf(slice)
        if (getPlanes(slice, place, range).offsets.length < slice.num) {
            return false
        }
        operate(() => {
            let vs = normSlices(explodeSlice(slice, place, range, getSliceName(slice, sliceTexts)))
            setList([...slices.values()].flatMap((v) => v.id === id ? vs : [v]))
        })
        return true
    }

    let getSliceBounds = () => disposed || range === null ? null : { x: [...range.x], y: [...range.y], z: [...range.z] }

    let setSliceStyle = (v) => {
        sliceStyle = v
        touch()
    }

    //setSliceTexts, 更換文字表, 未明確給過之名稱隨之改變; 名稱皆未變者, 清單內容不算有變
    let setSliceTexts = (v) => {
        let getNames = () => [...slices.values()].map((slice) => getSliceName(slice, sliceTexts))
        let before = getNames()
        sliceTexts = v
        renameSlices([...slices.values()], sliceTexts)
        if (!isEqual(before, getNames())) {
            rev++
        }
        touch()
    }

    //----- 面板 -----
    //面板之操作與公開方法共用同一清單與同一告知出口(operate), 此處只有公開方法無法表達者: 一次改多個而只告知一次、改順序、拆開、還原(含未定之鍵)、拖曳過程

    //moveSlice, 將剖面移至同種類內之第index個, 其他種類之位置不變
    let moveSlice = (id, index) => {
        let target = slices.get(id)
        if (disposed || !target) {
            return
        }
        let vs = [...slices.values()]
        let group = vs.filter((slice) => slice.type === target.type && slice !== target)
        group.splice(index, 0, target)
        operate(() => setList(vs.map((slice) => slice.type === target.type ? group.shift() : slice)))
    }

    //drag, 開始連續更改一個剖面: update之每次變更以done為false告知, 結束時(end、cancel)只告知一次done為true, 始終無變更者不告知; cancel將所改之鍵還原為開始時之內容
    let drag = (id) => {
        let origin = slices.get(id)
        let keys = new Set()
        let last = {}
        let sent = false
        let update = (patch) => {
            if (disposed || !slices.has(id)) {
                return
            }
            last = { ...last, ...patch }
            Object.keys(patch).forEach((key) => {
                keys.add(key)
            })
            sent = operate(() => patchList([id], patch), false) || sent
        }

        //finish, 執行結束時對清單之操作並告知; 該操作有變更而過程未曾告知者亦須告知
        let finish = (fun) => {
            if (disposed) {
                return
            }
            let isChanged = change(fun) !== null || sent
            if (isChanged) {
                sent = false
                onChange(getSlices(), true)
            }
        }
        let end = () => {
            finish(() => patchList([id], last)) //期間清單由程式改過者, 以拖曳所得者為準; 未曾更改或剖面已不在者清單不變
        }
        let cancel = () => {
            finish(() => {
                let slice = slices.get(id)
                if (slice && origin && getKind(slice) === getKind(origin)) {
                    let r = { ...slice, style: { ...slice.style } }
                    keys.forEach((key) => {
                        let isStyle = key in slice.style
                        let [to, from] = isStyle ? [r.style, origin.style] : [r, origin]
                        to[key] = from[key]
                    })
                    setList([...slices.values()].map((v) => v.id === id ? r : v))
                }
            })
        }
        return { update, end, cancel }
    }

    //panel, 供面板使用, 不對外
    let panel = {
        watch: (fun) => {
            watchers.add(fun)
            return () => {
                watchers.delete(fun)
            }
        },
        getState: () => ({
            slices: getSlices(),
            bounds: getSliceBounds(),
            codes: Object.fromEntries([...views].map(([id, view]) => [`s:${id}`, view.codes])), //鍵加前綴, 避免id為__proto__等名稱
            rev,
        }),
        addSlice,
        updateSlice,
        removeSlice,
        updateSlices: (ids, patch) => {
            if (!disposed) {
                operate(() => patchList(ids, patch))
            }
        },
        moveSlice,
        explode,
        drag,
        snapshot: () => [...slices.values()].map((slice) => ({ ...slice })),
        restore: (vs) => {
            if (!disposed) {
                operate(() => setList(vs.map((slice) => ({ ...slice }))))
            }
        },
    }

    //----- 場景物件 -----

    let createMaterials = () => ({
        fill: new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetUnits: 8, ...optStencil }),
        line: new LineMaterial(optStencil),
        frame: new LineMaterial(optStencil),
    })

    let getView = (id) => {
        if (!views.has(id)) {
            let group = new THREE.Group()
            root.add(group)
            views.set(id, { group, materials: createMaterials(), pieces: new Map(), warned: new Set(), codes: [] })
        }
        return views.get(id)
    }

    let disposePiece = (view, piece) => {
        piece.objs.forEach((obj) => {
            obj.geometry.dispose()
        })
        if (piece.label) {
            disposeLabel(piece.group, piece.label)
        }
        view.group.remove(piece.group)
    }
    let clearPieces = (view) => {
        view.pieces.forEach((piece) => {
            disposePiece(view, piece)
        })
        view.pieces.clear()
    }
    let disposeView = (view, id) => {
        clearPieces(view)
        Object.values(view.materials).forEach((material) => {
            material.dispose()
        })
        root.remove(view.group)
        views.delete(id)
    }

    //getPieceKey, 一片之識別, 相同者切面不變
    let getPieceKey = (axes, offset) => JSON.stringify([axes, offset])

    //isStale, 各片是否已非剖面現在之位置所得
    let isStale = (view, slice) => {
        let { axes, offsets } = getPlanes(slice, placeOf(slice), range)
        return offsets.length !== view.pieces.size || offsets.some((offset) => !view.pieces.has(getPieceKey(axes, offset)))
    }

    //setLines, 以切面座標之線段[u0,v0,u1,v1,...]更新線物件
    let setLines = (line, segs, sphere) => {
        line.geometry.dispose()
        line.geometry = new LineSegmentsGeometry()
        line.visible = segs.length > 0
        if (segs.length > 0) {
            let ps = new Float32Array(segs.length / 2 * 3)
            for (let i = 0; i < segs.length / 2; i++) {
                ps[i * 3] = segs[i * 2]
                ps[i * 3 + 1] = segs[i * 2 + 1]
            }
            line.geometry.setPositions(ps)
            line.geometry.boundingSphere = sphere
        }
    }

    //calcSections, 計算一片與各模型之切面, 某模型切割時拋錯者該模型無切面
    let calcSections = (axes, offset) => models.map(({ cutter }) => {
        try {
            return cutter.cut(axes, offset)
        }
        catch (err) {
            logError('w-threejs-vue: failed to cut a model', err)
            return null
        }
    })

    //createPiece, 一片之切面、上下層與場景物件, 全部算完才加入場景; 三物件共用同一範圍球, 使各片依距離排序時同片者相鄰
    let createPiece = (view, axes, offset) => {
        let sections = calcSections(axes, offset)
        let order = orderSections(sections.map((s) => s === null ? [] : s.polygons), getMaxSpan(range) * fr.r * 1e-5)

        let d = offset * fr.r
        let frame = calcFrame(range, fr.r, axes, d)
        let o = getCenter(range).map((v, k) => (v - fr.c[k]) * fr.r + axes.n[k] * d)
        let sphere = new THREE.Sphere(new THREE.Vector3(), getMaxSpan(range) * fr.r)

        let group = new THREE.Group()
        group.matrix.makeBasis(toVector(axes.u), toVector(axes.v), toVector(axes.n)).setPosition(toVector(o))
        group.matrix.decompose(group.position, group.quaternion, group.scale)

        let fill = new THREE.Mesh(new THREE.BufferGeometry(), view.materials.fill)
        fill.geometry.boundingSphere = sphere
        fill.onBeforeRender = () => {
            nextStencil(fill.material)
        }
        let createLines = (material) => {
            let line = new LineSegments2(new LineSegmentsGeometry(), material)
            line.onBeforeRender = (renderer) => {
                nextStencil(material)
                LineSegments2.prototype.onBeforeRender.call(line, renderer)
            }
            return line
        }
        let objs = [fill, createLines(view.materials.line), createLines(view.materials.frame)]
        objs.forEach((obj) => {
            obj.renderOrder = renderOrder
            group.add(obj)
        })
        setLines(objs[2], frame === null ? [] : frame.segs, sphere)
        view.group.add(group)

        return { group, objs, sphere, corner: frame === null ? null : frame.corner, label: null, sections, order, keyFill: null, keyLine: null }
    }

    //getColor, 模型之現行顏色(three之工作色彩空間)
    let getColor = (mesh) => {
        let material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material
        return material.color.toArray()
    }

    //drawPiece, 由已算得之切面組出填滿與交線; 隱藏之模型不畫; 只以邊界接觸而全在被切側之模型亦不畫
    let drawPiece = (piece, slice, materials) => {
        let side = { none: 0, positive: 1, negative: -1 }[slice.clip]
        let isShow = models.map(({ mesh }, i) => piece.sections[i] !== null && mesh.visible && !(side !== 0 && piece.sections[i].touch === side))

        //keyFill, keyLine, 內容相同者不重建
        let colors = models.map(({ mesh }) => getColor(mesh))
        let keyLine = JSON.stringify(isShow)
        let keyFill = JSON.stringify([isShow, colors])
        let [fill, line] = piece.objs

        if (piece.keyFill !== keyFill) {
            piece.keyFill = keyFill
            let ids = [...piece.order].reverse().filter((i) => isShow[i]) //由上層至下層, 重疊處以stencil只留最先畫者
            let n = ids.reduce((r, i) => r + piece.sections[i].tris.length / 2, 0)
            let ps = new Float32Array(n * 3)
            let cs = new Float32Array(n * 3)
            let k = 0
            for (let i of ids) {
                let { tris } = piece.sections[i]
                for (let j = 0; j < tris.length; j += 2) {
                    ps[k] = tris[j]
                    ps[k + 1] = tris[j + 1]
                    cs.set(colors[i], k)
                    k += 3
                }
            }
            fill.geometry.dispose()
            fill.geometry = new THREE.BufferGeometry()
            fill.geometry.setAttribute('position', new THREE.BufferAttribute(ps, 3))
            fill.geometry.setAttribute('color', new THREE.BufferAttribute(cs, 3))
            fill.geometry.boundingSphere = piece.sphere
        }
        fill.visible = fill.geometry.attributes.position.count > 0 && materials.fill.opacity > 0

        if (piece.keyLine !== keyLine) {
            piece.keyLine = keyLine
            setLines(line, piece.sections.flatMap((s, i) => isShow[i] ? s.segs : []), piece.sphere)
        }
    }

    //setMaterials, 套用樣式
    let setMaterials = (slice, materials) => {
        let style = getSliceStyle(slice, sliceStyle)
        let set = (material, opacity) => {
            let transparent = opacity < 1
            if (material.transparent !== transparent) { //透明與否編入著色程式, 切換後須重編
                material.transparent = transparent
                material.needsUpdate = true
            }
            material.opacity = opacity
            material.depthWrite = !transparent
        }

        //填滿之深度往後推, 使同一平面上之模型表面在其前, 線又在模型表面之前; 線寬以像素計而深度取自線之中央, 平面傾斜時線緣之深度差與半寬成正比; polygonOffset取兩向坡度之較大者, 斜向之坡度至多為其√2倍
        materials.fill.polygonOffsetFactor = factorModel + (style.lineWidth / 2 + 0.5) * Math.SQRT2
        set(materials.fill, style.opacity)

        for (let [material, width, color] of [[materials.line, style.lineWidth, style.lineColor], [materials.frame, style.frameWidth, style.frameColor]]) {
            let c = oc.toRgba(color)
            material.color.set(oc.toRgbString(c))
            material.linewidth = width
            material.visible = width > 0 && c.a > 0
            set(material, c.a)
        }
    }

    //setClips, 各剖面不被自己切除, 但被其他剖面切除
    let setClips = (slice, materials) => {
        let planes = clips.filter((clip) => clip.id !== slice.id).map((clip) => clip.slice)
        Object.values(materials).forEach((material) => {
            material.clippingPlanes = planes.length > 0 ? planes : null
        })
    }

    //setLabels, 標註於外框左上角; 片數多時每數片顯示一個
    let setLabels = (pieces, name) => {
        let step = Math.ceil(pieces.length / numLabelMax)
        pieces.forEach((piece, i) => {
            let has = i % step === 0 && piece.corner !== null
            if (piece.label && !has) {
                disposeLabel(piece.group, piece.label)
                piece.label = null
            }
            if (!piece.label && has) {
                piece.label = createLabel(piece.group, name, piece.corner[0], piece.corner[1], 0, getLabelStyle())
            }
            if (piece.label) {
                piece.label.ele.textContent = name
            }
        })
    }

    //updateView, 更新一個剖面之場景物件, 只計算平面有變之片; 回傳須告知之情形, 同prepare
    let updateView = (slice, { axes, offsets }) => {
        let view = getView(slice.id)
        setMaterials(slice, view.materials)

        //pieces, 本次之各片; 新建者隨即登記於view, 全部完成後才釋放不再使用者, 故中途拋錯時全部物件仍可由view釋放
        let pieces = new Map()
        offsets.forEach((offset, i) => {
            let key = getPieceKey(axes, offset)
            key = pieces.has(key) ? `${key} ${i}` : key //起訖相同之等分, 各片同位置
            if (!view.pieces.has(key)) {
                view.pieces.set(key, createPiece(view, axes, offset))
            }
            let piece = view.pieces.get(key)
            pieces.set(key, piece)
            drawPiece(piece, slice, view.materials)
        })
        view.pieces.forEach((piece, key) => {
            if (!pieces.has(key)) {
                disposePiece(view, piece)
            }
        })
        view.pieces = pieces
        setLabels([...pieces.values()], getSliceName(slice, sliceTexts))
        view.group.visible = true

        //founds, 現有之情形; view.warned為其中已告知者, 同一模型之同一情形於改變前只告知一次
        let founds = new Map()
        for (let piece of pieces.values()) {
            piece.sections.forEach((s, i) => {
                for (let code of s === null ? [] : s.codes) {
                    let { mesh } = models[i]
                    founds.set(`${code} ${mesh.uuid}`, { code, mesh })
                }
            })
        }
        view.codes = [...new Set([...founds.values()].map(({ code }) => code))]
        view.warned = new Set([...view.warned].filter((key) => founds.has(key)))
        return [...founds].filter(([key]) => !view.warned.has(key)).map(([key, { code, mesh }]) => () => {
            let index = getMeshs().indexOf(mesh)
            if (index < 0 || views.get(slice.id) !== view || view.warned.has(key)) {
                return null
            }
            view.warned.add(key)
            return { code, index, sliceId: slice.id }
        })
    }

    //calcClips, 由各可見剖面之平面產生切除平面, 保留distanceToPoint不為負之側; 平面以現行之正規化座標表示
    let calcClips = (list) => {
        clips = []
        if (list.length === 0) {
            return
        }
        let { s, t } = toCut()
        let gap = getMaxSpan(range) * fr.r * ratioPlane * ratioClip
        for (let { slice, planes } of list) {
            if (slice.clip === 'none' || planes.offsets.length === 0) {
                continue
            }
            let sign = slice.clip === 'positive' ? -1 : 1
            let n = planes.axes.n.map((v) => v * sign)
            let o = getCenter(range).map((v, k) => (v - fr.c[k] + planes.axes.n[k] * planes.offsets[0]) * fr.r)
            let gen = (g) => new THREE.Plane(toVector(n), -n.reduce((r, v, k) => r + v * ((o[k] + v * g) * s + t[k]), 0))
            clips.push({ id: slice.id, model: gen(gap), slice: gen(-gap) })
        }
    }

    //applyToMeshs, 將切除平面與深度後推套用於全部模型之材質, isShow為是否有顯示中之剖面
    let applyToMeshs = (isShow) => {
        let planes = clips.length > 0 ? clips.map((clip) => clip.model) : null
        getRenderer().localClippingEnabled = planes !== null
        for (let mesh of getMeshs()) {
            for (let material of [mesh.material].flat()) {
                material.clippingPlanes = planes
                material.polygonOffset = isShow
                material.polygonOffsetFactor = isShow ? factorModel : 0
                material.polygonOffsetUnits = isShow ? 4 : 0
            }
        }
    }

    //keepExtents, 各模型之投影範圍只保留現行各剖面(含不顯示者)之法向, 使只改外觀與再顯示時不重掃頂點, 連續改變傾角時亦不累積
    let keepExtents = () => {
        if (range === null) {
            return
        }
        let ns = [...slices.values()].map((slice) => getAxes(slice, slice.num === null ? placeOf(slice) : {}).n)
        models.forEach(({ cutter }) => {
            cutter.keep(ns)
        })
    }

    /**
     * 繪製前呼叫: 有變更時一次更新全部場景物件; 某剖面更新時拋錯者印出錯誤, 於其再改動前如同不顯示, 其餘剖面與模型照常
     *
     * @returns {Array} 回傳須告知使用端之情形陣列, 各為於送出當下才呼叫之函數, 回傳{ code, index, sliceId }, 其時模型或剖面已不存在而無須告知者回傳null
     */
    let prepare = () => {
        stencilRef = 0
        if (disposed || !dirty) {
            return []
        }
        dirty = false

        let shows = range === null ? [] : [...slices.values()].filter((slice) => slice.visible)
        views.forEach((view, id) => {
            view.group.visible = false
            let slice = slices.get(id)
            if (view.codes.length > 0 && !slice.visible && isStale(view, slice)) {
                view.codes = [] //隱藏者不計算切面, 位置已改變者至重新顯示時才再判
            }
        })
        if (shows.length > 0) {
            if (root === null) {
                root = new THREE.Group()
                scene.add(root)
            }
            let { s, t } = toCut()
            root.scale.setScalar(s)
            root.position.fromArray(t)
        }

        //list, 更新完成者, 只有這些參與切除
        let list = []
        let msgs = []
        for (let slice of shows) {
            try {
                let planes = getPlanes(slice, placeOf(slice), range)
                msgs.push(...updateView(slice, planes))
                list.push({ slice, planes })
            }
            catch (err) {
                logError('w-threejs-vue: failed to update a slice', err)
                if (views.has(slice.id)) {
                    disposeView(views.get(slice.id), slice.id)
                }
            }
        }
        calcClips(list)
        for (let { slice } of list) {
            setClips(slice, views.get(slice.id).materials)
        }
        applyToMeshs(list.length > 0)
        keepExtents()
        notifyWatchers()
        return msgs
    }

    //isClipped, 世界座標之點是否在被切除之側
    let isClipped = (point) => clips.some((clip) => clip.model.distanceToPoint(point) < 0)

    let dispose = () => {
        disposed = true
        watchers.clear()
        views.forEach(disposeView)
        slices.clear()
        models = []
        clips = []
        range = null
        if (root !== null) {
            scene.remove(root)
            root = null
        }
    }

    return { addMesh: keepOriginal, refit, touch, prepare, isClipped, dispose, setSliceStyle, setSliceTexts, setOptSlices, getSlices, setSlices, addSlice, updateSlice, removeSlice, getSliceBounds, panel }
}


export default createSlices
