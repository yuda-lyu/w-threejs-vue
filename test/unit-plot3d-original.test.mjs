import assert from 'assert/strict'
import * as THREE from 'three'
import arraysToGeometry from '../src/js/arraysToGeometry.mjs'
import { keepOriginal, getOriginal, calcTransform, calcPositions } from '../src/js/atTransform.mjs'
import getCsrdFromMeshs from '../src/js/getCsrdFromMeshs.mjs'
import { createPlot } from './tools/plot3dHarness.mjs'
import { box, makeRnd } from './tools/sliceCases.mjs'
import { genStlUrl, readSlices } from './tools/sliceScene.mjs'


//規則帳本R13: 正規化後之頂點一律由載入時之原始頂點算出, 不論先前正規化幾次皆不失真
//預期值為同一模型單獨載入者之頂點, 逐位比對


//diffAt, 兩組數值第一個不同之位置, 相同者為-1; 頂點多, 不直接比對陣列
let diffAt = (got, want) => {
    if (got.length !== want.length) {
        return Math.min(got.length, want.length)
    }
    return got.findIndex((v, i) => !Object.is(v, want[i]))
}


//models, 量級1、1e3、1e6各4個由隨機三角形組成之模型
let genModels = () => {
    let rnd = makeRnd(1677)
    return [1, 1e3, 1e6].flatMap((scale) => Array.from({ length: 4 }, (v, i) => {
        let size = [1, 7.3, 40, 250][i] * (scale === 1 ? 0.01 : 1)
        let c = [0, 1, 2].map(() => (rnd() * 2 - 1) * scale)
        let soup = Array.from({ length: 9 * 6 }, (w, k) => c[k % 3] + (rnd() - 0.5) * size)
        return { scale, item: { type: 'stl', url: genStlUrl(soup), color: '#ff0000' } }
    }))
}


//readMesh, 模型之頂點與範圍
let readMesh = (mesh) => {
    let { attributes, boundingBox: { min, max }, boundingSphere: { center, radius } } = mesh.geometry
    return [...attributes.position.array, ...min.toArray(), ...max.toArray(), ...center.toArray(), radius]
}


describe('模型之原始頂點', function() {

    let models = genModels()
    let alones = []
    before(async function() {
        for (let { item } of models) {
            let p = await createPlot({}, { items: [{ ...item, name: 'm' }] })
            alones.push({ mesh: readMesh(p.meshs()[0]), bounds: p.ev.getSliceBounds() })
            p.ev.dispose()
        }
    })

    it('比對方式驗得出單一頂點差1個單精度最小單位', function() {
        let want = alones[0].mesh
        assert.equal(diffAt([...want], want), -1)
        let f = new Float32Array([want[10]])
        new Int32Array(f.buffer)[0]++
        let got = [...want]
        got[10] = f[0]
        assert.equal(diffAt(got, want), 10)
        assert.equal(diffAt(want.slice(1), want), want.length - 1)
    })

    it('[R13] 隨機次序之加入、移除、隱藏、重設視角200組(量級1、1e3、1e6混合): 只剩該模型時, 頂點與範圍同單獨載入者逐位相同; 剖面範圍為各模型單獨載入者之聯集', async function() {
        this.timeout(120000)
        let rnd = makeRnd(20261227)
        let pick = (n) => Math.floor(rnd() * n)
        let counts = { mixed: 0, add: 0, remove: 0, show: 0, reset: 0, check: 0 }
        for (let n = 0; n < 200; n++) {
            let now = [] //場景內各模型於models之索引
            let gen = (num) => Array.from({ length: num }, () => pick(models.length))
            let toItems = (vs) => vs.map((i) => ({ ...models[i].item, name: `m${i}` }))
            now = gen(1 + pick(2))
            let p = await createPlot({}, { items: toItems(now) })
            for (let k = 0; k < 8; k++) {
                let r = rnd()
                if (r < 0.3) {
                    let vs = gen(1 + pick(2))
                    await (vs.length === 1 ? p.ev.addMesh(toItems(vs)[0]) : p.ev.addMeshs(toItems(vs)))
                    now = [...now, ...vs]
                    counts.add++
                }
                else if (r < 0.36) {
                    now = gen(pick(3))
                    await p.ev.setMeshs(toItems(now))
                    counts.remove++
                }
                else if (r < 0.4) {
                    p.ev.cleanMeshs()
                    now = []
                    counts.remove++
                }
                else if (r < 0.7) {
                    p.ev.setMeshVisible(pick(now.length + 1), rnd() < 0.5) //含沒有該模型者
                    counts.show++
                }
                else {
                    p.ev.resetView({ onlyVisible: rnd() < 0.7, resetCamera: rnd() < 0.5 })
                    counts.reset++
                }
            }
            counts.mixed += new Set(now.map((i) => models[i].scale)).size > 1 ? 1 : 0

            let meshs = p.meshs()
            assert.deepEqual(meshs.map((m) => m.name), now.map((i) => `m${i}`))
            for (let [i, m] of now.entries()) {
                now.forEach((v, j) => p.ev.setMeshVisible(j, i === j))
                p.ev.resetView()
                assert.equal(diffAt(readMesh(meshs[i]), alones[m].mesh), -1, `組${n} 模型${i}`)
                counts.check++
            }
            let bs = now.map((i) => alones[i].bounds)
            let want = now.length === 0 ? null : Object.fromEntries(['x', 'y', 'z'].map((key) => [key, [Math.min(...bs.map((b) => b[key][0])), Math.max(...bs.map((b) => b[key][1]))]]))
            assert.deepEqual(p.ev.getSliceBounds(), want, `組${n}`)
            p.ev.dispose()
        }
        assert.ok(counts.mixed >= 60 && counts.check >= 400 && Object.values(counts).every((v) => v > 30), JSON.stringify(counts))
    })

    //readCuts, 畫出後之全部切面與交線之頂點
    let readCuts = (p) => {
        p.ev.render()
        let r = []
        readSlices(p.renderer.scene, { r: 1, toModel: (v) => v }).flat().forEach(({ fill, line }) => {
            r.push(...fill.geometry.attributes.position.array)
            r.push(...(line.geometry.attributes.instanceStart ? line.geometry.attributes.instanceStart.data.array : []))
        })
        return r
    }
    let show = (p) => {
        p.ev.setMeshVisible(1, true)
        p.ev.resetView()
    }
    let genBox = (name, ...args) => ({ type: 'stl', name, color: '#ff0000', url: genStlUrl(box(...args, 3, 3, 3)) })

    it('[R13][態-6] 重設視角後才首次切割者, 其切面與交線同未重設者逐位相同; 其後加入模型者亦同一次載入', async function() {
        let items = [genBox('a', 1000.3, 1010.7, 2000.1, 2004.4, 5, 9), genBox('b', 1002, 1300, 2000, 2110, -40, 80)]
        let slices = [{ type: 'x', pos: 1005.123 }, { type: 'line', a: [1000, 2001], b: [1200, 2060], dip: 60 }, { type: 'y', num: 3 }]
        let read = readCuts

        let ref = await createPlot({ slices }, { items })
        let want = read(ref)
        assert.ok(want.length > 200 && want.every((v) => Number.isFinite(v)), String(want.length))
        ref.ev.dispose()

        for (let onlyVisible of [true, false]) {
            let p = await createPlot({}, { items })
            p.ev.setMeshVisible(1, false)
            p.ev.resetView({ onlyVisible }) //範圍改為只計a, 正規化座標與切割座標不再相同
            p.ev.setSlices(slices)
            read(p) //於此首次切割
            show(p)
            assert.equal(diffAt(read(p), want), -1, `onlyVisible ${onlyVisible}`)
            p.ev.dispose()
        }

        let q = await createPlot({}, { items: [items[0]] })
        q.ev.resetView()
        await q.ev.addMesh(items[1])
        q.ev.setSlices(slices)
        assert.equal(diffAt(read(q), want), -1)
        q.ev.dispose()
    })

    it('[R13][態-6] 重設視角後只有倍率改變(中心不變)、只有中心改變(倍率不變)、兩者皆不變者, 首次切割之切面與交線皆同未重設者', async function() {
        let a = genBox('a', -10, 10, -4, 4, -2, 2)
        for (let [name, items, s, isSame, x = 3.3] of [
            ['倍率', [a, genBox('b', -20, 20, -8, 8, -4, 4)], 2, true],
            ['中心', [genBox('a', -20, -16, -2, 2, -2, 2), genBox('b', -2, 2, 6, 10, -2, 2), genBox('c', 16, 20, -2, 2, -2, 2)], 1, false, -18.7], //x方向之範圍最大且不因b而變, 隱藏b只改變y方向之中心
            ['皆不變', [a, genBox('b', -8, 8, -3, 3, -1, 1)], 1, true],
        ]) {
            let slices = [{ type: 'x', pos: x }, { type: 'y', pos: 1.7 }, { type: 'z', pos: 0.6 }] //x為切過第一個模型之位置
            let ref = await createPlot({ slices }, { items })
            let want = readCuts(ref)
            assert.ok(want.length > 100, name)
            ref.ev.dispose()

            let p = await createPlot({}, { items })
            let first = () => [...p.meshs()[0].geometry.attributes.position.array]
            let before = first()
            p.ev.setMeshVisible(1, false)
            p.ev.resetView()
            let after = first()
            let width = (vs) => Math.max(...vs.filter((v, i) => i % 3 === 0)) - Math.min(...vs.filter((v, i) => i % 3 === 0))
            assert.equal(width(after) / width(before), s, name) //前提: 倍率之改變
            assert.equal(diffAt(after, before.map((v) => v * s + 0)) === -1, isSame, name) //前提: 中心是否改變
            p.ev.setSlices(slices)
            readCuts(p) //於此首次切割
            show(p)
            assert.equal(diffAt(readCuts(p), want), -1, name)
            p.ev.dispose()
        }
    })

    it('[R13][態-6] 改為只顯示另一個同大小之模型而重設視角(倍率不變, 三軸之中心皆改變)者, 首次切割之切面與交線同未重設者', async function() {
        for (let d of [5, 18, -18]) { //模型之範圍球半徑恰為9, 平移18即正規化座標之1
            let items = [genBox('a', -8, 8, -4, 4, -1, 1), genBox('b', d - 8, d + 8, d - 4, d + 4, d - 1, d + 1)]
            let slices = [0.3, d + 0.7].flatMap((pos) => [{ type: 'x', pos }, { type: 'y', pos }, { type: 'z', pos }])
            let open = async() => { //只顯示a時加入模型, 切割座標即以a之範圍定出
                let p = await createPlot({}, { items })
                p.ev.setMeshVisible(1, false)
                await p.ev.addMesh(genBox('c', -0.5, 0.5, -0.5, 0.5, -0.5, 0.5))
                return p
            }
            let showOnly = (p, inds) => {
                [0, 1, 2].forEach((i) => p.ev.setMeshVisible(i, inds.includes(i)))
                p.ev.resetView()
            }

            let ref = await open()
            ref.ev.setSlices(slices)
            readCuts(ref)
            showOnly(ref, [0, 1, 2])
            let want = readCuts(ref)
            assert.ok(want.length > 200, String(want.length))
            ref.ev.dispose()

            let p = await open()
            let first = () => [...p.meshs()[0].geometry.attributes.position.array]
            let before = first()
            showOnly(p, [1])
            assert.ok(first().every((v, i) => Math.abs(v - (before[i] - d / 18)) < 1e-6), String(d)) //前提: 三軸皆平移, 倍率不變
            p.ev.setSlices(slices)
            readCuts(p) //於此首次切割
            showOnly(p, [0, 1, 2])
            assert.equal(diffAt(readCuts(p), want), -1, String(d))
            p.ev.dispose()
        }
    })

    it('[R12][態-6] 已畫出之剖面於重設視角後改用新之正規化座標, 位置與面積同重設後才設剖面者; 不重設相機者亦同', async function() {
        let items = [genBox('a', -8, 8, -4, 4, -2, 2), genBox('b', 10, 40, -4, 20, -2, 2)]
        let slices = [{ type: 'x', pos: 0.3 }, { type: 'y', pos: 0.7 }]
        let read = (p) => {
            p.ev.render()
            return readSlices(p.renderer.scene, { r: 1, toModel: (v) => v }).flat().map(({ at, area }) => [...at, area].map((v) => Math.round(v * 1e9) / 1e9 + 0))
        }
        for (let resetCamera of [true, false]) {
            let ref = await createPlot({}, { items })
            ref.ev.setMeshVisible(1, false)
            ref.ev.resetView({ resetCamera })
            ref.ev.setSlices(slices)
            let want = read(ref)
            assert.ok(want.length === 2 && want.every((v) => v.at(-1) > 0), JSON.stringify(want))
            ref.ev.dispose()

            let p = await createPlot({ slices }, { items })
            p.ev.setMeshVisible(1, false)
            assert.notDeepEqual(read(p), want) //對照: 重設前之位置不同, 且此時已無待更新者
            p.ev.resetView({ resetCamera })
            assert.deepEqual(read(p), want, String(resetCamera))
            p.ev.dispose()
        }
    })

    it('keepOriginal: 保存載入當下之頂點、範圍盒、範圍球之副本, 其後改動模型不影響; calcTransform與calcPositions皆由此算出', function() {
        let ps = [1, 2, 3, 5, 2, 3, 1, 6, 3, 1, 2, 9]
        let gen = () => new THREE.Mesh(arraysToGeometry(new Float32Array(ps), new Uint32Array([0, 1, 2, 0, 1, 3])), new THREE.MeshBasicMaterial())
        let mesh = gen()
        assert.equal(getOriginal(mesh), undefined)
        keepOriginal(mesh)
        let org = getOriginal(mesh)
        let snap = () => [[...org.positions], org.box, [...org.sphere.center.toArray(), org.sphere.radius]]
        let before = structuredClone(snap())
        assert.deepEqual(before[0], ps)
        assert.deepEqual(before[1], { min: [1, 2, 3], max: [5, 6, 9] })

        let genCsr = (c, r) => ({ xc: c[0], yc: c[1], zc: c[2], rx: r, ry: r, rz: r })
        let toNorm = (c, r) => ps.map((v, i) => Math.fround((v - c[i % 3]) * r) + 0)
        for (let [c, r] of [[[3, 4, 6], 0.125], [[-7, 0, 100], 3], [[1, 2, 3], 1]]) {
            calcTransform(genCsr(c, r), [mesh])
            assert.deepEqual([...mesh.geometry.attributes.position.array], toNorm(c, r))
            assert.deepEqual(snap(), before)
        }
        let now = [...mesh.geometry.attributes.position.array]
        assert.deepEqual([...calcPositions(genCsr([3, 4, 6], 0.125), mesh)], toNorm([3, 4, 6], 0.125))
        assert.deepEqual([...mesh.geometry.attributes.position.array], now) //不更動模型

        //範圍由原始頂點而非現值得出
        assert.deepEqual(getCsrdFromMeshs([mesh]), getCsrdFromMeshs((() => {
            let m = gen()
            keepOriginal(m)
            return [m]
        })()))
    })

})
