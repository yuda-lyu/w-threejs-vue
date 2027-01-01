import assert from 'assert'
import { BufferGeometry, Float32BufferAttribute, Mesh, Raycaster, Vector2, Vector3 } from 'three'
import getOptReader from 'wsemi/src/getOptReader.mjs'
import { createPlot, cube, failImport, genPanel, loadPlot3d, until, urlPlot3d } from './tools/plot3dHarness.mjs'
import { genDoc, genPolys, daPts } from './tools/cmpVtpLoad.mjs'
import createFileServer from './tools/fileServer.mjs'


//於Node內執行真plot3d(只換掉須WebGL與DOM版面之部分, 見test/tools/plot3dHarness.mjs), 驗各set*函數之接線與點擊偵測
//規則帳本對應: sgud/rule/rulebook.md 之 R10(設定鍵)、R12(重繪出口、動畫)、R13(載入)、R18(各模型之個別設定)


//logOf, 執行fun期間印於主控台之內容
let logOf = async(fun) => {
    let logs = []
    let logOld = console.log
    console.log = (...a) => logs.push(a)
    try {
        await fun()
    }
    finally {
        console.log = logOld
    }
    return logs
}


//改前版ev物件之鍵集合(於1.0.141之原始碼上以同一harness取得)
let evKeys = ['_events', '_eventsCount', 'addMesh', 'addMeshs', 'beginBatchUpdate', 'cleanMeshs', 'dispose', 'endBatchUpdate', 'getCameraType', 'getCameraViewAngle', 'getMeshsInfor', 'getReady', 'getReadyError', 'getUseAutoRotate', 'getUseAxis', 'getUseHelperAxes', 'getUseHelperGrid', 'render', 'resetView', 'resize', 'setAutoRotateDeg']
    .concat(['X', 'Y', 'Z'].flatMap((A) => ['GridLineColor', 'GridLineWidth', 'LineColor', 'LineWidth', 'TickLabelColor', 'TickLabelDig', 'TickLabelDistance', 'TickLabelFontFamily', 'TickLabelFontSize', 'TickLineColor', 'TickLineLength', 'TickLineWidth', 'TickNum', 'Title', 'TitleColor', 'TitleDistance', 'TitleFontFamily', 'TitleFontSize'].map((s) => `setAxis${A}${s}`)))
    .concat(['setBackgroundColor', 'setCameraAzimuthAngle', 'setCameraFar', 'setCameraFov', 'setCameraNear', 'setCameraOrthographicRatio', 'setCameraPolarAngle', 'setCameraType', 'setCameraViewAngle', 'setHelperAxesLengthRatio', 'setHelperGridDensity', 'setHelperGridLengthRatio', 'setHelperGridPositionRatioZ', 'setLightAmbientColor', 'setLightDirectionColor', 'setLightDirectionIntensity', 'setLightDirectionPos', 'setLightPointColor', 'setLightPointDecay', 'setLightPointDistance', 'setLightPointIntensity', 'setLightPointPoss', 'setMeshColor', 'setMeshLabelText', 'setMeshLabelTextColor', 'setMeshLabelTextFontFamily', 'setMeshLabelTextFontSize', 'setMeshLabelVisible', 'setMeshVisible', 'setMeshs', 'setUseAutoRotate', 'setUseAxis', 'setUseHelperAxes', 'setUseHelperGrid', 'setUseLightAmbient', 'setUseLightDirection', 'setUseLightPoint'])


//剖面所增之鍵: 前六者為對外方法, setOptSlices、setSliceStyle與setSliceTexts供元件套用opt.slices、opt.sliceStyle與opt.sliceTexts
let evKeysSlice = ['addSlice', 'getSliceBounds', 'getSlices', 'removeSlice', 'setSlices', 'updateSlice', 'setOptSlices', 'setSliceStyle', 'setSliceTexts']


//精簡繪圖所增之鍵: getRenderStats為對外方法, setUseMoveLod供元件套用opt.useMoveLod
let evKeysLite = ['getRenderStats', 'setUseMoveLod']


//各鍵之非預設有效值, 其效果須可由場景、相機或控制器觀察到
let alt = {
    backgroundColor: '#ff0000',
    useHelperAxes: false,
    helperAxesLengthRatio: 2,
    useHelperGrid: false,
    helperGridLengthRatio: 3,
    helperGridDensity: 10,
    helperGridPositionRatioZ: -2,
    useLightAmbient: false,
    lightAmbientColor: '#ff0000',
    useLightPoint: true,
    lightPointPoss: [[1, 2, 3], [4, 5, 6]],
    lightPointColor: '#ff0000',
    lightPointIntensity: 7,
    lightPointDistance: 9,
    lightPointDecay: 1,
    useLightDirection: false,
    lightDirectionColor: '#ff0000',
    lightDirectionIntensity: 1,
    lightDirectionPos: [1, 2, 3],
    cameraType: 'orthographic',
    cameraFov: 60,
    cameraNear: 0.5,
    cameraFar: 500,
    cameraOrthographicRatio: 0.9,
    cameraAzimuthAngle: 10,
    cameraPolarAngle: 20,
    useAutoRotate: true,
    autoRotateDeg: 40,
    useAxis: true,
    //僅初始化(無set函數)
    cameraPos: [2, 3, 4],
    labelTextColor: '#ff0000',
    labelTextFontFamily: 'serif',
    labelTextFontSize: '2rem',
}
for (let A of ['X', 'Y', 'Z']) {
    Object.assign(alt, {
        [`axis${A}Title`]: 'Q',
        [`axis${A}TitleColor`]: '#ff0000',
        [`axis${A}TitleFontSize`]: '2rem',
        [`axis${A}TitleFontFamily`]: 'serif',
        [`axis${A}TitleDistance`]: 0.6,
        [`axis${A}LineColor`]: '#ff0000',
        [`axis${A}LineWidth`]: 3,
        [`axis${A}TickLineColor`]: '#ff0000',
        [`axis${A}TickLineWidth`]: 3,
        [`axis${A}TickLineLength`]: 0.2,
        [`axis${A}TickNum`]: 5,
        [`axis${A}TickLabelDistance`]: 0.3,
        [`axis${A}TickLabelDig`]: 3,
        [`axis${A}TickLabelColor`]: '#ff0000',
        [`axis${A}TickLabelFontSize`]: '2rem',
        [`axis${A}TickLabelFontFamily`]: 'serif',
        [`axis${A}GridLineColor`]: '#ff0000',
        [`axis${A}GridLineWidth`]: 3,
    })
}
let initOnly = ['cameraPos', 'labelTextColor', 'labelTextFontFamily', 'labelTextFontSize']


//各鍵觀察其效果所需之其他設定
let baseOf = (key) => {
    if (/^axis[XYZ]GridLineWidth$/.test(key)) {
        return { useAxis: true, [key.replace('Width', 'Color')]: '#00ff00' }
    }
    if (/^axis/.test(key)) {
        return { useAxis: true }
    }
    if (/^lightPoint/.test(key)) {
        return { useLightPoint: true }
    }
    if (key === 'cameraOrthographicRatio') {
        return { cameraType: 'orthographic' }
    }
    if (key === 'autoRotateDeg') {
        return { useAutoRotate: true }
    }
    return {}
}


//會被解析之顏色鍵(其餘顏色鍵只寫入CSS, 不檢測)
let isParsedColor = (key) => /^(background|lightAmbient|lightPoint|lightDirection|axis[XYZ](Line|TickLine|GridLine))Color$/.test(key)


//無效值(對任何鍵皆無效者, 加上依鍵種類之無效值)
let badOf = (key) => {
    let r = [null, undefined, NaN, {}]
    if (isParsedColor(key)) {
        r.push('', 'not-a-color', '#ggg') //[介-11] 無法解析之顏色
    }
    else if (typeof alt[key] === 'string') {
        r.push('')
    }
    else if (typeof alt[key] === 'boolean') {
        r.push('true')
    }
    else if (typeof alt[key] === 'number') {
        r.push('0x10', Infinity)
    }
    else {
        r.push([1, 'a', 3])
    }
    return r
}


let isAutoRotate = (key) => key === 'useAutoRotate' || key === 'autoRotateDeg'
let skipControls = (key) => key === 'cameraType' || key === 'cameraOrthographicRatio' //重建相機時controls由cameraPos重取視角(既有行為)
let setterName = (key) => `set${key.charAt(0).toUpperCase()}${key.slice(1)}`


//sig, 取可觀察狀態之字串; 自動旋轉鍵另執行一幀取單幀旋轉量(建立時即已執行一次animate, 故比旋轉量而非絕對角度)
let sig = (p, key) => {
    let dAz = null
    if (isAutoRotate(key)) {
        let a0 = p.controls().azimuthAngle
        p.frame()
        dAz = Math.round((p.controls().azimuthAngle - a0) * 1e9) / 1e9
    }
    let s = p.signature()
    if (skipControls(key) || isAutoRotate(key)) {
        delete s.controls
    }
    return JSON.stringify([s, dAz])
}


describe('plot3d 執行期接線(Node替身)', function() {

    it('ev物件之鍵集合為既有之鍵加上剖面與精簡繪圖之鍵', async function() {
        let p = await createPlot()
        assert.deepStrictEqual(Object.keys(p.ev).sort(), [...evKeys, ...evKeysSlice, ...evKeysLite].sort())
        p.ev.dispose()
    })

    describe('銷毀後', function() {

        //wants, 各公開方法銷毀後之回傳值, 未列者為undefined; 結果為Promise者另列於asyncs
        let wants = {
            getRenderStats: null,
            getReady: false,
            getReadyError: null,
            getMeshsInfor: [],
            getSlices: [],
            addSlice: null,
            updateSlice: false,
            removeSlice: false,
            getSliceBounds: null,
        }
        let asyncs = ['addMesh', 'addMeshs', 'setMeshs']
        let names = [...evKeys, ...evKeysSlice, ...evKeysLite].filter((k) => !k.startsWith('_'))
        let argss = [[], [null], [0, true], ['a', {}], [[cube()]], [cube()]]

        it('[R12] 呼叫任一公開方法皆不拋錯、不發事件、不繪製, 回傳值依表; 陣列每次為新者', async function() {
            for (let opt of [{ useAxis: true, slices: [{ id: 'a', type: 'x' }] }, { cameraType: 'orthographic', useHelperAxes: false, useHelperGrid: false }]) {
                let evs = []
                let on = Object.fromEntries(['init', 'prog', 'error', 'warn', 'dispose', 'config-change', 'mesh-change', 'change-view-angle', 'click-mesh', 'change-slices'].map((name) => [name, () => evs.push(name)]))
                let p = await createPlot(opt, { on })
                p.ev.dispose()
                let n = p.renderer.nRender
                let nWebgl = globalThis.__plot3dFakes.webgl.length
                evs.length = 0
                for (let name of names) {
                    for (let args of argss) {
                        let r
                        try {
                            r = p.ev[name](...args)
                            assert.strictEqual(r instanceof Promise, asyncs.includes(name), name)
                            r = await r
                        }
                        catch (err) {
                            assert.fail(`${name}(${args.length}): ${err.message}`)
                        }
                        assert.deepStrictEqual(r, wants[name], name)
                    }
                }
                await new Promise((resolve) => setTimeout(resolve, 20))
                assert.deepStrictEqual(evs, [])
                assert.strictEqual(p.renderer.nRender, n)
                assert.strictEqual(globalThis.__plot3dFakes.webgl.length, nWebgl)
                let rs = [p.ev.getSlices(), p.ev.getSlices()]
                assert.ok(rs[0] !== rs[1], '每次皆為新陣列')
            }
        })

        it('[R12] dispose之監聽者執行期間尚未釋放, 公開方法照常可用', async function() {
            let p = await createPlot({ backgroundColor: '#ff0000', slices: [{ id: 'a', type: 'x' }] })
            let got = null
            p.ev.on('dispose', () => {
                got = [p.ev.getMeshsInfor().length, p.ev.getSlices().length, p.ev.getCameraType(), p.ev.getSliceBounds() !== null]
            })
            p.ev.dispose()
            assert.deepStrictEqual(got, [1, 1, 'perspective', true])
            assert.strictEqual(p.ev.getCameraType(), undefined)
        })

        it('[R12] 銷毀時尚在進行之載入照常結束, 不拋錯亦不發事件', async function() {
            let p = await createPlot()
            let evs = []
            p.ev.on('error', (err) => evs.push(err.message))
            p.ev.on('mesh-change', () => evs.push('mesh-change'))
            let pms = [p.ev.addMesh(cube()), p.ev.addMeshs([cube()]), p.ev.setMeshs([cube()])]
            p.ev.dispose()
            assert.deepStrictEqual(await Promise.all(pms), [undefined, undefined, undefined])
            assert.deepStrictEqual(evs, [])
        })

    })

    describe('改變尺寸', function() {

        //scale, 畫面上水平與垂直每單位長之px數
        let scale = (p) => {
            let e = p.renderer.camera.projectionMatrix.elements
            return [e[0] * p.panel.clientWidth, e[5] * p.panel.clientHeight]
        }
        let resize = (p, [w, h]) => {
            p.panel.clientWidth = w
            p.panel.clientHeight = h
            p.ev.resize()
        }
        let sizes = [[300, 600], [1000, 200], [501, 499], [800, 600]]
        for (let cameraType of ['orthographic', 'perspective']) {
            it(`[R12] ${cameraType}: 模型之寬高比例不變, 縱向之範圍不變; 改回原尺寸者同改變前`, async function() {
                let p = await createPlot({ cameraType, cameraOrthographicRatio: 0.7 })
                let s0 = p.signature().camera
                let e5 = p.renderer.camera.projectionMatrix.elements[5]
                let [sx0, sy0] = scale(p)
                assert.ok(sx0 > 0 && Math.abs(sx0 / sy0 - 1) < 1e-9, `${sx0} ${sy0}`) //縱橫同尺度
                for (let wh of sizes) {
                    resize(p, wh)
                    let [sx, sy] = scale(p)
                    assert.ok(Math.abs(sx / sy - sx0 / sy0) < 1e-9, `${wh}: ${sx} ${sy}`)
                    assert.ok(Math.abs(p.renderer.camera.projectionMatrix.elements[5] - e5) < 1e-12, String(wh))
                }
                assert.deepStrictEqual(p.signature().camera, s0)
                p.ev.dispose()
            })
        }

        it('[R12] 正交: 縱向範圍為cameraOrthographicRatio之兩倍加上移之量, 橫向同尺度; 改比例與切換相機後亦同', async function() {
            let p = await createPlot({ cameraType: 'orthographic', cameraOrthographicRatio: 0.7 })
            let check = (ratio, w, h) => {
                let { left, right, top, bottom, view } = p.renderer.camera
                let near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${ratio} ${w}x${h}: ${a} ${b}`)
                assert.deepStrictEqual([top, bottom, left], [ratio, -ratio, -right])
                assert.deepStrictEqual([view.fullWidth, view.width, view.height, view.offsetX], [w, w, h, 0])
                near(view.fullHeight, h * 1.08)
                near(view.offsetY, h * 0.08)
                near((right - left) / view.fullWidth, (top - bottom) / view.fullHeight)
            }
            check(0.7, 800, 600)
            p.ev.setCameraOrthographicRatio(1.5)
            p.ev.render()
            check(1.5, 800, 600)
            resize(p, [300, 500])
            check(1.5, 300, 500)
            p.ev.setCameraType('perspective')
            p.ev.setCameraType('orthographic')
            p.ev.render()
            check(1.5, 300, 500)
            p.ev.dispose()
        })

        it('[R12] 正交: 改尺寸後之縮放倍率照舊, 與改尺寸後才切換為正交者之投影相同', async function() {
            let p = await createPlot({ cameraType: 'orthographic' })
            let q = await createPlot({ cameraType: 'perspective' })
            p.renderer.camera.zoom = 2
            resize(p, [300, 480])
            assert.strictEqual(p.renderer.camera.zoom, 2)
            p.renderer.camera.zoom = 1
            resize(p, [300, 480])
            resize(q, [300, 480])
            q.ev.setCameraType('orthographic')
            let bounds = ({ left, right, top, bottom }) => [left, right, top, bottom].map((v) => Math.round(v * 1e12) / 1e12)
            q.ev.render()
            p.ev.render()
            assert.deepStrictEqual(bounds(p.renderer.camera), bounds(q.renderer.camera))
            p.ev.dispose()
            q.ev.dispose()
        })

    })

    describe('起始視角', function() {

        let angle = async(opt) => {
            let p = await createPlot(opt)
            let { azimuthAngle, polarAngle } = p.ev.getCameraViewAngle()
            p.ev.dispose()
            return [azimuthAngle, polarAngle].map((v) => Math.round(v * 1e6) / 1e6)
        }
        //rows, [cameraPos, 方位角, 極角]: 極角自+z起算, 方位角由-y側朝+x側增加
        let rows = [
            [[0, -5, 0], 0, 90],
            [[5, 0, 0], 90, 90],
            [[0, 5, 0], 180, 90],
            [[-5, 0, 0], 270, 90],
            [[0, 0, 5], 0, 0],
            [[0, 0, -5], 0, 180],
            [[1, -1, Math.SQRT2], 45, 45],
            [[-1, 1, -Math.SQRT2], 225, 135],
            [['3', '0', '0'], 90, 90],
            [[0, 0, 0], 130, 50], //原點沒有方向
        ]

        it('只給cameraPos者視角由其決定, 不受其長度影響', async function() {
            for (let [cameraPos, ...want] of rows) {
                assert.deepStrictEqual(await angle({ cameraPos }), want, String(cameraPos))
                assert.deepStrictEqual(await angle({ cameraPos: cameraPos.map((v) => v * 0.01) }), want, String(cameraPos))
            }
        })

        it('給了任一角度者該角度以所給為準, 無效者視為未給; 三者皆未給或無效者為130與50度', async function() {
            let cameraPos = [5, 0, 0]
            assert.deepStrictEqual(await angle({ cameraPos, cameraAzimuthAngle: 10 }), [10, 90])
            assert.deepStrictEqual(await angle({ cameraPos, cameraPolarAngle: 20 }), [90, 20])
            assert.deepStrictEqual(await angle({ cameraPos, cameraAzimuthAngle: 0, cameraPolarAngle: 20 }), [0, 20])
            assert.deepStrictEqual(await angle({ cameraPos, cameraAzimuthAngle: 'x', cameraPolarAngle: null }), [90, 90])
            for (let opt of [{}, { cameraPos: null }, { cameraPos: [1, 'a', 2] }, { cameraPos: 'x' }]) {
                assert.deepStrictEqual(await angle(opt), [130, 50], JSON.stringify(opt))
            }
            assert.deepStrictEqual(await angle({ cameraAzimuthAngle: 10 }), [10, 50])
            assert.deepStrictEqual(await angle({ cameraPolarAngle: 10 }), [130, 10])
        })

        it('執行期將角度改為未給者依同一規則', async function() {
            for (let [opt, want] of [[{ cameraPos: [5, 0, 0] }, [90, 90]], [{}, [130, 50]]]) {
                let p = await createPlot({ ...opt, cameraAzimuthAngle: 11, cameraPolarAngle: 22 })
                let get = () => Object.values(p.ev.getCameraViewAngle()).map((v) => Math.round(v * 1e6) / 1e6)
                assert.deepStrictEqual(get(), [11, 22])
                p.ev.setCameraAzimuthAngle(null)
                assert.deepStrictEqual(get(), [want[0], 22])
                p.ev.setCameraPolarAngle(undefined)
                assert.deepStrictEqual(get(), want)
                p.ev.setCameraViewAngle(33, 44)
                p.ev.setCameraViewAngle(NaN, 'x')
                assert.deepStrictEqual(get(), want)
                p.ev.dispose()
            }
        })

    })

    describe('每個設定鍵: 初始化生效、set*函數與初始化一致、無效值回到預設', function() {

        for (let key of Object.keys(alt)) {
            it(key, async function() {
                let base = baseOf(key)
                let p0 = await createPlot(base)
                let sigDef = sig(p0, key)
                p0.ev.dispose()
                let p1 = await createPlot({ ...base, [key]: alt[key] })
                let sigAlt = sig(p1, key)
                p1.ev.dispose()
                assert.ok(sigAlt !== sigDef, `${key}: 非預設值應改變可觀察狀態`)

                //初始化給無效值 = 預設
                for (let bad of badOf(key)) {
                    let p = await createPlot({ ...base, [key]: bad })
                    assert.ok(sig(p, key) === sigDef, `${key}: init(${String(bad)}) != default`)
                    p.ev.dispose()
                }

                if (initOnly.includes(key)) {
                    return
                }
                let name = setterName(key)

                //set函數給有效值 = 初始化給同值
                let p2 = await createPlot(base)
                p2.ev[name](alt[key])
                assert.ok(sig(p2, key) === sigAlt, `${key}: ${name}(alt) != init(alt)`)

                //由非預設值改給無效值 = 預設
                for (let bad of badOf(key)) {
                    p2.ev[name](alt[key])
                    p2.ev[name](bad)
                    assert.ok(sig(p2, key) === sigDef, `${key}: ${name}(${String(bad)}) != default`)
                }

                //數字字串照收
                if (typeof alt[key] === 'number') {
                    p2.ev[name](null)
                    p2.ev[name](String(alt[key]))
                    assert.ok(sig(p2, key) === sigAlt, `${key}: ${name}('${alt[key]}') != ${name}(${alt[key]})`)
                }

                p2.ev.dispose()
            })
        }

        it('setCameraViewAngle: 兩引數各自正規化, 無效取預設方位角130與極角50', async function() {
            let p = await createPlot()
            let deg = () => p.controls().azimuthAngle * 180 / Math.PI
            let pol = () => p.controls().polarAngle * 180 / Math.PI
            let angles = []
            p.ev.on('change-view-angle', (v) => angles.push([v.azimuthAngle, v.polarAngle].map((a) => Math.round(a * 1e6) / 1e6)))
            p.ev.setCameraViewAngle(35, '65')
            assert.ok(Math.abs(deg() - 35) < 1e-9 && Math.abs(pol() - 65) < 1e-9, `${deg()},${pol()}`)
            assert.deepStrictEqual(angles, [[35, 65]]) //事件帶改變後之角度
            p.ev.setCameraViewAngle(null, 'x')
            assert.ok(Math.abs(deg() - 130) < 1e-9 && Math.abs(pol() - 50) < 1e-9, `${deg()},${pol()}`)
            p.ev.setCameraViewAngle(0, 0) //0為有效值, 不可當未給
            assert.ok(Math.abs(deg()) < 1e-9 && Math.abs(pol()) < 1e-9, `${deg()},${pol()}`)
            p.ev.dispose()
        })

        it('config-change事件帶正規化後之值', async function() {
            let p = await createPlot()
            p.ev.setUseAutoRotate('yes')
            p.ev.setUseAxis(1)
            p.ev.setUseHelperAxes(null)
            p.ev.setUseHelperGrid('no')
            p.ev.setCameraType('isometric')
            assert.deepStrictEqual(p.configs, [
                { key: 'useAutoRotate', value: false },
                { key: 'useAxis', value: false },
                { key: 'useHelperAxes', value: true },
                { key: 'useHelperGrid', value: true },
                { key: 'cameraType', value: 'perspective' },
            ])
            assert.strictEqual(p.ev.getUseAutoRotate(), false)
            assert.strictEqual(p.ev.getUseHelperAxes(), true)
            assert.strictEqual(p.ev.getCameraType(), 'perspective')
            p.ev.dispose()
        })

        it('批次更新期間之座標軸set於結束時一次重建, 結果同非批次', async function() {
            let p0 = await createPlot({ useAxis: true, axisXTickNum: 5, axisYTickNum: 3 })
            let want = JSON.stringify(p0.signature())
            p0.ev.dispose()
            let p = await createPlot({ useAxis: true })
            p.ev.beginBatchUpdate()
            p.ev.setAxisXTickNum('5')
            p.ev.setAxisYTickNum(3)
            p.ev.endBatchUpdate()
            assert.ok(JSON.stringify(p.signature()) === want)
            p.ev.dispose()
        })

    })

    describe('模型顏色', function() {

        it('[介-11] items[].color未給或無法解析時照常初始化並取#fff, 有效者照給', async function() {
            for (let [color, want, hex, opacity] of [
                [undefined, '#fff', 'ffffff', 1],
                [null, '#fff', 'ffffff', 1],
                ['', '#fff', 'ffffff', 1],
                ['not-a-color', '#fff', 'ffffff', 1],
                [{}, '#fff', 'ffffff', 1],
                ['rgba(255, 0, 0, 0.5)', 'rgba(255, 0, 0, 0.5)', 'ff0000', 0.5],
            ]) {
                let p = await createPlot({}, { items: [{ ...cube(), color }] })
                assert.deepStrictEqual(p.ev.getMeshsInfor().map((m) => [m.color, m.labelText]), [[want, 'cube-a']], String(color))
                let mats = p.meshs().map((m) => [m.material.color.getHexString(), m.material.opacity])
                assert.deepStrictEqual(mats, [[hex, opacity]], String(color))
                p.ev.dispose()
            }
        })

    })

    describe('重繪', function() {

        let tick = () => new Promise((resolve) => setTimeout(resolve, 0)) //越過全部微任務
        let countTick = (p, pre) => p.renderer.scene.children.filter((o) => o.element && o.element.style.color === pre).length

        afterEach(function() {
            globalThis.__plot3dFakes.onRender = null
        })

        it('[繪-1] 同一段同步程式內連續10次setMeshColor只畫1次, 且不在呼叫當下畫', async function() {
            let p = await createPlot()
            let n = p.renderer.nRender
            for (let i = 0; i < 10; i++) {
                p.ev.setMeshColor(0, `rgb(${i}, 0, 0)`)
            }
            assert.strictEqual(p.renderer.nRender, n)
            await tick()
            assert.strictEqual(p.renderer.nRender, n + 1)
            assert.strictEqual(p.meshs()[0].material.color.getHexString(), '090000')

            //不同之set*亦合併, 其後之要求照常再畫
            p.ev.setBackgroundColor('#ff0000')
            p.ev.setCameraViewAngle(10, 20)
            p.ev.setUseAxis(true)
            p.ev.resetView()
            await tick()
            assert.strictEqual(p.renderer.nRender, n + 2)
            await tick()
            assert.strictEqual(p.renderer.nRender, n + 2)
            p.ev.dispose()
        })

        it('[繪-1] 批次期間不自動畫, 結束時至多畫1次', async function() {
            let p = await createPlot({ useAutoRotate: true })
            await tick()
            let n = p.renderer.nRender
            p.ev.setBackgroundColor('#ff0000') //批次開始前已提出之要求, 亦不於批次中畫
            p.ev.beginBatchUpdate()
            p.ev.setAxisXTickNum(5)
            p.ev.setHelperGridDensity(10)
            await tick()
            p.frame() //自動旋轉之一幀
            await tick()
            assert.strictEqual(p.renderer.nRender, n)
            p.ev.beginBatchUpdate() //巢狀
            p.ev.setMeshColor(0, '#00ff00')
            p.ev.endBatchUpdate()
            await tick()
            assert.strictEqual(p.renderer.nRender, n)
            p.ev.endBatchUpdate()
            await tick()
            assert.strictEqual(p.renderer.nRender, n + 1)

            //沒有任何改變之批次不畫
            p.ev.beginBatchUpdate()
            p.ev.endBatchUpdate()
            await tick()
            assert.strictEqual(p.renderer.nRender, n + 1)
            p.ev.dispose()
        })

        it('[繪-2] render()於返回時已畫, 並清除待畫之要求', async function() {
            let p = await createPlot()
            let n = p.renderer.nRender
            p.ev.setBackgroundColor('#ff0000')
            p.ev.render()
            assert.strictEqual(p.renderer.nRender, n + 1)
            await tick()
            assert.strictEqual(p.renderer.nRender, n + 1)
            p.ev.render() //沒有待畫之要求時亦畫
            assert.strictEqual(p.renderer.nRender, n + 2)
            p.ev.dispose()
        })

        it('[R12] 標註層隨每次繪製以同一場景與相機繪製; 繪製拋錯時記於主控台而不外拋, 其後照常', async function() {
            let p = await createPlot()
            p.ev.render()
            assert.ok(p.renderer.nRender > 0)
            assert.strictEqual(p.rendererLabels.nRender, p.renderer.nRender)
            assert.ok(p.rendererLabels.scene === p.renderer.scene && p.rendererLabels.camera === p.renderer.camera)
            let errDraw = new Error('draw')
            let logs = []
            let logOld = console.log
            console.log = (...a) => logs.push(a)
            globalThis.__plot3dFakes.onRender = () => {
                throw errDraw
            }
            try {
                p.ev.render()
            }
            finally {
                console.log = logOld
                globalThis.__plot3dFakes.onRender = null
            }
            assert.deepStrictEqual(logs, [['w-threejs-vue: failed to draw', { errType: 'Error' }]])
            let n = p.rendererLabels.nRender
            p.ev.render()
            assert.strictEqual(p.rendererLabels.nRender, n + 1)
            p.ev.dispose()
        })

        it('[R12] 使格線或座標軸重建之設定, 其後自動重繪一次', async function() {
            let p = await createPlot({ useAxis: true, useHelperGrid: true })
            for (let [name, v] of [['setHelperGridDensity', 20], ['setHelperGridLengthRatio', 3], ['setAxisXTickNum', 5]]) {
                let n = p.renderer.nRender
                p.ev[name](v)
                await tick()
                assert.strictEqual(p.renderer.nRender, n + 1, name)
            }
            p.ev.dispose()
        })

        it('[繪-2] 批次中呼叫render()立即畫: 先執行被延後之座標軸與格線重建, 批次不因此結束', async function() {
            let color = 'rgb(1, 2, 3)'
            let p = await createPlot({ useAxis: true, axisXTickLabelColor: color, axisXTickNum: 11 })
            let drawn = []
            globalThis.__plot3dFakes.onRender = () => {
                let grid = p.renderer.scene.children.filter((o) => o.type === 'GridHelper').map((o) => o.geometry.attributes.position.count)
                drawn.push([countTick(p, color), ...grid])
            }
            p.ev.render()
            let [[nTick, nGrid]] = drawn
            assert.strictEqual(nTick, 44) //4側各11

            p.ev.beginBatchUpdate()
            p.ev.setAxisXTickNum(5)
            p.ev.setHelperGridDensity(10)
            p.ev.render()
            assert.strictEqual(drawn.length, 2)
            assert.strictEqual(drawn[1][0], 20)
            assert.ok(drawn[1][1] < nGrid, `格線頂點數應減少: ${nGrid} -> ${drawn[1][1]}`)

            //批次仍在進行: 其後之set*不自動畫, 結束才畫
            p.ev.setAxisXTickNum(3)
            await tick()
            assert.strictEqual(drawn.length, 2)
            p.ev.endBatchUpdate()
            await tick()
            assert.deepStrictEqual(drawn.slice(2).map((v) => v[0]), [12])
            p.ev.dispose()
        })

        it('[繪-3] 銷毀後待畫之要求不執行, 其後呼叫render()亦不畫不拋錯', async function() {
            let p = await createPlot()
            let logs = []
            let log = console.log
            console.log = (...m) => logs.push(m)
            try {
                let n = p.renderer.nRender
                p.ev.setMeshColor(0, '#ff0000')
                p.ev.dispose()
                await tick()
                p.ev.render()
                p.frame()
                await tick()
                assert.strictEqual(p.renderer.nRender, n)

                //批次更新中銷毀者, render()不執行被延後之重建
                p = await createPlot()
                p.ev.beginBatchUpdate()
                p.ev.setHelperGridDensity(20)
                let scene = p.renderer.scene
                p.ev.dispose()
                let nObject = scene.children.length
                p.ev.render()
                assert.strictEqual(scene.children.length, nObject)
            }
            finally {
                console.log = log
            }
            assert.deepStrictEqual(logs, [])
        })

        it('[繪-4] 首次載入、addMesh、addMeshs、setMeshs, 每次所畫之模型皆已正規化; 首次載入至init只畫1次', async function() {
            //正規化後整體範圍為1(各軸半徑不超過0.5); 立方體正規化前之半徑為根號3
            let rs = []
            globalThis.__plot3dFakes.onRender = (renderer, scene) => {
                let r = []
                scene.traverse((o) => {
                    if (o.isMesh && o.name) {
                        r.push(o.geometry.boundingSphere.radius)
                    }
                })
                rs.push(r)
            }
            let p = await createPlot({ useAutoRotate: true })
            assert.deepStrictEqual(rs.map((r) => r.length), [1])
            assert.strictEqual(p.nRenderAtInit, 1) //init發出時已畫
            await p.ev.addMesh(cube())
            await tick()
            await p.ev.addMeshs([cube(), cube()])
            await tick()
            await p.ev.setMeshs([cube()])
            await tick()
            assert.deepStrictEqual(rs.map((r) => r.length), [1, 2, 4, 1])
            assert.ok(rs.flat().every((r) => r <= 0.5 + 1e-6), JSON.stringify(rs))
            p.ev.dispose()
        })

        it('[繪-5] mesh-change發出時, 模型資訊已為新值', async function() {
            let p = await createPlot()
            let msgs = []
            p.ev.on('mesh-change', (rs) => msgs.push([rs, p.ev.getMeshsInfor()]))
            let last = async(fun) => {
                await fun()
                let [rs, now] = msgs.pop()
                assert.strictEqual(msgs.length, 0)
                assert.deepStrictEqual(rs, now)
                return rs
            }
            assert.strictEqual((await last(() => p.ev.setMeshColor(0, '#00ff00')))[0].color, '#00ff00')
            assert.strictEqual((await last(() => p.ev.setMeshVisible(0, false)))[0].visible, false)
            assert.strictEqual((await last(() => p.ev.setMeshLabelText(0, 'T')))[0].labelText, 'T')
            assert.deepStrictEqual((await last(() => p.ev.addMesh({ ...cube(), name: 'b' }))).map((v) => v.labelText), ['T', 'b'])
            assert.deepStrictEqual((await last(() => p.ev.setMeshs([{ ...cube(), name: 'c' }]))).map((v) => v.labelText), ['c'])
            assert.deepStrictEqual(await last(() => p.ev.cleanMeshs()), [])
            p.ev.dispose()
        })

        it('[R12] 座標軸每次重建只釋放現有者: 每條線與每個標註恰移除一次, 線之幾何與材質恰釋放一次', async function() {
            let p = await createPlot({ useAxis: true })
            let { scene } = p.renderer
            let removes = []
            let remove = scene.remove
            scene.remove = (...objs) => {
                removes.push(...objs)
                return remove.apply(scene, objs)
            }
            let nLines = 0
            let nDisposes = new Map()
            for (let tickNum of [5, 7, 11]) {
                for (let line of scene.children.filter((o) => o.type === 'Line')) {
                    nLines++
                    for (let o of [line.geometry, line.material]) {
                        nDisposes.set(o, 0)
                        o.addEventListener('dispose', () => nDisposes.set(o, nDisposes.get(o) + 1))
                    }
                }
                p.ev.setAxisXTickNum(tickNum)
            }
            assert.strictEqual(removes.filter((o) => !o).length, 0) //前次已釋放者不再移除
            assert.ok(nLines > 0 && removes.some((o) => o.isCSS2DObject)) //線與標註皆有
            assert.strictEqual(removes.filter((o) => o.type === 'Line').length, nLines)
            assert.strictEqual(new Set(removes).size, removes.length)
            assert.deepStrictEqual([...new Set(nDisposes.values())], [1])
            p.ev.dispose()
        })

        it('[R12] 座標軸只有一份: 每種會重建座標軸之操作連做5次後, 線與標註之數量及內容與一次載入相同模型者相同', async function() {
            let gen = (n) => Array.from({ length: n }, (v, i) => ({ ...cube(), name: `m${i}` }))
            let count = (p) => {
                let n = { line: 0, label: 0 }
                p.renderer.scene.traverse((o) => {
                    n.line += o.type === 'Line' ? 1 : 0
                    n.label += o.isCSS2DObject ? 1 : 0
                })
                return n
            }
            let times = async(fun) => {
                for (let i = 0; i < 5; i++) {
                    await fun(i)
                }
            }
            let opts = { useAxis: true }
            let wants = {}
            for (let n of [1, 6]) {
                let p = await createPlot(opts, { items: gen(n) })
                wants[n] = { count: count(p), objects: p.signature().objects }
                p.ev.dispose()
            }
            assert.ok(wants[1].count.line > 0 && wants[1].count.label > 10)
            assert.deepStrictEqual(wants[6].count, { line: wants[1].count.line, label: wants[1].count.label + 5 }) //每個模型另有1個標註

            for (let [name, n, fun] of [
                ['addMesh', 6, (p) => times((i) => p.ev.addMesh(gen(6)[i + 1]))],
                ['addMeshs', 6, (p) => times((i) => p.ev.addMeshs([gen(6)[i + 1]]))],
                ['setMeshs', 1, (p) => times(() => p.ev.setMeshs(gen(1)))],
                ['resetView', 1, (p) => times(() => p.ev.resetView())],
                ['setAxisXTickNum', 1, (p) => times((i) => p.ev.setAxisXTickNum([5, 7, 9, 11, undefined][i]))],
                ['批次更新', 1, (p) => times(() => {
                    p.ev.beginBatchUpdate()
                    p.ev.setAxisXTickNum(7)
                    p.ev.setAxisXTickNum(undefined)
                    p.ev.endBatchUpdate()
                })],
                ['關閉再開啟', 1, (p) => times(() => {
                    p.ev.setUseAxis(false)
                    p.ev.setUseAxis(true)
                })],
            ]) {
                let p = await createPlot(opts, { items: gen(1) })
                await fun(p)
                assert.deepStrictEqual(count(p), wants[n].count, name)
                assert.deepStrictEqual(p.signature().objects, wants[n].objects, name)
                p.ev.dispose()
            }
        })

        it('[敗-4] WebGL內容遺失時發出warn(context-lost)一次, 復原後重畫1次', async function() {
            let p = await createPlot()
            let warns = []
            p.ev.on('warn', (msg) => warns.push(msg))
            let canvas = p.renderer.domElement
            let n = p.renderer.nRender
            for (let i = 1; i <= 2; i++) {
                canvas.dispatch('webglcontextlost')
                await tick()
                assert.deepStrictEqual(warns, Array(i).fill({ code: 'context-lost' }))
                assert.strictEqual(p.renderer.nRender, n + i - 1)
                canvas.dispatch('webglcontextrestored')
                await tick()
                assert.strictEqual(p.renderer.nRender, n + i)
            }
            p.ev.dispose()
        })

        it('[繪-3][敗-4] 銷毀後無殘留: 畫布與標註層之監聽皆為0, 不再發出事件, 不再登記下一幀', async function() {
            let p = await createPlot()
            let warns = []
            p.ev.on('warn', (msg) => warns.push(msg))
            let els = [p.renderer.domElement, p.rendererLabels.domElement]
            assert.deepStrictEqual(els.map((e) => e.countListeners()), [2, 3])
            let n = p.renderer.nRender
            p.ev.setBackgroundColor('#ff0000')
            p.ev.dispose()
            assert.deepStrictEqual(els.map((e) => e.countListeners()), [0, 0])
            p.renderer.domElement.dispatch('webglcontextlost')
            p.renderer.domElement.dispatch('webglcontextrestored')
            let nRaf = globalThis.__plot3dFakes.raf.length
            p.frame()
            await tick()
            assert.strictEqual(globalThis.__plot3dFakes.raf.length, nRaf)
            assert.strictEqual(p.renderer.nRender, n)
            assert.deepStrictEqual(warns, [])
        })

    })

    describe('動畫', function() {

        let tick = () => new Promise((resolve) => setTimeout(resolve, 0))
        let reg = globalThis.__plot3dFakes

        afterEach(function() {
            reg.onRender = null
        })

        it('[R12] 更新拋錯之格仍已排定下一格; 同一錯誤連續重複只印一次, 不同之錯誤各印一次; 恢復後照常繪製', async function() {
            let p = await createPlot({ logDetail: true })
            let controls = p.controls()
            let update = controls.update
            let errs = [new Error('boom'), new Error('boom'), new Error('boom'), new Error('other'), new Error('other')]
            let n = reg.raf.length
            let ns = []
            let logs = await logOf(() => {
                for (let err of errs) {
                    controls.update = () => {
                        throw err
                    }
                    p.frame()
                    ns.push(reg.raf.length - n)
                }
            })
            assert.deepStrictEqual(ns, [1, 2, 3, 4, 5])
            assert.deepStrictEqual(logs.map(([msg, err]) => [msg, err.message]), ['boom', 'other'].map((s) => ['w-threejs-vue: failed to update a frame', s]))
            controls.update = () => true
            let nRender = p.renderer.nRender
            p.frame()
            await tick()
            assert.strictEqual(p.renderer.nRender, nRender + 1)
            assert.strictEqual(reg.raf.length - n, 6)
            controls.update = update
            p.ev.dispose()
        })

        it('[R12] 下一格於更新之前排定, 每格恰排一次', async function() {
            let p = await createPlot()
            let n = reg.raf.length
            let nAtUpdate = null
            p.controls().update = () => {
                nAtUpdate = reg.raf.length - n
                return false
            }
            p.frame()
            assert.deepStrictEqual([nAtUpdate, reg.raf.length - n], [1, 1])
            assert.ok(reg.raf.at(-1) === reg.raf[n - 1])
            p.ev.dispose()
        })

        it('[R12] 每格更新計時器, 其經過時間交給控制器, 自動旋轉依之轉動', async function() {
            let p = await createPlot({ useAutoRotate: true, autoRotateDeg: 40 })
            let controls = p.controls()
            let deltas = []
            controls.update = (delta) => {
                deltas.push(delta)
                return false
            }
            let azimuthAngle = controls.azimuthAngle
            p.frame()
            p.frame()
            assert.deepStrictEqual(deltas, [0.1, 0.1]) //替身之計時器每格0.1秒
            assert.ok(Math.abs(controls.azimuthAngle - azimuthAngle + 2 * 0.1 * 40 * Math.PI / 180) < 1e-12)
            p.ev.dispose()
        })

        it('[R12] 自動旋轉時每格之繪製皆拋同一錯誤者只印一次, 動畫持續', async function() {
            let p = await createPlot({ useAutoRotate: true })
            let nDraw = 0
            reg.onRender = () => {
                nDraw++
                throw new Error('draw')
            }
            let n = reg.raf.length
            let logs = await logOf(async() => {
                for (let i = 0; i < 4; i++) {
                    p.frame()
                    await tick()
                }
            })
            assert.deepStrictEqual([nDraw, reg.raf.length - n], [4, 4])
            assert.deepStrictEqual(logs, [['w-threejs-vue: failed to draw', { errType: 'Error' }]])
            reg.onRender = null
            p.ev.dispose()
        })

        it('[R12] 銷毀時取消已排定之下一格; 於一格之更新中銷毀者亦同, 該格不再旋轉、不重繪、不拋錯', async function() {
            let p = await createPlot()
            let n = reg.raf.length
            p.frame()
            p.ev.dispose()
            assert.strictEqual(reg.raf.length, n + 1)
            assert.strictEqual(reg.rafCanceled.at(-1), n + 1) //替身之編號為登記之次序

            p = await createPlot({ useAutoRotate: true })
            let controls = p.controls()
            n = reg.raf.length
            controls.update = () => { //控制器更新時發出change-view-angle, 監聽者於其中銷毀圖台
                p.ev.dispose()
                return true
            }
            let nRender = p.renderer.nRender
            let azimuthAngle = controls.azimuthAngle
            let logs = await logOf(async() => {
                p.frame()
                await tick()
                p.frame()
            })
            assert.deepStrictEqual(logs, [])
            assert.deepStrictEqual([reg.raf.length, reg.rafCanceled.at(-1)], [n + 1, n + 1])
            assert.deepStrictEqual([p.renderer.nRender, controls.azimuthAngle], [nRender, azimuthAngle])
        })

    })

    describe('各模型之個別設定', function() {

        let item = (name) => ({ ...cube(), name })

        //readLabels, 各模型標註之[文字, 顏色, 字級, 字型, 顯隱], 由場景讀出; 標註依模型之次序加入場景
        let readLabels = (p) => {
            let rs = []
            p.renderer.scene.traverse((o) => {
                if (o.isCSS2DObject) {
                    let { color, fontSize, fontFamily, visibility } = o.element.style
                    rs.push([o.element.textContent, color, fontSize, fontFamily, visibility])
                }
            })
            return rs
        }
        let def = (name) => [name, '#fff', '0.8rem', 'Microsoft JhengHei', 'visible']
        let countEvents = (p) => {
            let n = 0
            p.ev.on('mesh-change', () => n++)
            return () => n
        }

        it('[R18] 個別設定之標註顏色、字級、字型, 於重設視角與加入模型後仍屬同一模型, 其他模型不受影響', async function() {
            let p = await createPlot({}, { items: [item('a'), item('b'), item('c')] })
            assert.deepStrictEqual(readLabels(p), [def('a'), def('b'), def('c')])
            p.ev.setMeshLabelTextColor(1, 'red')
            p.ev.setMeshLabelTextFontSize(1, '3rem')
            p.ev.setMeshLabelTextFontFamily(1, 'serif')
            p.ev.setMeshLabelTextColor(2, 'blue')
            let want = [def('a'), ['b', 'red', '3rem', 'serif', 'visible'], ['c', 'blue', ...def('c').slice(2)]]
            assert.deepStrictEqual(readLabels(p), want)
            p.ev.resetView()
            assert.deepStrictEqual(readLabels(p), want)
            await p.ev.addMesh(item('d'))
            assert.deepStrictEqual(readLabels(p), [...want, def('d')])
            await p.ev.addMeshs([item('e')])
            p.ev.resetView({ onlyVisible: false, resetCamera: false })
            assert.deepStrictEqual(readLabels(p), [...want, def('d'), def('e')])
            assert.deepStrictEqual(p.ev.getMeshsInfor().map((m) => [m.labelText, m.labelTextColor, m.labelTextFontSize, m.labelTextFontFamily])[1], ['b', 'red', '3rem', 'serif'])

            //重建後再改者以後者為準, 其餘各項不變; 改為空字串者亦保存
            p.ev.setMeshLabelTextColor(1, 'green')
            p.ev.setMeshLabelTextFontFamily(1, '')
            p.ev.resetView()
            assert.deepStrictEqual(readLabels(p)[1], ['b', 'green', '3rem', '', 'visible'])
            p.ev.dispose()
        })

        it('[R18] 模型移除時個別設定之樣式一併移除: 更換為同名同網址之模型, 或清空後再加入者, 皆為預設', async function() {
            let p = await createPlot({}, { items: [item('a'), item('b')] })
            let change = () => {
                p.ev.setMeshLabelTextColor(0, 'red')
                p.ev.setMeshLabelTextFontSize(0, '3rem')
                p.ev.setMeshLabelTextFontFamily(0, 'serif')
                assert.deepStrictEqual(readLabels(p)[0], ['a', 'red', '3rem', 'serif', 'visible'])
            }
            change()
            await p.ev.setMeshs([item('a'), item('b')])
            assert.deepStrictEqual(readLabels(p), [def('a'), def('b')])
            change()
            p.ev.cleanMeshs()
            await p.ev.addMesh(item('a'))
            assert.deepStrictEqual(readLabels(p), [def('a')])
            p.ev.dispose()
        })

        it('[R18] 模型與標註之顯隱: 後設定者為準; 隱藏之模型於重設視角後標註仍隱藏, 樣式不影響顯隱', async function() {
            let p = await createPlot({}, { items: [item('a'), item('b')] })
            p.ev.setMeshLabelTextColor(0, 'red')
            let read = () => [p.ev.getMeshsInfor()[0].visible, readLabels(p)[0].at(-1)]
            for (let [fun, b, want] of [['setMeshLabelVisible', false, [true, 'hidden']], ['setMeshLabelVisible', true, [true, 'visible']], ['setMeshVisible', false, [false, 'hidden']]]) {
                p.ev[fun](0, b)
                assert.deepStrictEqual(read(), want)
            }
            p.ev.resetView()
            assert.deepStrictEqual(read(), [false, 'hidden'])
            p.ev.setMeshVisible(0, true)
            p.ev.resetView()
            assert.deepStrictEqual(read(), [true, 'visible'])
            p.ev.dispose()
        })

        it('[R18] 個別設定之標註文字與顯隱, 於重設視角與加入模型後仍屬同一模型, 其他模型不受影響; 模型資訊一致', async function() {
            let p = await createPlot({}, { items: [item('a'), item('b'), item('c')] })
            let read = () => readLabels(p).map((v) => [v[0], v.at(-1)])
            let texts = () => p.ev.getMeshsInfor().map((m) => m.labelText)
            p.ev.setMeshLabelText(1, 'T')
            p.ev.setMeshLabelVisible(2, false)
            let want = [['a', 'visible'], ['T', 'visible'], ['c', 'hidden']]
            assert.deepStrictEqual(read(), want)
            p.ev.resetView()
            assert.deepStrictEqual(read(), want)
            await p.ev.addMesh(item('d'))
            want.push(['d', 'visible'])
            assert.deepStrictEqual(read(), want)
            await p.ev.addMeshs([item('e')])
            want.push(['e', 'visible'])
            p.ev.resetView({ onlyVisible: false, resetCamera: false })
            assert.deepStrictEqual(read(), want)
            assert.deepStrictEqual(texts(), ['a', 'T', 'c', 'd', 'e'])
            assert.deepStrictEqual(p.meshs().map((m) => m.name), ['a', 'b', 'c', 'd', 'e']) //只改標註, 模型之名稱不變

            //重建後再改者以後者為準; 改為空字串者亦保存
            p.ev.setMeshLabelText(1, '')
            p.ev.setMeshLabelVisible(2, true)
            p.ev.resetView()
            assert.deepStrictEqual(read().slice(1, 3), [['', 'visible'], ['c', 'visible']])
            assert.strictEqual(texts()[1], '')
            p.ev.dispose()
        })

        it('[R18] 模型移除時個別設定之文字與顯隱一併移除: 更換為同名同網址之模型, 或清空後再加入者, 皆為預設', async function() {
            let p = await createPlot({}, { items: [item('a'), item('b')] })
            let change = () => {
                p.ev.setMeshLabelText(0, 'T')
                p.ev.setMeshLabelVisible(0, false)
                assert.deepStrictEqual(readLabels(p)[0], ['T', ...def('a').slice(1, 4), 'hidden'])
            }
            change()
            await p.ev.setMeshs([item('a'), item('b')])
            assert.deepStrictEqual(readLabels(p), [def('a'), def('b')])
            change()
            p.ev.cleanMeshs()
            await p.ev.addMesh(item('a'))
            assert.deepStrictEqual(readLabels(p), [def('a')])
            p.ev.dispose()
        })

        it('[R18] 模型與標註之顯隱依序設定後, 以後設定者為準, 重設視角與加入模型後仍同', async function() {
            let rows = [
                [['setMeshVisible', false], ['setMeshLabelVisible', true], [false, 'visible']],
                [['setMeshLabelVisible', false], ['setMeshVisible', true], [true, 'visible']],
                [['setMeshLabelVisible', true], ['setMeshVisible', false], [false, 'hidden']],
                [['setMeshVisible', true], ['setMeshLabelVisible', false], [true, 'hidden']],
            ]
            for (let [a, b, want] of rows) {
                let p = await createPlot({}, { items: [item('a'), item('b')] })
                let read = () => [p.ev.getMeshsInfor()[0].visible, readLabels(p)[0].at(-1)]
                for (let [fun, visible] of [a, b]) {
                    p.ev[fun](0, visible)
                }
                assert.deepStrictEqual(read(), want)
                p.ev.resetView()
                assert.deepStrictEqual(read(), want)
                await p.ev.addMesh(item('c'))
                assert.deepStrictEqual(read(), want)
                p.ev.dispose()
            }
        })

        it('[R18] 設定標註文字時拋錯者只輸出提示, 不拋出亦不保存', async function() {
            let err = new Error('bad text')
            let p = await createPlot({}, { items: [item('a')] })
            p.ev.setMeshLabelText(0, 'T')
            p.renderer.scene.traverse((o) => {
                if (o.isCSS2DObject) {
                    Object.defineProperty(o.element, 'textContent', {
                        get: () => 'T',
                        set: () => {
                            throw err
                        },
                    })
                }
            })
            let logs = await logOf(() => p.ev.setMeshLabelText(0, 'U'))
            assert.deepStrictEqual(logs, [['w-threejs-vue: failed to change the text of a label', { errType: 'Error' }]])
            p.ev.resetView()
            assert.strictEqual(readLabels(p)[0][0], 'T')
            p.ev.dispose()
        })

        it('[R18] 初始化完成前隱藏之標註, 建立後即為隱藏, 模型仍顯示', async function() {
            let plot3d = await loadPlot3d()
            let ev = await plot3d([item('a'), item('b')], { domPanel: genPanel() })
            let renderer = globalThis.__plot3dFakes.webgl.at(-1)
            ev.setMeshLabelVisible(0, false) //標註尚未建立
            await until(() => ev.getReady(), 'ready')
            ev.render()
            assert.deepStrictEqual(readLabels({ renderer }).map((v) => v.at(-1)), ['hidden', 'visible'])
            assert.deepStrictEqual(ev.getMeshsInfor().map((m) => m.visible), [true, true])
            ev.dispose()
        })

        it('[R18] 初始化完成前隱藏之模型, 建立標註後標註亦隱藏', async function() {
            let plot3d = await loadPlot3d()
            let ev = await plot3d([item('a'), item('b')], { domPanel: genPanel() })
            let renderer = globalThis.__plot3dFakes.webgl.at(-1)
            ev.setMeshVisible(0, false) //標註尚未建立
            await until(() => ev.getReady(), 'ready')
            ev.render()
            assert.deepStrictEqual(readLabels({ renderer }).map((v) => v.at(-1)), ['hidden', 'visible'])
            ev.dispose()
        })

        it('[R18] 瀏覽器不採用之樣式值不保存, 重建後仍為原值; 設定時拋錯者只印出該錯誤, 不拋出亦不保存', async function() {
            let err = new Error('bad style')
            let sets = [
                [() => {}, []], //如同瀏覽器忽略無效之值
                [() => {
                    throw err
                }, [['w-threejs-vue: failed to change the style of a label', { errType: 'Error' }]]],
            ]
            for (let [set, wantLogs] of sets) {
                let p = await createPlot({}, { items: [item('a')] })
                p.ev.setMeshLabelTextColor(0, 'red')
                let style = null
                p.renderer.scene.traverse((o) => {
                    style = o.isCSS2DObject ? o.element.style : style
                })
                Object.defineProperty(style, 'color', { get: () => 'red', set, enumerable: true })
                let logs = await logOf(() => p.ev.setMeshLabelTextColor(0, 'not-a-color'))
                assert.deepStrictEqual(logs, wantLogs)
                p.ev.resetView()
                assert.strictEqual(readLabels(p)[0][1], 'red')
                p.ev.dispose()
            }
        })

        it('[R18] 設定標註顯隱時拋錯者只輸出提示而不拋出, 重建標註後依所設者', async function() {
            let err = new Error('bad visibility')
            for (let fun of ['setMeshVisible', 'setMeshLabelVisible']) {
                let p = await createPlot({}, { items: [item('a')] })
                let style = null
                p.renderer.scene.traverse((o) => {
                    style = o.isCSS2DObject ? o.element.style : style
                })
                Object.defineProperty(style, 'visibility', {
                    get: () => 'visible',
                    set: () => {
                        throw err
                    },
                    enumerable: true,
                })
                let logs = await logOf(() => p.ev[fun](0, false))
                assert.deepStrictEqual(logs, [['w-threejs-vue: failed to show or hide a label', { errType: 'Error' }]], fun) //模型之顯隱已設, 拋錯者為標註
                assert.strictEqual(p.meshs()[0].visible, fun === 'setMeshLabelVisible', fun)
                p.ev.resetView()
                assert.strictEqual(readLabels(p)[0].at(-1), 'hidden', fun)
                p.ev.dispose()
            }

            //模型自身之顯隱拋錯者, 標註仍依所設
            let p = await createPlot({}, { items: [item('a')] })
            Object.defineProperty(p.meshs()[0], 'visible', {
                get: () => true,
                set: () => {
                    throw err
                },
                configurable: true,
            })
            let logs = await logOf(() => p.ev.setMeshVisible(0, false))
            assert.deepStrictEqual(logs, [['w-threejs-vue: failed to show or hide a model', { errType: 'Error' }]])
            assert.strictEqual(readLabels(p)[0].at(-1), 'hidden')
            p.ev.dispose()
        })

        it('設定標註: 每次發一次mesh-change並重繪一次; 沒有該模型者不發', async function() {
            let p = await createPlot({}, { items: [item('a')] })
            let count = countEvents(p)
            let nRender = p.renderer.nRender
            let funs = ['setMeshLabelText', 'setMeshLabelTextColor', 'setMeshLabelTextFontSize', 'setMeshLabelTextFontFamily']
            for (let [i, fun] of funs.entries()) {
                assert.strictEqual(p.ev[fun](9, 'x'), null)
                assert.strictEqual(count(), i)
                p.ev[fun](0, 'x')
                assert.strictEqual(count(), i + 1)
                await new Promise((resolve) => setTimeout(resolve, 0))
                assert.strictEqual(p.renderer.nRender, nRender + i + 1)
            }
            p.ev.dispose()
        })

        it('[R18] 顯隱旗標不為布林值者不採用而沿用原值, 模型、標註、範圍、點擊一致; 仍發一次mesh-change', async function() {
            let bads = [0, 1, 'false', 'true', '', null, undefined, NaN, {}]
            for (let visible of [true, false]) {
                let p = await createPlot({}, { items: [item('a'), item('b')] })
                p.ev.setMeshVisible(0, visible)
                let count = countEvents(p)
                let read = () => [p.ev.getMeshsInfor()[0].visible, p.meshs()[0].visible, readLabels(p)[0].at(-1)]
                let want = [visible, visible, visible ? 'visible' : 'hidden']
                assert.deepStrictEqual(read(), want)
                for (let [i, bad] of bads.entries()) {
                    p.ev.setMeshVisible(0, bad)
                    assert.deepStrictEqual(read(), want)
                    p.ev.setMeshLabelVisible(0, bad)
                    assert.deepStrictEqual(read(), want)
                    assert.strictEqual(count(), 2 * (i + 1))
                }
                p.ev.resetView()
                assert.deepStrictEqual(read(), want)
                p.lookAtMesh()
                p.pointer('pointerdown')
                p.pointer('pointerup')
                assert.deepStrictEqual(p.clicks.map((c) => [c.index, c.visible]), [[visible ? 0 : 1, true]]) //兩個模型同位置, 隱藏者不被點到
                p.ev.dispose()
            }
        })

        it('[R18] 模型之顯隱預設為true; items[].visible不為設定項, 給任何值皆不影響', async function() {
            let p = await createPlot({}, { items: [item('a'), { ...item('b'), visible: 0 }, { ...item('c'), visible: 'false' }] })
            assert.deepStrictEqual(p.ev.getMeshsInfor().map((m) => m.visible), [true, true, true])
            p.ev.dispose()
        })

        it('[R18] 顯隱旗標不為布林值時, debug為true者提示函數名稱而不含輸入值, 預設不提示', async function() {
            for (let [debug, want] of [[undefined, []], [true, ['setMeshVisible', 'setMeshLabelVisible'].map((fun) => `[w-threejs-vue plot3d] invalid opt.${fun}.visible: must be a boolean, ignored`)]]) {
                getOptReader.resetWarned()
                let msgs = []
                let p = await createPlot({ debug, funLog: (msg) => msgs.push(msg) })
                p.ev.setMeshVisible(0, false)
                p.ev.setMeshLabelVisible(0, true)
                assert.deepStrictEqual(msgs, [])
                p.ev.setMeshVisible(0, 'secret')
                p.ev.setMeshLabelVisible(0, 'secret')
                assert.deepStrictEqual(msgs, want)
                p.ev.dispose()
            }
            getOptReader.resetWarned()
        })

    })

    describe('載入', function() {

        let tick = () => new Promise((resolve) => setTimeout(resolve, 0))
        let bin = Buffer.from(cube().url.split(',')[1], 'base64')
        let urlOf = (s) => `data:application/xml;base64,${Buffer.from(s).toString('base64')}`

        //bad(損毀)、part(兩個三角形中一個含非有限座標)、empty(全部三角形含非有限座標)
        let bad = (name) => ({ type: 'vtp', url: urlOf('<html></html>'), name })
        let part = (name) => ({ type: 'vtp', url: urlOf(genDoc({ pts: daPts('0 0 0 1 0 0 1 1 0 0 nan 0') })), name, color: '#0000ff' })
        let empty = (name) => ({ type: 'vtp', url: urlOf(genDoc({ np: 3, npo: 1, pts: daPts('0 0 0 900000 0 0 0 nan 0'), ...genPolys('0 1 2', '3') })), name, color: '#0000ff' })
        let good = (name) => ({ ...cube(), name })
        let far = (name) => ({ type: 'vtp', url: urlOf(genDoc({ pts: daPts('100 200 300 110 200 300 110 210 300 100 210 300') })), name, color: '#00ff00' }) //遠離原點, 空模型若計入範圍即改變中心
        let msgRoot = 'invalid vtp: must be a VTKFile of type PolyData'

        //track, 依序記錄事件
        let track = () => {
            let evs = []
            let on = {
                'init': () => evs.push(['init']),
                'error': (err) => evs.push(['error', err.message, err.itemIndex, err.itemName]),
                'warn': (msg) => evs.push(['warn', msg]),
            }
            return { evs, on }
        }
        let labels = (p) => p.ev.getMeshsInfor().map((m) => m.labelText)

        //spyFetch, 記錄各次下載所收之signal, 回傳取得其是否已中止之函數, 供於中止當下直接斷言; 每案結束即還原fetch
        let fetchOrg = globalThis.fetch
        let spyFetch = () => {
            let signals = []
            globalThis.fetch = (url, opt) => {
                signals.push(opt.signal)
                return fetchOrg(url, opt)
            }
            return () => signals.map((signal) => signal.aborted)
        }

        //countGeometrys, 自呼叫起計算已產生而尚未釋放之模型幾何(線之幾何另有其類, 不計); 每案結束即還原
        let { setIndex, dispose } = BufferGeometry.prototype
        let countGeometrys = () => {
            let gs = new Set()
            BufferGeometry.prototype.setIndex = function(...a) {
                if (this.type === 'BufferGeometry') {
                    gs.add(this)
                }
                return setIndex.apply(this, a)
            }
            BufferGeometry.prototype.dispose = function(...a) {
                gs.delete(this)
                return dispose.apply(this, a)
            }
            return () => gs.size
        }

        afterEach(function() {
            globalThis.fetch = fetchOrg
            Object.assign(BufferGeometry.prototype, { setIndex, dispose })
        })

        let server = null
        before(async function() {
            server = await createFileServer()
        })
        after(async function() {
            await server.close()
        })

        it('[敗-6][介-12] 起始載入之部分檔失敗: 其餘照常顯示, init照發, 其後每個失敗者發一次error並帶itemIndex與itemName', async function() {
            let { evs, on } = track()
            let p = await createPlot({}, { items: [bad('a'), good('b'), bad('c'), good('d')], on })
            assert.deepStrictEqual(evs.map((e) => e[0]), ['init', 'error', 'error'])
            assert.deepStrictEqual(evs.slice(1).sort((a, b) => a[2] - b[2]), [['error', msgRoot, 0, 'a'], ['error', msgRoot, 2, 'c']])
            assert.strictEqual(p.ev.getReady(), true)
            assert.strictEqual(p.ev.getReadyError(), null)

            //模型索引依已載入者之順序: 索引1為d, 名稱、標註、顏色皆屬d
            assert.deepStrictEqual(labels(p), ['b', 'd'])
            assert.deepStrictEqual(p.meshs().map((m) => m.name), ['b', 'd'])
            p.ev.setMeshColor(1, '#00ff00')
            assert.deepStrictEqual(p.meshs().map((m) => m.material.color.getHexString()), ['d65c5c', '00ff00'])
            p.ev.dispose()
        })

        it('[敗-6][載-7] 損毀之STL與損毀之VTP同樣逐檔失敗: 不顯示部分之面, 其餘模型照常', async function() {
            let { evs, on } = track()
            let cut = (name) => ({ type: 'stl', url: `data:model/stl;base64,${bin.subarray(0, bin.length - 20).toString('base64')}`, name })
            let p = await createPlot({}, { items: [good('a'), cut('b'), good('c')], on })
            let msgStl = 'invalid stl: must be a complete binary or ASCII STL with triangles'
            assert.deepStrictEqual(evs, [['init'], ['error', msgStl, 1, 'b']])
            assert.deepStrictEqual(labels(p), ['a', 'c'])
            evs.length = 0
            await assert.rejects(p.ev.addMesh(cut('d')), { message: msgStl })
            assert.deepStrictEqual(evs, [['error', msgStl, 0, 'd']])
            assert.deepStrictEqual(labels(p), ['a', 'c'])
            p.ev.dispose()
        })

        it('[敗-6] 起始載入全部失敗: 場景與items為[]時相同, init照發', async function() {
            let { evs, on } = track()
            let p0 = await createPlot({ useAxis: true }, { items: [] })
            let want = JSON.stringify(p0.signature())
            p0.ev.dispose()
            let p = await createPlot({ useAxis: true }, { items: [bad('a'), bad('b')], on })
            assert.strictEqual(JSON.stringify(p.signature()), want)
            assert.deepStrictEqual(evs, [['init'], ['error', msgRoot, 0, 'a'], ['error', msgRoot, 1, 'b']])
            p.ev.dispose()
        })

        it('[敗-6] setMeshs、addMeshs: 失敗者略過而不reject, 每個失敗者發一次error; 全部失敗之setMeshs以空清單取代', async function() {
            let { evs, on } = track()
            let p = await createPlot({}, { on })
            evs.length = 0
            await p.ev.addMeshs([good('b'), bad('c'), good('d')])
            assert.deepStrictEqual(labels(p), ['cube-a', 'b', 'd'])
            assert.deepStrictEqual(evs.splice(0), [['error', msgRoot, 1, 'c']])
            await p.ev.setMeshs([bad('e'), good('f')])
            assert.deepStrictEqual(labels(p), ['f'])
            assert.deepStrictEqual(evs.splice(0), [['error', msgRoot, 0, 'e']])
            await p.ev.setMeshs([bad('g'), bad('h')])
            assert.deepStrictEqual(labels(p), [])
            assert.deepStrictEqual(p.meshs(), [])
            assert.deepStrictEqual(evs.splice(0).map((e) => e[2]).sort(), [0, 1])
            await p.ev.setMeshs([bad(undefined)]) //未給名稱者itemName為空字串
            assert.deepStrictEqual(evs.splice(0), [['error', msgRoot, 0, '']])
            p.ev.dispose()
        })

        it('setMeshs、addMeshs未給清單者視為空清單, 不reject不發error', async function() {
            let { evs, on } = track()
            let p = await createPlot({}, { on })
            evs.length = 0
            await p.ev.addMeshs(undefined)
            await p.ev.addMeshs([])
            assert.deepStrictEqual(labels(p), ['cube-a'])
            await p.ev.setMeshs(undefined)
            assert.deepStrictEqual(labels(p), [])
            assert.deepStrictEqual(evs, [])
            p.ev.dispose()
        })

        it('[敗-6] addMesh: 失敗時發一次error並reject, 既有模型不變', async function() {
            let { evs, on } = track()
            let p = await createPlot({}, { on })
            evs.length = 0
            await assert.rejects(p.ev.addMesh(bad('b')), { message: msgRoot, itemIndex: 0, itemName: 'b' })
            assert.deepStrictEqual(evs.splice(0), [['error', msgRoot, 0, 'b']])
            await assert.rejects(p.ev.addMesh(bad(undefined)), { message: msgRoot, itemIndex: 0, itemName: '' })
            assert.deepStrictEqual(evs, [['error', msgRoot, 0, '']])

            //原錯誤物件直接加上屬性, 不另包一層(訊息為下載函數所給, 沒有cause)
            await assert.rejects(p.ev.addMesh({ type: 'stl', url: `${server.base}/none.stl`, name: 'n' }), (err) => {
                assert.deepStrictEqual([err.message, err.itemIndex, err.itemName, err.cause], [`fetch for "${server.base}/none.stl" responded with 404: Not Found`, 0, 'n', undefined])
                let own = (value) => ({ value, writable: true, enumerable: true, configurable: true }) //同一般賦值所得, 使用端可改寫或移除
                assert.deepStrictEqual(['itemIndex', 'itemName'].map((k) => Object.getOwnPropertyDescriptor(err, k)), [own(0), own('n')])
                return true
            })
            assert.deepStrictEqual(labels(p), ['cube-a'])
            p.ev.dispose()
        })

        it('[敗-6] 多檔因同一個錯誤物件或非錯誤物件而失敗時, 各自帶自己之itemIndex', async function() {
            let fetchOld = globalThis.fetch
            let shared = new Error('same')
            try {
                for (let [reason, message] of [[shared, 'same'], ['text', 'text'], [Object.freeze(new Error('frozen')), 'frozen']]) {
                    globalThis.fetch = async() => {
                        throw reason
                    }
                    let { evs, on } = track()
                    let causes = []
                    let error = (err) => {
                        causes.push(err.cause)
                        on.error(err)
                    }
                    let p = await createPlot({}, { items: [good('a'), good('b')], on: { ...on, error } })
                    assert.deepStrictEqual(evs, [['init'], ['error', message, 0, 'a'], ['error', message, 1, 'b']])
                    assert.strictEqual(causes[1], reason) //無法直接加上屬性者另產生錯誤, 以cause帶原錯誤
                    p.ev.dispose()
                }
            }
            finally {
                globalThis.fetch = fetchOld
            }
        })

        it('[R13] 失敗之原因不為錯誤物件者, 訊息取其可讀之內容, 沒有訊息者為固定文字; 建立圖台與其餘模型照常, addMesh亦發一次error並reject', async function() {
            let noText = 'load mesh failed'
            let secret = Object.create(null)
            let reasons = [
                [undefined, noText], [null, noText], ['', noText], [Object.freeze(new Error('')), noText],
                [{ message: 'from message' }, 'from message'], [{ code: 'E1' }, '{"code":"E1"}'], [secret, '{}'], [404, '404'],
            ]
            for (let [reason, message] of reasons) {
                globalThis.fetch = async(url, opt) => {
                    if (url === 'bad') {
                        throw reason
                    }
                    return fetchOrg(url, opt)
                }
                let { evs, on } = track()
                let causes = []
                let error = (err) => {
                    causes.push(err.cause === reason)
                    on.error(err)
                }
                let p = await createPlot({}, { items: [{ type: 'stl', url: 'bad', name: 'a' }, good('b')], on: { ...on, error } })
                assert.deepStrictEqual(evs, [['init'], ['error', message, 0, 'a']])
                assert.deepStrictEqual(labels(p), ['b'])
                evs.length = 0
                let errAdd = await p.ev.addMesh({ type: 'stl', url: 'bad', name: 'c' }).then(() => null, (err) => err)
                assert.ok(errAdd instanceof Error)
                assert.deepStrictEqual([errAdd.message, errAdd.itemIndex, errAdd.itemName], [message, 0, 'c'])
                assert.deepStrictEqual(evs, [['error', message, 0, 'c']])
                assert.deepStrictEqual(causes, [true, true])
                assert.deepStrictEqual(labels(p), ['b'])
                p.ev.dispose()
            }
        })

        it('[R13] 失敗之原因為無法加上或讀取屬性之錯誤物件者, 另產生錯誤; 其餘模型與初始化照常, addMesh亦發一次error並reject', async function() {
            let boom = () => {
                throw new Error('no access')
            }
            let def = (key, desc) => Object.defineProperty(new Error('org'), key, desc)
            let revoked = () => {
                let r = Proxy.revocable(new Error('org'), {})
                r.revoke()
                return r.proxy
            }
            let ignore = (key) => new Proxy(new Error('org'), { defineProperty: (t, k, desc) => k === key || Reflect.defineProperty(t, k, desc) })
            let noText = 'load mesh failed'
            let rows = {
                '凍結': [Object.freeze(new Error('org')), 'org'],
                '不可擴充': [Object.preventExtensions(new Error('org')), 'org'],
                '已有不可寫之itemName': [def('itemName', { value: 'old' }), 'org'],
                '已有不可寫之itemIndex': [def('itemIndex', { value: 9 }), 'org'],
                'itemName寫入即拋錯而不可重設': [def('itemName', { get: () => 'old', set: boom }), 'org'],
                'message讀取即拋錯': [def('message', { get: boom }), '[object Error]'],
                'stack讀取即拋錯': [def('stack', { get: boom }), 'org'],
                '已撤銷之Proxy': [revoked(), noText],
                '任何讀取皆拋錯之Proxy': [new Proxy(new Error('org'), { get: boom }), noText],
                '寫入無效果之Proxy': [new Proxy(new Error('org'), { defineProperty: () => true }), 'org'],
                '只有itemIndex寫入無效果之Proxy': [ignore('itemIndex'), 'org'],
                '只有itemName寫入無效果之Proxy': [ignore('itemName'), 'org'],
                '取原型即拋錯之Proxy': [new Proxy(new Error('org'), { getPrototypeOf: boom }), null],
            }
            for (let [name, [reason, message]] of Object.entries(rows)) {
                globalThis.fetch = async(url, opt) => {
                    if (url === 'bad') {
                        throw reason
                    }
                    return fetchOrg(url, opt)
                }
                let errs = []
                let evs = []
                let on = {
                    init: () => evs.push('init'),
                    error: (err) => {
                        evs.push('error')
                        errs.push(err)
                    },
                }
                let p = await createPlot({}, { items: [{ type: 'stl', url: 'bad', name: 'a' }, good('b')], on })
                let errAdd = await p.ev.addMesh({ type: 'stl', url: 'bad', name: 'c' }).then(() => null, (err) => err)
                assert.deepStrictEqual(evs, ['init', 'error', 'error'], name)
                assert.ok(errAdd === errs[1], name)
                for (let [i, [err, itemName]] of [[errs[0], 'a'], [errs[1], 'c']].entries()) {
                    assert.ok(err !== reason && err instanceof Error, `${name} ${i}`)
                    assert.deepStrictEqual([err.itemIndex, err.itemName, typeof err.stack], [0, itemName, 'string'], name)
                    if (message !== null) {
                        assert.strictEqual(err.message, message, name)
                    }
                }
                assert.deepStrictEqual(labels(p), ['b'], name)
                p.ev.dispose()
            }
        })

        it('[R13] 名稱讀取即拋錯之檔: 該檔發error而itemName為空字串, 其餘模型與初始化照常', async function() {
            let genBad = () => Object.defineProperty({ ...good('') }, 'name', {
                get: () => {
                    throw new Error('no name')
                },
            })
            let { evs, on } = track()
            let p = await createPlot({}, { items: [genBad(), good('b')], on })
            assert.deepStrictEqual(evs, [['init'], ['error', 'no name', 0, '']])
            await assert.rejects(p.ev.addMesh(genBad()), { message: 'no name', itemIndex: 0, itemName: '' })
            await p.ev.addMeshs([good('c'), genBad()])
            assert.deepStrictEqual(evs.slice(2), [['error', 'no name', 0, ''], ['error', 'no name', 1, '']])
            assert.deepStrictEqual(labels(p), ['b', 'c'])
            p.ev.dispose()
        })

        it('[R13] 載入程式匯入失敗者不保留: 該次之檔發error, 下一次載入重新匯入而成功', async function() {
            for (let [file, gen] of [['./addStl.mjs', good], ['./addVtp.mjs', far]]) {
                let url = `${urlPlot3d}?retry=${file}` //另一份plot3d, 其載入程式尚未匯入過
                failImport(url, file)
                let { evs, on } = track()
                let p = await createPlot({}, { items: [gen('a')], url, on })
                assert.deepStrictEqual(evs, [['init'], ['error', `import failed: ${file}`, 0, 'a']])
                evs.length = 0
                await p.ev.addMesh(gen('b'))
                await p.ev.addMesh(gen('c'))
                assert.deepStrictEqual(labels(p), ['b', 'c'])
                assert.deepStrictEqual(evs, [])
                p.ev.dispose()
            }
        })

        it('[載-8][介-12] 剔除三角形之warn: 起始者於init後補發, 執行中者即發; index為現行之模型索引', async function() {
            let { evs, on } = track()
            let p = await createPlot({}, { items: [bad('a'), good('b'), part('c')], on })
            assert.deepStrictEqual(evs.map((e) => e[0]).sort(), ['error', 'init', 'warn'])
            assert.strictEqual(evs[0][0], 'init')
            assert.deepStrictEqual(evs.find((e) => e[0] === 'warn')[1], { code: 'non-finite-vertex', index: 1, count: 1 })
            evs.length = 0
            await tick()
            p.ev.setMeshColor(1, '#ff0000')
            p.ev.resetView()
            await tick()
            assert.deepStrictEqual(evs, []) //只發一次
            await p.ev.addMesh(empty('d'))
            assert.deepStrictEqual(evs, [['warn', { code: 'non-finite-vertex', index: 2, count: 1 }]])
            p.ev.dispose()
        })

        it('[介-12] init前產生者依發生之次序補發', async function() {
            let { evs, on } = track()
            let url = server.set('late.vtp', '<html></html>', { hold: true })
            let pm = createPlot({}, { items: [{ url, name: 'a' }, bad('b'), part('c'), bad('d')], on })
            await until(() => server.count('late.vtp') === 1)
            for (let i = 0; i < 20; i++) { //其餘三檔皆為data網址, 由另一條序列依序完成
                await new Promise((resolve) => setTimeout(resolve, 5))
            }
            server.release('late.vtp')
            let p = await pm
            assert.deepStrictEqual(evs.map((e) => [e[0], e[0] === 'warn' ? e[1].index : e[3]]), [['init', undefined], ['error', 'b'], ['warn', 0], ['error', 'd'], ['error', 'a']])
            p.ev.dispose()
        })

        it('[介-12] init前銷毀者丟棄暫存之提示', async function() {
            let { evs, on } = track()
            let plot = await loadPlot3d()
            let ev = await plot([bad('a'), part('b')], { domPanel: genPanel() })
            for (let [name, fun] of Object.entries(on)) {
                ev.on(name, fun)
            }
            ev.dispose()
            await tick()
            await tick()
            assert.deepStrictEqual(evs, [])
        })

        it('[載-8] 空模型占一個索引而不計入範圍, 不顯示標註, 圖例仍有名稱', async function() {
            for (let useAxis of [true, false]) {
                let p0 = await createPlot({ useAxis }, { items: [far('a')] })
                let want = p0.signature()
                p0.ev.dispose()
                let p = await createPlot({ useAxis }, { items: [far('a'), empty('b')] })
                let got = p.signature()
                assert.deepStrictEqual(got.objects.filter((s) => !want.objects.includes(s)).map((s) => JSON.parse(s).at(-1)), [[]]) //只多一個沒有頂點之模型
                assert.strictEqual(got.objects.length, want.objects.length + 1)
                assert.deepStrictEqual(labels(p), ['a', 'b'])

                //對空模型之操作不拋錯, 其後之模型索引不受影響
                p.ev.setMeshVisible(1, false)
                p.ev.setMeshLabelText(1, 'x')
                p.ev.setMeshLabelVisible(1, true)
                p.ev.resetView()
                await p.ev.addMesh(good('c'))
                assert.deepStrictEqual(labels(p), ['a', 'b', 'c'])
                assert.deepStrictEqual(p.ev.getMeshsInfor().map((m) => m.visible), [true, false, true])
                p.ev.dispose()
            }
        })

        it('隱藏之模型不計入範圍: 再加入模型時依顯示中者正規化', async function() {
            let radius = async(hides) => { //原點之立方體與遠處之模型, 隱藏所列者後再加入一個原點之立方體, 取首個模型正規化後之半徑
                let p = await createPlot({}, { items: [good('a'), far('b')] })
                hides.forEach((i) => p.ev.setMeshVisible(i, false))
                await p.ev.addMesh(good('c'))
                let r = p.meshs()[0].geometry.boundingSphere.radius
                p.ev.dispose()
                return r
            }
            let p0 = await createPlot({}, { items: [good('a'), good('c')] })
            let want = p0.meshs()[0].geometry.boundingSphere.radius
            p0.ev.dispose()
            assert.ok(Math.abs(await radius([1]) - want) < 1e-3)
            assert.ok(await radius([]) < want / 10)
        })

        it('[載-8] 只有一個三角形之模型計入範圍, 三點重合而只剩一個頂點者亦同', async function() {
            let tri = (pts) => ({ type: 'vtp', url: urlOf(genDoc({ np: 3, npo: 1, pts: daPts(pts), ...genPolys('0 1 2', '3') })), name: 't' })
            let get = async(items) => { //首個模型正規化後之半徑, 與末個模型之索引數及頂點數
                let p = await createPlot({}, { items })
                let gs = p.meshs().map((m) => m.geometry)
                p.ev.dispose()
                return [gs[0].boundingSphere.radius, gs.at(-1).getIndex().count, gs.at(-1).getAttribute('position').count]
            }
            let [want] = await get([good('a')])
            for (let [pts, n] of [['100 200 300 110 200 300 110 210 300', 3], ['100 200 300 100 200 300 100 200 300', 1]]) {
                let [r, ni, np] = await get([good('a'), tri(pts)])
                assert.deepStrictEqual([ni, np], [3, n])
                assert.ok(r < want / 10, pts)
            }
        })

        it('resetView依顯示中之模型重算範圍, 座標軸之刻度隨之重建', async function() {
            let ticks = (p) => { //場景內全部標註之文字, 不含模型之標註
                let ls = labels(p)
                let rs = []
                p.renderer.scene.traverse((o) => {
                    if (o.isCSS2DObject && !ls.includes(o.element.textContent)) {
                        rs.push(o.element.textContent)
                    }
                })
                return rs.sort()
            }
            let p0 = await createPlot({ useAxis: true }, { items: [good('a')] })
            let want = ticks(p0)
            p0.ev.dispose()
            let p = await createPlot({ useAxis: true }, { items: [good('a'), far('b')] })
            p.ev.setMeshVisible(1, false)
            assert.notDeepStrictEqual(ticks(p), want)
            p.ev.resetView()
            assert.ok(want.length > 0)
            assert.deepStrictEqual(ticks(p), want)
            p.ev.dispose()
        })

        it('[載-8] 只有空模型時不繪座標軸亦不拋錯, 再加入模型後與只有該模型時相同', async function() {
            let p0 = await createPlot({ useAxis: true }, { items: [far('a')] })
            let want = p0.signature()
            p0.ev.dispose()
            p0 = await createPlot({ useAxis: false }, { items: [empty('b')] })
            let nObject = p0.signature().objects.length
            p0.ev.dispose()
            assert.ok(nObject < want.objects.length)
            let p = await createPlot({ useAxis: true }, { items: [empty('b')] })
            assert.deepStrictEqual(labels(p), ['b'])
            assert.strictEqual(p.signature().objects.length, nObject) //無範圍時與未使用座標軸者相同
            p.ev.setAxisXTickNum(5)
            p.ev.setAxisXTickNum(11)
            assert.strictEqual(p.signature().objects.length, nObject)
            p.ev.resetView()
            assert.strictEqual(p.signature().objects.length, nObject)
            await p.ev.addMesh(far('a'))
            p.ev.resetView()
            assert.deepStrictEqual(want.objects.filter((s) => !p.signature().objects.includes(s)), [])
            p.ev.dispose()
        })

        it('[載-12] setMeshs再次呼叫: 前一次之下載中止且未開始者不再開始, 不reject不發error, 只留最後一次之結果', async function() {
            let { evs, on } = track()
            let p = await createPlot({}, { on })
            evs.length = 0
            let hold = ['s1.stl', 's2.stl', 's3.stl'].map((name) => ({ url: server.set(name, bin, { hold: true }), name }))
            let aborteds = spyFetch()
            let pm1 = p.ev.setMeshs(hold)
            await until(() => server.count('s1.stl') === 1 && server.count('s2.stl') === 1)
            assert.deepStrictEqual(aborteds(), [false, false])
            let pm2 = p.ev.setMeshs([good('z')])
            assert.deepStrictEqual(aborteds().slice(0, 2), [true, true]) //呼叫當下即中止
            await pm1
            await pm2
            assert.deepStrictEqual(labels(p), ['z'])
            await until(() => server.count('s1.stl', 'aborted') === 1 && server.count('s2.stl', 'aborted') === 1)
            assert.strictEqual(server.count('s3.stl'), 0)
            assert.deepStrictEqual(evs, [])
            p.ev.dispose()
        })

        it('[載-12] 銷毀時中止進行中之addMesh、addMeshs、setMeshs: 不reject不發error, 下載全部中斷, 未採用之模型已釋放', async function() {
            let errs = []
            let onErr = (err) => errs.push(err)
            process.on('unhandledRejection', onErr)
            try {
                let { evs, on } = track()
                let p = await createPlot({}, { on })
                evs.length = 0
                let gen = (name) => ({ url: server.set(name, bin, { hold: true }), name })
                let aborteds = spyFetch()
                let nGeometry = countGeometrys()
                await p.ev.addMesh(good('done1')) //已完成者不再登記, 銷毀時不受影響
                await p.ev.addMeshs([good('done2')])
                let pms = [p.ev.addMesh(gen('d1.stl')), p.ev.addMeshs([gen('d2.stl'), good('ok')]), p.ev.setMeshs([gen('d3.stl')])]
                await until(() => ['d1.stl', 'd2.stl', 'd3.stl'].every((name) => server.count(name) === 1))
                await until(() => nGeometry() === 3) //同批之ok已產生模型, 但因d2未完成而尚未採用
                assert.deepStrictEqual(aborteds(), [false, false, false, false, false, false])
                p.ev.dispose()
                assert.deepStrictEqual(aborteds(), [false, false, true, true, true, true]) //銷毀當下即中止
                assert.deepStrictEqual(await Promise.all(pms), [undefined, undefined, undefined])
                await until(() => ['d1.stl', 'd2.stl', 'd3.stl'].every((name) => server.count(name, 'aborted') === 1))
                assert.strictEqual(server.count(null, 'open'), 0)
                assert.strictEqual(nGeometry(), 0)
                assert.deepStrictEqual(evs, [])
                await tick()
                assert.deepStrictEqual(errs, [])
            }
            finally {
                process.off('unhandledRejection', onErr)
            }
        })

        it('[載-12] 銷毀後呼叫addMesh、addMeshs、setMeshs: 不下載不發事件不reject', async function() {
            let { evs, on } = track()
            let nGeometry = countGeometrys()
            let p = await createPlot({}, { on })
            evs.length = 0
            p.ev.dispose()
            let aborteds = spyFetch()
            let nChange = 0
            p.ev.on('mesh-change', () => {
                nChange++
            })
            for (let [name, v] of [['addMesh', good('z')], ['addMeshs', [good('z')]], ['addMeshs', []], ['setMeshs', [good('z')]], ['setMeshs', []]]) {
                assert.strictEqual(await p.ev[name](v), undefined)
            }
            assert.deepStrictEqual([aborteds(), nChange, evs, nGeometry()], [[], 0, [], 0])
        })

        it('[載-12] 中止或銷毀之後不再更動場景, 不論發生於載入完成後之哪一個微任務; 未採用之模型已釋放', async function() {

            //waitMicro, 越過n個微任務
            let waitMicro = async(n) => {
                for (let i = 0; i < n; i++) {
                    await null
                }
            }

            //afterParse, 下一個模型幾何產生後越過n個微任務即執行fun
            let afterParse = (n, fun) => {
                let org = BufferGeometry.prototype.setIndex
                let used = false
                BufferGeometry.prototype.setIndex = function(...a) {
                    if (!used && this.type === 'BufferGeometry') {
                        used = true
                        waitMicro(n).then(fun)
                    }
                    return org.apply(this, a)
                }
            }

            let nBefore = 0 //發生於採用之前者之次數
            let nAfter = 0
            for (let n = 0; n <= 24; n++) {

                //setMeshs之signal, 空清單者自呼叫起算, 有模型者自模型產生起算
                for (let vs of [[], [good('z')]]) {
                    let { evs, on } = track()
                    let p = await createPlot({}, { on })
                    evs.length = 0
                    let ac = new AbortController()
                    let atAbort = null
                    let abort = () => {
                        ac.abort()
                        atAbort = labels(p)
                    }
                    if (vs.length > 0) {
                        afterParse(n, abort)
                    }
                    let pm = p.ev.setMeshs(vs, { signal: ac.signal })
                    if (vs.length === 0) {
                        waitMicro(n).then(abort)
                    }
                    await pm
                    await until(() => atAbort !== null, 'abort')
                    await tick()
                    assert.deepStrictEqual(labels(p), atAbort, `setMeshs ${vs.length} ${n}`)
                    let isBefore = atAbort[0] === 'cube-a'
                    nBefore += isBefore ? 1 : 0
                    nAfter += isBefore ? 0 : 1
                    assert.deepStrictEqual(evs, [])
                    p.ev.dispose()
                    Object.assign(BufferGeometry.prototype, { setIndex, dispose })
                }

                //銷毀
                for (let name of ['addMesh', 'addMeshs', 'setMeshs']) {
                    let { evs, on } = track()
                    let nGeometry = countGeometrys()
                    let p = await createPlot({}, { on })
                    evs.length = 0
                    let isDisposed = false
                    let nChange = 0
                    p.ev.on('mesh-change', () => {
                        nChange += isDisposed ? 1 : 0
                    })
                    afterParse(n, () => {
                        isDisposed = true
                        p.ev.dispose()
                    })
                    await p.ev[name](name === 'addMesh' ? good('z') : [good('z')])
                    await until(() => isDisposed, 'dispose')
                    await tick()
                    assert.deepStrictEqual([nChange, evs, nGeometry()], [0, [], 0], `${name} ${n}`)
                    Object.assign(BufferGeometry.prototype, { setIndex, dispose })
                }
            }
            assert.ok(nBefore > 5 && nAfter > 5, `兩種時機皆須發生: ${nBefore} ${nAfter}`)
        })

        it('[載-12] setMeshs之空清單亦受中止: 同一輪內中止或再次呼叫者不清除既有模型', async function() {
            let p = await createPlot()
            let ac = new AbortController()
            let pm = p.ev.setMeshs([], { signal: ac.signal })
            ac.abort()
            await pm
            assert.deepStrictEqual(labels(p), ['cube-a'])
            let ns = []
            p.ev.on('mesh-change', () => ns.push(labels(p)))
            await Promise.all([p.ev.setMeshs([]), p.ev.setMeshs([good('z')])])
            assert.deepStrictEqual(ns, [['z']]) //前一次未曾清除場景
            await p.ev.setMeshs([])
            assert.deepStrictEqual(labels(p), []) //未中止者照常清除
            p.ev.dispose()
        })

        it('[載-12] 起始載入與setMeshs收signal: 中止者下載中斷且不採用; 結束後不留監聽', async function() {
            let gen = () => {
                let ac = new AbortController()
                let funs = new Set()
                for (let [key, act] of [['addEventListener', 'add'], ['removeEventListener', 'delete']]) {
                    let org = ac.signal[key]
                    ac.signal[key] = (type, fun) => {
                        funs[act](fun) //須傳入同一函數才算移除
                        return org.call(ac.signal, type, fun)
                    }
                }
                return { ac, count: () => funs.size }
            }

            //起始載入
            let s = gen()
            let aborteds = spyFetch()
            let plot = await loadPlot3d()
            let pm = plot([{ url: server.set('i1.stl', bin, { hold: true }), name: 'i' }], { domPanel: genPanel(), signal: s.ac.signal })
            await until(() => server.count('i1.stl') === 1)
            assert.strictEqual(s.count(), 1)
            s.ac.abort()
            assert.deepStrictEqual(aborteds(), [true]) //中止當下即斷開
            let ev = await pm
            await until(() => server.count('i1.stl', 'aborted') === 1)
            assert.deepStrictEqual([ev.getMeshsInfor(), s.count()], [[], 0])
            ev.dispose()

            //setMeshs
            let p = await createPlot()
            s = gen()
            pm = p.ev.setMeshs([{ url: server.set('i2.stl', bin, { hold: true }), name: 'i' }], { signal: s.ac.signal })
            await until(() => server.count('i2.stl') === 1)
            s.ac.abort()
            assert.strictEqual(aborteds().at(-1), true)
            await pm
            assert.deepStrictEqual([labels(p), s.count()], [['cube-a'], 0])
            s = gen()
            await p.ev.setMeshs([good('n')], { signal: s.ac.signal })
            assert.deepStrictEqual([labels(p), s.count()], [['n'], 0])
            s.ac.abort() //結束後才中止者不影響
            await tick()
            assert.deepStrictEqual(labels(p), ['n'])

            //不為AbortSignal者視為未給
            for (let signal of [{}, 'x', new AbortController()]) {
                await p.ev.setMeshs([good('m')], { signal })
                assert.deepStrictEqual(labels(p), ['m'])
                await p.ev.setMeshs([good('n')], { signal: null })
                assert.deepStrictEqual(labels(p), ['n'])
            }
            p.ev.dispose()
        })

    })

    describe('首次正規化之前', function() {

        //大小與位置不同之二個模型, 使範圍是否只計顯示中者之結果不同
        let genItem = (name, [x, y, z], r) => {
            let pts = [[x - r, y - r, z - r], [x + r, y - r, z - r], [x + r, y + r, z + r], [x - r, y + r, z]]
            return { type: 'vtp', name, color: '#ff0000', url: `data:application/xml;base64,${Buffer.from(genDoc({ pts: daPts(pts.flat().join(' ')) })).toString('base64')}` }
        }
        let items = () => [genItem('a', [10, 20, 30], 1), genItem('b', [300, 20, 30], 40)]

        //open, 於首次正規化之前執行before, 完成初始化後回傳各模型之頂點、範圍球、標註與刻度之文字
        let open = async(before = () => {}, { opt = {}, after = () => {} } = {}) => {
            let plot3d = await loadPlot3d()
            let reg = globalThis.__plot3dFakes
            let errs = []
            let ev = await plot3d(items(), { domPanel: genPanel(), useAxis: true, ...opt })
            ev.on('error', (err) => errs.push(err.message))
            assert.strictEqual(ev.getReady(), false)
            let renderer = reg.webgl.at(-1)
            let rendererLabels = reg.css2d.at(-1)
            await before(ev, rendererLabels.domElement)
            await until(() => ev.getReady() || ev.getReadyError() !== null, 'ready')
            assert.deepStrictEqual([ev.getReadyError(), errs], [null, []])
            after(ev)
            ev.render()
            let meshs = []
            let texts = []
            renderer.scene.traverse((o) => {
                if (o.isMesh && o.name) {
                    meshs.push([o.name, [...o.geometry.attributes.position.array], o.geometry.boundingSphere.radius])
                }
                if (o.isCSS2DObject) {
                    texts.push(o.element.textContent)
                }
            })
            ev.dispose()
            return { meshs, texts: texts.sort() }
        }

        let ref = null
        before(async function() {
            ref = await open()
            assert.ok(ref.meshs.flatMap((m) => m[1]).every((v) => Number.isFinite(v) && Math.abs(v) <= 0.5 + 1e-6))
            assert.ok(ref.meshs.every((m) => m[2] > 0.001 && m[2] <= 0.5 + 1e-6), JSON.stringify(ref.meshs.map((m) => m[2])))
        })

        it('[R12] 呼叫resetView不損壞模型: 不論幾次與引數, 完成初始化後與未呼叫者相同', async function() {
            for (let before of [
                (ev) => ev.resetView(),
                (ev) => ev.resetView({ resetCamera: false }),
                (ev) => {
                    ev.resetView()
                    ev.resetView({ onlyVisible: true })
                    ev.resetView()
                },
            ]) {
                assert.deepStrictEqual(await open(before), ref)
            }
        })

        it('[R12] resetView之onlyVisible於首次正規化時採用: 結果同初始化後以相同引數重設者, 最後一次之要求為準', async function() {
            let hide = (ev) => ev.setMeshVisible(1, false)
            let genAfter = (onlyVisible) => open(hide, { after: (ev) => ev.resetView({ onlyVisible }) })
            let [all, vis] = [await genAfter(false), await genAfter(true)]
            assert.notDeepStrictEqual(all, vis) //對照: 二種範圍之結果不同
            assert.deepStrictEqual(await open(hide), vis)
            for (let [calls, want] of [[[false], all], [[true], vis], [[true, false], all], [[false, true], vis], [[false, undefined], vis]]) {
                let got = await open((ev) => {
                    hide(ev)
                    calls.forEach((onlyVisible) => ev.resetView({ onlyVisible }))
                })
                assert.deepStrictEqual(got, want, JSON.stringify(calls))
            }

            //只用於首次, 其後加入模型時仍只計顯示中者
            let add = async(ev) => {
                await ev.addMesh(genItem('c', [10, 20, 30], 2))
            }
            let run = async(before) => {
                let p = await createPlot({}, { items: items() })
                before(p.ev)
                await add(p.ev)
                let r = p.meshs().map((m) => [...m.geometry.attributes.position.array])
                p.ev.dispose()
                return r
            }
            let plot3d = await loadPlot3d()
            let ev = await plot3d(items(), { domPanel: genPanel() })
            let renderer = globalThis.__plot3dFakes.webgl.at(-1)
            hide(ev)
            ev.resetView({ onlyVisible: false })
            await until(() => ev.getReady(), 'ready')
            await add(ev)
            let got = []
            renderer.scene.traverse((o) => {
                if (o.isMesh && o.name) {
                    got.push([...o.geometry.attributes.position.array])
                }
            })
            ev.dispose()
            assert.deepStrictEqual(got, await run(hide))
        })

        it('[R12] 每一個公開方法於首次正規化之前呼叫者, 不拋錯且不損壞模型: 頂點與標註皆與未呼叫者相同', async function() {
            let args = {
                addSlice: [{ type: 'x' }],
                updateSlice: ['s', { pos: 1 }],
                removeSlice: ['s'],
                setSlices: [[{ type: 'line' }]],
                setOptSlices: [[{ type: 'y' }]],
                setSliceStyle: [{}],
                setSliceTexts: [{ nameX: '橫{n}' }],
                setCameraViewAngle: [10, 20],
                setMeshVisible: [1, true],
                setMeshColor: [1, '#00ff00'],
                setMeshLabelVisible: [1, true],
                setMeshLabelText: [1, 'T'],
                setMeshLabelTextColor: [1, 'red'],
                setMeshLabelTextFontFamily: [1, 'serif'],
                setMeshLabelTextFontSize: [1, '2rem'],
            }
            let skips = ['_events', '_eventsCount', 'dispose', 'addMesh', 'addMeshs', 'setMeshs', 'cleanMeshs'] //會改變模型者見下列各案
            let names = [...evKeys, ...evKeysSlice, ...evKeysLite].filter((name) => !skips.includes(name))
            let n = 0
            for (let name of names) {
                let key = name.slice(3, 4).toLowerCase() + name.slice(4)
                let got = await open((ev) => {
                    n++
                    if (name === 'beginBatchUpdate' || name === 'endBatchUpdate') {
                        ev.beginBatchUpdate()
                        ev.endBatchUpdate()
                        return
                    }
                    ev[name](...(args[name] || (name.startsWith('set') ? [alt[key]] : [])))
                })
                assert.deepStrictEqual(got.meshs, ref.meshs, name)
                assert.deepStrictEqual(got.texts.filter((s) => ['a', 'b'].includes(s)), ['a', 'b'], name) //標註各一份, 文字於標註建立前不可設定
                assert.ok(got.texts.every((s) => s !== 'NaN' && s !== 'Infinity'), `${name} ${got.texts}`)
            }
            assert.strictEqual(n, evKeys.length + evKeysSlice.length + evKeysLite.length - skips.length)
        })

        it('[R12] 點選於首次正規化之前不發click-mesh: 座標尚無從換算', async function() {
            let clicks = []
            let nHit = 0
            let got = await open((ev, dom) => {
                ev.on('click-mesh', (msg) => clicks.push(msg))

                //相機看向模型b之原始座標, 使點選落在尚未正規化之模型上
                let { camera } = globalThis.__plot3dFakes.controls.at(-1)
                camera.position.set(300, 20, 230)
                camera.lookAt(300, 20, 30)
                camera.updateMatrixWorld(true)
                let geometry = new BufferGeometry()
                geometry.setAttribute('position', new Float32BufferAttribute([260, -20, -10, 340, -20, -10, 340, 60, 70, 260, 60, 30], 3))
                geometry.setIndex([0, 1, 2, 0, 2, 3])
                let raycaster = new Raycaster()
                raycaster.setFromCamera(new Vector2(0, 0), camera)
                nHit = raycaster.intersectObject(new Mesh(geometry)).length

                for (let type of ['pointerdown', 'pointerup']) {
                    dom.dispatch(type, { button: 0, isPrimary: true, pointerId: 1, clientX: 400, clientY: 300 })
                }
            })
            assert.ok(nHit > 0) //對照: 該處確有模型
            assert.deepStrictEqual(clicks, [])
            assert.deepStrictEqual(got, ref)
        })

        it('[R12] 模型之增刪於首次正規化之前完成者: 標註與座標軸只有一份, 結果同一次載入相同模型', async function() {
            let plot3d = await loadPlot3d()
            let reg = globalThis.__plot3dFakes
            let org = globalThis.setTimeout
            let more = genItem('c', [10, 20, 90], 5)
            for (let [change, want] of [
                [(ev) => ev.addMesh(more), [...items(), more]],
                [(ev) => ev.addMeshs([more]), [...items(), more]],
                [(ev) => ev.setMeshs([more]), [more]],
                [(ev) => ev.setMeshs([]), []],
                [(ev) => ev.cleanMeshs(), []],
            ]) {
                let read = (renderer) => {
                    let r = []
                    renderer.scene.traverse((o) => {
                        if (o.isMesh && o.name) {
                            r.push([o.name, ...o.geometry.attributes.position.array])
                        }
                        if (o.isCSS2DObject) {
                            r.push([o.element.textContent, ...o.position.toArray()])
                        }
                    })
                    return r.sort()
                }

                //首次正規化由0毫秒之計時器啟動, 於建立期間扣住, 使增刪先完成
                let held = []
                globalThis.setTimeout = (fun, ms, ...a) => ms === 0 ? held.push(() => fun(...a)) : org(fun, ms, ...a)
                let ev = null
                try {
                    ev = await plot3d(items(), { domPanel: genPanel(), useAxis: true })
                }
                finally {
                    globalThis.setTimeout = org
                }
                let renderer = reg.webgl.at(-1)
                assert.ok(held.length > 0)
                await change(ev)
                assert.strictEqual(ev.getReady(), false)
                held.forEach((fun) => fun())
                await until(() => ev.getReady(), 'ready')
                let p = await createPlot({ useAxis: true }, { items: want })
                assert.deepStrictEqual(read(renderer), read(p.renderer))
                ev.dispose()
                p.ev.dispose()
            }
        })

    })

    describe('點擊偵測', function() {

        let setup = async() => {
            let p = await createPlot()
            p.lookAtMesh()
            return p
        }

        let gesture = async(steps) => {
            let p = await setup()
            for (let [type, ev] of steps) {
                p.pointer(type, ev)
            }
            let n = p.clicks.length
            p.ev.dispose()
            return n
        }

        it('主指標主要按鍵原地按下放開發一次click-mesh, 內容含區塊資訊', async function() {
            let p = await setup()
            p.pointer('pointerdown')
            p.pointer('pointerup')
            assert.strictEqual(p.clicks.length, 1)
            let { index, name, color, visible, point } = p.clicks[0]
            assert.deepStrictEqual([index, name, color, visible], [0, 'cube-a', 'rgba(214, 92, 92, 1)', true])
            assert.ok(Number.isFinite(point.x) && Number.isFinite(point.y) && Number.isFinite(point.z))
            p.ev.dispose()
        })

        it('點選之位置為視線與模型表面最近之交點(原始座標), 內容只有五個鍵', async function() {
            let p = await setup()
            let camera = p.renderer.camera
            let mesh = p.meshs()[0]
            let vs = mesh.geometry.getAttribute('position').array
            let is = mesh.geometry.getIndex().array
            let sub = (a, b) => a.map((v, k) => v - b[k])
            let dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
            let cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

            //hit, 視線與各三角形之最近交點(正規化座標), 不使用Raycaster
            let hit = (o, d) => {
                let best = Infinity
                for (let i = 0; i < is.length; i += 3) {
                    let [a, b, c] = [0, 1, 2].map((k) => [...vs.slice(is[i + k] * 3, is[i + k] * 3 + 3)])
                    let [e1, e2] = [sub(b, a), sub(c, a)]
                    let h = cross(d, e2)
                    let det = dot(e1, h)
                    let s = sub(o, a)
                    let u = dot(s, h) / det
                    let q = cross(s, e1)
                    let v = dot(d, q) / det
                    let t = dot(e2, q) / det
                    if (det !== 0 && u >= 0 && v >= 0 && u + v <= 1 && t > 0) {
                        best = Math.min(best, t)
                    }
                }
                return best === Infinity ? null : o.map((v, k) => v + d[k] * best)
            }

            //toOrg, 正規化座標換回原始座標: 由模型之範圍盒與所報之原始範圍對應
            let { min, max } = mesh.geometry.boundingBox
            let bounds = p.ev.getSliceBounds()
            let toOrg = (q) => ['x', 'y', 'z'].map((k, i) => bounds[k][0] + (q[i] - min[k]) / (max[k] - min[k]) * (bounds[k][1] - bounds[k][0]))
            let num = 0
            for (let [x, y] of [[400, 300], [371, 288], [430, 330], [405, 262], [10, 10]]) {
                let n = p.clicks.length
                p.pointer('pointerdown', { clientX: x, clientY: y })
                p.pointer('pointerup', { clientX: x, clientY: y })
                let toWorld = (z) => new Vector3(x / 800 * 2 - 1, 1 - y / 600 * 2, z).unproject(camera).toArray()
                let o = toWorld(-1)
                let want = hit(o, sub(toWorld(1), o))
                assert.strictEqual(p.clicks.length - n, want === null ? 0 : 1, `${x},${y}`)
                if (want === null) {
                    continue
                }
                num++
                assert.deepStrictEqual(Object.keys(p.clicks[n]), ['index', 'name', 'color', 'visible', 'point'])
                let { point } = p.clicks[n]
                let size = Math.max(...Object.values(bounds).map(([lo, hi]) => hi - lo))
                toOrg(want).forEach((v, i) => assert.ok(Math.abs(v - point['xyz'[i]]) < size * 1e-5, `${x},${y}: ${toOrg(want)} ${JSON.stringify(point)}`))
            }
            assert.strictEqual(num, 4)
            p.ev.dispose()
        })

        it('右鍵、中鍵、側鍵不發事件', async function() {
            for (let button of [1, 2, 3, 4]) {
                assert.strictEqual(await gesture([['pointerdown', { button }], ['pointerup', { button }]]), 0, `button ${button}`)
            }
        })

        it('按下為主要按鍵但放開為右鍵(或反之)不發事件', async function() {
            assert.strictEqual(await gesture([['pointerdown'], ['pointerup', { button: 2 }]]), 0)
            assert.strictEqual(await gesture([['pointerdown', { button: 2 }], ['pointerup']]), 0)
            //同時按住兩鍵時瀏覽器只於第一鍵按下與最後一鍵放開發事件: 前一輪留下之左鍵起點不得供下一輪使用
            assert.strictEqual(await gesture([['pointerdown'], ['pointerup', { button: 2 }], ['pointerdown', { button: 2 }], ['pointerup']]), 0)
        })

        it('右鍵按下不覆蓋左鍵之起點', async function() {
            assert.strictEqual(await gesture([['pointerdown'], ['pointerdown', { button: 2, clientX: 700 }], ['pointerup']]), 1)
        })

        it('非主要指標之按下與放開不發事件', async function() {
            assert.strictEqual(await gesture([['pointerdown', { isPrimary: false, pointerId: 7 }], ['pointerup', { isPrimary: false, pointerId: 7 }]]), 0)
            assert.strictEqual(await gesture([['pointerdown'], ['pointerup', { isPrimary: false }]]), 0)
            assert.strictEqual(await gesture([['pointerdown', { isPrimary: false }], ['pointerup']]), 0)
        })

        it('放開之pointerId須與按下相同', async function() {
            assert.strictEqual(await gesture([['pointerdown', { pointerId: 3 }], ['pointerup', { pointerId: 4 }]]), 0)
        })

        it('雙指操作不發事件: 第二指按下即清除起點, 兩指依任一順序放開皆0次', async function() {
            let f1 = { pointerId: 2, isPrimary: true }
            let f2 = { pointerId: 3, isPrimary: false }
            assert.strictEqual(await gesture([['pointerdown', f1], ['pointerdown', f2], ['pointerup', f1], ['pointerup', f2]]), 0)
            assert.strictEqual(await gesture([['pointerdown', f1], ['pointerdown', f2], ['pointerup', f2], ['pointerup', f1]]), 0)
        })

        it('雙指操作後再單指點擊仍發事件', async function() {
            let f1 = { pointerId: 2, isPrimary: true }
            let f2 = { pointerId: 3, isPrimary: false }
            assert.strictEqual(await gesture([['pointerdown', f1], ['pointerdown', f2], ['pointerup', f2], ['pointerup', f1], ['pointerdown', { pointerId: 5 }], ['pointerup', { pointerId: 5 }]]), 1)
        })

        it('移動量超過5px視為拖曳, 恰5px仍為點擊', async function() {
            assert.strictEqual(await gesture([['pointerdown'], ['pointerup', { clientX: 403, clientY: 304 }]]), 1) //距離恰5
            assert.strictEqual(await gesture([['pointerdown'], ['pointerup', { clientX: 403, clientY: 304.01 }]]), 0)
            assert.strictEqual(await gesture([['pointerdown'], ['pointerup', { clientX: 406 }]]), 0)
        })

        it('沒有按下之放開、按下後取消, 皆不發事件', async function() {
            assert.strictEqual(await gesture([['pointerup']]), 0)
            assert.strictEqual(await gesture([['pointerdown'], ['pointercancel'], ['pointerup']]), 0)
            assert.strictEqual(await gesture([['pointerdown'], ['pointerup'], ['pointerup']]), 1) //起點只用一次
        })

        it('dispose後移除三個指標監聽', async function() {
            let p = await setup()
            let el = p.rendererLabels.domElement
            assert.deepStrictEqual(['pointerdown', 'pointerup', 'pointercancel'].map((t) => el.countListeners(t)), [1, 1, 1])
            p.ev.dispose()
            assert.deepStrictEqual(['pointerdown', 'pointerup', 'pointercancel'].map((t) => el.countListeners(t)), [0, 0, 0])
        })

    })

})
