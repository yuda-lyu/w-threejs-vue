import assert from 'assert'
import { createPlot } from './tools/plot3dHarness.mjs'


//於Node內執行真plot3d(只換掉須WebGL與DOM版面之部分, 見test/tools/plot3dHarness.mjs), 驗各set*函數之接線與點擊偵測
//規則帳本對應: sgud/rule/rulebook.md 之 R10


//改前版ev物件之鍵集合(於1.0.141之原始碼上以同一harness取得)
let evKeys = ['_events', '_eventsCount', 'addMesh', 'addMeshs', 'beginBatchUpdate', 'cleanMeshs', 'dispose', 'endBatchUpdate', 'getCameraType', 'getCameraViewAngle', 'getMeshsInfor', 'getReady', 'getReadyError', 'getUseAutoRotate', 'getUseAxis', 'getUseHelperAxes', 'getUseHelperGrid', 'render', 'resetView', 'resize', 'setAutoRotateDeg']
    .concat(['X', 'Y', 'Z'].flatMap((A) => ['GridLineColor', 'GridLineWidth', 'LineColor', 'LineWidth', 'TickLabelColor', 'TickLabelDig', 'TickLabelDistance', 'TickLabelFontFamily', 'TickLabelFontSize', 'TickLineColor', 'TickLineLength', 'TickLineWidth', 'TickNum', 'Title', 'TitleColor', 'TitleDistance', 'TitleFontFamily', 'TitleFontSize'].map((s) => `setAxis${A}${s}`)))
    .concat(['setBackgroundColor', 'setCameraAzimuthAngle', 'setCameraFar', 'setCameraFov', 'setCameraNear', 'setCameraOrthographicRatio', 'setCameraPolarAngle', 'setCameraType', 'setCameraViewAngle', 'setHelperAxesLengthRatio', 'setHelperGridDensity', 'setHelperGridLengthRatio', 'setHelperGridPositionRatioZ', 'setLightAmbientColor', 'setLightDirectionColor', 'setLightDirectionIntensity', 'setLightDirectionPos', 'setLightPointColor', 'setLightPointDecay', 'setLightPointDistance', 'setLightPointIntensity', 'setLightPointPoss', 'setMeshColor', 'setMeshLabelText', 'setMeshLabelTextColor', 'setMeshLabelTextFontFamily', 'setMeshLabelTextFontSize', 'setMeshLabelVisible', 'setMeshVisible', 'setMeshs', 'setUseAutoRotate', 'setUseAxis', 'setUseHelperAxes', 'setUseHelperGrid', 'setUseLightAmbient', 'setUseLightDirection', 'setUseLightPoint'])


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


//無效值(對任何鍵皆無效者, 加上依鍵種類之無效值)
let badOf = (key) => {
    let r = [null, undefined, NaN, {}]
    if (typeof alt[key] === 'string') {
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

    it('ev物件之鍵集合與改前相同', async function() {
        let p = await createPlot()
        assert.deepStrictEqual(Object.keys(p.ev).sort(), [...evKeys].sort())
        p.ev.dispose()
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
            p.ev.setCameraViewAngle(35, '65')
            assert.ok(Math.abs(deg() - 35) < 1e-9 && Math.abs(pol() - 65) < 1e-9, `${deg()},${pol()}`)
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
