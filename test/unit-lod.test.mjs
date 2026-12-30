import assert from 'assert/strict'
import * as THREE from 'three'
import CameraControls from 'camera-controls'
import { createPlot, cube, until } from './tools/plot3dHarness.mjs'
import { installWorker, loadProduct, setExtra, workers } from './tools/nodeWorker.mjs'
import genBigModel from './tools/bigModel.mjs'
import isSoftwareGl, { getGlDevice, isSoftwareDevice } from '../src/js/isSoftwareGl.mjs'
import createLods, { calcLodNums } from '../src/js/atLod.mjs'
import createMoveState from '../src/js/createMoveState.mjs'
import { keepOriginal } from '../src/js/atTransform.mjs'
import { confLod, confMove, confWorker } from '../src/js/plot3dOpts.mjs'


//精簡繪圖與移動中之簡化模型
//規則帳本對應: sgud/rule/rulebook.md 之 R20(重繪出口與簡化模型之界線)、R12(重繪出口)、R22(主執行緒之匯入界線)

let reg = globalThis.__plot3dFakes
let { ACTION } = CameraControls
let tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms))
let NF = 12 //cube之三角形數


//genGl, WebGL內容之替身; ext為WEBGL_debug_renderer_info是否存在
let genGl = ({ ext = true, unmasked = 'ANGLE (NVIDIA)', renderer = 'WebKit WebGL', nLost = [] } = {}) => ({
    RENDERER: 7937,
    getExtension: (name) => {
        if (name === 'WEBGL_debug_renderer_info') {
            return ext ? { UNMASKED_RENDERER_WEBGL: 37446 } : null
        }
        return name === 'WEBGL_lose_context' ? { loseContext: () => nLost.push(1) } : null
    },
    getParameter: (k) => ({ 37446: unmasked, 7937: renderer })[k],
})


//setCanvas, 令其後所建立之canvas以getContext取得內容, 回傳還原函數
let setCanvas = (getContext) => {
    let { document } = globalThis
    let old = document.createElement
    document.createElement = (tag) => {
        let e = old(tag)
        if (tag === 'canvas') {
            e.getContext = getContext
        }
        return e
    }
    return () => {
        document.createElement = old
    }
}


//setLod, 測試期間令cube即須簡化, 簡化之執行緒以替身計算: 只留首3個頂點之1個三角形; 回傳{ calls, made, restore }
let setLod = (fun = null) => {
    let olds = { ...confLod }
    Object.assign(confLod, { numTotal: 6, numMin: 2 })
    let calls = []
    let made = []
    reg.genWorkers.lod = () => {
        let w = { nTerminate: 0 }
        made.push(w)
        return {
            on: () => {},
            terminate: () => w.nTerminate++,
            main: async(...args) => {
                calls.push(args)
                if (fun) {
                    return fun(...args)
                }
                return { isReady: true, data: { map: Uint32Array.from([0, 1, 2]), index: Uint16Array.from([0, 1, 2]) } }
            },
        }
    }
    return {
        calls,
        made,
        restore: () => {
            Object.assign(confLod, olds)
            delete reg.genWorkers.lod
        },
    }
}


//watch, 記錄各次繪製: 各模型之三角形數(簡化者為1)與標註是否排序
let watch = (p) => {
    let logs = []
    let { renderer, rendererLabels } = p
    let render = rendererLabels.render
    rendererLabels.render = function(...args) {
        logs.push({ ns: p.meshs().map((m) => m.now), sort: rendererLabels.sortObjects })
        return render.apply(this, args)
    }
    let renderScene = renderer.render
    renderer.render = function(scene, ...args) {
        scene.traverse((x) => {
            if (x.isMesh && x.name) {
                x.now = x.geometry.getIndex().count / 3
            }
        })
        return renderScene.call(this, scene, ...args)
    }
    return logs
}

//far, 較cube大之立方體, 加入後正規化之比例改變
let far = () => ({ ...cube(), url: `data:model/stl;base64,${Buffer.from(Buffer.from(cube().url.split(',')[1], 'base64').toString().replaceAll('vertex 1 ', 'vertex 9 ')).toString('base64')}` })

//watchPos, 記錄每次繪製時各模型所畫幾何之前9個座標值, 回傳取最近一次者之函數
let watchPos = (p) => {
    let got = []
    let old = p.renderer.render
    p.renderer.render = function(scene, ...args) {
        got = []
        scene.traverse((x) => x.isMesh && x.name && got.push(Array.from(x.geometry.getAttribute('position').array.slice(0, 9))))
        return old.call(this, scene, ...args)
    }
    return () => got
}

let full = (n = 1) => ({ ns: Array(n).fill(NF), sort: true })
let lite = (n = 1) => ({ ns: Array(n).fill(1), sort: false })


describe('unit-lod', function() {
    this.timeout(60000)

    describe('繪圖裝置之判定', function() {

        it('[繪-6] 名稱含SwiftShader、llvmpipe、softpipe、Basic Render者為軟體繪圖, 不分大小寫; 其餘與空字串為有顯示卡', function() {
            for (let s of ['ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)', 'Google SWIFTSHADER', 'llvmpipe (LLVM 15.0.7, 256 bits)', 'Mesa softpipe', 'ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11)']) {
                assert.equal(isSoftwareDevice(s), true, s)
            }
            for (let s of ['', 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11)', 'Apple M1', 'Intel(R) UHD Graphics 630', 'WebKit WebGL', 'Basic']) {
                assert.equal(isSoftwareDevice(s), false, s)
            }
        })

        it('[繪-6] 取名稱: 有擴充者讀UNMASKED_RENDERER, 沒有者讀RENDERER, 取不到、不為字串、拋錯者為空字串', function() {
            assert.equal(getGlDevice(genGl()), 'ANGLE (NVIDIA)')
            assert.equal(getGlDevice(genGl({ ext: false, renderer: 'llvmpipe' })), 'llvmpipe')
            assert.equal(getGlDevice(genGl({ unmasked: null })), '')
            assert.equal(getGlDevice(genGl({ unmasked: 5 })), '')
            assert.equal(getGlDevice(null), '')
            let getExtension = () => {
                throw new Error('x')
            }
            assert.equal(getGlDevice({ getExtension }), '')
        })

        //load, 取得一份尚未判定過之isSoftwareGl
        let n = 0
        let load = async() => {
            n++
            return (await import(`../src/js/isSoftwareGl.mjs?unit-lod-${n}`)).default
        }

        it('[繪-6][LW13] 同一頁只判定一次, 暫時畫布之內容於判定後釋放; 沒有webgl2者改用webgl', async function() {
            await createPlot().then((p) => p.ev.dispose()) //掛上document之替身
            for (let [name, want] of [['llvmpipe', true], ['Apple M1', false]]) {
                for (let kind of ['webgl2', 'webgl']) {
                    let isSoftware = await load()
                    let nLost = []
                    let asks = []
                    let restore = setCanvas((s) => {
                        asks.push(s)
                        return s === kind ? genGl({ unmasked: name, nLost }) : null
                    })
                    try {
                        assert.deepEqual([isSoftware(), isSoftware(), isSoftware()], [want, want, want])
                    }
                    finally {
                        restore()
                    }
                    assert.equal(nLost.length, 1)
                    assert.deepEqual(asks, kind === 'webgl2' ? ['webgl2'] : ['webgl2', 'webgl'])
                }
            }
        })

        it('[繪-6] 不能建立WebGL或建立時拋錯者視為有顯示卡, 且不沿用: 其後能建立時再判定', async function() {
            for (let getContext of [() => null, () => {
                throw new Error('x')
            }]) {
                let isSoftware = await load()
                let restore = setCanvas(getContext)
                assert.equal(isSoftware(), false)
                restore()
                restore = setCanvas(() => ({ ...genGl({ unmasked: 'SwiftShader' }), getExtension: (s) => s === 'WEBGL_lose_context' ? null : { UNMASKED_RENDERER_WEBGL: 37446 } })) //沒有釋放之擴充者亦可
                assert.equal(isSoftware(), true)
                restore()
            }
            assert.equal(typeof isSoftwareGl(), 'boolean')
        })

    })

    describe('精簡繪圖', function() {

        //open, 以另一份plot3d建立, 使其判定不受他案影響
        let n = 0
        let open = async(opt, name) => {
            n++
            let restore = setCanvas(() => name === null ? null : genGl({ unmasked: name }))
            reg.gl = name === null ? null : genGl({ unmasked: name })
            try {
                return await createPlot(opt, { url: `${new URL('../src/js/plot3d.mjs', import.meta.url).href}?lite-${n}` })
            }
            finally {
                restore()
            }
        }
        afterEach(function() {
            reg.gl = null
        })

        it('[繪-6][LW14] useLiteRender未給者依繪圖裝置, 有給者依所給; 精簡繪圖關閉邊緣平滑, 其餘建立設定不變', async function() {
            let rs = []
            let others = new Set()
            for (let name of ['SwiftShader', 'ANGLE (NVIDIA)', null]) {
                for (let useLiteRender of [undefined, null, 'x', true, false]) {
                    let p = await open({ useLiteRender }, name)
                    let { antialias, ...rest } = p.renderer.opt
                    others.add(JSON.stringify(Object.keys(rest)))
                    let s = p.ev.getRenderStats()
                    assert.equal(s.lite, !antialias)
                    assert.equal(s.isSoftware, name === 'SwiftShader')
                    assert.equal(s.device, name || '')
                    rs.push(antialias)
                    p.ev.dispose()
                }
            }
            assert.deepEqual(rs, [
                false, false, false, false, true,
                true, true, true, false, true,
                true, true, true, false, true,
            ])
            assert.equal(others.size, 1)
        })

        it('[繪-8] useMoveLod未給者隨精簡繪圖, 有給者依所給', async function() {
            for (let [useLiteRender, useMoveLod, want] of [[true, undefined, 1], [true, false, 0], [true, null, 1], [false, undefined, 0], [false, true, 1], [false, 'x', 0]]) {
                let lod = setLod()
                try {
                    let p = await open({ useLiteRender, useMoveLod }, 'ANGLE (NVIDIA)')
                    await tick(30)
                    assert.equal(lod.calls.length, want, `${useLiteRender} ${useMoveLod}`)
                    p.ev.dispose()
                }
                finally {
                    lod.restore()
                }
            }
        })

        it('getRenderStats: 繪圖之現況, 銷毀後為null', async function() {
            let p = await open({ useLiteRender: true }, 'llvmpipe')
            p.renderer.info.render = { calls: 5, triangles: 12, frame: 9 }
            assert.deepEqual(p.ev.getRenderStats(), { device: 'llvmpipe', isSoftware: true, lite: true, lod: false, calls: 5, triangles: 12 })
            p.ev.dispose()
            assert.equal(p.ev.getRenderStats(), null)
        })

    })

    describe('簡化之分配與計算', function() {

        it('[繪-8] 總數不逾上限者皆不簡化; 逾者小模型保留, 其餘依比例分配且各有下限', function() {
            assert.deepEqual([confLod.numTotal, confLod.numMin, confLod.numKeep, confLod.ratioRange], [50000, 2000, 1000, 0.01])
            assert.deepEqual(calcLodNums([]), [])
            assert.deepEqual(calcLodNums([50000]), [null])
            assert.deepEqual(calcLodNums([30000, 20000]), [null, null])
            assert.deepEqual(calcLodNums([50001]), [50000])
            assert.deepEqual(calcLodNums([1000000]), [50000])
            assert.deepEqual(calcLodNums([300000, 100000]), [37500, 12500])
            assert.deepEqual(calcLodNums([300000, 2000, 100000, 500]), [35625, null, 11875, null])
            assert.deepEqual(calcLodNums([1000000, 2001]), [49900, 2000]) //依比例者不足下限
            assert.deepEqual(calcLodNums(Array(40).fill(2000)), Array(40).fill(null)) //皆為小模型
            assert.deepEqual(calcLodNums([...Array(40).fill(2000), 100000]).slice(-1), [2000]) //小模型已逾總數
        })

        describe('產物', function() {

            let restore = null
            let gen = null
            before(async function() {
                restore = installWorker()
                gen = await loadProduct('workerLod')
            })
            afterEach(function() {
                setExtra('')
            })
            after(async function() {
                await until(() => workers.every((w) => w.terminated))
                restore()
            })
            let run = async(...args) => {
                let w = gen()
                let errs = []
                w.on('error', (err) => errs.push(err))
                try {
                    return await w.main(...args)
                }
                finally {
                    w.terminate()
                    assert.deepEqual(errs, [])
                }
            }
            let conf = { ratioRange: 0.01, numKeep: 1000 }

            it('[繪-7][LW10] 簡化後之三角形數不逾目標, 頂點皆取自原模型, 各軸範圍與原模型相近; 送入之陣列不變', async function() {
                for (let [n, num, Type] of [[20000, 5000, Uint16Array], [200000, 150000, Uint32Array]]) {
                    let { points, conn } = genBigModel(n)
                    let olds = [points.slice(), conn.slice()]
                    let r = await run(points, conn, num, conf)
                    assert.equal(r.isReady, true)
                    let { map, index } = r.data
                    assert.ok(index instanceof Type)
                    assert.ok(index.length <= num * 3 && index.length > num * 3 * 0.8 && index.length % 3 === 0, String(index.length))
                    assert.equal(new Set(map).size, map.length)
                    assert.ok(map.every((v) => v < points.length / 3))
                    assert.equal(new Set(index).size, map.length) //無多餘之頂點
                    assert.ok(index.every((v) => v < map.length))
                    let box = (ks) => [0, 1, 2].flatMap((k) => ks.reduce(([a, b], i) => [Math.min(a, points[i * 3 + k]), Math.max(b, points[i * 3 + k])], [Infinity, -Infinity]))
                    let a = box(Array.from({ length: points.length / 3 }, (v, i) => i))
                    let b = box(Array.from(map))
                    let tol = Math.hypot(a[1] - a[0], a[3] - a[2], a[5] - a[4]) * 0.01
                    assert.ok(a.every((v, i) => Math.abs(v - b[i]) <= tol), JSON.stringify([a, b]))
                    assert.ok(Buffer.from(points.buffer).equals(Buffer.from(olds[0].buffer)) && Buffer.from(conn.buffer).equals(Buffer.from(olds[1].buffer)))
                }
            })

            it('[繪-7][LW10] 薄層或突出部分將消失者、所餘三角形過少者不採用', async function() {
                let { points, conn } = genBigModel(20000)
                assert.ok((await run(points, conn, 5000, conf)).data)

                //一片平坦之格網上突起一點, 簡化後該點消失而z之範圍改變
                let flat = points.map((v, i) => i % 3 === 2 ? 0 : v)
                flat[(50 * 101 + 50) * 3 + 2] = 30 //範圍盒對角線之2.3%
                let nKeep = { ratioRange: 0.01, numKeep: 1 }
                let r = await run(flat, conn, 2, nKeep)
                assert.deepEqual(r, { isReady: true, data: null })
                assert.ok((await run(flat, conn, 2, { ratioRange: 1, numKeep: 1 })).data) //只因範圍而不採用

                assert.equal((await run(points, conn, 900, conf)).data, null)
                assert.ok((await run(points, conn, 900, { ...conf, numKeep: 100 })).data)
            })

            it('[敗-3][LW3] 不支援WebAssembly或被拒者回報不可用, 不成為未處理之拒絕', async function() {
                let { points, conn } = genBigModel(2000)
                for (let code of ['delete globalThis.WebAssembly', 'WebAssembly.instantiate = () => Promise.reject(new Error("refused"))']) {
                    setExtra(code)
                    assert.deepEqual(await run(points, conn, 100, conf), { isReady: false, data: null }, code)
                }
            })

        })

    })

    describe('移動中之繪製', function() {

        let lod = null
        afterEach(function() {
            lod.restore()
            lod = null
        })

        //open, 建立已算完簡化模型之圖台, 回傳{ p, logs, frame }; frame執行一幀, isUpdated為控制器該幀是否更新
        let open = async(opt = {}, { items, fun, isReady = true } = {}) => {
            lod = setLod(fun)
            let p = await createPlot({ useMoveLod: true, ...opt }, { items })
            if (isReady) {
                await until(() => lod.made.length === p.meshs().length && lod.made.every((w) => w.nTerminate === 1))
                await tick()
            }
            let logs = watch(p)
            let frame = async(isUpdated) => {
                logs.length = 0
                p.controls().isUpdated = isUpdated
                p.frame()
                await tick()
                return [...logs]
            }
            return { p, logs, frame }
        }
        let press = (p, action = ACTION.ROTATE) => {
            p.controls().send('controlstart', action)
            p.controls().send('control', action)
        }

        it('[繪-9] 靜置: 設定改變所引起之重繪為完整模型; 未更新者不畫', async function() {
            let { p, logs, frame } = await open()
            assert.deepEqual(await frame(false), [])
            p.ev.setMeshColor(0, '#ff0000')
            await tick()
            assert.deepEqual(logs, [full()])
            assert.equal(p.ev.getRenderStats().lod, false)
            p.ev.dispose()
        })

        it('[繪-9][繪-10] 拖曳(滑鼠與觸控): 移動中與放開後之滑行為簡化模型且標註不排序, 結束後畫完整模型一次', async function() {
            let { p, frame } = await open()
            for (let action of [ACTION.ROTATE, ACTION.OFFSET, ACTION.TOUCH_ROTATE, ACTION.TOUCH_DOLLY_OFFSET]) {
                press(p, action)
                assert.deepEqual(await frame(true), [lite()])
                assert.equal(p.ev.getRenderStats().lod, true)
                assert.deepEqual(await frame(true), [lite()])
                p.controls().send('controlend', action)
                assert.deepEqual(await frame(true), [lite()]) //滑行
                assert.deepEqual(await frame(false), [full()])
                assert.equal(p.ev.getRenderStats().lod, false)
                assert.deepEqual(await frame(false), []) //只畫一次
            }
            p.ev.dispose()
        })

        it('[繪-9] 滾輪只有control事件: 移動中為簡化模型, 結束後畫完整模型一次', async function() {
            let { p, frame } = await open()
            for (let i = 0; i < 2; i++) {
                p.controls().send('control', ACTION.NONE)
                assert.deepEqual(await frame(true), [lite()])
                p.controls().send('control', ACTION.NONE)
                assert.deepEqual(await frame(true), [lite()])
                assert.deepEqual(await frame(false), [full()])
                assert.deepEqual(await frame(false), [])
            }
            p.ev.dispose()
        })

        it('[繪-9] 按住不動: 不切換為完整模型, 期間由程式改變顏色、剖面者仍以簡化模型繪製; 放開後畫完整模型一次', async function() {
            let { p, logs, frame } = await open()
            press(p)
            await frame(true)
            for (let i = 0; i < 3; i++) {
                assert.deepEqual(await frame(false), [])
            }
            for (let fun of [() => p.ev.setMeshColor(0, '#00ff00'), () => p.ev.addSlice({ type: 'x' })]) {
                logs.length = 0
                fun()
                await tick()
                assert.deepEqual(logs, [lite()])
            }
            p.controls().send('controlend')
            assert.deepEqual(await frame(false), [full()])
            assert.deepEqual(await frame(false), [])
            p.ev.dispose()
        })

        it('[繪-9] 按下即放開而未移動者: 不多畫', async function() {
            let { p, frame } = await open()
            p.controls().send('controlstart', ACTION.ROTATE)
            p.controls().send('controlend', ACTION.ROTATE)
            assert.deepEqual(await frame(false), [])
            p.ev.dispose()
        })

        it('[繪-9] 視窗失去焦點: 視為放開, 停止後畫完整模型; 其後仍有移動者再次進入移動中', async function() {
            let { p, frame } = await open()
            let win = globalThis.document.defaultView
            press(p)
            await frame(true)
            win.dispatch('blur')
            assert.equal(p.controls().numCancel, 1) //控制器所留之指標一併放掉
            assert.deepEqual(await frame(true), [lite()])
            assert.deepEqual(await frame(false), [full()])
            p.controls().send('control', ACTION.ROTATE)
            assert.deepEqual(await frame(true), [lite()])
            assert.deepEqual(await frame(false), [full()])
            let n = win.countListeners('blur')
            p.ev.dispose()
            assert.equal(win.countListeners('blur'), n - 1)
        })

        it('[繪-8] getRenderStats之lod: 移動中而有簡化模型者皆隱藏時為false', async function() {
            let { p, frame } = await open()
            press(p)
            await frame(true)
            assert.equal(p.ev.getRenderStats().lod, true)
            p.ev.setMeshVisible(0, false)
            await frame(true)
            assert.equal(p.ev.getRenderStats().lod, false)
            p.ev.setMeshVisible(0, true)
            await frame(true)
            assert.equal(p.ev.getRenderStats().lod, true)
            p.ev.dispose()
        })

        it('[繪-9] 程式設視角、重設視角、改尺寸: 皆為完整模型', async function() {
            let { p, logs, frame } = await open()
            for (let fun of [() => p.ev.setCameraViewAngle(10, 20), () => p.ev.resetView(), () => p.ev.resize()]) {
                logs.length = 0
                fun()
                await tick()
                assert.ok(logs.length > 0)
                assert.ok(logs.every((v) => v.sort && v.ns[0] === NF), JSON.stringify(logs))
                assert.deepEqual(await frame(true), [full()]) //控制器趨近該視角之過程
                assert.deepEqual(await frame(false), [])
            }
            p.ev.dispose()
        })

        it('[繪-9] 拖曳中重建控制器: 歸為靜止而畫完整模型, 新控制器之拖曳照常', async function() {
            let { p, logs, frame } = await open()
            press(p)
            await frame(true)
            logs.length = 0
            let old = p.controls()
            p.ev.setCameraType('orthographic')
            await tick()
            assert.notEqual(p.controls(), old)
            assert.deepEqual(logs, [full()])
            assert.deepEqual(await frame(false), [])
            press(p)
            assert.deepEqual(await frame(true), [lite()])
            p.controls().send('controlend')
            assert.deepEqual(await frame(false), [full()])
            p.ev.dispose()
        })

        it('[繪-9] 拖曳中重建控制器後以滾輪移動: 不沿用先前之按住, 停止後畫完整模型', async function() {
            let { p, frame } = await open()
            press(p)
            await frame(true)
            p.ev.setCameraType('orthographic')
            await tick()
            p.controls().send('control', ACTION.NONE)
            assert.deepEqual(await frame(true), [lite()])
            assert.deepEqual(await frame(false), [full()])
            p.ev.dispose()
        })

        it('[繪-9] 自動旋轉: 開啟期間為簡化模型, 關閉後畫完整模型一次', async function() {
            let { p, frame } = await open()
            p.ev.setUseAutoRotate(true)
            assert.deepEqual(await frame(true), [lite()])
            assert.deepEqual(await frame(false), [lite()])
            p.ev.setUseAutoRotate(false)
            assert.deepEqual(await frame(false), [full()])
            assert.deepEqual(await frame(false), [])

            //關閉後之首格控制器仍有更新者
            p.ev.setUseAutoRotate(true)
            await frame(true)
            p.ev.setUseAutoRotate(false)
            assert.deepEqual(await frame(true), [full()])
            assert.deepEqual(await frame(false), [])
            p.ev.dispose()
        })

        it('[繪-9] 自動旋轉中拖曳並放開: 仍為移動中', async function() {
            let { p, frame } = await open({ useAutoRotate: true })
            press(p)
            assert.deepEqual(await frame(true), [lite()])
            p.controls().send('controlend')
            assert.deepEqual(await frame(false), [lite()])
            p.ev.dispose()
        })

        it('[繪-2][LW9] 移動中呼叫render(): 該次為完整模型且標註排序, 下一格仍為簡化模型', async function() {
            let { p, logs, frame } = await open()
            press(p)
            await frame(true)
            logs.length = 0
            p.ev.render()
            assert.deepEqual(logs, [full()])
            assert.deepEqual(await frame(true), [lite()])
            p.ev.dispose()
        })

        it('[敗-4][LW9] 移動中WebGL內容復原: 該次為完整模型', async function() {
            let { p, logs, frame } = await open()
            press(p)
            await frame(true)
            logs.length = 0
            p.renderer.domElement.dispatch('webglcontextlost')
            p.renderer.domElement.dispatch('webglcontextrestored')
            await tick()
            assert.deepEqual(logs, [full()])
            assert.deepEqual(await frame(true), [lite()])
            p.ev.dispose()
        })

        it('[繪-9] 批次更新中: 期間不畫, 結束時依當下是否移動', async function() {
            let { p, logs, frame } = await open()
            for (let isHold of [true, false]) {
                press(p)
                await frame(true)
                p.ev.beginBatchUpdate()
                assert.deepEqual(await frame(true), [])
                p.controls().send(isHold ? 'control' : 'controlend')
                assert.deepEqual(await frame(false), [])
                logs.length = 0
                p.ev.endBatchUpdate()
                await tick()
                assert.deepEqual(logs, [isHold ? lite() : full()])
                p.controls().send('controlend')
                await frame(false)
            }
            p.ev.dispose()
        })

        it('[繪-9] 移動中銷毀: 其後不畫, 簡化模型已釋放', async function() {
            let { p, frame, logs } = await open()
            let geos = new Set()
            let old = p.renderer.render
            p.renderer.render = function(scene, ...args) {
                scene.traverse((x) => x.isMesh && x.name && geos.add(x.geometry))
                return old.call(this, scene, ...args)
            }
            press(p)
            await frame(true)
            assert.equal(geos.size, 1)
            let n = 0
            geos.forEach((g) => g.addEventListener('dispose', () => n++))
            let c = p.controls()
            p.ev.dispose()
            assert.equal(n, 1)
            logs.length = 0
            c.send('controlend')
            globalThis.document.defaultView.dispatch('blur')
            await tick()
            assert.deepEqual(logs, [])
        })

        it('[繪-12][LW9] 移動中之點選、範圍、剖面與模型資訊取自完整模型; 簡化模型之頂點隨正規化更新', async function() {
            let { p, frame } = await open({}, { items: [cube(), { ...cube(), name: 'b' }] })
            let get = () => [p.ev.getMeshsInfor().map((m) => ({ ...m, geometry: undefined })), p.ev.getSliceBounds(), p.meshs().map((m) => m.geometry.getIndex().count)]
            let a = JSON.stringify(get())
            press(p)
            assert.deepEqual(await frame(true), [lite(2)])
            assert.equal(JSON.stringify(get()), a)
            p.lookAtMesh()
            p.pointer('pointerdown')
            p.pointer('pointerup')
            assert.equal(p.clicks.length, 1)

            //第3個模型改變正規化之比例, 前兩個模型之簡化模型須隨之更新
            await p.ev.addMesh({ ...far(), name: 'c' })
            let got = watchPos(p)
            await until(() => lod.made.length >= 5 && lod.made.every((w) => w.nTerminate === 1))
            await tick()
            press(p)
            assert.deepEqual(await frame(true), [lite(3)])
            assert.deepEqual(got(), p.meshs().map((m) => Array.from(m.geometry.getAttribute('position').array.slice(0, 9))))
            p.ev.resetView({ onlyVisible: true })
            p.ev.setMeshVisible(2, false)
            p.ev.resetView({ onlyVisible: true })
            press(p)
            assert.deepEqual(await frame(true), [lite(3)])
            assert.deepEqual(got(), p.meshs().map((m) => Array.from(m.geometry.getAttribute('position').array.slice(0, 9))))
            p.ev.dispose()
        })

        it('[LW4] 尚未算完者移動中畫完整模型且標註不排序, 停止後恢復排序; 簡化於首次繪製之後才開始', async function() {
            let release = null
            let fun = () => new Promise((resolve) => {
                release = resolve
            })
            let { p, frame } = await open({}, { isReady: false, fun })
            let nDraw = p.renderer.nRender
            assert.ok(nDraw > 0)
            await until(() => lod.calls.length === 1)
            press(p)
            assert.deepEqual(await frame(true), [{ ns: [NF], sort: false }])
            assert.equal(p.ev.getRenderStats().lod, false)
            release({ isReady: true, data: { map: Uint32Array.from([0, 1, 2]), index: Uint16Array.from([0, 1, 2]) } })
            await tick()
            assert.deepEqual(await frame(true), [lite()])
            p.controls().send('controlend')
            assert.deepEqual(await frame(false), [full()])
            p.ev.dispose()
        })

        it('[敗-3] 不能簡化者移動中畫完整模型, 不發警告', async function() {
            for (let fun of [async() => ({ isReady: false, data: null }), async() => ({ isReady: true, data: null }), () => Promise.reject(new Error('x'))]) {
                let { p, frame } = await open({}, { fun })
                let warns = []
                p.ev.on('warn', (msg) => warns.push(msg))
                press(p)
                assert.deepEqual(await frame(true), [{ ns: [NF], sort: false }])
                p.controls().send('controlend')
                assert.deepEqual(await frame(false), [full()])
                assert.deepEqual(warns, [])
                p.ev.dispose()
                lod.restore()
            }
        })

        it('[敗-3] 不能建立執行緒者同樣畫完整模型', async function() {
            let { p, frame } = await open({}, { isReady: false })
            delete reg.genWorkers.lod
            await tick(20)
            press(p)
            assert.equal((await frame(true))[0].ns[0], NF)
            p.ev.dispose()
        })

    })

    describe('設定與模型之改變', function() {

        let lod = null
        beforeEach(function() {
            lod = setLod()
        })
        afterEach(function() {
            lod.restore()
        })

        //settle, 等目前所起之執行緒皆結束
        let settle = async(n) => {
            await until(() => lod.made.length === n && lod.made.every((w) => w.nTerminate === 1), String(n))
            await tick()
        }

        it('[LW14] useMoveLod執行中改為停用者釋放簡化模型並畫完整模型, 改為啟用者補算', async function() {
            let p = await createPlot({ useMoveLod: true })
            await settle(1)
            let logs = watch(p)
            let geos = new Set()
            let old = p.renderer.render
            p.renderer.render = function(scene, ...args) {
                scene.traverse((x) => x.isMesh && x.name && geos.add(x.geometry))
                return old.call(this, scene, ...args)
            }
            let frame = async() => {
                logs.length = 0
                p.controls().isUpdated = true
                p.frame()
                await tick()
                return logs[0]
            }
            p.controls().send('controlstart', ACTION.ROTATE)
            assert.deepEqual(await frame(), lite())
            let n = 0
            geos.forEach((g) => g.addEventListener('dispose', () => n++))
            p.ev.setUseMoveLod(false)
            assert.equal(n, 1)
            assert.deepEqual(await frame(), full())
            await tick(20)
            assert.equal(lod.made.length, 1)
            p.ev.setUseMoveLod(true)
            await settle(2)
            assert.deepEqual(await frame(), lite())

            //null者隨精簡繪圖(此處未啟用)
            p.ev.setUseMoveLod(null)
            assert.deepEqual(await frame(), full())
            p.ev.dispose()
        })

        it('[LW9] 模型移除或取代者其簡化模型立即釋放, 計算中者終止; 增加者重新分配', async function() {
            let p = await createPlot({ useMoveLod: true })
            await settle(1)
            assert.deepEqual(lod.calls[0].slice(2), [6, { ratioRange: 0.01, numKeep: 1000 }])
            assert.deepEqual([lod.calls[0][0].length, lod.calls[0][1].length], [8 * 3, 12 * 3])
            await p.ev.addMesh({ ...cube(), name: 'b' }) //兩個模型各3
            await settle(3)
            assert.deepEqual(lod.calls.slice(1).map((v) => v[2]), [3, 3])
            await p.ev.setMeshs([{ ...cube(), name: 'c' }])
            await settle(4)
            assert.equal(lod.calls[3][2], 6)
            p.ev.setMeshColor(0, '#ff0000') //未改變模型者不重算
            await tick(20)
            assert.equal(lod.made.length, 4)
            p.ev.cleanMeshs()
            await tick(20)
            assert.equal(lod.made.length, 4)
            p.ev.dispose()
        })

        it('[繪-12] 加入模型而既有模型之分配不變者, 沿用其簡化模型且頂點隨正規化更新', async function() {
            confLod.numTotal = 4 //兩個與三個模型時, 各模型皆為下限2
            let p = await createPlot({ useMoveLod: true }, { items: [cube(), { ...cube(), name: 'b' }] })
            await settle(2)
            await p.ev.addMesh({ ...far(), name: 'c' })
            await settle(3) //只計算新加入者
            let got = watchPos(p)
            let logs = watch(p)
            p.controls().send('controlstart', ACTION.ROTATE)
            p.controls().isUpdated = true
            p.frame()
            await tick()
            assert.deepEqual(logs, [lite(3)])
            assert.deepEqual(got(), p.meshs().map((m) => Array.from(m.geometry.getAttribute('position').array.slice(0, 9))))
            p.ev.dispose()
        })

        it('[LW5] 同時簡化之執行緒整頁至多1個, 其餘依序', async function() {
            let ends = []
            lod.restore()
            lod = setLod(() => new Promise((resolve) => ends.push(resolve)))
            let open = () => createPlot({ useMoveLod: true }, { items: [cube(), { ...cube(), name: 'b' }] })
            let ps = [await open(), await open()]
            for (let n of [1, 2, 3, 4]) {
                await until(() => ends.length === n, String(n))
                await tick(20)
                assert.deepEqual([lod.made.length, lod.made.filter((w) => w.nTerminate === 0).length], [n, 1])
                ends[n - 1]({ isReady: false, data: null })
            }
            ps.forEach((p) => p.ev.dispose())
        })

        it('[LW8] 計算中被中止者不成為未處理之拒絕', async function() {
            let errs = []
            let onErr = (err) => errs.push(String(err))
            process.on('unhandledRejection', onErr)
            try {
                lod.restore()
                lod = setLod(() => new Promise(() => {}))
                let p = await createPlot({ useMoveLod: true })
                await until(() => lod.calls.length === 1)
                p.ev.dispose()
                await until(() => lod.made[0].nTerminate === 1)
                await tick(20)
            }
            finally {
                process.off('unhandledRejection', onErr)
            }
            assert.deepEqual(errs, [])
        })

        it('[敗-2] 簡化之時限隨模型大小增加', async function() {
            let olds = { ...confWorker }
            let p = null
            try {
                Object.assign(confWorker, { timeout: 40, timeoutPer10MB: 1e8 }) //每100位元組加1秒
                lod.restore()
                lod = setLod(() => new Promise((resolve) => {
                    setTimeout(() => resolve({ isReady: true, data: { map: Uint32Array.from([0, 1, 2]), index: Uint16Array.from([0, 1, 2]) } }), 150)
                }))
                p = await createPlot({ useMoveLod: true })
                await settle(1)
            }
            finally {
                Object.assign(confWorker, olds)
            }
            let logs = watch(p)
            p.controls().send('controlstart', ACTION.ROTATE)
            p.controls().isUpdated = true
            p.frame()
            await tick()
            assert.deepEqual(logs, [lite()])
            p.ev.dispose()
        })

        it('[LW8] 計算中被清空或銷毀者, 其執行緒立即終止', async function() {
            for (let name of ['cleanMeshs', 'dispose']) {
                lod.restore()
                lod = setLod(() => new Promise(() => {}))
                let p = await createPlot({ useMoveLod: true })
                await until(() => lod.calls.length === 1)
                p.ev[name]()
                await tick()
                assert.equal(lod.made[0].nTerminate, 1, name)
                p.ev.dispose()
            }
        })

    })

    describe('簡化模型之停用', function() {

        let olds = { ...confLod }
        beforeEach(function() {
            Object.assign(confLod, { numTotal: 1, numMin: 1 })
        })
        afterEach(function() {
            Object.assign(confLod, olds)
        })

        //open, 一個模型(2個三角形)與其簡化模型之管理; 執行緒待answer呼叫才回傳, 每次更新簡化模型之頂點時呼叫onSync
        let open = (onSync = () => {}) => {
            let geometry = new THREE.BufferGeometry()
            geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0]), 3))
            geometry.setIndex([0, 1, 2, 1, 3, 2])
            geometry.computeBoundingBox()
            geometry.computeBoundingSphere()
            let mesh = { geometry, visible: true }
            keepOriginal(mesh)
            let clone = geometry.boundingSphere.clone
            geometry.boundingSphere.clone = function() {
                onSync()
                return clone.call(this)
            }
            let o = { answer: null }
            let main = () => new Promise((resolve) => {
                o.answer = () => resolve({ isReady: true, data: { map: Uint32Array.from([0, 1, 2]), index: Uint16Array.from([0, 1, 2]) } })
            })
            o.lods = createLods(() => [mesh], async() => () => ({ on: () => {}, terminate: () => {}, main }))
            return o
        }

        it('[LW8] 計算結束至建立簡化模型之間被停用者, 其後不建立', async function() {
            let ns = { before: 0, after: 0 }
            for (let k = 0; k < 30; k++) { //於執行緒回傳後第k個微任務停用
                let isOff = false
                let o = open(() => ns[isOff ? 'after' : 'before']++)
                o.lods.setEnabled(true)
                o.lods.flush()
                await until(() => o.answer !== null, 'answer')
                o.answer()
                for (let i = 0; i < k; i++) {
                    await null
                }
                isOff = true
                o.lods.setEnabled(false)
                await tick()
            }
            assert.equal(ns.after, 0)
            assert.ok(ns.before > 0 && ns.before < 30, String(ns.before)) //停用之時點確有建立之前與之後者
        })

        it('[LW8] 已排定重新分配而尚未執行者, 停用或銷毀後不留計時器; 再啟用者照常計算', async function() {
            let count = () => process.getActiveResourcesInfo().filter((v) => v === 'Timeout').length
            for (let stop of [(lods) => lods.setEnabled(false), (lods) => lods.dispose()]) {
                let o = open()
                let n = count()
                o.lods.setEnabled(true)
                o.lods.flush()
                assert.equal(count(), n + 1)
                stop(o.lods)
                assert.equal(count(), n)
                await tick()
                assert.equal(o.answer, null)

                o.lods.setEnabled(true)
                o.lods.flush()
                await until(() => o.answer !== null, 'answer')
                o.answer()
                await tick()
                let num = null
                o.lods.draw(() => {
                    num = 1
                })
                assert.equal(num, 1)
                o.lods.dispose()
            }
        })

    })

    describe('平移之平滑時間', function() {

        //規格繪-13: 平移按住期間0.02, 放開後0.125; 旋轉、滾輪一律0.125; 不論是否精簡繪圖
        let pans = ['OFFSET', 'TOUCH_OFFSET', 'TOUCH_DOLLY_OFFSET']
        let open = async() => {
            let p = await createPlot({})
            return { p, now: () => p.controls().draggingSmoothTime }
        }

        it('[繪-13][LW12] 平移動作按住期間為0.02, 放開恢復0.125; 其他動作一律0.125', async function() {
            assert.deepEqual(confMove, { smoothTime: 0.125, smoothTimePan: 0.02 })
            let { p, now } = await open()
            assert.equal(now(), 0.125)
            for (let [name, action] of Object.entries(ACTION)) {
                let want = pans.includes(name) ? 0.02 : 0.125
                p.controls().send('controlstart', action)
                assert.equal(now(), want, name)
                p.controls().send('control', action)
                assert.equal(now(), want, name)
                p.controls().send('controlend', action)
                assert.equal(now(), 0.125, name)
            }
            p.ev.dispose()
        })

        it('[繪-13] 滾輪(未按住)、按住期間改變動作、失去焦點、重建控制器', async function() {
            let { p, now } = await open()
            p.controls().send('control', ACTION.OFFSET) //未按住
            assert.equal(now(), 0.125)

            //觸控由單指旋轉改為兩指
            p.controls().send('controlstart', ACTION.TOUCH_ROTATE)
            assert.equal(now(), 0.125)
            p.controls().send('control', ACTION.TOUCH_DOLLY_OFFSET)
            assert.equal(now(), 0.02)
            p.controls().send('control', ACTION.TOUCH_ROTATE)
            assert.equal(now(), 0.125)
            p.controls().send('controlend')

            p.controls().send('controlstart', ACTION.OFFSET)
            assert.equal(now(), 0.02)
            globalThis.document.defaultView.dispatch('blur')
            assert.equal(now(), 0.125)

            p.controls().send('controlstart', ACTION.OFFSET)
            let old = p.controls()
            p.ev.setCameraType('orthographic')
            assert.notEqual(p.controls(), old)
            assert.equal(now(), 0.125)
            p.controls().send('controlstart', ACTION.OFFSET)
            assert.equal(now(), 0.02)
            p.controls().send('controlend', ACTION.OFFSET)
            assert.equal(now(), 0.125)
            p.ev.dispose()
        })

        //openReal, 真控制器與其移動狀態(hasMove為false者不掛), 指標由send送出, step(n)前進n格(每格1/60秒)
        let openReal = (hasMove = true) => {
            CameraControls.install({ THREE })
            let doc = new EventTarget()
            let el = Object.assign(new EventTarget(), {
                style: {},
                ownerDocument: doc,
                setAttribute: () => {},
                removeAttribute: () => {},
                getBoundingClientRect: () => ({ left: 0, top: 0, width: 400, height: 300 }),
            })
            let camera = new THREE.PerspectiveCamera(35, 4 / 3, 0.1, 1000)
            camera.position.set(0, 0, 5)
            let controls = new CameraControls(camera, el)
            controls.mouseButtons.right = ACTION.OFFSET
            let move = createMoveState(ACTION.OFFSET)
            if (hasMove) {
                move.bind(controls)
            }
            let at = 100
            let send = (type, button, buttons) => (type === 'pointerdown' ? el : doc).dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { pointerType: 'mouse', pointerId: 1, button, buttons, clientX: at, clientY: at }))
            let step = (n) => Array.from({ length: n }).forEach(() => controls.update(1 / 60))
            let drag = (button, buttons, num = 5) => { //按下後每格移動12px, 共num格
                send('pointerdown', button, buttons)
                for (let i = 0; i < num; i++) {
                    at += 12
                    send('pointermove', button, buttons)
                    step(1)
                }
            }
            let offset = () => controls.getFocalOffset(null, false).toArray()
            let angle = () => camera.position.toArray()
            return { controls, move, drag, step, offset, angle, up: (button) => send('pointerup', button, 0) }
        }
        let dist = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]))
        describe('放開後', function() {
            let old = globalThis.DOMRect
            before(function() {
                globalThis.DOMRect = class {} //真控制器建構時取用
            })
            after(function() {
                globalThis.DOMRect = old
            })

            it('[繪-13] 平移於放開當下即到達其目標, 其後不再移動', function() {
                let o = openReal()
                o.drag(2, 2)
                let want = o.controls.getFocalOffset(null, true).toArray()
                assert.ok(dist(want, [0, 0, 0]) > 0.1) //確有平移
                assert.ok(dist(o.offset(), want) > 1e-4) //放開前尚未到達
                o.up(2)
                assert.ok(dist(o.offset(), want) < 1e-12)
                o.step(60)
                assert.ok(dist(o.offset(), want) < 1e-12)
                assert.equal(o.move.isMoving(), true)
                o.move.settle()
                assert.equal(o.move.isMoving(), false)
                o.controls.dispose()
            })

            it('[繪-13] 旋轉於放開後照舊緩和, 過程與未掛移動狀態者相同', function() {
                let play = (hasMove) => {
                    let o = openReal(hasMove)
                    o.drag(0, 1)
                    o.up(0)
                    let ps = [o.angle()]
                    for (let i = 0; i < 30; i++) {
                        o.step(1)
                        ps.push(o.angle())
                    }
                    o.controls.dispose()
                    return ps
                }
                let ps = play(true)
                assert.ok(dist(ps[0], ps[30]) > 1e-3) //放開後仍有移動
                assert.deepEqual(ps, play(false))
            })

            it('[繪-13] 旋轉尚在緩和時平移並放開者, 放開當下只有平移到達目標, 旋轉與遠近之現值及目標皆不變', function() {
                let o = openReal()
                o.drag(0, 1)
                o.up(0)
                o.drag(2, 2, 1)
                let get = (isEnd) => {
                    let { theta, phi, radius } = o.controls.getSpherical(null, isEnd)
                    return [theta, phi, radius]
                }
                let [now, end] = [get(false), get(true)]
                assert.ok(dist(now, end) > 0.1) //旋轉確尚未到達
                o.up(2)
                assert.deepEqual([get(false), get(true)], [now, end])
                assert.ok(dist(o.offset(), o.controls.getFocalOffset(null, true).toArray()) < 1e-12)
                o.controls.dispose()
            })
        })

        it('[繪-13] 平移中之各種結束皆立即到達目標: 放開、改為其他動作、失去焦點; 旋轉與滾輪不改變平移量, 重建控制器者新控制器不受影響', async function() {
            let { p } = await open()
            let start = (action) => {
                let c = p.controls()
                c.focalOffset = [1, 2, 3]
                c.focalOffsetEnd = [4, 5, 6]
                c.send('controlstart', action)
                return c
            }
            let rows = [
                ['放開', ACTION.OFFSET, (c) => c.send('controlend', 0), [4, 5, 6]],
                ['改為其他動作', ACTION.TOUCH_DOLLY_OFFSET, (c) => c.send('control', ACTION.TOUCH_ROTATE), [4, 5, 6]],
                ['失去焦點', ACTION.OFFSET, () => globalThis.document.defaultView.dispatch('blur'), [4, 5, 6]],
                ['按住中', ACTION.OFFSET, (c) => c.send('control', ACTION.OFFSET), [1, 2, 3]],
                ['旋轉', ACTION.ROTATE, (c) => c.send('controlend', 0), [1, 2, 3]],
                ['滾輪', ACTION.ZOOM, (c) => c.send('control', ACTION.ZOOM), [1, 2, 3]],
            ]
            for (let [name, action, fun, want] of rows) {
                let c = start(action)
                fun(c)
                assert.deepEqual(c.focalOffset, want, name)
                assert.deepEqual(c.focalOffsetEnd, [4, 5, 6], name)
                c.send('controlend', 0)
            }
            let c = start(ACTION.OFFSET)
            p.ev.setCameraType('orthographic')
            assert.ok(p.controls() !== c)
            assert.deepEqual([c.focalOffset, p.controls().focalOffset], [[1, 2, 3], [0, 0, 0]])
            p.ev.dispose()
        })

        it('[繪-9] 真控制器: 按住左鍵時失去焦點而未收到放開者, 其後按右鍵並放開仍發controlend; cancel於未按住時無作用', function() {
            CameraControls.install({ THREE })
            let old = globalThis.DOMRect
            globalThis.DOMRect = class {} //建構時取用
            let doc = new EventTarget()
            let el = Object.assign(new EventTarget(), {
                style: {},
                ownerDocument: doc,
                setAttribute: () => {},
                removeAttribute: () => {},
                getBoundingClientRect: () => ({ left: 0, top: 0, width: 400, height: 300 }),
            })
            let send = (target, type, button, buttons) => target.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { pointerType: 'mouse', pointerId: 1, button, buttons, clientX: 40, clientY: 40 }))
            let play = (isCancel) => {
                let controls = new CameraControls(new THREE.PerspectiveCamera(), el)
                controls.mouseButtons.right = ACTION.OFFSET
                let evs = []
                for (let name of ['controlstart', 'controlend']) {
                    controls.addEventListener(name, () => evs.push(name))
                }
                controls.cancel()
                send(el, 'pointerdown', 0, 1)
                if (isCancel) {
                    controls.cancel()
                }
                send(el, 'pointerdown', 2, 2)
                send(doc, 'pointerup', 2, 0)
                controls.dispose()
                return evs
            }
            try {
                assert.deepEqual(play(true), ['controlstart', 'controlend', 'controlstart', 'controlend'])
                assert.deepEqual(play(false), ['controlstart', 'controlstart']) //對照: 未清除者不發
            }
            finally {
                globalThis.DOMRect = old
            }
        })

    })

})
