import assert from 'assert/strict'
import * as THREE from 'three'
import calcMeshSection from 'w-gis/src/calcMeshSection.mjs'
import soupToGeometry from './tools/soupToGeometry.mjs'
import { calcTransform } from '../src/js/atTransform.mjs'
import { normSlice } from '../src/js/normSlices.mjs'
import { calcRange, getCenter, getMaxSpan, getAxes, isApart, getPlace, getPlanes, moveLine, explodeSlice, calcExtent, fitOffset, getTols, fillPolygons, calcSection, createCutter, calcFrame, orderSections } from '../src/js/sliceMesh.mjs'
import { cases, coverArea, makeRnd, shuffle, box, concat, flip, mapPoints, cylinder, sphere, knot } from './tools/sliceCases.mjs'


//規格: 剖面之計算(算-1～算-4、算-8、算-9、算-11、算-12、算-14、算-16～算-19). 應得面積為解析值或獨立參考解, 不取自被測函數


let near = (got, want, tol, msg = '') => assert.ok(Number.isFinite(got) && Math.abs(got - want) <= tol, `${msg} got ${got} want ${want} tol ${tol}`)
let nears = (got, want, tol, msg = '') => {
    assert.equal(got.length, want.length, msg)
    got.forEach((v, i) => near(v, want[i], tol, `${msg}[${i}]`))
}
let sum = (vs) => vs.reduce((r, v) => r + v, 0)


//setup, 由各模型之三角形陣列(模型座標)建立切割器, 經與載入相同之焊接與正規化; 正規化之中心與倍率刻意不同於剖面範圍(現行程式以外接球推得)
let setup = (soups) => {
    let gs = soups.map((s) => soupToGeometry(Float32Array.from(s)))
    let boxes = gs.map((g) => ({ min: g.boundingBox.min.toArray(), max: g.boundingBox.max.toArray() }))
    let range = calcRange(boxes)
    let span = getMaxSpan(range)
    let c = getCenter(range).map((v, k) => v + span * (k + 1) * 0.07)
    let r = 1 / (span * 1.6)
    calcTransform({ xc: c[0], yc: c[1], zc: c[2], rx: r, ry: r, rz: r }, gs.map((geometry) => ({ geometry })))
    let models = gs.map((g, i) => ({ getPositions: () => g.attributes.position.array, indices: g.index.array, box: boxes[i] }))
    let cutters = models.map((model) => createCutter(model, range, { c, r }))
    let getExtent = (n) => {
        let es = cutters.map((cutter) => cutter.getExtent(n))
        return [Math.min(...es.map((e) => e[0])) / r, Math.max(...es.map((e) => e[1])) / r]
    }
    return { range, c, r, cutters, getExtent, models }
}


//cut, 以剖面el切割, 回傳各片各模型之{ area, open, codes, touch, cover }, 面積換回模型座標; 平面在模型範圍外者為null
let cut = (soups, el) => {
    let st = setup(soups)
    let slice = normSlice(el)
    let place = getPlace(slice, st.range, st.getExtent)
    let { axes, offsets } = getPlanes(slice, place, st.range)
    return offsets.map((offset) => st.cutters.map((cutter) => {
        let s = cutter.cut(axes, offset)
        return s && { ...s, area: s.area / st.r ** 2, cover: () => coverArea(s.tris) / st.r ** 2 }
    }))
}
let cut1 = (soup, el) => cut([soup], el)[0][0]


//refArea, 獨立參考解: 三角形與平面(點p, 局部軸)之交線段直接求和之有號面積, 面方向一致之封閉網格適用
let refArea = (soup, p, { u, v, n }) => {
    let dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
    let s = 0
    for (let i = 0; i < soup.length; i += 9) {
        let vs = [0, 3, 6].map((k) => [0, 1, 2].map((h) => soup[i + k + h] - p[h]))
        let ds = vs.map((q) => dot(q, n))
        let ends = {}
        for (let k = 0; k < 3; k++) {
            let [a, b] = [k, (k + 1) % 3]
            if ((ds[a] < 0) !== (ds[b] < 0)) {
                let t = ds[a] / (ds[a] - ds[b])
                let q = vs[a].map((x, h) => x + (vs[b][h] - x) * t)
                ends[ds[a] < 0 ? 'from' : 'to'] = [dot(q, u), dot(q, v)]
            }
        }
        if (ends.from) {
            s += (ends.from[0] * ends.to[1] - ends.to[0] * ends.from[1]) / 2
        }
    }
    return Math.abs(s)
}


describe('slice 計算', function() {

    describe('平面參數', function() {

        let s3 = Math.sqrt(3) / 2
        let axesOf = (el, place) => getAxes(normSlice(el), place)

        it('[算-2] 各型之局部軸u、v、n與規格一致, 且n = u × v', function() {
            assert.deepEqual(axesOf({ type: 'x' }), { u: [0, 1, 0], v: [0, 0, 1], n: [1, 0, 0] })
            assert.deepEqual(axesOf({ type: 'y' }), { u: [-1, 0, 0], v: [0, 0, 1], n: [0, 1, 0] })
            let list = [
                axesOf({ type: 'x' }), axesOf({ type: 'y', num: 2 }),
                axesOf({ type: 'line' }, { a: [0, 0], b: [3, 4] }), axesOf({ type: 'line', dip: 30 }, { a: [5, 1], b: [-3, 4] }),
                axesOf({ type: 'line', num: 2, dip: 150, azimuth: 200 }),
            ]
            for (let { u, v, n } of list) {
                let c = new THREE.Vector3(...u).cross(new THREE.Vector3(...v)).toArray()
                nears(n, c, 1e-15)
                near(Math.hypot(...n), 1, 1e-15)
                near(u[2], 0, 0)
            }
        })

        it('[算-2][介-5] line之法向為由a看向b時之右側, 面朝右側向下傾', function() {
            let north = { a: [0, 0], b: [0, 5] }
            let r = axesOf({ type: 'line' }, north)
            assert.deepEqual([r.u, r.v, r.n], [[0, 1, 0], [-0, 0, 1], [1, -0, 0]])
            let t = axesOf({ type: 'line', dip: 60 }, north)
            nears(t.v.map((x) => -x), [0.5, 0, -s3], 1e-15) //向下方向
            nears(t.n, [s3, 0, 0.5], 1e-15)
            nears(axesOf({ type: 'line' }, { a: [0, 0], b: [5, 0] }).n, [0, -1, 0], 0)
        })

        it('[算-2] 等分line之走向為方位角, 由+y起順時針', function() {
            nears(axesOf({ type: 'line', num: 2, azimuth: 0 }).u, [0, 1, 0], 1e-15)
            nears(axesOf({ type: 'line', num: 2, azimuth: 90 }).u, [1, 0, 0], 1e-15)
            nears(axesOf({ type: 'line', num: 2 }).u, [Math.SQRT1_2, Math.SQRT1_2, 0], 1e-15)
            nears(axesOf({ type: 'line', num: 2, azimuth: 0, dip: 60 }).n, [s3, 0, 0.5], 1e-15)
        })

        it('[算-2] dip大於90等同走向反轉後之180 - dip, 法向相反', function() {
            let a = axesOf({ type: 'line', dip: 120 }, { a: [0, 0], b: [3, 4] })
            let b = axesOf({ type: 'line', dip: 60 }, { a: [3, 4], b: [0, 0] })
            nears(a.n, b.n.map((x) => -x), 1e-15)
        })

        it('[算-2] 兩點重合時(模型於水平兩向之範圍皆為0)走向取+x', function() {
            assert.deepEqual(axesOf({ type: 'line' }, { a: [5, 5], b: [5, 5] }).u, [1, 0, 0])
        })

        it('[算-17] 剖面範圍為各範圍盒之聯集, 中心取此盒中心; 無模型為null', function() {
            let r = calcRange([{ min: [0, 10, -100], max: [5, 20, 0] }, { min: [-3, 15, -50], max: [4, 40, -20] }])
            assert.deepEqual(r, { x: [-3, 5], y: [10, 40], z: [-100, 0] })
            assert.deepEqual(getCenter(r), [1, 25, -50])
            assert.equal(getMaxSpan(r), 100)
            assert.equal(calcRange([]), null)
        })

        let range = { x: [0, 100], y: [0, 40], z: [1000, 1600] }
        let noExtent = () => {
            throw new Error('should not be called')
        }
        let placeOf = (el, rg = range, getExtent = noExtent) => getPlace(normSlice(el), rg, getExtent)

        it('[算-18][態-5] 未定之位置取剖面範圍之中點或邊界, 給過者照用', function() {
            assert.deepEqual(placeOf({ type: 'x' }), { pos: 50 })
            assert.deepEqual(placeOf({ type: 'y' }), { pos: 20 })
            assert.deepEqual(placeOf({ type: 'x', pos: -5 }), { pos: -5 })
            assert.deepEqual(placeOf({ type: 'line' }), { a: [25, 20], b: [75, 20], z: 1300 })
            assert.deepEqual(placeOf({ type: 'line', a: [1, 2], z: 5 }), { a: [1, 2], b: [75, 20], z: 5 })
            assert.deepEqual(placeOf({ type: 'line', b: [1, 2] }), { a: [25, 20], b: [1, 2], z: 1300 })
            assert.deepEqual(placeOf({ type: 'y', num: 3 }), { from: 0, to: 40 })
            assert.deepEqual(placeOf({ type: 'x', num: 3, from: 10 }), { from: 10, to: 100 })
            assert.deepEqual(placeOf({ type: 'x', num: 3, to: 10 }), { from: 0, to: 10 })
            assert.deepEqual(placeOf({ type: 'line', num: 3, from: -7, to: 9 }), { z: 1300, from: -7, to: 9 })
        })

        it('[算-18] 等分line之邊界取全部頂點之投影, 換為距基準點之距離, z不影響各片位置', function() {
            let seen = []
            let getExtent = (n) => {
                seen.push(n)
                return [-30, 50]
            }
            let el = { type: 'line', num: 3, dip: 60, azimuth: 0 }
            assert.deepEqual(placeOf(el, range, getExtent), { z: 1300, from: -30, to: 50 })
            nears(seen[0], [s3, 0, 0.5], 1e-15)
            let p = placeOf({ ...el, z: 1400 }, range, getExtent) //基準點上移100, 沿法向移50
            nears([p.from, p.to], [-80, 0], 1e-12)
            for (let z of [1300, 1400, 900]) {
                let slice = normSlice({ ...el, z })
                nears(getPlanes(slice, getPlace(slice, range, getExtent), range).offsets, [-10, 10, 30], 1e-12)
            }
            let q = placeOf({ ...el, z: 1400, from: 5 }, range, getExtent)
            nears([q.from, q.to], [5, 0], 1e-12)
        })

        it('兩點之水平距離不大於S之1e-6倍時兩點皆取預設', function() {
            assert.equal(isApart([0, 0], [0.0006, 0], range), false)
            assert.equal(isApart([0, 0], [0, 0.00061], range), true)
            assert.deepEqual(placeOf({ type: 'line', a: [10, 10], b: [10.0005, 10] }), { a: [25, 20], b: [75, 20], z: 1300 })
            assert.deepEqual(placeOf({ type: 'line', a: [75, 20] }), { a: [25, 20], b: [75, 20], z: 1300 })
        })

        it('[態-5] 無模型時未定者仍為null, 給過者照用', function() {
            assert.deepEqual(placeOf({ type: 'x' }, null), { pos: null })
            assert.deepEqual(placeOf({ type: 'y', pos: 5 }, null), { pos: 5 })
            assert.deepEqual(placeOf({ type: 'line', a: [1, 2] }, null), { a: [1, 2], b: null, z: null })
            assert.deepEqual(placeOf({ type: 'x', num: 2, to: 5 }, null), { from: null, to: 5 })
            assert.deepEqual(placeOf({ type: 'line', num: 2 }, null), { z: null, from: null, to: null })
        })

        let offsetsOf = (el, rg = range) => {
            let slice = normSlice(el)
            return getPlanes(slice, getPlace(slice, rg, noExtent), rg).offsets
        }

        it('[算-1][算-19] 平面位置為沿法向距剖面範圍中心之距離', function() {
            assert.deepEqual(offsetsOf({ type: 'x', pos: 60 }), [10])
            assert.deepEqual(offsetsOf({ type: 'y', pos: 5 }), [-15])
            nears(offsetsOf({ type: 'line' }), [0], 1e-12)
            nears(offsetsOf({ type: 'line', a: [0, 10], b: [100, 10] }), [10], 1e-12) //走向+x, 右側為-y
            nears(offsetsOf({ type: 'line', z: 1400, dip: 60 }), [50], 1e-12)
            nears(offsetsOf({ type: 'line', z: 9999, dip: 90 }), [0], 1e-12) //鉛直者z不影響平面
        })

        it('等分: 第i片位於from + (to - from)·i / (num + 1)', function() {
            nears(offsetsOf({ type: 'x', num: 3 }), [-25, 0, 25], 1e-12)
            nears(offsetsOf({ type: 'y', num: 1 }), [0], 1e-12)
            nears(offsetsOf({ type: 'x', num: 4, from: 10, to: 60 }), [-30, -20, -10, 0], 1e-12)
            nears(offsetsOf({ type: 'line', num: 1, from: 0, to: 8 }), [4], 1e-12)
            assert.equal(offsetsOf({ type: 'x', num: 100 }).length, 100)
        })

        it('[算-1] 算得之位置不是有限數之片不列入, 其餘照列', function() {
            let big = 1.7e308
            assert.deepEqual(offsetsOf({ type: 'x', num: 3, from: -big, to: big }), [])
            assert.equal(offsetsOf({ type: 'y', num: 3, from: big, to: big }).length, 3) //有限而在模型範圍外者照列, 由切割時略過
            assert.deepEqual(offsetsOf({ type: 'line', num: 2, z: big, from: big, to: big, dip: 60 }), [])
            assert.deepEqual(offsetsOf({ type: 'line', a: [-big, 0], b: [big, big] }), [])
            assert.deepEqual(offsetsOf({ type: 'line', a: [0, 0], b: [big, big] }), []) //兩點之距離溢位, 法向為零向量而位置算得0
            assert.deepEqual(offsetsOf({ type: 'line', a: [0, 0], b: [1, 1], z: 1300 }).length, 1)
        })

        it('[算-19] 偏移: 兩點沿走向右側水平移動 Δ / sin(dip), 間距不變', function() {
            let r = moveLine({ a: [25, 20], b: [75, 20], dip: 90 }, 10)
            nears([...r.a, ...r.b], [25, 10, 75, 10], 1e-12)
            let t = moveLine({ a: [0, 0], b: [0, 5], dip: 30 }, 10)
            nears([...t.a, ...t.b], [20, 0, 20, 5], 1e-12)
            for (let dip of [1, 30, 90, 135, 179]) {
                let line = { a: [10, 5], b: [40, 25], dip }
                let before = offsetsOf({ type: 'line', ...line, z: 1350 })[0]
                near(offsetsOf({ type: 'line', ...line, ...moveLine(line, 7), z: 1350 })[0] - before, 7, 1e-9, `dip ${dip}`)
            }
        })

        it('[算-16] 拆解等分後, 各單一剖面之平面與原等分位置相同, 保留明確給過之樣式, 名稱加序號', function() {
            let extent = [-40, 60]
            for (let el of [
                { type: 'x', num: 5 }, { type: 'y', num: 2, from: 3, to: 30 },
                { type: 'line', num: 4 }, { type: 'line', num: 4, dip: 30, azimuth: 70, z: 1234 }, { type: 'line', num: 3, dip: 150, azimuth: -20, z: 1500, from: -20, to: 90 },
            ]) {
                let slice = normSlice({ ...el, opacity: 0.5, lineColor: '#123456', visible: false })
                let place = getPlace(slice, range, () => extent)
                let want = getPlanes(slice, place, range)
                let rs = explodeSlice(slice, place, range, 'abc')
                assert.deepEqual(rs.map((r) => r.name), want.offsets.map((_, i) => `abc ${i + 1}`))
                rs.forEach((r, i) => {
                    assert.deepEqual([r.opacity, r.lineColor, r.visible, 'lineWidth' in r, 'num' in r], [0.5, '#123456', false, false, false])
                    let s = normSlice(r)
                    let got = getPlanes(s, getPlace(s, range, noExtent), range)
                    nears(got.axes.n, want.axes.n, 1e-12)
                    near(got.offsets[0], want.offsets[i], 1e-9, `${el.type} ${i}`)
                    if (el.type === 'line') {
                        assert.equal(s.dip, slice.dip)
                        assert.equal(s.z, place.z)
                        near(Math.hypot(r.b[0] - r.a[0], r.b[1] - r.a[1]), 50, 1e-9)
                    }
                })
            }
            let long = explodeSlice(normSlice({ type: 'x', num: 100 }), { from: 0, to: 1 }, range, '\u{1F600}'.repeat(60))
            for (let r of long) {
                assert.equal(normSlice(r).name, r.name)
            }
        })

    })

    describe('容許值', function() {

        it('[算-4][算-11] 減點取剖面範圍對角線之1e-5倍(正規化後); 合點只在原始座標之單精度間距較大時明給', function() {
            let range = { x: [0, 3], y: [0, 4], z: [0, 12] }
            let r = 0.1
            let small = getTols({ min: [0, 0, 0], max: [3, 4, 12] }, range, r)
            assert.deepEqual(Object.keys(small), ['tolSimplify'])
            near(small.tolSimplify, 13 * r * 1e-5, 1e-18)
            //x約17萬(間距2^-6), y約254萬(間距0.25), z為0～12(間距2^-20)
            let far = getTols({ min: [170000, 2540000, 0], max: [170003, 2540004, 12] }, range, r)
            nears(far.tolMerge, [1.01 * 2 ** -6 * r, 1.01 * 0.25 * r, 12 * r * 1e-5], 1e-15)
            near(far.tolSimplify, 13 * r * 1e-5, 1e-18)
            //範圍盒負向較大者以絕對值計
            near(getTols({ min: [-2540000, 0, 0], max: [-2539990, 1, 1] }, range, r).tolMerge[0], 1.01 * 0.25 * r, 1e-15)
        })

        it('[算-4] 單一模型時w-gis之預設即為S×1e-6與S×1e-5: 明給該二值者結果逐位相同', function() {
            for (let { name, soup } of cases) {
                let st = setup([soup])
                let model = st.models[0]
                let S = getMaxSpan(st.range) * st.r
                let mesh = { positions: model.getPositions(), indices: model.indices }
                let plane = { origin: st.c.map((v, k) => k === 0 ? (0.3 - v) * st.r : 0), normal: [1, 0, 0], u: [0, 1, 0] }
                let tols = getTols(model.box, st.range, st.r)
                assert.equal(tols.tolMerge, undefined, name)
                let r = calcMeshSection(mesh, plane, tols)
                assert.ok(r.polygons.length + r.openLines.length > 0, name)
                assert.deepEqual(calcMeshSection(mesh, plane, { ...tols, tolPlane: S * 1e-6, tolMerge: S * 1e-5 }), r, name)
            }
        })

        it('平面貼在模型邊界者朝模型內移2倍容許值, 範圍外者為null, 極薄者取中間', function() {
            let tol = 1e-3
            assert.deepEqual(fitOffset(0.5, [0, 1], tol), { d: 0.5, touch: 0 })
            assert.deepEqual(fitOffset(0, [0, 1], tol), { d: 0.002, touch: 1 })
            assert.deepEqual(fitOffset(1, [0, 1], tol), { d: 0.998, touch: -1 })
            assert.deepEqual(fitOffset(-0.0009, [0, 1], tol), { d: 0.002, touch: 1 })
            assert.deepEqual(fitOffset(1.0009, [0, 1], tol), { d: 0.998, touch: -1 })
            assert.equal(fitOffset(-0.0011, [0, 1], tol), null)
            assert.equal(fitOffset(1.0011, [0, 1], tol), null)
            assert.deepEqual(fitOffset(0.0021, [0, 1], tol), { d: 0.0021, touch: 0 })
            assert.deepEqual(fitOffset(0.001, [0, 0.003], tol), { d: 0.0015, touch: 1 })
            assert.deepEqual(fitOffset(5, [5, 5], tol), { d: 5, touch: 0 })
        })

        it('頂點投影範圍為距中心之距離', function() {
            let n = [0.6, 0, 0.8]
            nears(calcExtent(Float32Array.from([1, 9, 1, 0, 0, 0, -1, 5, 2]), n, [1, 1, 1]), [0 - 1.4, 1.4 - 1.4], 1e-7)
        })

    })

    describe('對抗案例', function() {

        for (let { name, soup, area, open, repeated, isOverlap } of cases) {
            it(`案${name}: 面積${Number(area.toFixed(3))}, 開放線${open}`, function() {
                let r = cut1(soup, { type: 'x', pos: 0.3 })
                near(isOverlap ? r.cover() : r.area, area, 100 * 1e-5, name)
                assert.equal(r.open, open)
                assert.equal(r.codes.includes('slice-open-mesh'), open > 0)
                assert.equal(r.codes.includes('slice-repeated-face'), repeated)
                assert.equal(r.codes.includes('slice-fill-mismatch'), false)
            })
        }

        it('案16 頂點雜訊1e-8、1e-7(相對S), 各300個隨機切面全部封閉, 面積與無雜訊者相符', function() {
            this.timeout(120000)
            let rnd = makeRnd(16)
            let base = box(0, 10, 0, 10, 0, 10, 3, 3, 3)
            for (let amp of [1e-8, 1e-7]) {
                let soup = base.map((v) => v + (rnd() - 0.5) * 2 * amp * 10)
                for (let i = 0; i < 300; i++) {
                    let p = () => [2 + rnd() * 6, 2 + rnd() * 6]
                    let el = { type: 'line', a: p(), b: p(), z: 2 + rnd() * 6, dip: 20 + rnd() * 140 }
                    let r = cut1(soup, el)
                    assert.deepEqual(r.codes, [], `${amp} ${i}`)
                    near(r.area, cut1(base, el).area, 1e-3, `${amp} ${i}`)
                }
            }
        })

        it('案17 座標約(17萬, 254萬)而單精度間距0.25, 邊長33與800: 面積差不超過該間距造成之量', function() {
            this.timeout(120000)
            let rnd = makeRnd(17)
            for (let side of [33, 800]) {
                let k = side / 10
                for (let { name, soup, area, open } of cases.filter((v) => /^(1|4|7|20|21) /.test(v.name))) {
                    for (let i = 0; i < 6; i++) {
                        let [dx, dy] = [170000 + rnd() * 1000, 2540000 + rnd() * 1000]
                        let r = cut1(mapPoints(soup, ([x, y, z]) => [x * k + dx, y * k + dy, z * k]), { type: 'x', pos: 0.3 * k + dx })
                        near(r.area, area * k * k, 0.25 * side, `${name} ${side}`) //左右兩緣各差半個間距
                        assert.equal(r.open, open, `${name} ${side}`)
                    }
                }
            }
        })

        it('案18 環面結, 120個隨機平面: 未減點者與參考解相對差不超過1e-5, 減點者之差不超過周長乘減點容許值', function() {
            this.timeout(120000)
            let rnd = makeRnd(18)
            let soup = [...Float32Array.from(knot(3, 0.6, 160, 24))]
            let st = setup([soup])
            for (let i = 0; i < 120; i++) {
                let p = () => [(rnd() - 0.5) * 5, (rnd() - 0.5) * 5]
                let slice = normSlice({ type: 'line', a: p(), b: p(), z: (rnd() - 0.5) * 2, dip: 1 + rnd() * 178 })
                let place = getPlace(slice, st.range, st.getExtent)
                let { axes, offsets } = getPlanes(slice, place, st.range)
                let want = refArea(soup, [...place.a, place.z], axes) * st.r ** 2
                let model = st.models[0]
                let mesh = { positions: model.getPositions(), indices: model.indices }
                let o = getCenter(st.range).map((v, k) => (v - st.c[k]) * st.r)
                let r0 = calcSection((plane, tols) => calcMeshSection(mesh, plane, tols), axes, o, offsets[0] * st.r, {})
                near(r0.area / want, 1, 1e-5, `${i}`)
                let r = st.cutters[0].cut(axes, offsets[0])
                assert.deepEqual([r0.codes, r.codes], [[], []])
                let len = 0
                for (let k = 0; k < r.segs.length; k += 4) {
                    len += Math.hypot(r.segs[k + 2] - r.segs[k], r.segs[k + 3] - r.segs[k + 1])
                }
                near(r.area, want, len * getTols(model.box, st.range, st.r).tolSimplify, `${i}`)
            }
        })

        it('[算-3] 案19 高程1000～1600, dip 30、45、60而z未給: 面積等於解析解', function() {
            let soup = box(0, 400, 0, 300, 1000, 1600, 3, 4, 5)
            for (let dip of [30, 45, 60, 90, 120]) {
                let t = dip * Math.PI / 180
                let want = 400 * Math.min(300 / Math.abs(Math.cos(t)), 600 / Math.sin(t))
                near(cut1(soup, { type: 'line', dip }).area / want, 1, 1e-6, `dip ${dip}`)
            }
        })

        it('圓柱45度與球之切面等於解析解', function() {
            let r = cut1(cylinder(5, -30, 30, 720), { type: 'line', dip: 45 })
            near(r.area / (Math.PI * 25 * Math.SQRT2), 1, 1e-4)
            near(cut1(sphere(5, 720, 360), { type: 'x', pos: 3 }).area / (Math.PI * 16), 1, 1e-4)
        })

    })

    describe('性質', function() {

        let list = cases.filter((v) => !/^(16|17|18|19) /.test(v.name))

        it('順序無關: 各案以20種隨機三角形順序計算, 面積與開放線數皆相同', function() {
            this.timeout(120000)
            let rnd = makeRnd(5)
            for (let { name, soup, area, open, isOverlap } of list) {
                for (let i = 0; i < 20; i++) {
                    let r = cut1(shuffle(soup, rnd), { type: 'x', pos: 0.3 })
                    near(isOverlap ? r.cover() : r.area, area, 1e-3, name)
                    assert.equal(r.open, open, name)
                }
            }
        })

        it('順序無關: 平面內任意旋轉座標軸亦同', function() {
            this.timeout(120000)
            let rnd = makeRnd(6)
            for (let { name, soup, area, open, isOverlap } of list) {
                for (let i = 0; i < 5; i++) {
                    let t = rnd() * Math.PI * 2
                    let [c, s] = [Math.cos(t), Math.sin(t)]
                    let r = cut1(mapPoints(soup, ([x, y, z]) => [x, y * c - z * s, y * s + z * c]), { type: 'x', pos: 0.3 })
                    near(isOverlap ? r.cover() : r.area, area, 1e-3, `${name} ${t}`)
                    assert.equal(r.open, open, `${name} ${t}`)
                }
            }
        })

        it('等於聯集: 隨機2～5塊整數座標之方塊合為一個模型, 填滿覆蓋面積等於方塊聯集之面積', function() {
            this.timeout(120000)
            let rnd = makeRnd(7)
            let int = (n) => Math.floor(rnd() * n)
            let n = 0
            while (n < 200) {
                let rects = Array.from({ length: 2 + int(4) }, () => {
                    let [y, z] = [int(9), int(9)]
                    return [y, y + 1 + int(6), z, z + 1 + int(6)]
                })
                //被其餘方塊合併後之區域完全包住且不接觸者視為孔洞, 不在此性質內: 其外擴一格(0.5)之範圍全在其餘之內
                let isIn = (y, z, rs) => rs.some((q) => y > q[0] && y < q[1] && z > q[2] && z < q[3])
                let isHole = rects.some((q, i) => {
                    let rest = rects.filter((_, j) => j !== i)
                    for (let y = q[0] - 0.25; y < q[1] + 0.5; y += 0.5) {
                        for (let z = q[2] - 0.25; z < q[3] + 0.5; z += 0.5) {
                            if (!isIn(y, z, rest)) {
                                return false
                            }
                        }
                    }
                    return true
                })
                if (isHole) {
                    continue
                }
                n++
                let want = 0
                for (let y = 0; y < 16; y++) {
                    for (let z = 0; z < 16; z++) {
                        want += isIn(y + 0.5, z + 0.5, rects) ? 1 : 0
                    }
                }
                let r = cut1(concat(...rects.map((q) => box(0, 1, ...q, 2, 2, 2))), { type: 'x', pos: 0.3 })
                near(r.cover(), want, 1e-3, JSON.stringify(rects))
                assert.equal(r.open, 0)
            }
        })

    })

    describe('退化情形', function() {

        it('[算-12] 貼在模型邊界: 厚度比0.01～1之長方體, 兩端之面填滿面積皆等於該面面積(差不超過周長乘合點容許值)', function() {
            let tol = 320 * 100 * 1e-5
            for (let ratio of [0.01, 0.05, 0.2, 0.5, 1]) {
                let t = 100 * ratio
                let soup = box(7, 7 + t, 0, 100, 0, 60)
                for (let pos of [7, 7 + t]) {
                    near(cut1(soup, { type: 'x', pos }).area, 6000, tol, `x ${ratio} ${pos}`)
                }
                let soupY = box(0, 100, 7, 7 + t, 0, 60)
                for (let pos of [7, 7 + t]) {
                    near(cut1(soupY, { type: 'y', pos }).area, 6000, tol, `y ${ratio} ${pos}`)
                    near(cut1(soupY, { type: 'line', a: [0, pos], b: [50, pos] }).area, 6000, tol, `line ${ratio} ${pos}`)
                }
            }
        })

        it('[算-12] 平面在模型範圍外者無切面; 多個模型各自判定', function() {
            let soups = [box(0, 10, 0, 10, 0, 10), box(10, 20, 0, 10, 0, 10), box(30, 40, 0, 10, 0, 10)]
            let at = (pos) => cut(soups, { type: 'x', pos })[0].map((r) => r && [Math.round(r.area * 10) / 10, r.touch])
            assert.deepEqual(at(5), [[100, 0], null, null])
            assert.deepEqual(at(10), [[100, -1], [100, 1], null])
            assert.deepEqual(at(25), [null, null, null])
            assert.deepEqual(at(-1), [null, null, null])
            assert.deepEqual(at(40), [null, null, [100, -1]])
        })

        it('[算-12] 45度切圓柱, 等分9片得9片非空切面', function() {
            let rs = cut([cylinder(5, 0, 10, 64)], { type: 'line', num: 9, dip: 45, azimuth: 30 })
            assert.equal(rs.length, 9)
            for (let [r] of rs) {
                assert.ok(r !== null && r.area > 1, `area ${r && r.area}`)
            }
        })

        it('[算-9] 三角形面積和與輪廓面積不符之塊不填滿, 其他塊照常', function() {
            let sq = (x) => [[[x, 0], [x + 2, 0], [x + 2, 2], [x, 2], [x, 0]]]
            let n = 0
            let bad = (outer, holes) => {
                let faces = THREE.ShapeUtils.triangulateShape(outer, holes)
                n++
                return n === 2 ? faces.slice(1) : faces
            }
            let r = fillPolygons([sq(0), sq(5), sq(9)], bad)
            assert.deepEqual([r.mismatch, r.area, r.tris.length], [1, 8, 24])
            assert.ok(r.tris.every((v, i) => i % 2 === 1 || v <= 2 || v >= 9))
            assert.deepEqual([fillPolygons([sq(0), sq(5), sq(9)]).mismatch, fillPolygons([sq(0), sq(5), sq(9)]).area], [0, 12])
        })

        it('[算-9] 相對差1e-6為界', function() {
            let sq = [[[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]]
            let run = (e) => fillPolygons([sq], (outer) => {
                outer.splice(3, 2, new THREE.Vector2(0, 1 + e))
                return [[0, 1, 2], [0, 2, 3]]
            }).mismatch
            assert.equal(run(1e-6), 0) //面積差0.5e-6
            assert.equal(run(4e-6), 1)
            //面積為0之輪廓不算不符
            let r = fillPolygons([[[[0, 0], [1, 0], [2, 0], [0, 0]]]])
            assert.deepEqual([r.mismatch, r.area], [0, 0])
        })

        it('[算-9] 只有一塊不符時, calcSection發slice-fill-mismatch而交線照留', function() {
            let nan = { polygons: [[[[0, 0], [1, 0], [1, NaN], [0, 1], [0, 0]]]], openLines: [], repeated: false }
            let r = calcSection(() => nan, { n: [1, 0, 0] }, [0, 0, 0], 0, {})
            assert.deepEqual([r.codes, r.tris.length, r.segs.length], [['slice-fill-mismatch'], 0, 16])
        })

    })

    describe('外框', function() {

        let range = { x: [0, 100], y: [0, 40], z: [1000, 1020] }
        let frameOf = (el) => {
            let slice = normSlice(el)
            let { axes, offsets } = getPlanes(slice, getPlace(slice, range, () => [0, 0]), range)
            return calcFrame(range, 1, axes, offsets[0])
        }
        let boxOf = (segs) => {
            let us = segs.filter((_, i) => i % 2 === 0)
            let vs = segs.filter((_, i) => i % 2 === 1)
            return [Math.min(...us), Math.min(...vs), Math.max(...us), Math.max(...vs)]
        }

        it('[算-4] 外框為剖面範圍盒放大0.4%後與平面之交線, 標註點在左上角(line為a端)', function() {
            let x = frameOf({ type: 'x' })
            nears(boxOf(x.segs), [-20.08, -10.04, 20.08, 10.04], 1e-9)
            assert.equal(x.segs.length, 16)
            nears(x.corner, [-20.08, 10.04], 1e-9)
            nears(boxOf(frameOf({ type: 'y' }).segs), [-50.2, -10.04, 50.2, 10.04], 1e-9)
            let l = frameOf({ type: 'line', a: [80, 20], b: [20, 20] })
            nears(l.corner, [-50.2, 10.04], 1e-9) //u由a指向b, a端為u較小側
            nears(boxOf(frameOf({ type: 'x', pos: 0 }).segs), [-20.08, -10.04, 20.08, 10.04], 1e-9) //貼在邊界亦有外框
        })

        it('傾斜者取與範圍盒之交線, 平面未經過範圍盒者無外框, 某向厚度為0者仍有外框', function() {
            let t = frameOf({ type: 'line', dip: 30 })
            nears(boxOf(t.segs), [-50.2, -20.08, 50.2, 20.08], 1e-9) //由z向之20.08 / sin30界定
            assert.equal(frameOf({ type: 'x', pos: 101 }), null)
            let flat = calcFrame({ x: [0, 100], y: [0, 40], z: [5, 5] }, 1, getAxes(normSlice({ type: 'x' })), 0)
            nears(boxOf(flat.segs), [-20.08, -0.2, 20.08, 0.2], 1e-9)
        })

    })

    describe('[算-14] 多個模型之上下層', function() {

        //orderOuters, 以沒有孔洞之各外環給各模型之切面
        let orderOuters = (vs, tol) => orderSections(vs.map((outers) => outers.map((ring) => [ring])), tol)
        let sq = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]
        let big = [sq(0, 0, 10, 10)]
        let small = [sq(4, 4, 6, 6)]
        let mid = [sq(2, 2, 8, 8)]

        it('被包住者在上, 與模型順序無關', function() {
            assert.deepEqual(orderOuters([big, small], 1e-6), [0, 1])
            assert.deepEqual(orderOuters([small, big], 1e-6), [1, 0])
            assert.deepEqual(orderOuters([small, mid, big], 1e-6), [2, 1, 0])
            assert.deepEqual(orderOuters([mid, small, big], 1e-6), [2, 0, 1])
        })

        it('部分重疊與完全相同者依模型順序, 後者在上; 不重疊與無切面者不影響', function() {
            let a = [sq(0, 0, 5, 5)]
            let b = [sq(3, 3, 8, 8)]
            assert.deepEqual(orderOuters([a, b], 1e-6), [0, 1])
            assert.deepEqual(orderOuters([b, a], 1e-6), [0, 1])
            assert.deepEqual(orderOuters([big, big], 1e-6), [0, 1])
            assert.deepEqual(orderOuters([a, [], b, [sq(20, 20, 21, 21)]], 1e-6), [0, 1, 2, 3])
            assert.deepEqual(orderOuters([], 1e-6), [])
        })

        it('部分重疊之先後不因另一對之包住關係而顛倒', function() {
            //0在2之內, 1與0、2皆部分重疊: 依模型順序為0、1、2, 而0須在2之上, 三者成環時以包住之關係為準
            let v0 = [sq(4, 0, 6, 2)]
            let v1 = [sq(5, -3, 7, 1)]
            let v2 = [sq(0, 0, 6.5, 3)]
            let r = orderOuters([v0, v1, v2], 1e-6)
            assert.ok(r.indexOf(2) < r.indexOf(0))
        })

        it('共用邊界而在內者算包住; 有一塊不在內者不算; 凹形之缺口不算在內', function() {
            assert.deepEqual(orderOuters([[sq(0, 0, 5, 10)], big], 1e-6), [1, 0])
            assert.deepEqual(orderOuters([[sq(1, 1, 2, 2), sq(9, 9, 12, 12)], big], 1e-6), [0, 1])
            let shapeU = [[[0, 0], [10, 0], [10, 10], [7, 10], [7, 3], [3, 3], [3, 10], [0, 10], [0, 0]]]
            assert.deepEqual(orderOuters([[sq(1, 5, 9, 6)], shapeU], 1e-6), [0, 1])
            assert.deepEqual(orderOuters([[sq(1, 1, 9, 2)], shapeU], 1e-6), [1, 0])
        })

        it('在內之判定含容許值: 超出量等於容許值者算在內; 與輪廓頂點同高之點亦判定正確', function() {
            let diamond = [[[-0.25, 5], [5, -0.25], [10.25, 5], [5, 10.25], [-0.25, 5]]] //四頂點各超出big之一邊0.25
            assert.deepEqual(orderOuters([diamond, big], 0.25), [1, 0])
            assert.deepEqual(orderOuters([diamond, big], 0.24), [0, 1])
            let rhomb = [[[0, 0], [2, 2], [0, 4], [-2, 2], [0, 0]]]
            assert.deepEqual(orderOuters([[sq(-0.5, 1.5, 0.5, 2.5)], rhomb], 1e-6), [1, 0])
        })

        it('含孔洞者以填滿之區域判定: 穿過、蓋住、塞滿或位於孔洞內者皆不算包住, 依模型順序, 交換亦同', function() {
            let frame = [[sq(0, 0, 10, 10), sq(3, 3, 7, 7)]]
            let outs = {
                bar: [[sq(1, 4.5, 9, 5.5)]],
                lid: [[sq(2, 2, 8, 8)]],
                plug: [[sq(3, 3, 7, 7)]],
                ball: [[sq(4, 4, 6, 6)]],
                smallerHole: [[sq(1, 1, 9, 9), sq(4, 4, 6, 6)]],
            }
            for (let [name, v] of Object.entries(outs)) {
                assert.deepEqual(orderSections([frame, v], 1e-6), [0, 1], name)
                assert.deepEqual(orderSections([v, frame], 1e-6), [0, 1], name)
            }
        })

        it('含孔洞者: 全在實心處、孔洞相同或較大者, 以及位於孔洞內另一塊之內者, 仍算包住, 與模型順序及環之方向無關', function() {
            let frame = [[sq(0, 0, 10, 10), sq(3, 3, 7, 7)], [sq(4, 4, 6, 6)]]
            let ins = {
                solid: [[sq(1, 1, 2, 9)]],
                sameHole: [[sq(1, 1, 9, 9), sq(3, 3, 7, 7)]],
                largerHole: [[sq(1, 1, 9, 9), sq(2, 2, 8, 8)]],
                island: [[sq(4.5, 4.5, 5.5, 5.5)]],
            }
            let turn = (polygons) => polygons.map((rings) => rings.map((ring) => [...ring].reverse()))
            for (let [name, v] of Object.entries(ins)) {
                for (let f of [frame, turn(frame)]) {
                    assert.deepEqual(orderSections([f, v], 1e-6), [0, 1], name)
                    assert.deepEqual(orderSections([v, f], 1e-6), [1, 0], name)
                }
            }
        })

        it('含孔洞者: 長條之頂點與各邊中點皆在實心處而中途穿過小孔洞者, 以及小孔洞整個被蓋住者, 仍可察覺', function() {
            let plate = [[sq(0, 0, 100, 100), sq(20, 48, 24, 52)]]
            let bar = [[sq(5, 49, 95, 51)]]
            let lid = [[sq(5, 5, 95, 95)]]
            for (let v of [bar, lid]) {
                assert.deepEqual(orderSections([v, plate], 1e-6), [0, 1])
            }
            assert.deepEqual(orderSections([[[sq(5, 60, 95, 62)]], plate], 1e-6), [1, 0])
        })

        it('含孔洞者: 被包住者之外側緊鄰極多孔洞時, 仍可察覺其所蓋住之一個小孔洞', function() {
            let n = 600
            let v = [[sq(0, 0, 10, 10)]]
            let sides = {
                left: (s, e) => sq(-1, s, 0, e),
                right: (s, e) => sq(10, s, 11, e),
                below: (s, e) => sq(s, -1, e, 0),
                above: (s, e) => sq(s, 10, e, 11),
            }
            for (let [name, gen] of Object.entries(sides)) {
                let holes = Array.from({ length: n }, (_, i) => gen(i * 10 / n, (i + 0.5) * 10 / n))
                let plate = [[sq(-2, -2, 12, 12), ...holes]]
                assert.deepEqual(orderSections([v, plate], 1e-6), [1, 0], name)
                plate[0].splice(5, 0, sq(4.9, 4.9, 5.1, 5.1)) //置於第5個, 若與外側之孔洞一併每隔數邊取樣則恰未取到
                assert.deepEqual(orderSections([v, plate], 1e-6), [0, 1], name)
            }
        })

        it('含孔洞者: 兩孔洞之邊緣相差在容許值之3倍以內者視為相同', function() {
            let plate = [[sq(0, 0, 10, 10), sq(3, 3, 7, 7)]]
            assert.deepEqual(orderSections([[[sq(1, 1, 9, 9), sq(3.5, 3.5, 6.5, 6.5)]], plate], 0.25), [1, 0])
            assert.deepEqual(orderSections([[[sq(1, 1, 9, 9), sq(3.8, 3.8, 6.2, 6.2)]], plate], 0.25), [0, 1])
        })

        it('輪廓沒有高度者照常判定', function() {
            let flat = [[[1, 1], [2, 1], [1, 1]]]
            assert.deepEqual(orderOuters([flat, flat], 1e-6), [0, 1])
            assert.deepEqual(orderOuters([flat, big], 1e-6), [1, 0])
        })

        it('點數極多之輪廓亦能判定, 包住之關係互相衝突時仍列出全部', function() {
            let circle = (r) => [Array.from({ length: 5001 }, (_, i) => [r * Math.cos(Math.PI * 2 * (i % 5000) / 5000), r * Math.sin(Math.PI * 2 * (i % 5000) / 5000)])]
            assert.deepEqual(orderOuters([circle(1), circle(2)], 1e-6), [1, 0])
            assert.deepEqual([...orderOuters([small, mid, big], 5)].sort(), [0, 1, 2])
            //容許值1之下, 前者在後者之內而後者不在前者之內, 三者成環
            let ring = [[sq(0, 0, 100, 100)], [sq(0.7, 0.7, 101.1, 99.3)], [sq(1.4, 1.4, 100.4, 100.4)]]
            for (let [i, j] of [[0, 1], [1, 2], [2, 0]]) {
                assert.deepEqual(orderOuters([ring[i], ring[j]], 1), [1, 0])
            }
            assert.deepEqual([...orderOuters(ring, 1)].sort(), [0, 1, 2])
        })

        it('模型極多而切面全部相疊者, 判定一點時不逐一走訪輪廓之全部邊', function() {
            let n = 30
            let m = 256
            let reads = 0
            let circle = (r) => {
                let ring = Array.from({ length: m + 1 }, (_, i) => [r * Math.cos(Math.PI * 2 * (i % m) / m), r * Math.sin(Math.PI * 2 * (i % m) / m)])
                return new Proxy(ring, {
                    get: (o, key, self) => {
                        reads += typeof key === 'string' && /^\d+$/.test(key) ? 1 : 0
                        return Reflect.get(o, key, self)
                    },
                })
            }
            let r = orderOuters(Array.from({ length: n }, (_, i) => [circle(i + 1)]), 1e-6)
            assert.deepEqual(r, Array.from({ length: n }, (_, i) => n - 1 - i))
            let points = n * (n - 1) / 2 * m //各對之取樣點數合計, 逐一走訪者每點讀取2 × m次
            assert.ok(reads < points * m / 8, `${reads} ${points * m}`)
        })

        it('隨機矩形: 被包住者恆在上; 部分重疊者後面之模型在上, 只有與包住之關係成環者例外', function() {
            let rnd = makeRnd(14)
            let int = (n) => Math.floor(rnd() * n)
            let n = { acyclic: 0, cyclic: 0 }
            for (let k = 0; k < 2000; k++) {
                let rs = Array.from({ length: 2 + int(5) }, () => {
                    let [x, y] = [int(8), int(8)]
                    return [x, y, x + 1 + int(6), y + 1 + int(6)]
                })
                let isIn = (a, b) => a[0] >= b[0] && a[1] >= b[1] && a[2] <= b[2] && a[3] <= b[3]
                let hards = [] //[下, 上]
                let softs = []
                rs.forEach((a, i) => rs.slice(i + 1).forEach((b, t) => {
                    let j = i + 1 + t
                    if (isIn(a, b) !== isIn(b, a)) {
                        hards.push(isIn(a, b) ? [j, i] : [i, j])
                    }
                    else if (a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]) {
                        softs.push([i, j])
                    }
                }))
                //逐次去除沒有下層者, 去不完即為成環
                let rest = rs.map((_, i) => i)
                let frees = null
                do {
                    frees = rest.filter((i) => ![...hards, ...softs].some(([a, b]) => b === i && rest.includes(a)))
                    rest = rest.filter((i) => !frees.includes(i))
                } while (frees.length > 0)
                let isCyclic = rest.length > 0
                n[isCyclic ? 'cyclic' : 'acyclic']++
                let r = orderOuters(rs.map((v) => [sq(...v)]), 1e-6)
                assert.deepEqual([...r].sort(), rs.map((_, i) => i))
                for (let [a, b] of isCyclic ? hards : [...hards, ...softs]) {
                    assert.ok(r.indexOf(a) < r.indexOf(b), JSON.stringify({ rs, r, a, b }))
                }
            }
            assert.ok(n.acyclic > 500 && n.cyclic > 20, JSON.stringify(n)) //兩種樣本皆須有
        })

        it('方塊內含小球, 交換兩模型之順序, 小球皆在上層', function() {
            let ball = sphere(1, 24, 12, [5, 5, 5])
            let cube = box(0, 10, 0, 10, 0, 10)
            let order = (soups) => orderSections(cut(soups, { type: 'x', pos: 5 })[0].map((r) => r.polygons), 1e-6)
            assert.deepEqual(order([cube, ball]), [0, 1])
            assert.deepEqual(order([ball, cube]), [1, 0])
            assert.deepEqual(order([ball, flip(cube)]), [1, 0])
        })

    })

    it('切割器: 同一法向只投影一次, 分塊只建一次', function() {
        let st = setup([box(0, 10, 0, 10, 0, 10)])
        let n = 0
        let model = {
            ...st.models[0],
            getPositions: () => {
                n++
                return st.models[0].getPositions()
            },
        }
        let cutter = createCutter(model, st.range, { c: st.c, r: st.r })
        let axes = getAxes(normSlice({ type: 'x' }))
        let areas = [-4, -2, 0, 2, 4].map((d) => cutter.cut(axes, d).area / st.r ** 2)
        near(sum(areas), 500, 1e-3)
        assert.equal(n, 2)
        cutter.cut(getAxes(normSlice({ type: 'y' })), 0)
        assert.equal(n, 3)
    })

    it('切割器: 各法向之投影範圍皆保留, 至以keep指明現行之法向時才移除其餘', function() {
        let st = setup([box(0, 10, 0, 10, 0, 10)])
        let n = 0
        let cutter = createCutter({
            ...st.models[0],
            getPositions: () => {
                n++
                return st.models[0].getPositions()
            },
        }, st.range, { c: st.c, r: st.r })
        let ns = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]
        let read = () => ns.map((v) => cutter.getExtent(v))
        let first = read()
        assert.equal(n, 3)
        assert.deepEqual(read(), first)
        assert.equal(n, 3)
        cutter.keep([[0, 1, 0], [0, 0, 1], [0.6, 0.8, 0]]) //尚未算過者不因此計算
        assert.equal(n, 3)
        assert.deepEqual(read(), first)
        assert.equal(n, 4)
    })

})
