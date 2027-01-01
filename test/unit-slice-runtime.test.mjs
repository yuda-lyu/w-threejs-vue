import assert from 'assert/strict'
import * as THREE from 'three'
import soupToGeometry from './tools/soupToGeometry.mjs'
import { calcTransform } from '../src/js/atTransform.mjs'
import createSlices from '../src/js/atSlices.mjs'
import { createCutter } from '../src/js/sliceMesh.mjs'
import { normPlot3dOpt } from '../src/js/plot3dOpts.mjs'
import { createPlot, until } from './tools/plot3dHarness.mjs'
import { FakeElement, installFakeDom } from './tools/plot3dFakeDom.mjs'
import { createComp } from './tools/compHarness.mjs'
import createFileServer from './tools/fileServer.mjs'
import { box, concat, cylinder, sphere, toTris } from './tools/sliceCases.mjs'
import { genStlUrl, getBox, genConv, readSlices, isKept } from './tools/sliceScene.mjs'


//規格: 剖面之狀態與場景物件(態-2～態-10、算-13～算-16、算-20、4.4方法、4.5事件). 於Node內執行真plot3d(只換掉須WebGL與DOM版面之部分), 由場景讀出切面並換回模型座標後與解析值比對


let near = (got, want, tol, msg = '') => assert.ok(Number.isFinite(got) && Math.abs(got - want) <= tol, `${msg} got ${got} want ${want} tol ${tol}`)
let nears = (got, want, tol, msg = '') => {
    assert.equal(got.length, want.length, msg)
    got.forEach((v, i) => near(v, want[i], tol, `${msg}[${i}]`))
}
let tick = () => new Promise((resolve) => setTimeout(resolve, 0)) //越過全部微任務


let red = 'rgb(255, 0, 0)'
let blue = 'rgb(0, 0, 255)'
let item = (soup, color = red, name = 'm') => ({ type: 'stl', url: genStlUrl(soup), name, color })


//cubeA, 0～100、0～40、0～20, x向切面800; cubeB, 接於其x向之後
let cubeA = box(0, 100, 0, 40, 0, 20, 2, 2, 2)
let cubeB = box(100, 300, 0, 40, 0, 20, 2, 2, 2)


//open, 建立plot3d; soups為各模型, slices()為各剖面之場景狀態; evs記錄change-slices與warn
let open = async(soups, opt = {}, colors = []) => {
    let evs = []
    let on = {
        'change-slices': (...a) => evs.push(['change-slices', ...a]),
        'warn': (...a) => evs.push(['warn', ...a]),
    }
    let p = await createPlot(opt, { items: soups.map((s, i) => item(s, colors[i], `m${i}`)), on })
    let ref = soups[0]
    let conv = () => genConv(p.meshs()[0], getBox(ref))
    return {
        ...p,
        evs,
        conv,
        setRef: (soup) => { //第一個模型更換後, 換算須以新模型為準
            ref = soup
        },
        slices: () => {
            p.ev.render()
            return readSlices(p.renderer.scene, conv())
        },
        kept: (q, i = 0) => {
            p.ev.render()
            return isKept(p.meshs()[i], conv(), q)
        },
    }
}


//genStage, 不經plot3d直接建立剖面管理物件, 可計切割次數或替換切割器; 正規化同plot3d
let genStage = (soups, opt = {}) => {
    installFakeDom()
    let scene = new THREE.Scene()
    let meshs = []
    let nCut = 0
    let nRender = 0
    let nClear = 0
    let changes = []
    let dones = [] //各次告知之done, 與changes同序
    let csr = { xc: 0, yc: 0, zc: 0, rx: 1, ry: 1, rz: 1 }
    let renderer = {
        localClippingEnabled: false,
        clearStencil: () => {
            nClear++
        },
    }
    let slices = createSlices({
        scene,
        getRenderer: () => renderer,
        getMeshs: () => meshs,
        getCsr: () => csr,
        getLabelStyle: () => ({ textColor: '#fff', textFontSize: '1rem', textFontFamily: 'serif' }),
        render: () => {
            nRender++
        },
        onChange: (vs, done) => {
            changes.push(vs)
            dones.push(done)
        },
        logError: (...a) => console.log(...a), //於此只看交出之內容, 其接線另於plot3d驗
        sliceStyle: normPlot3dOpt('sliceStyle', opt.sliceStyle),
        sliceTexts: normPlot3dOpt('sliceTexts', opt.sliceTexts),
        genCutter: (model, range, fr) => {
            let cutter = createCutter({
                ...model,
                getPositions: () => {
                    if (opt.onPositions) {
                        opt.onPositions()
                    }
                    return model.getPositions()
                },
            }, range, fr)
            cutter = opt.wrapCutter ? opt.wrapCutter(cutter) : cutter
            return {
                ...cutter,
                cut: (...a) => {
                    nCut++
                    if (opt.onCut) {
                        opt.onCut(model, nCut)
                    }
                    let s = cutter.cut(...a)
                    return opt.mapCut ? opt.mapCut(s, ...a) : s
                },
            }
        },
    })
    let cur = null
    let setSoups = (ss) => {
        cur = ss
        meshs = ss.map((s) => new THREE.Mesh(soupToGeometry(Float32Array.from(s)), new THREE.MeshBasicMaterial({ color: '#f00' })))
        meshs.forEach(slices.addMesh)
        let b = getBox(concat(...ss))
        let r = 1 / Math.max(...b.max.map((v, k) => v - b.min[k])) / 1.7
        csr = { xc: b.min[0], yc: b.min[1], zc: b.max[2], rx: r, ry: r, rz: r }
        calcTransform(csr, meshs)
        slices.refit()
    }
    setSoups(soups)
    return {
        slices,
        scene,
        renderer,
        changes,
        dones,
        setSoups,
        meshs: () => meshs,
        nClear: () => nClear,
        nRender: () => nRender,
        cuts: () => { //繪製一次, 回傳其間之切割次數
            nCut = 0
            slices.prepare()
            return nCut
        },
        read: (i = 0) => {
            slices.prepare()
            return readSlices(scene, genConv(meshs[i], getBox(cur[i])))
        },
        setCsr: (v) => { //如resetView: 由原始頂點以新值正規化
            csr = v
            calcTransform(csr, meshs)
            slices.touch()
        },
    }
}


describe('剖面之執行期', function() {

    describe('模型清單改變之各入口', function() {

        it('[態-5][介-9][算-20] 起始載入: opt.slices套用, 未定之位置取模型中點, 填滿、交線、外框、標註皆有, 不發change-slices', async function() {
            let p = await open([cubeA], { slices: [{ type: 'x' }, { type: 'y', pos: 10, name: 'cut' }] })
            let [[x], [y]] = p.slices()
            near(x.area, 800, 0.05)
            near(x.at[0], 50, 1e-3)
            nears(x.normal, [1, 0, 0], 1e-9)
            near(x.lineLength, 120, 0.01)
            assert.deepEqual([x.isLine, x.isFrame, x.text], [true, true, 'X1'])
            near(y.area, 2000, 0.1)
            near(y.at[1], 10, 1e-3)
            assert.equal(y.text, 'cut')
            assert.deepEqual(Object.keys(x.areas), ['ff0000'])
            assert.deepEqual(p.evs, [])
            assert.deepEqual(p.ev.getSliceBounds(), { x: [0, 100], y: [0, 40], z: [0, 20] })
            p.ev.dispose()
        })

        it('[態-5][態-6] addMesh、addMeshs: 剖面範圍擴大, 未定之位置隨之改變, 數值給過者不變, 新模型亦有切面', async function() {
            for (let add of ['addMesh', 'addMeshs']) {
                let p = await open([cubeA], { slices: [{ type: 'x' }, { type: 'x', pos: 50 }, { type: 'y' }] })
                let v = item(cubeB, blue)
                await p.ev[add](add === 'addMesh' ? v : [v])
                let [[x], [x50], [y]] = p.slices()
                near(x.at[0], 150, 1e-3, add)
                assert.deepEqual(Object.keys(x.areas), ['0000ff'], add)
                near(x50.at[0], 50, 1e-3, add)
                assert.deepEqual(Object.keys(x50.areas), ['ff0000'], add)
                near(y.areas.ff0000, 2000, 0.2, add)
                near(y.areas['0000ff'], 4000, 0.2, add)
                assert.deepEqual(p.ev.getSlices().map((s) => s.pos), [150, 50, 20], add)
                assert.deepEqual(p.evs, [], add)
                p.ev.dispose()
            }
        })

        it('[態-5] setMeshs: 範圍0～100換成1000～1100, 未定者由50變為1050, 給50者不變而落在範圍外', async function() {
            let p = await open([cubeA], { slices: [{ type: 'x' }, { type: 'x', pos: 50 }] })
            let far = box(1000, 1100, 0, 40, 0, 20)
            await p.ev.setMeshs([item(far)])
            p.setRef(far)
            let [[a], [b]] = p.slices()
            assert.deepEqual(p.ev.getSlices().map((s) => s.pos), [1050, 50])
            near(a.at[0], 1050, 1e-3)
            near(a.area, 800, 0.1)
            assert.deepEqual([b.area, b.isLine, b.text], [0, false, null])
            assert.deepEqual(p.evs, [])
            p.ev.dispose()
        })

        it('[態-5] cleanMeshs與空清單: 清單照存, 未定之位置為null, 無切面; 其後加入模型即依該模型決定', async function() {
            for (let clean of [(ev) => ev.cleanMeshs(), (ev) => ev.setMeshs([])]) {
                let p = await open([cubeA], { slices: [{ type: 'x' }, { type: 'line' }, { type: 'line', num: 2 }] })
                await clean(p.ev)
                p.ev.render()
                assert.equal(p.ev.getSliceBounds(), null)
                assert.deepEqual(p.ev.getSlices().map((s) => [s.pos, s.a, s.b, s.z, s.from, s.to]), [
                    [null, undefined, undefined, undefined, undefined, undefined],
                    [undefined, null, null, null, undefined, undefined],
                    [undefined, undefined, undefined, null, null, null],
                ])
                assert.equal(readSlices(p.renderer.scene, { r: 1, toModel: (v) => v }).length, 0) //場景內沒有任何一片
                await p.ev.addMesh(item(cubeB))
                p.setRef(cubeB)
                let [[x], [line]] = p.slices()
                near(x.at[0], 200, 1e-3)
                near(x.area, 800, 0.1)
                near(line.area, 4000, 0.3)
                p.ev.dispose()
            }
        })

        it('[算-17][算-20] 隱藏模型: 其切面與交線隱藏而剖面位置與範圍不變, 再顯示時恢復而不重算', async function() {
            let p = await open([cubeA, cubeB], { slices: [{ type: 'y' }] }, [red, blue])
            let [[y]] = p.slices()
            near(y.lineLength, 240 + 440, 0.05)
            p.ev.setMeshVisible(1, false)
            let [[h]] = p.slices()
            assert.ok(h.fill === y.fill)
            assert.deepEqual(Object.keys(h.areas), ['ff0000'])
            near(h.lineLength, 240, 0.05)
            assert.deepEqual(p.ev.getSliceBounds().x, [0, 300])
            p.ev.setMeshVisible(1, true)
            let [[s]] = p.slices()
            near(s.areas['0000ff'], 4000, 0.2)
            p.ev.setMeshVisible(0, false)
            p.ev.setMeshVisible(1, false)
            let [[none]] = p.slices()
            assert.deepEqual([none.area, none.isLine, none.isFrame], [0, false, true])
            p.ev.dispose()
        })

        it('[算-20] setMeshColor: 切面於同一次重繪換色; 不透明度只用剖面者, 不乘模型之透明度', async function() {
            let p = await open([cubeA], { slices: [{ type: 'x' }, { type: 'y', opacity: 0.4 }] }, ['rgba(255, 0, 0, 0.2)'])
            await tick()
            let n = p.renderer.nRender
            p.ev.setMeshColor(0, 'rgba(0, 0, 255, 0.1)')
            await tick()
            assert.equal(p.renderer.nRender, n + 1)
            let [[x], [y]] = readSlices(p.renderer.scene, p.conv())
            assert.deepEqual([Object.keys(x.areas), Object.keys(y.areas)], [['0000ff'], ['0000ff']])
            assert.deepEqual([x.fill.material.opacity, x.fill.material.transparent, x.fill.material.depthWrite], [1, false, true])
            assert.deepEqual([y.fill.material.opacity, y.fill.material.transparent, y.fill.material.depthWrite], [0.4, true, false])
            p.ev.dispose()
        })

        it('[態-6] resetView: 剖面於模型座標之位置與面積不變且不重算; 其後新增之剖面位置亦正確', async function() {
            let p = await open([cubeA, cubeB], { slices: [{ type: 'x', pos: 30, clip: 'positive' }] })
            let [[x]] = p.slices()
            let r0 = p.conv().r
            p.ev.setMeshVisible(1, false)
            p.ev.resetView()
            let [[a]] = p.slices()
            assert.ok(p.conv().r > r0 * 1.5) //確有重新正規化
            assert.ok(a.line.geometry === x.line.geometry)
            near(a.at[0], 30, 1e-3)
            near(a.area, 800, 0.1)
            assert.deepEqual([p.kept([29, 1, 1]), p.kept([31, 1, 1])], [true, false])

            p.ev.addSlice({ type: 'y', pos: 5 })
            p.ev.addSlice({ type: 'line', num: 1, azimuth: 0 })
            p.ev.setMeshVisible(1, true)
            let [, [y], [line]] = p.slices()
            near(y.at[1], 5, 1e-3)
            near(y.area, 6000, 1)
            near(line.at[0], 150, 1e-2)
            p.ev.dispose()
        })

        it('[態-8] 銷毀: 幾何、材質、標註DOM全部釋放, 其後呼叫任一剖面方法不拋錯不動作', async function() {
            let p = await open([cubeA], { slices: [{ type: 'x', num: 3, clip: 'none' }, { type: 'y', clip: 'positive' }] })
            let live = new Set()
            let pieces = p.slices().flat()
            assert.equal(pieces.length, 4)
            let host = new FakeElement('div') //標註繪製器之替身不掛入元素, 於此照真者掛入
            pieces.forEach((v) => host.appendChild(v.label.element))
            assert.equal(host.children.length, 4)
            for (let { fill, line, frame } of pieces) {
                for (let o of [fill, line, frame].flatMap((v) => [v.geometry, v.material])) {
                    live.add(o)
                    o.addEventListener('dispose', () => live.delete(o))
                }
            }
            assert.equal(live.size, 4 * 3 + 2 * 3)
            p.ev.dispose()
            assert.equal(live.size, 0)
            assert.equal(p.renderer.scene.children.length, 0)
            assert.equal(host.children.length, 0)

            assert.deepEqual([
                p.ev.getSlices(), p.ev.setSlices([{ type: 'x' }]), p.ev.addSlice({ type: 'x' }), p.ev.updateSlice('a', {}), p.ev.removeSlice('a'), p.ev.getSliceBounds(),
                p.ev.setOptSlices([{ type: 'x' }]), p.ev.setSliceStyle({ opacity: 0 }),
            ], [[], undefined, null, false, false, null, undefined, undefined])
            assert.deepEqual(p.ev.getSlices(), [])
            await tick()
            assert.deepEqual(p.evs, [])
        })

        it('[態-8] 移除剖面、換模型、減少片數: 不再使用之幾何、材質與標註即釋放', async function() {
            let st = genStage([cubeA])
            st.slices.setSlices([{ id: 'a', type: 'x', num: 3 }, { id: 'b', type: 'y' }])
            let live = new Set()
            let host = new FakeElement('div') //標註元素所在, 如標註繪製器於繪製時掛入
            let watch = () => {
                for (let { fill, line, frame, label } of st.read().flat()) {
                    if (label.element.parentNode === null) {
                        host.appendChild(label.element)
                    }
                    for (let o of [fill, line, frame].flatMap((v) => [v.geometry, v.material])) {
                        if (!live.has(o)) {
                            live.add(o)
                            o.addEventListener('dispose', () => live.delete(o))
                        }
                    }
                }
            }
            let count = () => {
                let n = 0
                st.scene.traverse((o) => {
                    n += o.isCSS2DObject ? 1 : 0
                })
                return [live.size, n, host.children.length]
            }
            watch()
            assert.deepEqual(count(), [4 * 3 + 6, 4, 4])
            st.slices.updateSlice('a', { num: 1 })
            watch()
            assert.deepEqual(count(), [2 * 3 + 6, 2, 2])
            st.setSoups([cubeA])
            watch()
            assert.deepEqual(count(), [2 * 3 + 6, 2, 2])
            st.slices.removeSlice('a')
            st.slices.prepare()
            assert.deepEqual(count(), [3 + 3, 1, 1])
            st.slices.setSlices([])
            st.slices.prepare()
            assert.deepEqual(count(), [0, 0, 0])
        })

        it('[敗-4] WebGL內容復原: 重畫一次, 切面與切除不變', async function() {
            let p = await open([cubeA], { slices: [{ type: 'x', clip: 'negative' }] })
            let [[a]] = p.slices()
            let n = p.renderer.nRender
            p.renderer.domElement.dispatch('webglcontextlost')
            p.renderer.domElement.dispatch('webglcontextrestored')
            await tick()
            assert.equal(p.renderer.nRender, n + 1)
            let [[b]] = readSlices(p.renderer.scene, p.conv())
            assert.deepEqual([b.fill === a.fill, b.fill.geometry === a.fill.geometry, b.area], [true, true, a.area]) //場景物件不直接放入斷言, 否則失敗時產生差異訊息會耗盡記憶體
            assert.deepEqual([p.kept([49, 1, 1]), p.kept([51, 1, 1])], [false, true])
            p.ev.dispose()
        })

        it('[態-4] setMeshs之onMeshs於換上新模型後、繪製前呼叫, 其中套用之剖面與新模型同一次畫出', async function() {
            let p = await open([cubeA], { slices: [{ id: 'a', type: 'x', pos: 50 }] })
            await tick()
            let drawn = []
            globalThis.__plot3dFakes.onRender = () => {
                drawn.push([p.meshs().map((m) => m.name), p.ev.getSlices().map((s) => s.pos)])
            }
            try {
                await p.ev.setMeshs([{ ...item(cubeB), name: 'n' }], { onMeshs: () => p.ev.setOptSlices([{ id: 'a', type: 'x', pos: 150 }]) })
                await tick()
            }
            finally {
                globalThis.__plot3dFakes.onRender = null
            }
            assert.deepEqual(drawn, [[['n'], [150]]])
            p.ev.dispose()
        })

    })

    describe('清單與事件', function() {

        it('[4.4][介-8] getSlices回傳現行有效值之副本: 含id、實際位置、隨sliceStyle之樣式; 改動它不影響內部', async function() {
            let p = await open([cubeA], { slices: [{ type: 'x', id: 'a', lineWidth: 2 }, { type: 'line', id: 'b' }], sliceStyle: { opacity: 0.5 } })
            let style = { opacity: 0.5, frameWidth: 1, frameColor: 'rgba(255,255,255,0.45)', lineWidth: 1, lineColor: 'rgba(26,26,26,1)' }
            let want = [
                { id: 'a', type: 'x', name: 'X1', visible: true, ...style, lineWidth: 2, clip: 'none', pos: 50 },
                { id: 'b', type: 'line', name: 'Oblique 1', visible: true, ...style, clip: 'none', a: [25, 20], b: [75, 20], z: 10, dip: 90 },
            ]
            let r = p.ev.getSlices()
            assert.deepEqual(r, want)
            r[1].a[0] = 999
            r[0].pos = 1
            r.length = 0
            assert.deepEqual(p.ev.getSlices(), want)
            let b = p.ev.getSliceBounds()
            b.x[0] = -1
            assert.deepEqual(p.ev.getSliceBounds().x, [0, 100])
            p.ev.dispose()
        })

        it('[4.5] 四個方法使內容改變時各發一次change-slices(清單, { done: true }); 內容未變或無效者不發', async function() {
            let p = await open([cubeA])
            let take = () => p.evs.splice(0).map(([name, slices, msg]) => {
                assert.deepEqual([name, msg], ['change-slices', { done: true }])
                assert.deepEqual(slices, p.ev.getSlices())
                return slices.map((s) => s.name)
            })
            assert.equal(p.ev.addSlice({ type: 'x', id: 'a' }), 'a')
            assert.deepEqual(take(), [['X1']])
            assert.equal(p.ev.updateSlice('a', { pos: 20 }), true)
            assert.deepEqual(take(), [['X1']])
            assert.equal(p.ev.setSlices([...p.ev.getSlices(), { type: 'y' }]), undefined)
            assert.deepEqual(take(), [['X1', 'Y1']])
            assert.equal(p.ev.removeSlice('a'), true)
            assert.deepEqual(take(), [['Y1']])

            let id = p.ev.getSlices()[0].id
            assert.equal(p.ev.addSlice({ type: 'z' }), null) //整筆無效
            assert.equal(p.ev.addSlice(null), null)
            assert.equal(p.ev.updateSlice('none', { visible: false }), false)
            assert.equal(p.ev.updateSlice(id, { opacity: 5, clip: 'x', type: 'x', id: 'q' }), true) //無效之鍵保留原值
            assert.equal(p.ev.updateSlice(id, { visible: true, pos: undefined }), true)
            assert.equal(p.ev.removeSlice('a'), false)
            p.ev.setSlices(p.ev.getSlices())
            p.ev.setOptSlices([{ type: 'x' }]) //opt.slices之路徑
            p.ev.setSliceStyle({ opacity: 0.2 })
            assert.deepEqual(p.evs, [])
            assert.deepEqual(p.ev.getSlices().map((s) => [s.type, s.opacity]), [['x', 0.2]])
            p.ev.setSlices('x') //非陣列視為空清單
            assert.deepEqual(take(), [[]])
            p.ev.dispose()
        })

        it('[介-9] init之前改動剖面者照常生效而不發事件', async function() {
            let evs = []
            let p = await createPlot({}, {
                items: [item(cubeA)],
                on: {
                    'change-slices': () => evs.push('change-slices'),
                    'init': () => evs.push('init'),
                },
            })
            assert.deepEqual(evs, ['init'])
            p.ev.dispose()

            let { loadPlot3d, genPanel } = await import('./tools/plot3dHarness.mjs')
            let plot3d = await loadPlot3d()
            let ev = await plot3d([item(cubeA)], { domPanel: genPanel(), slices: [{ type: 'x' }] })
            evs = []
            ev.on('change-slices', () => evs.push('change-slices'))
            ev.on('init', () => evs.push('init'))
            assert.equal(ev.getReady(), false)
            assert.equal(ev.updateSlice(ev.addSlice({ type: 'line' }), { a: [0, 0], b: [100, 40] }), true)
            assert.deepEqual(ev.getSlices().map((s) => [s.pos, s.a]), [[null, undefined], [undefined, [0, 0]]])
            await until(() => ev.getReady(), 'ready')
            assert.deepEqual(evs, ['init'])
            assert.deepEqual(ev.getSlices().map((s) => [s.pos, s.a]), [[50, undefined], [undefined, [0, 0]]])
            ev.dispose()
        })

        it('[介-9][介-12] 就緒而init尚未發出時(mesh-change之監聽者內)改動剖面者不發事件, 其提示留至init之後; init之監聽者內改動者照發', async function() {
            let { loadPlot3d, genPanel } = await import('./tools/plot3dHarness.mjs')
            let plot3d = await loadPlot3d()
            let ts = toTris(cubeA)
            ts.splice(ts.findIndex((t) => Math.min(t[0], t[3], t[6]) < 20 && Math.max(t[0], t[3], t[6]) > 30), 1)
            let ev = await plot3d([item(ts.flat())], { domPanel: genPanel() })
            let evs = []
            ev.once('mesh-change', () => {
                evs.push('mesh-change')
                ev.addSlice({ id: 'a', type: 'x', pos: 25 })
                ev.render()
            })
            ev.on('change-slices', (vs) => evs.push(`change-slices ${vs.map((s) => s.id)}`))
            ev.on('warn', ({ sliceId }) => evs.push(`warn ${sliceId}`))
            ev.on('init', () => {
                evs.push('init')
                ev.addSlice({ id: 'b', type: 'y' })
            })
            await until(() => evs.includes('warn a'), 'warn')
            assert.deepEqual(evs, ['mesh-change', 'init', 'change-slices a,b', 'warn a'])
            ev.dispose()
        })

        it('[4.4] 容器或引數本身讀取拋錯(已撤銷之Proxy、length拋錯)者: 清單視為空, 其餘視為未給, 皆不拋錯', async function() {
            let gone = (v) => {
                let { proxy, revoke } = Proxy.revocable(v, {})
                revoke()
                return proxy
            }
            let noLength = () => new Proxy([{ type: 'x' }], {
                get: (v, key) => {
                    if (key === 'length') {
                        throw new Error('length')
                    }
                    return v[key]
                },
            })
            for (let slices of [gone([]), noLength()]) {
                let p = await open([cubeA], { slices })
                assert.deepEqual(p.ev.getSlices(), [])
                for (let name of ['setSlices', 'setOptSlices']) {
                    p.ev.setSlices([{ type: 'x', id: 'a' }])
                    p.ev[name](slices)
                    assert.deepEqual(p.ev.getSlices(), [], name)
                }
                p.ev.dispose()
            }
            let p = await open([cubeA], { slices: [{ type: 'x', id: 'a', lineWidth: 3 }], sliceStyle: { opacity: 0.5 } })
            assert.equal(p.ev.addSlice(gone({})), null)
            assert.equal(p.ev.updateSlice('a', gone({})), true)
            assert.deepEqual(p.ev.getSlices().map((s) => [s.lineWidth, s.opacity]), [[3, 0.5]])
            p.ev.setSliceStyle(gone({}))
            assert.deepEqual(p.ev.getSlices().map((s) => [s.lineWidth, s.opacity]), [[3, 1]])
            p.ev.dispose()
        })

        it('[態-3] 整份替換: 無效元素略過而其餘照常, 全部無效者即為空清單, 不保留原有者', async function() {
            let p = await open([cubeA], { slices: [{ id: 's', type: 'x', clip: 'positive' }] })
            p.ev.setSlices([{ id: 's', type: 'x', num: 101 }, { id: 't', type: 'y' }])
            assert.deepEqual(p.ev.getSlices().map((s) => s.id), ['t'])
            p.ev.setSlices([{ id: 's', type: 'x', num: 101 }, null])
            assert.deepEqual([p.ev.getSlices().length, p.slices().length], [0, 0])
            p.ev.dispose()
        })

        it('[態-3] 任一元素無效時略過該元素, 其餘照常; 含讀取即拋錯者', async function() {
            let p = await open([cubeA], { slices: [{ type: 'x', id: 'a' }] })
            let bad = {}
            Object.defineProperty(bad, 'type', {
                enumerable: true,
                get: () => {
                    throw new Error('x')
                },
            })
            p.ev.setSlices([null, bad, { type: 'x', num: 0 }, { type: 'x', id: 'a', opacity: 'q' }, 5, { type: 'y' }])
            assert.deepEqual(p.ev.getSlices().map((s) => [s.type, s.id === 'a', s.opacity]), [['x', true, 1], ['y', false, 1]])
            p.ev.dispose()
        })

        it('[4.3][介-6] 重複之id由後者重新產生; constructor、__proto__等id照常使用', async function() {
            let p = await open([cubeA], { slices: [{ type: 'x', id: '__proto__' }, { type: 'x', id: '__proto__' }] })
            let [a, b] = p.ev.getSlices()
            assert.equal(a.id, '__proto__')
            assert.notEqual(b.id, '__proto__')
            assert.ok(b.id.length > 0)
            assert.equal(p.ev.updateSlice('constructor', {}), false)
            assert.equal(p.ev.addSlice({ type: 'y', id: 'constructor' }), 'constructor')
            let id = p.ev.addSlice({ type: 'y', id: 'constructor' })
            assert.notEqual(id, 'constructor')
            assert.equal(p.ev.getSlices().length, 4)
            assert.equal(p.slices().length, 4)
            assert.equal(p.ev.removeSlice('__proto__'), true)
            assert.equal(p.slices().length, 3)
            p.ev.dispose()
        })

        it('[4.3] 斜剖面之兩點於現行模型下過近者: 起始取預設兩點; updateSlice保留原值, 尚無模型時只檢測兩點不同', async function() {
            let p = await open([cubeA], { slices: [{ type: 'line', id: 'a', a: [10, 10], b: [10.00001, 10] }, { type: 'line', id: 'b', a: [0, 0], b: [100, 40] }] })
            assert.deepEqual(p.ev.getSlices().map((s) => [s.a, s.b]), [[[25, 20], [75, 20]], [[0, 0], [100, 40]]])
            p.ev.updateSlice('b', { a: [100, 40.00001] })
            assert.deepEqual(p.ev.getSlices()[1].a, [0, 0])
            p.ev.updateSlice('b', { b: null }) //只有一點未定者, 以預設點補上後判定
            assert.deepEqual([p.ev.getSlices()[1].a, p.ev.getSlices()[1].b], [[0, 0], [75, 20]])
            p.ev.updateSlice('b', { a: [75, 20] })
            assert.deepEqual(p.ev.getSlices()[1].a, [0, 0])
            p.ev.cleanMeshs()
            p.ev.updateSlice('b', { a: [5, 5], b: [5.0000001, 5] })
            assert.deepEqual([p.ev.getSlices()[1].a, p.ev.getSlices()[1].b], [[5, 5], [5.0000001, 5]])
            p.ev.dispose()
        })

        it('[介-14] updateSlice後兩點皆為未定者一律接受: 高而細之模型其預設兩點過近, 重設仍生效', async function() {
            let p = await open([box(0, 1, 0, 1, 0, 2e6)], { slices: [{ type: 'line', id: 'a', a: [0.5, -1], b: [0.5, 2] }] })
            let points = () => p.ev.getSlices().map((s) => [s.a, s.b])
            assert.deepEqual(points(), [[[0.5, -1], [0.5, 2]]])
            assert.equal(p.ev.updateSlice('a', { a: null, b: null }), true)
            assert.deepEqual(points(), [[[0.25, 0.5], [0.75, 0.5]]])
            p.ev.updateSlice('a', { a: [0.5, 0.5], b: [0.5, 0.6] }) //給了而過近者仍保留原值
            assert.deepEqual(points(), [[[0.25, 0.5], [0.75, 0.5]]])
            p.ev.dispose()
        })

        it('[介-4] sliceStyle每次以固定預設為底; 剖面只記住明確給過之樣式', async function() {
            let p = await open([cubeA], { slices: [{ type: 'x' }, { type: 'x', lineWidth: 2 }], sliceStyle: { lineWidth: 5 } })
            let widths = () => [p.slices().map(([v]) => v.line.material.linewidth), p.ev.getSlices().map((s) => s.lineWidth)]
            assert.deepEqual(widths(), [[5, 2], [5, 2]])
            p.ev.setSliceStyle({ opacity: 0.5 })
            assert.deepEqual(widths(), [[1, 2], [1, 2]])
            assert.deepEqual(p.slices().map(([v]) => v.fill.material.opacity), [0.5, 0.5])
            p.ev.updateSlice(p.ev.getSlices()[1].id, { lineWidth: null })
            p.ev.setSliceStyle({ lineWidth: 7 })
            assert.deepEqual(widths(), [[7, 7], [7, 7]])
            p.ev.setSliceStyle(null)
            assert.deepEqual(widths(), [[1, 1], [1, 1]])
            p.ev.dispose()
        })

        it('[4.3] 名稱之流水號: 改動、移除其他剖面後, 自動名稱不變; 同種類取未使用之最小數', async function() {
            let p = await open([cubeA], { slices: [{ type: 'x', id: 'a' }, { type: 'x', id: 'b' }, { type: 'x', id: 'c' }] })
            let names = () => p.ev.getSlices().map((s) => s.name)
            p.ev.removeSlice('a')
            assert.deepEqual(names(), ['X2', 'X3'])
            p.ev.setOptSlices([{ type: 'x', id: 'c' }, { type: 'x', id: 'd' }, { type: 'y', id: 'b' }]) //同id者沿用, 種類改變者不沿用
            assert.deepEqual(names(), ['X3', 'X1', 'Y1'])
            p.ev.updateSlice('c', { name: 'mine' })
            p.ev.addSlice({ type: 'x', num: 2 })
            assert.deepEqual(names(), ['mine', 'X1', 'Y1', 'X multi 1'])
            assert.deepEqual(p.slices().map(([v]) => v.text).sort(), ['X multi 1', 'X1', 'Y1', 'mine']) //場景內之次序為加入次序, 與清單次序無關
            p.ev.dispose()
        })

        it('[R12] 同一段同步程式內多次改動只畫一次, 且只計算最後一次之平面', async function() {
            let p = await open([cubeA], { slices: [{ type: 'x', id: 'a' }] })
            await tick()
            let n = p.renderer.nRender
            for (let i = 1; i <= 10; i++) {
                p.ev.updateSlice('a', { pos: i })
            }
            p.ev.addSlice({ type: 'y' })
            assert.equal(p.renderer.nRender, n)
            await tick()
            assert.equal(p.renderer.nRender, n + 1)
            p.ev.dispose()

            let st = genStage([cubeA])
            st.slices.setSlices([{ type: 'x', id: 'a' }])
            for (let i = 1; i <= 10; i++) {
                st.slices.updateSlice('a', { pos: i })
            }
            assert.equal(st.cuts(), 1)
        })

    })

    describe('重算範圍(態-6)', function() {

        let all = [{ id: 'x', type: 'x' }, { id: 'y', type: 'y', pos: 10 }, { id: 'm', type: 'line', num: 3 }]

        it('各模型於每片各算一次; 沒有變更之重繪不算', function() {
            let st = genStage([cubeA, cubeB])
            st.slices.setSlices(all)
            assert.equal(st.cuts(), 5 * 2)
            assert.equal(st.cuts(), 0)
        })

        it('只改visible、顏色、線寬、不透明度、clip、name, 或模型之顯隱、顏色, 或sliceStyle、resetView時不重算', function() {
            let st = genStage([cubeA, cubeB])
            st.slices.setSlices(all)
            st.cuts()
            for (let patch of [{ visible: false }, { visible: true }, { lineColor: '#fff', frameColor: '#fff' }, { lineWidth: 3, frameWidth: 0 }, { opacity: 0.5 }, { clip: 'positive' }, { name: 'q' }]) {
                assert.equal(st.slices.updateSlice('x', patch), true)
                assert.equal(st.cuts(), 0, JSON.stringify(patch))
            }
            st.meshs()[0].visible = false
            st.meshs()[1].material.color.set('#0f0')
            st.slices.touch()
            assert.equal(st.cuts(), 0)
            st.slices.setSliceStyle(normPlot3dOpt('sliceStyle', { lineWidth: 9 }))
            assert.equal(st.cuts(), 0)
            st.setCsr({ xc: 1, yc: 2, zc: 3, rx: 0.5, ry: 0.5, rz: 0.5 })
            assert.equal(st.cuts(), 0)
        })

        it('[畫-18] 面板搬移剖面只改清單之順序, 不重算', function() {
            let st = genStage([cubeA])
            st.slices.setSlices([{ id: 'x1', type: 'x', pos: 10 }, { id: 'y1', type: 'y' }, { id: 'x2', type: 'x', pos: 20 }, { id: 'x3', type: 'x', num: 3 }])
            assert.equal(st.cuts(), 6)
            st.slices.panel.moveSlice('x3', 0)
            assert.deepEqual(st.slices.getSlices().map((s) => s.id), ['x3', 'y1', 'x1', 'x2'])
            assert.equal(st.cuts(), 0)
        })

        it('[畫-14] 40片時以面板拖曳一片: 每一步只算該片, 其他片之場景物件沿用同一個', function() {
            let st = genStage([cubeA, cubeB])
            st.slices.setSlices(Array.from({ length: 40 }, (_, i) => ({ id: `s${i}`, type: 'x', pos: 5 + i * 7 })))
            assert.equal(st.cuts(), 40 * 2)
            let objs = () => {
                let r = new Set()
                st.scene.traverse((o) => {
                    if (o.isMesh || o.isLineSegments) {
                        r.add(o)
                    }
                })
                return r
            }
            let before = objs()
            let drag = st.slices.panel.drag('s20')
            for (let i = 1; i <= 10; i++) {
                drag.update({ pos: 145 + i })
                assert.equal(st.cuts(), 2, `step ${i}`)
            }
            drag.end()
            assert.equal(st.cuts(), 0)
            let after = objs()
            let nNew = [...after].filter((o) => !before.has(o)).length
            assert.ok(before.size >= 40 && nNew > 0 && nNew <= before.size / 40 + 1, `${before.size} ${nNew}`)
        })

        it('setSlices依id比對, 只重算幾何鍵有變者; 等分增減只算平面不同之片; 換模型後全部重算', function() {
            let st = genStage([cubeA])
            st.slices.setSlices(all)
            assert.equal(st.cuts(), 5)
            st.slices.setSlices([{ id: 'y', type: 'y', pos: 10, name: 'n' }, { id: 'x', type: 'x', pos: 20 }, { ...all[2] }])
            assert.equal(st.cuts(), 1)
            st.slices.updateSlice('m', { num: 7 }) //8等分含4等分之3片
            assert.equal(st.cuts(), 4)
            st.setSoups([cubeA])
            assert.equal(st.cuts(), 9)
        })

        it('[態-9] 不顯示之剖面不算, 第一次顯示才算', function() {
            let st = genStage([cubeA])
            st.slices.setSlices([{ id: 'x', type: 'x', visible: false }])
            assert.equal(st.cuts(), 0)
            assert.deepEqual(st.read(), [])
            st.slices.updateSlice('x', { visible: true })
            assert.equal(st.cuts(), 1)
        })

        it('起訖相同之等分: 各片同位置, 全部畫出, 其後不重算', function() {
            let st = genStage([cubeA])
            st.slices.setSlices([{ id: 'x', type: 'x', num: 3, from: 40, to: 40 }])
            assert.equal(st.cuts(), 3)
            st.slices.touch()
            assert.equal(st.cuts(), 0)
            assert.deepEqual(st.read()[0].map((v) => Math.round(v.at[0] * 1000)), [40000, 40000, 40000])
        })

        it('某模型切割時拋錯者該模型無切面, 其餘模型照常, 重繪時不再重試', function() {
            let logs = []
            let logOld = console.log
            console.log = (...a) => logs.push(a)
            try {
                let err = new Error('cut')
                let st = genStage([cubeA, cubeB], {
                    onCut: (model, n) => {
                        if (n === 1) {
                            throw err
                        }
                    },
                })
                st.slices.setSlices([{ type: 'y' }])
                assert.equal(st.cuts(), 2)
                assert.deepEqual(logs, [['w-threejs-vue: failed to cut a model', err]])
                near(st.read()[0][0].area, 4000, 0.2)
                st.slices.touch()
                assert.equal(st.cuts(), 0)
            }
            finally {
                console.log = logOld
            }
        })

        it('[算-1] 算得之位置不是有限數之片視為在模型範圍外: 無切面、外框、標註, 亦不切除; 不拋錯, 其餘剖面照常', function() {
            let logs = []
            let logOld = console.log
            console.log = (...a) => logs.push(a)
            try {
                let big = 1.7e308
                for (let bad of [{ type: 'x', num: 2, from: -big, to: big }, { type: 'line', a: [-big, 0], b: [big, big], clip: 'positive' }]) {
                    let st = genStage([cubeA])
                    st.slices.setSlices([{ id: 'bad', ...bad }, { type: 'y' }])
                    let vs = st.read()
                    assert.equal(vs.length, 1, JSON.stringify(bad))
                    near(vs[0][0].area, 2000, 0.2)
                    assert.equal(st.meshs()[0].material.clippingPlanes, null)
                    assert.equal(st.slices.panel.explode('bad'), false) //位置不是有限數者無從拆解, 原剖面不變
                    assert.equal(st.slices.getSlices().length, 2)
                    st.slices.updateSlice('bad', bad.num ? { from: 0, to: 90 } : { a: [50, 0], b: [50, 40] })
                    assert.equal(st.read().length, 2)
                }
                assert.deepEqual(logs, [])
            }
            finally {
                console.log = logOld
            }
        })

        it('單一剖面更新拋錯者印出錯誤而略過: 其舊片移除並釋放且不切除, 其餘剖面照常; 其後再改動即恢復, 不留下多餘之場景物件', function() {
            let logs = []
            let logOld = console.log
            console.log = (...a) => logs.push(a)
            try {
                let err = new Error('draw')
                let isBad = false
                let toBad = (s) => Object.defineProperty({ ...s }, 'tris', {
                    get: () => {
                        throw err
                    },
                })
                let st = genStage([cubeA], { mapCut: (s) => isBad ? toBad(s) : s })
                let count = () => {
                    let n = 0
                    st.scene.traverse(() => n++)
                    return n
                }
                st.slices.setSlices([{ id: 'a', type: 'x', pos: 30, clip: 'positive' }, { id: 'b', type: 'y', pos: 10 }])
                assert.equal(st.read().length, 2)
                let n = count()
                let geosOf = () => {
                    let gs = new Set()
                    st.scene.traverse((o) => o.geometry && gs.add(o.geometry))
                    return gs
                }
                let olds = [...geosOf()]
                let released = new Set()
                olds.forEach((g) => g.addEventListener('dispose', () => released.add(g)))
                isBad = true
                st.slices.updateSlice('a', { pos: 40 })
                st.slices.updateSlice('b', { name: 'q' })
                let vs = st.read()
                assert.deepEqual(vs.map(([v]) => [Math.round(v.at[1]), v.text]), [[10, 'q']])
                assert.deepEqual(logs, [['w-threejs-vue: failed to update a slice', err]])
                assert.equal(st.meshs()[0].material.clippingPlanes, null)
                let removed = olds.filter((g) => !geosOf().has(g))
                assert.ok(removed.length >= 3, String(removed.length)) //至少含舊片之切面、交線、外框
                assert.equal(removed.filter((g) => !released.has(g)).length, 0)
                assert.equal(st.cuts(), 0) //沒有變更之重繪不重試
                isBad = false
                st.slices.updateSlice('a', { pos: 50 })
                assert.deepEqual(st.read().map(([v]) => v.at.slice(0, 2).map(Math.round)).sort(), [[50, 10], [50, 20]].sort())
                assert.equal(st.meshs()[0].material.clippingPlanes.length, 1)
                assert.equal(count(), n)
            }
            finally {
                console.log = logOld
            }
        })

        it('只改外觀時不再掃描頂點: 各剖面之法向皆保留; 改變傾角時不再使用之法向不累積', function() {
            let nExtent = 0
            let keeps = []
            let st = genStage([cubeA], {
                wrapCutter: (cutter) => ({
                    ...cutter,
                    keep: (ns) => {
                        keeps.push(ns.length)
                        return cutter.keep(ns)
                    },
                }),
                onPositions: () => {
                    nExtent++
                },
            })
            st.slices.setSlices([30, 45, 60, 75].map((dip, i) => ({ id: `${i}`, type: 'line', num: 2, dip })))
            st.cuts()
            assert.equal(nExtent, 5) //四個法向與一次分塊
            for (let patch of [{ lineWidth: 3 }, { lineColor: '#fff' }, { opacity: 0.5 }, { visible: false }, { visible: true }]) {
                st.slices.updateSlice('1', patch)
                assert.equal(st.cuts(), 0)
                assert.equal(nExtent, 5, JSON.stringify(patch))
            }
            for (let dip = 10; dip < 20; dip++) {
                st.slices.updateSlice('0', { dip })
                st.cuts()
            }
            assert.equal(nExtent, 15)
            assert.ok(keeps.length > 0 && keeps.every((n) => n <= 4), keeps.join())
        })

    })

    describe('切除(算-13、介-5、態-9)', function() {

        it('positive切除法向所指側, negative切除相反側; x、y、斜剖面一致; none不切除', async function() {
            let p = await open([cubeA], { slices: [{ id: 'a', type: 'x' }] })
            let probe = () => [[10, 5, 5], [90, 5, 5], [10, 35, 5], [90, 35, 5]].map((q) => p.kept(q))
            assert.deepEqual(probe(), [true, true, true, true])
            assert.equal(p.meshs()[0].material.clippingPlanes, null)
            for (let [slice, positive, negative] of [
                [{ type: 'x' }, [true, false, true, false], [false, true, false, true]],
                [{ type: 'y' }, [true, true, false, false], [false, false, true, true]],
                [{ type: 'line', a: [50, 0], b: [50, 40] }, [true, false, true, false], [false, true, false, true]], //向北看, 右側為東
                [{ type: 'line', a: [0, 20], b: [100, 20] }, [false, false, true, true], [true, true, false, false]], //向東看, 右側為南
            ]) {
                p.ev.setSlices([{ ...slice, clip: 'positive' }])
                assert.deepEqual(probe(), positive, JSON.stringify(slice))
                p.ev.setSlices([{ ...slice, clip: 'negative' }])
                assert.deepEqual(probe(), negative, JSON.stringify(slice))
            }
            assert.equal(p.renderer.localClippingEnabled, true)
            p.ev.dispose()
        })

        it('傾斜之剖面以高程z為軸切除: 走向正北、dip 45時, 右下方之法向側被切除', async function() {
            let p = await open([cubeA], { slices: [{ type: 'line', a: [50, 0], b: [50, 40], dip: 45, clip: 'positive' }] })
            //法向為(0.707, 0, 0.707), 平面過(50, *, 10)
            assert.deepEqual([[50, 5, 9], [50, 5, 11], [55, 5, 4], [55, 5, 6], [45, 5, 14], [45, 5, 16]].map((q) => p.kept(q)), [true, false, true, false, true, false])
            p.ev.dispose()
        })

        it('多個剖面同時切除時, 落在任一被切側者即不畫; 對全部模型皆套用, 含其後加入者', async function() {
            let p = await open([cubeA], { slices: [{ type: 'x', pos: 30, clip: 'positive' }, { type: 'y', pos: 20, clip: 'negative' }] })
            await p.ev.addMesh(item(cubeB))
            for (let i of [0, 1]) {
                assert.deepEqual([[10, 30, 5], [10, 10, 5], [50, 30, 5], [50, 10, 5]].map((q) => p.kept(q, i)), [true, false, false, false], String(i))
            }
            p.ev.dispose()
        })

        it('不被自己切除, 但被其他剖面切除; 位置與切除側皆相同之兩剖面仍畫出', async function() {
            let p = await open([cubeA], { slices: [{ type: 'x', pos: 30, clip: 'positive' }, { type: 'y', pos: 20, clip: 'negative' }, { type: 'x', pos: 30, clip: 'positive' }] })
            let ss = p.slices()
            let conv = p.conv()
            let isIn = (planes, q) => planes.every((plane) => plane.distanceToPoint(new THREE.Vector3(...conv.toWorld(q))) >= 0)
            for (let key of ['fill', 'line', 'frame']) {
                let [a, b, c] = ss.map(([v]) => v[key].material.clippingPlanes)
                assert.deepEqual([a.length, b.length, c.length], [2, 2, 2])
                assert.deepEqual([isIn(a, [30, 30, 5]), isIn(a, [30, 10, 5])], [true, false], key)
                assert.deepEqual([isIn(b, [10, 20, 5]), isIn(b, [50, 20, 5])], [true, false], key)
                assert.deepEqual([isIn(c, [30, 30, 5]), isIn(c, [30, 10, 5])], [true, false], key)
            }
            p.ev.dispose()
        })

        it('[態-9] visible為false時不畫亦不切除, 再設為true時恢復原切除; 移除後恢復不切除', async function() {
            let p = await open([cubeA], { slices: [{ id: 'a', type: 'x', clip: 'positive' }] })
            let state = () => [p.kept([90, 5, 5]), readSlices(p.renderer.scene, p.conv()).flat().some((v) => v.area > 0 || v.isLine || v.isFrame || v.text !== null)]
            assert.deepEqual(state(), [false, true])
            p.ev.updateSlice('a', { visible: false })
            assert.deepEqual(state(), [true, false])
            p.ev.updateSlice('a', { visible: true })
            assert.deepEqual(state(), [false, true])
            p.ev.removeSlice('a')
            assert.deepEqual(state(), [true, false])
            assert.equal(p.meshs()[0].material.clippingPlanes, null)
            p.ev.dispose()
        })

        it('localClippingEnabled隨有無切除平面設定, 沒有時為false', async function() {
            let p = await open([cubeA], { slices: [{ id: 'a', type: 'x' }] })
            let state = (fun) => {
                fun()
                p.ev.render()
                return p.renderer.localClippingEnabled
            }
            assert.equal(state(() => {}), false)
            assert.equal(state(() => p.ev.updateSlice('a', { clip: 'positive' })), true)
            assert.equal(state(() => p.ev.updateSlice('a', { visible: false })), false)
            assert.equal(state(() => p.ev.updateSlice('a', { visible: true })), true)
            assert.equal(state(() => p.ev.updateSlice('a', { clip: null })), false)
            assert.equal(state(() => p.ev.updateSlice('a', { clip: 'negative' })), true)
            assert.equal(state(() => p.ev.setSlices([])), false)
            p.ev.setSlices([{ type: 'x', clip: 'positive' }])
            assert.equal(state(() => p.ev.cleanMeshs()), false)
            p.ev.dispose()
        })

        it('[態-9] 另有顯示中之剖面時, 不顯示者亦不切除', async function() {
            let p = await open([cubeA], { slices: [{ type: 'y', clip: 'none' }, { id: 'a', type: 'x', clip: 'positive', visible: false }] })
            assert.equal(p.kept([90, 5, 5]), true)
            p.ev.updateSlice('a', { visible: true })
            assert.equal(p.kept([90, 5, 5]), false)
            p.ev.dispose()
        })

        it('[算-12] 貼在模型邊界之剖面: 填滿面積等於該面; 整個模型在被切側者不畫切面', async function() {
            let p = await open([cubeA], { slices: [{ id: 'a', type: 'x', pos: 0 }, { id: 'b', type: 'x', pos: 100 }] })
            let areas = () => p.slices().map(([v]) => Math.round(v.area))
            assert.deepEqual(areas(), [800, 800])
            p.ev.updateSlice('a', { clip: 'negative' }) //切除x小於0之側, 模型全部保留
            p.ev.updateSlice('b', { clip: 'positive' })
            assert.deepEqual([...areas(), p.kept([50, 5, 5])], [800, 800, true])
            p.ev.updateSlice('a', { clip: 'positive' })
            p.ev.updateSlice('b', { clip: 'none' })
            assert.deepEqual([...areas(), p.kept([50, 5, 5])], [0, 800, false])
            p.ev.updateSlice('a', { clip: 'none' })
            p.ev.updateSlice('b', { clip: 'negative' })
            assert.deepEqual([...areas(), p.kept([50, 5, 5])], [800, 0, false])
            p.ev.dispose()
        })

        it('等分固定不切除, 單一改為等分時切除回到none', async function() {
            let p = await open([cubeA], { slices: [{ id: 'a', type: 'x', num: 3, clip: 'positive' }, { id: 'b', type: 'y', clip: 'positive' }] })
            assert.deepEqual([p.kept([90, 5, 5]), p.kept([90, 35, 5])], [true, false])
            p.ev.updateSlice('b', { num: 2 })
            assert.equal(p.kept([90, 35, 5]), true)
            assert.equal('clip' in p.ev.getSlices()[1], false)
            p.ev.dispose()
        })

    })

    describe('點選(算-15)', function() {

        //由正上方往下看, 點選該點所在之像素(相機之視區中心有上移, 不在畫面中央)
        let look = (p, q) => {
            let camera = p.renderer.camera
            let [x, y, z] = p.conv().toWorld(q)
            camera.position.set(x, y, z + 5)
            camera.up.set(0, 1, 0)
            camera.lookAt(x, y, z)
            camera.updateMatrixWorld(true)
            let v = new THREE.Vector3(x, y, z).project(camera)
            let at = { clientX: (v.x + 1) * 400, clientY: (1 - v.y) * 300 }
            p.clicks.length = 0
            p.pointer('pointerdown', at)
            p.pointer('pointerup', at)
            return p.clicks.map((c) => [c.index, Math.round(c.point.z)])
        }

        it('略過被切除之部分, 取其後第一個可見者; 切面、外框、交線不參與亦不遮擋', async function() {
            let lower = box(0, 100, 0, 40, -30, -10)
            let p = await open([cubeA, lower], { slices: [{ id: 'a', type: 'y' }] })
            assert.deepEqual(look(p, [80, 10, 20]), [[0, 20]])

            //切除x大於50之側: 該處無可點者
            p.ev.setSlices([{ type: 'x', clip: 'positive' }])
            p.ev.render()
            assert.deepEqual(look(p, [80, 10, 20]), [])
            assert.deepEqual(look(p, [20, 10, 20]), [[0, 20]])

            //切除高程約0以上之部分(近乎水平之斜剖面): 命中其下之模型
            p.ev.setSlices([{ type: 'line', a: [50, 0], b: [50, 40], dip: 1, z: -5, clip: 'positive' }])
            p.ev.render()
            assert.deepEqual(look(p, [50, 10, 20]), [[1, -10]])

            //同一模型被切除一部分者, 命中其留下之下方表面
            p.ev.setSlices([{ type: 'line', a: [50, 0], b: [50, 40], dip: 1, z: 10, clip: 'positive' }])
            p.ev.render()
            assert.deepEqual(look(p, [50, 10, 20]), [[0, 0]])
            p.ev.dispose()
        })

        it('[R17] click-mesh之point為原始座標, 與該處之刻度標籤、剖面座標一致; 重設視角、隱藏部分模型、加入模型後亦同', async function() {
            let nears3 = (got, want, label) => nears(got, want, 2e-3, label)
            let opt = { useAxis: true, ...Object.fromEntries(['X', 'Y', 'Z'].flatMap((k, i) => [[`axis${k}TickNum`, 2], [`axis${k}TickLabelDig`, 6], [`axis${k}TickLabelColor`, `tick-${k}`]])) }
            let p = await open([cubeA, box(5000, 5100, -900, -800, 300, 400)], opt)

            //ticks, 以各軸首尾兩刻度之標籤, 內插出世界座標w所對應之座標
            let ticks = (w) => ['X', 'Y', 'Z'].map((k, i) => {
                let texts = new Set()
                p.renderer.scene.traverse((o) => {
                    if (o.isCSS2DObject && o.element.style.color === `tick-${k}`) {
                        texts.add(o.element.textContent)
                    }
                })
                let [lo, hi] = [...texts].map(Number)
                return lo + (w[i] + 0.5) * (hi - lo)
            })
            let check = (q, label) => {
                assert.deepEqual(look(p, q), [[0, 20]], label)
                let { x, y, z } = p.clicks[0].point
                nears3([x, y, z], q, label)
                nears3([x, y, z], ticks(p.conv().toWorld(q)), label)
                p.ev.setSlices([{ type: 'x', pos: x }, { type: 'y', pos: y }])
                let [[sx], [sy]] = p.slices()
                near(sx.at[0], x, 2e-3, label)
                near(sy.at[1], y, 2e-3, label)
                p.ev.setSlices([])
                p.ev.render()
            }
            check([80, 10, 20], '起始')
            p.ev.resetView()
            check([20, 30, 20], '重設視角')
            p.ev.setMeshVisible(1, false)
            p.ev.resetView()
            check([80, 10, 20], '隱藏遠處者並重設視角')
            await p.ev.addMesh(item(box(-3000, -2900, 0, 40, 0, 20), blue))
            check([70, 15, 20], '加入模型')
            p.ev.dispose()
        })

    })

    describe('上下層與外觀(算-14、算-20、算-12)', function() {

        //填滿三角形之顏色依繪製次序, 去除相鄰重複者
        let colors = (piece) => {
            let { color } = piece.fill.geometry.attributes
            let r = []
            for (let i = 0; i < color.count; i += 3) {
                let c = [color.getX(i), color.getY(i), color.getZ(i)].join()
                if (r[r.length - 1] !== c) {
                    r.push(c)
                }
            }
            return r
        }

        it('[算-14] 被包住者先畫(在上層), 與模型順序無關; 部分重疊者後面之模型在上', async function() {
            let cube = box(0, 10, 0, 10, 0, 10)
            let ball = sphere(1, 24, 12, [5, 5, 5])
            let part = box(0, 10, 5, 15, 0, 10)
            for (let [soups, want] of [[[cube, ball], ['0,0,1', '1,0,0']], [[ball, cube], ['1,0,0', '0,0,1']], [[cube, part], ['0,0,1', '1,0,0']], [[part, cube], ['0,0,1', '1,0,0']]]) {
                let p = await open(soups, { slices: [{ type: 'x' }] }, [red, blue])
                assert.deepEqual(colors(p.slices()[0][0]), want)
                p.ev.dispose()
            }
        })

        it('[算-14] 含孔洞者以填滿之區域判定是否包住: 穿過或蓋住孔洞者依模型順序, 交換後亦同; 全在實心處者仍在上層', async function() {
            //frame, 於y-z平面為邊長10之方框, 中央孔洞4見方, 由四塊接成一個封閉網格
            let frame = concat(box(0, 10, 0, 10, 0, 3), box(0, 10, 0, 10, 7, 10), box(0, 10, 0, 3, 3, 7), box(0, 10, 7, 10, 3, 7))
            let bar = box(0, 10, 1, 9, 4.5, 5.5)
            let lid = box(0, 10, 2, 8, 2, 8)
            let solid = box(0, 10, 1, 2, 1, 9)
            let [ofRed, ofBlue] = ['1,0,0', '0,0,1']
            for (let v of [bar, lid]) {
                for (let soups of [[frame, v], [v, frame]]) {
                    let p = await open(soups, { slices: [{ type: 'x' }] }, [red, blue])
                    assert.deepEqual(colors(p.slices()[0][0]), [ofBlue, ofRed]) //後面之模型在上層
                    p.ev.dispose()
                }
            }
            for (let [soups, want] of [[[frame, solid], [ofBlue, ofRed]], [[solid, frame], [ofRed, ofBlue]]]) {
                let p = await open(soups, { slices: [{ type: 'x' }] }, [red, blue])
                assert.deepEqual(colors(p.slices()[0][0]), want)
                p.ev.dispose()
            }
        })

        it('[算-12] 重疊處只畫第一次: 各物件於繪製時取得互異之stencil值, 用盡時清除重來', function() {
            let st = genStage([cubeA])
            st.slices.setSlices([{ type: 'x', num: 100, opacity: 0.5 }])
            let pieces = st.read()[0]
            let objs = pieces.flatMap(({ fill, line, frame }) => [fill, line, frame])
            assert.ok(objs.every((o) => o.material.stencilFunc === THREE.NotEqualStencilFunc && o.material.stencilZPass === THREE.ReplaceStencilOp))
            let renderer = { getViewport: (v) => v.set(0, 0, 80, 60) }
            let refs = objs.map((o) => {
                o.onBeforeRender(renderer)
                return o.material.stencilRef
            })
            assert.deepEqual(refs.slice(0, 256), [...Array.from({ length: 255 }, (_, i) => i + 1), 1])
            assert.equal(refs[299], 45)
            assert.equal(st.nClear(), 1)
            assert.deepEqual(pieces[0].line.material.resolution.toArray(), [80, 60]) //線寬以像素計所需之解析度照常更新

            st.slices.prepare() //每次繪製自1起, 不清除
            objs[0].onBeforeRender(renderer)
            assert.deepEqual([objs[0].material.stencilRef, st.nClear()], [1, 1])
        })

        it('[算-20][4.3] 交線與外框之寬、色、透明度; 寬為0或全透明者不畫; 不透明度0之切面不畫而線照畫', async function() {
            let p = await open([cubeA], { slices: [{ id: 'a', type: 'x', lineWidth: 4, lineColor: 'rgba(0, 255, 0, 0.5)', frameWidth: 2, frameColor: '#0000ff' }] })
            let read = () => p.slices()[0][0]
            let { line, frame } = read()
            let get = ({ material: m }) => [m.linewidth, m.color.getHexString(), m.opacity, m.transparent, m.depthWrite]
            assert.deepEqual([get(line), get(frame)], [[4, '00ff00', 0.5, true, false], [2, '0000ff', 1, false, true]])
            let state = (patch) => {
                p.ev.updateSlice('a', patch)
                let v = read()
                return [v.area > 0, v.isLine, v.isFrame]
            }
            assert.deepEqual(state({ lineWidth: 0 }), [true, false, true])
            assert.deepEqual(state({ frameWidth: 0 }), [true, false, false])
            assert.deepEqual(state({ frameWidth: 1, lineWidth: 1, lineColor: 'transparent' }), [true, false, true])
            assert.deepEqual(state({ lineColor: null, opacity: 0 }), [false, true, true])
            assert.deepEqual(state({ opacity: null }), [true, true, true])
            p.ev.dispose()
        })

        it('[算-12] 深度次序: 線在模型表面之前, 模型表面在切面之前, 其差涵蓋線之半寬; 沒有顯示中之剖面時模型之材質復原', async function() {
            let get = ({ polygonOffset, polygonOffsetFactor, polygonOffsetUnits }) => polygonOffset ? [polygonOffsetFactor, polygonOffsetUnits] : [0, 0]
            let p = await open([cubeA, cubeA], {})
            let ofMeshs = () => p.meshs().map((mesh) => get(mesh.material))
            let none = [[0, 0], [0, 0]]
            assert.deepEqual(ofMeshs(), none)
            for (let lineWidth of [0, 1, 20]) {
                p.ev.setSlices([{ id: 'a', type: 'x', lineWidth }])
                let { fill, line, frame } = p.slices()[0][0]
                let [[f0, u0], [f1, u1]] = [ofMeshs()[0], get(fill.material)]
                assert.deepEqual([get(line.material), get(frame.material), ofMeshs()[1]], [[0, 0], [0, 0], [f0, u0]])
                assert.ok(f0 >= 2 && u0 > 0, `模型 ${f0} ${u0}`) //像素對角線√2, 斜向坡度√2
                assert.ok(f1 - f0 >= lineWidth / 2 * Math.SQRT2 && f1 > f0 && u1 > u0, `切面 ${f1} ${u1}`)
            }
            p.ev.updateSlice('a', { visible: false })
            p.slices()
            assert.deepEqual(ofMeshs(), none)
            p.ev.updateSlice('a', { visible: true })
            p.slices()
            assert.notDeepEqual(ofMeshs(), none)
            p.ev.removeSlice('a')
            p.slices()
            assert.deepEqual(ofMeshs(), none)
            p.ev.dispose()
        })

        it('透明與不透明互換時重新編譯著色程式, 其餘改變不重編', async function() {
            let p = await open([cubeA], { slices: [{ id: 'a', type: 'x' }] })
            let { fill, line } = p.slices()[0][0]
            let versions = (patch) => {
                let v = [fill.material.version, line.material.version]
                p.ev.updateSlice('a', patch)
                p.ev.render()
                return [fill.material.version - v[0], line.material.version - v[1]]
            }
            assert.deepEqual(versions({ opacity: 0.5 }), [1, 0])
            assert.deepEqual(versions({ opacity: 0.6, lineWidth: 3 }), [0, 0])
            assert.deepEqual(versions({ opacity: 1, lineColor: 'rgba(0,0,0,0.5)' }), [1, 1])
            p.ev.dispose()
        })

        it('切面先於模型繪製, 同一片之三物件共用範圍球, 且包含整片', async function() {
            let p = await open([cubeA], { slices: [{ type: 'line', a: [0, 0], b: [100, 40] }] })
            let { fill, line, frame } = p.slices()[0][0]
            assert.ok([fill, line, frame].every((o) => o.renderOrder < p.meshs()[0].renderOrder && o.geometry.boundingSphere === fill.geometry.boundingSphere))
            let { radius } = fill.geometry.boundingSphere
            let e = frame.geometry.attributes.instanceStart
            assert.ok(Array.from({ length: e.count }, (_, i) => Math.hypot(e.getX(i), e.getY(i))).every((v) => v <= radius))
            p.ev.dispose()
        })

    })

    describe('標註(態-10)', function() {

        it('顯示於外框左上角(斜剖面為a端), 樣式沿用labelText*', async function() {
            let p = await open([cubeA], {
                slices: [{ type: 'x' }, { type: 'y' }, { type: 'line', a: [90, 20], b: [10, 20] }],
                labelTextColor: 'rgb(1, 2, 3)',
                labelTextFontSize: '2rem',
                labelTextFontFamily: 'serif',
            })
            let conv = p.conv()
            let at = p.slices().map(([{ label }]) => conv.toModel(label.getWorldPosition(new THREE.Vector3()).toArray()))
            nears(at[0], [50, 0, 20], 0.3)
            nears(at[1], [100, 20, 20], 0.3)
            nears(at[2], [100, 20, 20], 0.3)
            let { style } = p.slices()[0][0].label.element
            assert.deepEqual([style.color, style.fontSize, style.fontFamily], ['rgb(1, 2, 3)', '2rem', 'serif'])
            p.ev.dispose()
        })

        it('等分大於12片時每ceil(num / 12)片顯示一個: 12片12個, 13片7個, 30片10個; 減少片數後同步', async function() {
            let p = await open([cubeA], { slices: [{ id: 'a', type: 'x', num: 12 }] })
            let count = (num) => {
                p.ev.updateSlice('a', { num })
                let pieces = p.slices()[0]
                assert.equal(pieces.length, num)
                return pieces.filter((v) => v.text === 'X multi 1').length
            }
            assert.deepEqual([12, 13, 30, 12, 1].map(count), [12, 7, 10, 12, 1])
            p.ev.dispose()
        })

        it('平面未經過剖面範圍者無外框亦無標註', async function() {
            let p = await open([cubeA], { slices: [{ type: 'x', pos: 200 }] })
            let v = p.slices()[0][0]
            assert.deepEqual([v.area, v.isLine, v.frame.visible, v.label === null], [0, false, false, true])
            p.ev.dispose()
        })

        it('[R17] 剖面之位置、剖面範圍與座標軸刻度為同一原始座標: 依刻度標籤讀出切面所在處即為所給之位置, 模型兩端即為剖面範圍', async function() {
            let ks = ['x', 'y', 'z']
            let colors = ['rgb(1, 0, 0)', 'rgb(0, 1, 0)', 'rgb(0, 0, 1)']
            let optAxis = Object.fromEntries(ks.flatMap((k, i) => [[`axis${k.toUpperCase()}TickLabelDig`, 6], [`axis${k.toUpperCase()}TickLabelColor`, colors[i]]]))
            let p = await open([cubeA, cubeB], { useAxis: true, ...optAxis, slices: [{ type: 'x', pos: 70 }, { type: 'y', pos: 15 }] })

            //readAxis, 場景座標v於第i軸依首尾刻度之標籤讀出之座標
            let readAxis = (v, i) => {
                let ticks = []
                p.renderer.scene.traverse((o) => {
                    if (o.isCSS2DObject && o.element.style.color === colors[i]) {
                        ticks.push([o.position[ks[i]], Number(o.element.textContent)])
                    }
                })
                ticks.sort((a, b) => a[0] - b[0])
                let [[v0, t0], [v1, t1]] = [ticks[0], ticks.at(-1)]
                return t0 + (v - v0) / (v1 - v0) * (t1 - t0)
            }
            let check = () => {
                let [px, py] = p.slices().map(([{ fill }]) => fill.getWorldPosition(new THREE.Vector3()).toArray())
                near(readAxis(px[0], 0), 70, 1e-3, 'x')
                near(readAxis(py[1], 1), 15, 1e-3, 'y')
                let bounds = p.ev.getSliceBounds()
                let boxs = p.meshs().map((m) => m.geometry.boundingBox) //剖面範圍含隱藏之模型
                ks.forEach((k, i) => {
                    let ends = [Math.min(...boxs.map((b) => b.min[k])), Math.max(...boxs.map((b) => b.max[k]))].map((v) => readAxis(v, i))
                    nears(ends, bounds[k], 1e-3, `bounds ${k}`)
                })
            }
            check()
            p.ev.setMeshVisible(1, false)
            p.ev.resetView() //換為新之正規化座標
            check()
            p.ev.dispose()
        })

    })

    describe('提示(4.5)', function() {

        //缺一個側面三角形之長方體, 於切面經過處不封閉
        let miss = (soup) => {
            let ts = toTris(soup)
            let i = ts.findIndex((t) => Math.min(t[0], t[3], t[6]) < 20 && Math.max(t[0], t[3], t[6]) > 30)
            ts.splice(i, 1)
            return ts.flat()
        }

        it('[介-12] 起始載入之模型不封閉: init之後發一次, 帶模型現行索引與sliceId; 重繪、改樣式、另加剖面時不重發同一者', async function() {
            let p = await open([cubeB, miss(cubeA)], { slices: [{ id: 'a', type: 'x', pos: 25 }] })
            let want = (id, index = 1) => ['warn', { code: 'slice-open-mesh', index, sliceId: id }]
            assert.deepEqual(p.evs.splice(0), [want('a')])
            p.ev.render()
            p.ev.updateSlice('a', { opacity: 0.5 })
            p.ev.render()
            p.ev.updateSlice('a', { visible: false })
            p.ev.render()
            p.ev.updateSlice('a', { visible: true, pos: 26 })
            p.ev.render()
            assert.deepEqual(p.evs.filter((e) => e[0] === 'warn'), [])
            p.ev.addSlice({ id: 'b', type: 'x', num: 2, from: 24, to: 27 }) //兩片皆有而只發一次
            p.ev.render()
            assert.deepEqual(p.evs.splice(0).filter((e) => e[0] === 'warn'), [want('b')])

            //情況消失後再發生者再發
            p.ev.updateSlice('a', { pos: 200 })
            p.ev.render()
            p.ev.updateSlice('a', { pos: 25 })
            p.ev.render()
            assert.deepEqual(p.evs.splice(0).filter((e) => e[0] === 'warn'), [want('a')])
            p.ev.dispose()
        })

        it('[4.5] warn於送出當下才判定: 先前之監聽者已移除其剖面或模型者不送, 且不算已告知', async function() {
            let two = [{ id: 'a', type: 'x', pos: 25 }, { id: 'b', type: 'x', pos: 26 }]
            let start = async(fun) => {
                let p = await open([cubeB, miss(cubeA)])
                let got = []
                p.ev.on('warn', ({ code, index, sliceId }) => {
                    got.push([sliceId, index, code])
                    if (got.length === 1) {
                        fun(p.ev)
                    }
                })
                p.ev.setSlices(two)
                p.ev.render()
                return { p, got }
            }

            //移除剖面: 其提示不送, 再加回後重新告知
            let { p, got } = await start((ev) => ev.removeSlice('b'))
            assert.deepEqual(got, [['a', 1, 'slice-open-mesh']])
            p.ev.addSlice(two[1])
            p.ev.render()
            assert.deepEqual(got.slice(1), [['b', 1, 'slice-open-mesh']])
            p.ev.dispose()

            //移除全部模型: 其餘提示皆不送, 再載入後重新告知
            let r = await start((ev) => ev.cleanMeshs())
            assert.deepEqual(r.got, [['a', 1, 'slice-open-mesh']])
            await r.p.ev.addMesh(item(miss(cubeA)))
            r.p.ev.render()
            assert.deepEqual(r.got.slice(1), [['a', 0, 'slice-open-mesh'], ['b', 0, 'slice-open-mesh']])
            r.p.ev.dispose()

            //監聽者改動剖面後立即重繪: 尚未送出者於該次重繪送出, 外層不重複送
            let q = await start((ev) => {
                ev.updateSlice('b', { name: 'q' })
                ev.render()
            })
            assert.deepEqual(q.got, [['a', 1, 'slice-open-mesh'], ['b', 1, 'slice-open-mesh']])
            q.p.ev.dispose()
        })

        it('[4.5] 載入時之提示亦於送出當下才取索引: 模型已於mesh-change之監聽者內移除者不送', async function() {
            let bad = [...cubeA, 0, 0, NaN, 1, 0, 0, 0, 1, 0]
            for (let isClean of [false, true]) {
                let p = await open([cubeA])
                if (isClean) {
                    p.ev.once('mesh-change', () => p.ev.cleanMeshs())
                }
                await p.ev.addMesh(item(bad))
                assert.deepEqual(p.evs, isClean ? [] : [['warn', { code: 'non-finite-vertex', index: 1, count: 1 }]])
                p.ev.dispose()
            }
        })

        it('監聽者於warn內再改動剖面者照常生效', async function() {
            let p = await open([cubeA])
            let n = 0
            p.ev.on('warn', ({ sliceId }) => {
                n++
                p.ev.removeSlice(sliceId)
            })
            await p.ev.setMeshs([item(miss(cubeA))])
            p.ev.addSlice({ type: 'x', pos: 25 })
            await tick()
            assert.deepEqual([n, p.ev.getSlices().length, p.slices().length], [1, 0, 0])
            p.ev.dispose()
        })

        it('[介-13] debug為true時提示無效之鍵, 只含鍵名與索引, 不含輸入值; 預設不提示', async function() {
            let msgs = []
            let warnOld = console.warn
            console.warn = (...a) => msgs.push(a.join(' '))
            try {
                let slices = [{ type: 'x' }, { type: 'x', opacity: 'secret-1' }]
                let p = await open([cubeA], { slices, sliceStyle: { lineWidth: 'secret-2' } })
                p.ev.dispose()
                assert.deepEqual(msgs, [])
                p = await open([cubeA], { slices, sliceStyle: { lineWidth: 'secret-2' }, debug: true })
                p.ev.addSlice({ type: 'secret-3' })
                p.ev.dispose()
            }
            finally {
                console.warn = warnOld
            }
            assert.ok(msgs.some((m) => m.includes('slices[1].opacity')) && msgs.some((m) => m.includes('sliceStyle.lineWidth')) && msgs.some((m) => m.includes('type')), msgs.join('\n'))
            assert.ok(!msgs.join().includes('secret'))
        })

    })

    describe('拆解等分(算-16)', function() {

        it('各單一剖面之平面與原等分相同(含z與dip), 取代原位置, 明確給過之樣式保留, 名稱為原名稱加序號, 發一次change-slices', function() {
            let tower = cylinder(300, 1000, 1600, 24)
            let list = [{ type: 'y' }, { id: 'a', type: 'line', num: 4, azimuth: 30, dip: 60, z: 1200, lineWidth: 3, name: 'cut' }, { type: 'x' }]
            let st = genStage([tower])
            st.slices.setSlices(list)
            let before = st.read()
            assert.equal(before[1].length, 4)
            st.changes.length = 0
            assert.equal(st.slices.panel.explode('a'), true)
            assert.equal(st.changes.length, 1)
            let vs = st.slices.getSlices()
            assert.deepEqual(vs.map((s) => s.name), ['Y1', 'cut 1', 'cut 2', 'cut 3', 'cut 4', 'X1'])
            assert.ok(vs.slice(1, 5).every((s) => s.lineWidth === 3 && s.z === 1200 && s.dip === 60 && !('num' in s)))
            st.slices.setSliceStyle(normPlot3dOpt('sliceStyle', { lineWidth: 8, frameWidth: 8 }))
            assert.deepEqual(st.slices.getSlices().slice(1, 5).map((s) => [s.lineWidth, s.frameWidth]), Array(4).fill([3, 8]))

            let after = st.read().filter(([v]) => Math.abs(v.normal[2]) > 0.1).map(([v]) => v)
            assert.equal(after.length, 4)
            after.forEach((v, i) => {
                nears(v.at, before[1][i].at, 0.02, `at ${i}`)
                nears(v.normal, before[1][i].normal, 1e-6, `normal ${i}`)
                near(v.area, before[1][i].area, before[1][i].area * 1e-4, `area ${i}`)
            })
        })

        it('單一剖面、查無者、尚無模型時不拆解', function() {
            let st = genStage([cubeA])
            st.slices.setSlices([{ id: 'a', type: 'x' }, { id: 'b', type: 'x', num: 2 }])
            st.changes.length = 0
            assert.deepEqual([st.slices.panel.explode('a'), st.slices.panel.explode('q')], [false, false])
            st.setSoups([])
            assert.equal(st.slices.panel.explode('b'), false)
            assert.deepEqual(st.changes, [])
        })

    })

    describe('元件(真Vue實例)', function() {

        let bin = (soup) => Buffer.from(genStlUrl(soup).split(',')[1], 'base64')
        let far = box(1000, 1100, 0, 40, 0, 20)

        let fs = null
        let k = null
        beforeEach(async function() {
            fs = await createFileServer()
        })
        afterEach(async function() {
            globalThis.__plot3dFakes.onRender = null
            if (k) {
                k.vm.$destroy()
                k = null
            }
            await fs.close()
        })

        let start = async(opt = {}) => {
            k = await createComp({ width: 800, height: 600, items: [item(cubeA)], ...opt })
            await until(() => k.count('init') === 1, 'init')
            await k.idle()
            k.events.length = 0
            return k.vm.ev
        }
        let poss = () => k.vm.getInst().getSlices().map((v) => v.pos)
        let changes = () => k.events.filter((e) => e[0] === 'change-slices')

        it('[態-2] 每次重繪皆以新物件給予之相同opt.slices: 不重算, 亦不還原以方法所作之修改', async function() {
            let gen = (n) => ({ width: 800, height: 600, items: [item(cubeA)], sliceStyle: { opacity: 0.5 }, slices: [{ type: 'x', pos: 30 }], menuLegendTooltip: `t${n}` })
            let ev = await start(gen(0))
            let id = ev.getSlices()[0].id
            ev.updateSlice(id, { pos: 70 })
            ev.addSlice({ type: 'x', pos: 80 })
            let calls = []
            for (let name of ['setOptSlices', 'setSliceStyle', 'setMeshs']) {
                let org = ev[name]
                ev[name] = (...a) => {
                    calls.push(name)
                    return org(...a)
                }
            }
            for (let i = 1; i <= 3; i++) {
                k.vm.opt = gen(i)
                await until(() => k.vm.menuLegendTooltip === `t${i}`, 'refresh')
                await k.idle()
            }
            assert.deepEqual(calls, [])
            assert.deepEqual(poss(), [70, 80])
            assert.equal(ev.getSlices()[0].id, id)

            //要還原須呼叫setSlices
            ev.setSlices(gen(0).slices)
            assert.deepEqual(poss(), [30])
        })

        it('[態-2][介-9] opt.slices之內容改變時整份替換, 不發change-slices; 設為null或刪鍵即清空', async function() {
            let ev = await start({ slices: [{ type: 'x', pos: 30 }] })
            await k.change((opt) => {
                opt.slices = [{ type: 'x', pos: 40 }, { type: 'x', pos: 50 }]
            })
            assert.deepEqual(poss(), [40, 50])
            await k.change((opt) => { //就地修改
                opt.slices[0].pos = 45
                opt.slices.push({ type: 'x', pos: 60 })
            })
            assert.deepEqual(poss(), [45, 50, 60])
            await k.change((opt) => {
                opt.slices = null
            })
            assert.deepEqual(poss(), [])
            await k.change((opt) => {
                opt.slices = [{ type: 'x' }]
            })
            assert.deepEqual(poss(), [50])
            await k.change((opt) => k.Vue.delete(opt, 'slices'))
            assert.deepEqual(ev.getSlices(), [])
            assert.deepEqual(changes(), [])
        })

        it('[介-4] opt.sliceStyle更新與刪鍵: 每次以固定預設為底', async function() {
            let ev = await start({ slices: [{ type: 'x' }, { type: 'x', lineWidth: 2 }], sliceStyle: { lineWidth: 5 } })
            let widths = () => ev.getSlices().map((v) => v.lineWidth)
            assert.deepEqual(widths(), [5, 2])
            await k.change((opt) => {
                opt.sliceStyle = { opacity: 0.5 }
            })
            assert.deepEqual([widths(), ev.getSlices()[0].opacity], [[1, 2], 0.5])
            await k.change((opt) => k.Vue.delete(opt, 'sliceStyle'))
            assert.equal(ev.getSlices()[0].opacity, 1)
        })

        it('[態-4] 同一次更新含items、sliceStyle、slices: 不論鍵之次序, 新模型與新剖面同一次畫出, 新剖面不曾用於舊模型', async function() {
            for (let keys of [['slices', 'items', 'sliceStyle'], ['sliceStyle', 'items', 'slices'], ['items', 'slices', 'sliceStyle']]) {
                fs.set('far.stl', bin(far), { hold: true })
                let base = { width: 800, height: 600 }
                let olds = { items: [item(cubeA)], slices: [{ type: 'x', pos: 30 }], sliceStyle: { lineWidth: 1 } }
                let news = { items: [{ url: `${fs.base}/far.stl`, name: 'far' }], slices: [{ type: 'x' }, { type: 'y' }], sliceStyle: { lineWidth: 3 } }
                let pick = (v) => ({ ...base, ...Object.fromEntries(keys.map((key) => [key, v[key]])) })
                let ev = await start(pick(olds))
                let drawn = new Set()
                globalThis.__plot3dFakes.onRender = () => {
                    drawn.add(JSON.stringify([ev.getMeshsInfor().map((m) => m.labelText), ev.getSlices().map((v) => [v.pos, v.lineWidth])]))
                }
                let n = fs.count('far.stl')
                k.vm.opt = pick(news)
                await until(() => fs.count('far.stl') === n + 1, 'request')
                await k.tick()
                await k.change(() => fs.release('far.stl'))
                await k.tick()
                assert.deepEqual([...drawn].map((v) => JSON.parse(v)), [
                    [['m'], [[30, 3]]], //sliceStyle先套用, 下載期間剖面仍為原者
                    [['far'], [[1050, 3], [20, 3]]],
                ], keys.join())
                assert.deepEqual(changes(), [])
                globalThis.__plot3dFakes.onRender = null
                k.vm.$destroy()
                k = null
            }
        })

        it('[R13][態-7] 載入中再改slices與items數次: 前次中止後, 模型與剖面皆為最後一次所設', async function() {
            let ev = await start({ slices: [{ type: 'x', pos: 10 }], sliceStyle: { lineWidth: 1 } })
            fs.set('a.stl', bin(cubeB), { hold: true })
            fs.set('b.stl', bin(far))
            Object.assign(k.vm.opt, { items: [{ url: `${fs.base}/a.stl`, name: 'a' }], slices: [{ type: 'x', pos: 20 }], sliceStyle: { lineWidth: 7 } })
            await until(() => fs.count('a.stl') === 1, 'request a')
            assert.deepEqual(poss(), [10])
            await k.change((opt) => Object.assign(opt, { items: [{ url: `${fs.base}/b.stl`, name: 'b' }], slices: [{ type: 'x' }] }))
            assert.deepEqual(poss(), [1050])
            assert.deepEqual(k.vm.meshs.map((m) => m.labelText), ['b'])

            //載入中只改slices又改回: 以最後一次為準
            fs.set('c.stl', bin(cubeA), { hold: true })
            k.vm.opt.items = [{ url: `${fs.base}/c.stl`, name: 'c' }]
            await until(() => fs.count('c.stl') === 1, 'request c')
            k.vm.opt.slices = [{ type: 'x', pos: 5 }]
            k.vm.opt.sliceStyle = { lineWidth: 2 }
            await k.tick()
            await k.change((opt) => {
                Object.assign(opt, { slices: [{ type: 'x' }], sliceStyle: { lineWidth: 7 } })
                fs.release('c.stl')
            })
            assert.deepEqual([poss(), ev.getSlices()[0].lineWidth], [[50], 7])
            assert.deepEqual(changes(), [])
        })

        it('[R13] 載入中止之更新所帶之剖面, 其後之更新只改items時仍套用', async function() {
            await start({ slices: [{ type: 'x', pos: 10 }] })
            fs.set('a.stl', bin(cubeB), { hold: true })
            fs.set('b.stl', bin(cubeA))
            Object.assign(k.vm.opt, { items: [{ url: `${fs.base}/a.stl`, name: 'a' }], slices: [{ type: 'x', pos: 20 }] })
            await until(() => fs.count('a.stl') === 1, 'request a')
            assert.deepEqual(poss(), [10])
            await k.change((opt) => Object.assign(opt, { items: [{ url: `${fs.base}/b.stl`, name: 'b' }] }))
            assert.deepEqual(k.vm.meshs.map((m) => m.labelText), ['b'])
            assert.deepEqual(poss(), [20])
            assert.deepEqual(changes(), [])
        })

        it('[態-2] 更新中套用之中間值, 於opt改回原值後亦改回', async function() {
            let ev = await start({ slices: [{ type: 'x', pos: 10 }], sliceStyle: { lineWidth: 1 } })
            fs.set('a.stl', bin(cubeA), { hold: true })
            Object.assign(k.vm.opt, { items: [{ url: `${fs.base}/a.stl`, name: 'a' }], sliceStyle: { lineWidth: 7 } })
            await until(() => fs.count('a.stl') === 1, 'request')
            assert.equal(ev.getSlices()[0].lineWidth, 7)
            await k.change((opt) => {
                opt.sliceStyle = { lineWidth: 1 }
                fs.release('a.stl')
            })
            assert.deepEqual([poss(), ev.getSlices()[0].lineWidth], [[10], 1])
        })

        it('[態-2] opt.items載入中由使用端以setMeshs取代者: 模型為使用端所設, 同次更新之剖面、樣式、選單仍套用, 其後之更新照常', async function() {
            let ev = await start({ slices: [{ type: 'x', pos: 10 }], sliceStyle: { lineWidth: 1 }, menuLegendTooltip: 't0' })
            fs.set('a.stl', bin(cubeB), { hold: true })
            Object.assign(k.vm.opt, { items: [{ url: `${fs.base}/a.stl`, name: 'a' }], slices: [{ type: 'x', pos: 20 }], sliceStyle: { lineWidth: 7 }, menuLegendTooltip: 't1' })
            await until(() => fs.count('a.stl') === 1, 'request')
            assert.deepEqual(poss(), [10])
            await ev.setMeshs([item(cubeA, red, 'mine')])
            await k.idle()
            assert.deepEqual([poss(), ev.getSlices()[0].lineWidth], [[20], 7])
            assert.deepEqual(ev.getMeshsInfor().map((m) => m.labelText), ['mine'])
            assert.deepEqual([k.vm.menuLegendTooltip, k.vm.loadItems, fs.count('a.stl', 'aborted')], ['t1', null, 1])
            assert.deepEqual(changes(), [])

            fs.set('b.stl', bin(far))
            await k.change((opt) => Object.assign(opt, { items: [{ url: `${fs.base}/b.stl`, name: 'b' }], slices: [{ type: 'x' }] }))
            assert.deepEqual([poss(), ev.getMeshsInfor().map((m) => m.labelText)], [[1050], ['b']])
        })

        it('[態-4] opt.items載入中再改sliceStyle與slices: 新模型第一次畫出即為最後之設定', async function() {
            let ev = await start({ slices: [{ type: 'x', pos: 10 }], sliceStyle: { lineWidth: 1 } })
            fs.set('far.stl', bin(far), { hold: true })
            k.vm.opt.items = [{ url: `${fs.base}/far.stl`, name: 'far' }]
            await until(() => fs.count('far.stl') === 1, 'request')
            Object.assign(k.vm.opt, { slices: [{ type: 'x' }], sliceStyle: { lineWidth: 4 } })
            await k.tick()
            let drawn = new Set()
            globalThis.__plot3dFakes.onRender = () => {
                drawn.add(JSON.stringify([ev.getMeshsInfor().map((m) => m.labelText), ev.getSlices().map((v) => [v.pos, v.lineWidth])]))
            }
            await k.change(() => fs.release('far.stl'))
            await k.tick()
            assert.deepEqual([...drawn].map((v) => JSON.parse(v)), [[['far'], [[1050, 4]]]])
        })

        it('[介-9][態-2] 首次下載期間改sliceStyle與slices: 第一次畫出與init時即為現值; init之監聽者以方法所作之修改其後不被還原', async function() {
            for (let when of ['loading', 'drawn']) { //drawn, 圖台已建立而init尚未發出
                fs.set('a.stl', bin(cubeA), { hold: true })
                let n = fs.count('a.stl')
                k = await createComp({ width: 800, height: 600, items: [{ url: `${fs.base}/a.stl`, name: 'a' }], slices: [{ id: 's', type: 'x', pos: 10 }], sliceStyle: { lineWidth: 1 } })
                let get = (ev) => ev.getSlices().map((v) => [v.pos, v.lineWidth])
                let atInit = null
                k.vm.$on('init', () => {
                    let ev = k.vm.getInst()
                    atInit = get(ev)
                    ev.updateSlice('s', { pos: 75 })
                    ev.addSlice({ type: 'x', pos: 5 })
                })
                let change = () => {
                    Object.assign(k.vm.opt, { slices: [{ id: 's', type: 'x', pos: 50 }], sliceStyle: { lineWidth: 3 } })
                }
                let first = null
                globalThis.__plot3dFakes.onRender = (renderer) => {
                    if (first === null) {
                        first = readSlices(renderer.scene, { r: 1, toModel: (v) => v }).map(([v]) => v.line.material.linewidth)
                        if (when === 'drawn') {
                            change()
                        }
                    }
                }
                await until(() => fs.count('a.stl') === n + 1, 'request')
                if (when === 'loading') {
                    change()
                    await k.tick()
                }
                fs.release('a.stl')
                await until(() => k.count('init') === 1, 'init')
                await k.idle()
                await k.tick()
                await k.idle()
                assert.deepEqual(first, [when === 'loading' ? 3 : 1], when)
                assert.deepEqual(atInit, [[50, 3]], when)
                assert.deepEqual(get(k.vm.getInst()), [[75, 3], [5, 3]], when)
                assert.deepEqual(k.events.map((e) => e[0]).filter((name) => ['init', 'change-slices'].includes(name)), ['init', 'change-slices', 'change-slices'], when)
                globalThis.__plot3dFakes.onRender = null
                k.vm.$destroy()
                k = null
            }
        })

        it('[介-1] opt內讀取拋錯之鍵視為未給, 其餘照常, 不使初始化失敗; 凍結與否皆同, 其後之更新亦同', async function() {
            let bad = () => {
                throw new Error('getter')
            }
            let withBad = (v, ...names) => {
                for (let name of names) {
                    Object.defineProperty(v, name, { get: bad, enumerable: true, configurable: true })
                }
                return v
            }
            let gen = (pos) => [
                { slices: Object.freeze([withBad({ type: 'x' }, 'pos'), { type: 'y', pos }]) }, //凍結之陣列, 元素未凍結
                { slices: [withBad({ type: 'x' }, 'pos', 'lineColor'), { type: 'y', pos }], sliceStyle: withBad({ lineWidth: 5 }, 'opacity') },
                withBad({ slices: [{ type: 'x' }, { type: 'y', pos }] }, 'sliceStyle', 'height', 'menuYShift', 'useMenuItemAxis', 'menuAxisIcon', 'legendHeight', 'axisXTitle'),
            ]
            for (let isFrozen of [false, true]) {
                for (let i = 0; i < 3; i++) {
                    let make = (pos) => {
                        let opt = gen(pos)[i]
                        Object.assign(opt, { width: 800, items: [withBad(item(cubeA), 'color')] })
                        return isFrozen ? Object.freeze(opt) : opt
                    }
                    k = await createComp(make(10))
                    await until(() => k.count('init') + k.count('error') > 0, 'init')
                    await k.idle()
                    assert.deepEqual([k.count('init'), k.count('error'), k.vm.widthInp], [1, 0, 800], `${isFrozen} ${i}`)
                    assert.deepEqual(poss(), [50, 10], `${isFrozen} ${i}`)
                    let s = k.vm.getInst().getSlices()[1]
                    assert.deepEqual([s.lineWidth, s.opacity], [i === 1 ? 5 : 1, 1])
                    k.vm.opt = make(20)
                    await until(() => poss()[1] === 20, 'update')
                    assert.deepEqual([poss(), k.count('error')], [[50, 20], 0])
                    k.vm.$destroy()
                    k = null
                }
            }
        })

        it('[4.5] change-slices與warn由元件照原內容轉發, 兩個引數皆在; 元件銷毀後不再轉發', async function() {
            let ev = await start()
            let id = ev.addSlice({ type: 'x' })
            assert.deepEqual(changes(), [['change-slices', ev.getSlices(), { done: true }]])
            ev.emit('warn', { code: 'slice-open-mesh', index: 0, sliceId: id })
            assert.deepEqual(k.events.filter((e) => e[0] === 'warn'), [['warn', { code: 'slice-open-mesh', index: 0, sliceId: id }]])
            k.events.length = 0
            k.vm.$destroy()
            ev.emit('change-slices', [], { done: true })
            assert.deepEqual(k.events, [['dispose']])
        })

        it('再次初始化: 依opt.slices重新建立, 只有一份; 其後之opt更新照常', async function() {
            await start({ slices: [{ type: 'x', pos: 10 }] })
            k.vm.ev.addSlice({ type: 'y' })
            let old = globalThis.__plot3dFakes.webgl.at(-1)
            await k.vm.init()
            let { scene } = globalThis.__plot3dFakes.webgl.at(-1)
            assert.deepEqual(poss(), [10])
            assert.equal(readSlices(scene, { r: 1, toModel: (v) => v }).length, 1)
            assert.equal(readSlices(old.scene, { r: 1, toModel: (v) => v }).length, 0)
            await k.change((opt) => {
                opt.slices = [{ type: 'x', pos: 20 }]
            })
            assert.deepEqual(poss(), [20])
        })

        it('[介-7] 元件自身沒有與剖面方法同名之方法', async function() {
            await start()
            for (let name of ['getSlices', 'setSlices', 'addSlice', 'updateSlice', 'removeSlice', 'getSliceBounds', 'getRenderStats']) {
                assert.equal(name in k.vm, false, name)
            }
        })

    })

})
