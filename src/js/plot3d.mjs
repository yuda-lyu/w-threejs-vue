import get from 'lodash-es/get.js'
import set from 'lodash-es/set.js'
import each from 'lodash-es/each.js'
import map from 'lodash-es/map.js'
import size from 'lodash-es/size.js'
import range from 'lodash-es/range.js'
import isEqual from 'lodash-es/isEqual.js'
import isNumber from 'lodash-es/isNumber.js'
import sortBy from 'lodash-es/sortBy.js'
// import cloneDeep from 'lodash-es/cloneDeep.js'
import evem from 'wsemi/src/evem.mjs'
import oc from 'wsemi/src/color.mjs'
import isestr from 'wsemi/src/isestr.mjs'
import isAbortSignal from 'wsemi/src/isAbortSignal.mjs'
import isbol from 'wsemi/src/isbol.mjs'
import isearr from 'wsemi/src/isearr.mjs'
import iseobj from 'wsemi/src/iseobj.mjs'
import isfun from 'wsemi/src/isfun.mjs'
import isEle from 'wsemi/src/isEle.mjs'
import delay from 'wsemi/src/delay.mjs'
import pmMap from 'wsemi/src/pmMap.mjs'
import domRemove from 'wsemi/src/domRemove.mjs'
import getErrorMessage from 'wsemi/src/getErrorMessage.mjs'
import getFileNameExt from 'wsemi/src/getFileNameExt.mjs'
import getOptReader from 'wsemi/src/getOptReader.mjs'
import * as THREE from 'three'
// import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js'
import CameraControls from 'camera-controls'
import { createScene, disposeScene } from './atScene.mjs'
import { createHelperAxes, disposeHelperAxes } from './atHelperAxes.mjs'
import { createHelperGrid, disposeHelperGrid } from './atHelperGrid.mjs'
import { createLightAmbient, disposeLightAmbient } from './atLightAmbient.mjs'
import { createLightPoints, disposeLightPoints } from './atLightPoints.mjs'
import { createLightDirection, disposeLightDirection } from './atLightDirection.mjs'
import { createGroup, disposeGroup } from './atGroup.mjs'
// import { createArrow, disposeArrow } from './atArrow.mjs'
import { createLine, disposeLines } from './atLine.mjs'
import { createLabel, createLabels, disposeLabels } from './atLabel.mjs'
import { calcTransform, toOriginal, toOriginalText } from './atTransform.mjs'
import createSlices from './atSlices.mjs'
import createGuard from './createGuard.mjs'
import logDiag from './logDiag.mjs'
import createLoadCalc from './createLoadCalc.mjs'
import calcCameraView from './calcCameraView.mjs'
import createLods from './atLod.mjs'
import createMoveState from './createMoveState.mjs'
import isSoftwareGl, { getGlDevice, isSoftwareDevice } from './isSoftwareGl.mjs'
import getCsrdFromMeshs, { isEmptyMesh } from './getCsrdFromMeshs.mjs'
import { keysPlot3dAxis, normPlot3dOpt, normMeshColor, readPlot3dOpts } from './plot3dOpts.mjs'


let toRad = Math.PI / 180
let toDeg = 180 / Math.PI

//loadAddStl, loadAddVtp, 用到時才匯入載入程式; 不自行保留匯入之結果: 成功者由模組系統保留, 失敗者(例如網路中斷)於下一次載入時重新匯入
let loadAddStl = async () => {
    let mod = await import(/* webpackChunkName: "w-threejs-vue-stl" */ './addStl.mjs')
    return mod.default
}
let loadAddVtp = async () => {
    let mod = await import(/* webpackChunkName: "w-threejs-vue-vtp" */ './addVtp.mjs')
    return mod.default
}


//types, 可載入之模型格式
let types = ['stl', 'vtp']


//getUrlType, 由網址之副檔名取得模型格式(小寫): 先去掉第一個?或#以後之部分; 該處沒有可用之副檔名而整個網址之結尾有者(例如以查詢字串給檔名), 取其結尾
let getUrlType = (url) => {
    let rs = [isestr(url) ? url.split(/[?#]/)[0] : url, url].map((v) => getFileNameExt(v).toLowerCase())
    return rs.find((type) => types.includes(type)) || rs[0]
}


//getItemName, 取items內一個元素之名稱, 無法讀取者為空字串
let getItemName = (item) => {
    try {
        return get(item, 'name', '')
    }
    catch (err) {
        return ''
    }
}


//genItemError, 於錯誤物件加上自有屬性itemIndex與itemName; 非錯誤物件、無法加上或無法讀取者(不可擴充、欄位不可寫、存取即拋錯、已撤銷之Proxy), 或同一錯誤物件由多檔共用者(例如載入程式之區塊下載失敗), 另產生錯誤物件, 沒有訊息者用固定文字
let genItemError = (err, itemIndex, item) => {
    let itemName = getItemName(item)
    let assign = (e) => {
        each({ itemName, itemIndex }, (value, key) => {
            Object.defineProperty(e, key, { value, writable: true, enumerable: true, configurable: true })
        })
        return e
    }
    try {
        if (err instanceof Error && !Object.hasOwn(err, 'itemIndex')) {
            each(['message', 'stack'], (key) => { //試讀, 拋錯者即不採用; 須先於加上屬性, 使原錯誤物件維持原狀
                get(err, key)
            })
            assign(err)
            if (err.itemIndex === itemIndex && err.itemName === itemName) {
                return err
            }
        }
    }
    catch (e) {}
    return assign(new Error(getErrorMessage(err) || 'load mesh failed', { cause: err }))
}


//meshKeys, 各圖台取得現行各模型識別之函數, 供元件之圖例使用; 不掛於ev, 以免成為公開方法
let meshKeys = new WeakMap()

//getMeshKeys, 取得現行各模型之識別陣列, 與ev.getMeshsInfor()同序; 更換模型後必不相同, 不為圖台者為空陣列
let getMeshKeys = (ev) => {
    let fun = meshKeys.get(ev)
    return isfun(fun) ? fun() : []
}


//slicePanels, 各圖台之剖面面板操作物件(atSlices之panel), 供元件之面板使用; 不掛於ev, 理由同上
let slicePanels = new WeakMap()

//getSlicePanel, 取得剖面面板操作物件, 不為圖台者為null
let getSlicePanel = (ev) => slicePanels.get(ev) || null


//genLogError, 產生輸出錯誤之函數, 供每格執行之處使用: 訊息與前一次相同者不再輸出, 使同一錯誤每格重複時只報一次; log為輸出函數, 格式為(msg, err)=>{}, msg為固定文字
let genLogError = (log, msg) => {
    let msgLast = null
    return (err) => {
        let msgErr = getErrorMessage(err)
        if (msgErr !== msgLast) {
            msgLast = msgErr
            log(msg, err)
        }
    }
}


async function plot3d(items, opt = {}) {

    //如果是多个网格模型组成一个模型对象，分别去平移每个网格模型对应的几何体可能比较麻烦，对于这种情况也可以给该模型对象嵌套一个父对象，然后把该模型对象相对于父对象平移一定距离，然后旋转该模型的父对象，不旋转模型本身，可以看到该模型的旋转效果，视觉效果上旋转轴改变了。
    //http://www.yanhuangxueyuan.com/doc/Three.js/translateAxis.html

    //有使用labels時OrbitControls得使用rendererLabels.domElement掛載, 否則會失去監聽無法操作
    //https://blog.csdn.net/weixin_41111068/article/details/83650977

    //How to completely clean up a Three.js scene
    //https://discourse.threejs.org/t/when-to-dispose-how-to-completely-clean-up-a-three-js-scene/1549/10

    //In general, attributes are freed if you call dispose() on the respective geometry object. However, if attributes needs to be replaced, it could be indeed a source of a memory leak because there it’s not possible so far to selectively free a single buffer attribute.
    //https://discourse.threejs.org/t/disposal-of-buffers-colors-vectors-etc/13094

    //MeshPhysicalMaterial清漆层
    //https://www.mvrlink.com/threejs-meshphysicalmaterial-clearcoat-layer/

    //check
    if (!isearr(items)) {
        items = []
    }

    //domPanel
    let domPanel = get(opt, 'domPanel')
    if (!isEle(domPanel)) {
        domPanel = document.body
        // console.log('domPanel use document.body')
    }

    let gs = (ele) => {
        let w = 0
        if (isNumber(ele.innerWidth)) {
            w = ele.innerWidth
        }
        else if (isNumber(ele.clientWidth)) {
            w = ele.clientWidth
        }
        else {
            throw new Error(`can not get width from ele`)
        }
        let h = 0
        if (isNumber(ele.innerHeight)) {
            h = ele.innerHeight
        }
        else if (isNumber(ele.clientHeight)) {
            h = ele.clientHeight
        }
        else {
            throw new Error(`can not get height from ele`)
        }
        return { w, h }
    }

    //rendererWidth, rendererHeight
    let rwh = gs(domPanel)
    let rendererWidth = rwh.w
    let rendererHeight = rwh.h

    //設定值: 依設定表(plot3dOpts)讀取全部鍵, 各set*函數以同一份表正規化新值
    let rd = getOptReader('w-threejs-vue plot3d', opt)
    let opts = readPlot3dOpts(opt, rd)

    //warn, 執行期之輸入值無效時之提示, 每次依opt.debug、opt.funLog之現值
    let warn = (...args) => {
        getOptReader('w-threejs-vue plot3d', opt).warn(...args)
    }

    //logError, 所接住而沒有呼叫端可交出之錯誤之提示, 依opt.funLog、opt.logDetail之現值
    let logError = (msg, err) => {
        logDiag(opt, msg, err)
    }

    let {
        backgroundColor, useHelperAxes, helperAxesLengthRatio, useHelperGrid, helperGridLengthRatio, helperGridDensity, helperGridPositionRatioZ,
        useLightAmbient, lightAmbientColor, useLightPoint, lightPointPoss, lightPointColor, lightPointIntensity, lightPointDistance, lightPointDecay,
        useLightDirection, lightDirectionColor, lightDirectionIntensity, lightDirectionPos,
        cameraType, cameraFov, cameraNear, cameraFar, cameraOrthographicRatio, cameraPos, cameraAzimuthAngle, cameraPolarAngle,
        labelTextColor, labelTextFontFamily, labelTextFontSize,
        useAutoRotate, autoRotateDeg, useAxis, useLiteRender, useMoveLod,
    } = opts

    //lite, 是否精簡繪圖(關閉邊緣平滑), 只於初始化時決定
    let lite = useLiteRender === null ? isSoftwareGl() : useLiteRender

    let emitConfigChange = () => {}
    let batchUpdateDepth = 0

    let getUseAutoRotate = () => {
        return useAutoRotate
    }

    let setUseAutoRotate = (b) => {
        useAutoRotate = normPlot3dOpt('useAutoRotate', b)
        emitConfigChange('useAutoRotate', useAutoRotate)
    }

    let setAutoRotateDeg = (r) => {
        autoRotateDeg = normPlot3dOpt('autoRotateDeg', r)
    }

    let getUseAxis = () => {
        return useAxis
    }

    let setUseAxis = (b) => {
        useAxis = normPlot3dOpt('useAxis', b)
        refreshAxis()
        emitConfigChange('useAxis', useAxis)
    }

    //ev, 事件一律經emit發送; 發送後尚有步驟者, 整段以guard執行, 使監聽者拋錯時仍全部做完, 之後才拋出
    let ev = evem()
    let { call, emit, createEmitQueue, collect, guard } = createGuard(ev)
    let ready = false
    let readyError = null
    let disposed = false
    let released = false //資源是否已釋放; dispose之監聽者執行期間尚未釋放, 公開方法仍可使用
    let getReady = () => ready
    let getReadyError = () => readyError
    emitConfigChange = (key, value) => {
        emit('config-change', { key, value })
    }

    //notify, 發送warn與逐檔之error; init發出前之使用端尚無從監聽, 故暫存至init發出後依序補發, 銷毀時丟棄; genMsg於送出當下才呼叫, 回傳null者不送
    let inited = false //init是否已發出, 其監聽者執行期間即為真
    let notices = []
    let send = (name, genMsg) => {
        let msg = genMsg()
        if (msg !== null) {
            emit(name, msg)
        }
    }
    let notify = (name, genMsg) => {
        if (inited) {
            send(name, genMsg)
            return
        }
        notices.push([name, genMsg])
    }
    let flushNotices = () => {
        while (notices.length > 0) {
            send(...notices.shift())
        }
    }

    //calcLoad, 載入模型檔時之計算; 改以主執行緒計算者只記下為哪一次載入(以其signal辨識), 待該次載入完成時才告知, 使監聽者拋錯時載入已做完
    //每個圖台只告知一次; 被中止之載入不告知, 亦不算已告知
    let fallbacks = new WeakSet()
    let calcLoad = createLoadCalc((signal) => {
        fallbacks.add(signal)
    })
    let isFallbackTold = false
    let sendFallback = (load) => {
        if (fallbacks.has(get(load, 'signal')) && !isFallbackTold) {
            isFallbackTold = true
            notify('warn', () => disposed ? null : { code: 'worker-fallback' })
        }
    }

    //lods, 移動中所用之簡化模型
    let lods = createLods(() => meshs)
    let applyUseMoveLod = () => {
        lods.setEnabled(useMoveLod === null ? lite : useMoveLod)
    }
    applyUseMoveLod()
    let setUseMoveLod = (b) => {
        useMoveLod = normPlot3dOpt('useMoveLod', b)
        applyUseMoveLod()
        render()
    }

    //move, 使用者移動視角之狀態; 自動旋轉期間亦為移動中
    let { OFFSET, TOUCH_OFFSET, TOUCH_DOLLY_OFFSET } = CameraControls.ACTION
    let move = createMoveState(OFFSET | TOUCH_OFFSET | TOUCH_DOLLY_OFFSET)
    let isMoving = () => useAutoRotate || move.isMoving()

    //重繪: 內部一律呼叫render提出要求, 於目前同步程式結束後之微任務只畫一次; 對外之ev.render為renderSync, 呼叫返回時已畫
    //啟用簡化模型時, 只有移動中之自動重繪以簡化模型繪製且不重排標註之次序, 其他一律為完整模型
    let fitted = false //模型是否已正規化, 首次載入完成正規化前不畫
    let renderPending = false //有要求而尚未畫
    let renderQueued = false //已排入微任務
    let fullPending = false //下一次須畫完整模型, 不論是否移動中
    let drawnMoving = false //上次所畫者是否為移動中之畫面
    let drawnLod = false //上次所畫者是否含簡化模型
    let logDrawError = genLogError(logError, 'w-threejs-vue: failed to draw')
    let draw = () => {
        if (disposed || !fitted) {
            return
        }
        renderPending = false
        drawnMoving = !fullPending && lods.isEnabled() && isMoving()
        fullPending = false
        let drawScene = () => {
            renderer.render(scene, camera)
        }
        let msgs = []
        try {
            msgs = slices.prepare()
            drawnLod = drawnMoving && lods.draw(drawScene)
            if (!drawnMoving) {
                drawScene()
            }
            rendererLabels.sortObjects = !drawnMoving
            rendererLabels.render(scene, camera)
        }
        catch (err) {
            logDrawError(err)
        }
        lods.flush()
        guard(() => {
            each(msgs, (genMsg) => { //監聽者可能再改動剖面, 故於畫完後才發送
                notify('warn', genMsg)
            })
        })
    }
    let render = () => {
        renderPending = true
        if (renderQueued) {
            return
        }
        renderQueued = true
        queueMicrotask(() => {
            renderQueued = false
            if (renderPending && batchUpdateDepth === 0) { //批次更新中者留待endBatchUpdate
                draw()
            }
        })
    }
    let renderSync = () => {
        if (disposed || !fitted) {
            return
        }
        flushRefresh() //批次更新中被延後之重建先執行, 批次不因此結束
        fullPending = true
        draw()
    }

    //tm
    let tm = new THREE.Timer()
    // console.log('tm',tm)

    //scene
    let scene = createScene()

    //background
    scene.background = new THREE.Color(oc.toRgbString(backgroundColor))

    let setBackgroundColor = (c) => {
        backgroundColor = normPlot3dOpt('backgroundColor', c)
        scene.background.set(oc.toRgbString(backgroundColor))
        render()
    }

    //helperAxes
    let helperAxes = createHelperAxes(scene, { useHelperAxes, helperAxesLengthRatio })

    let getUseHelperAxes = () => {
        return useHelperAxes
    }

    let setUseHelperAxes = (b) => {
        useHelperAxes = normPlot3dOpt('useHelperAxes', b)
        if (!helperAxes) {
            helperAxes = createHelperAxes(scene, { useHelperAxes, helperAxesLengthRatio })
        }
        helperAxes.visible = useHelperAxes
        render()
        emitConfigChange('useHelperAxes', useHelperAxes)
    }

    let setHelperAxesLengthRatio = (r) => {
        //因無直接設定AxesHelper size函數, 故使用重產
        helperAxesLengthRatio = normPlot3dOpt('helperAxesLengthRatio', r)
        disposeHelperAxes(scene, helperAxes)
        helperAxes = createHelperAxes(scene, { useHelperAxes, helperAxesLengthRatio })
        render()
    }

    //helperGrid
    let helperGrid = createHelperGrid(scene, { useHelperGrid, helperGridLengthRatio, helperGridDensity, helperGridPositionRatioZ })

    let getUseHelperGrid = () => {
        return useHelperGrid
    }

    let helperGridRefreshPending = false
    let refreshHelperGridCore = () => {
        disposeHelperGrid(scene, helperGrid)
        helperGrid = createHelperGrid(scene, { useHelperGrid, helperGridLengthRatio, helperGridDensity, helperGridPositionRatioZ })
        render()
    }
    let refreshHelperGrid = () => {
        if (batchUpdateDepth > 0) {
            helperGridRefreshPending = true
            return
        }
        refreshHelperGridCore()
    }

    let setUseHelperGrid = (b) => {
        useHelperGrid = normPlot3dOpt('useHelperGrid', b)
        if (!helperGrid) {
            helperGrid = createHelperGrid(scene, { useHelperGrid, helperGridLengthRatio, helperGridDensity, helperGridPositionRatioZ })
        }
        helperGrid.visible = useHelperGrid
        render()
        emitConfigChange('useHelperGrid', useHelperGrid)
    }

    let setHelperGridLengthRatio = (r) => {
        helperGridLengthRatio = normPlot3dOpt('helperGridLengthRatio', r)
        refreshHelperGrid()
    }

    let setHelperGridDensity = (r) => {
        helperGridDensity = normPlot3dOpt('helperGridDensity', r)
        refreshHelperGrid()
    }

    let setHelperGridPositionRatioZ = (r) => {
        helperGridPositionRatioZ = normPlot3dOpt('helperGridPositionRatioZ', r)
        refreshHelperGrid()
    }

    // //fog
    // let fogColor='#aaa'
    // let fog = new THREE.Fog( oc.toRgbString(fogColor) , 0, 3 )
    // scene.fog = fog

    //lightAmbient
    let lightAmbient = createLightAmbient(scene, { useLightAmbient, lightAmbientColor })

    let setUseLightAmbient = (b) => {
        useLightAmbient = normPlot3dOpt('useLightAmbient', b)
        lightAmbient.visible = useLightAmbient
        render()
    }

    let setLightAmbientColor = (c) => {
        lightAmbientColor = normPlot3dOpt('lightAmbientColor', c)
        lightAmbient.color.set(oc.toRgbString(lightAmbientColor))
        render()
    }

    //lightPoint
    let lightPoints = createLightPoints(scene, { useLightPoint, lightPointPoss, lightPointColor, lightPointIntensity, lightPointDistance, lightPointDecay })

    let setUseLightPoint = (b) => {
        useLightPoint = normPlot3dOpt('useLightPoint', b)
        each(lightPoints, (lightPoint) => {
            lightPoint.visible = useLightPoint
        })
        render()
    }

    let setLightPointPoss = (poss) => {
        lightPointPoss = normPlot3dOpt('lightPointPoss', poss)
        if (size(lightPoints) === size(lightPointPoss)) {
            each(lightPoints, (lightPoint, k) => {
                let lp = get(lightPointPoss, k, [])
                let x = get(lp, 0, 0)
                let y = get(lp, 1, 0)
                let z = get(lp, 2, 0)
                lightPoint.position.set(x, y, z)
            })
        }
        else {
            disposeLightPoints(scene, lightPoints)
            lightPoints = createLightPoints(scene, { useLightPoint, lightPointPoss, lightPointColor, lightPointIntensity, lightPointDistance, lightPointDecay })
        }
        render()
    }

    let setLightPointColor = (c) => {
        lightPointColor = normPlot3dOpt('lightPointColor', c)
        each(lightPoints, (lightPoint) => {
            lightPoint.color.set(oc.toRgbString(lightPointColor))
        })
        render()
    }

    let setLightPointIntensity = (r) => {
        lightPointIntensity = normPlot3dOpt('lightPointIntensity', r)
        each(lightPoints, (lightPoint) => {
            lightPoint.intensity = lightPointIntensity
        })
        render()
    }

    let setLightPointDistance = (r) => {
        lightPointDistance = normPlot3dOpt('lightPointDistance', r)
        each(lightPoints, (lightPoint) => {
            lightPoint.distance = lightPointDistance
        })
        render()
    }

    let setLightPointDecay = (r) => {
        lightPointDecay = normPlot3dOpt('lightPointDecay', r)
        each(lightPoints, (lightPoint) => {
            lightPoint.decay = lightPointDecay
        })
        render()
    }

    //lightDirection
    let lightDirection = createLightDirection(scene, { useLightDirection, lightDirectionPos, lightDirectionColor, lightDirectionIntensity })

    let setUseLightDirection = (b) => {
        useLightDirection = normPlot3dOpt('useLightDirection', b)
        lightDirection.visible = useLightDirection
        render()
    }

    let setLightDirectionColor = (c) => {
        lightDirectionColor = normPlot3dOpt('lightDirectionColor', c)
        lightDirection.color.set(oc.toRgbString(lightDirectionColor))
        render()
    }

    let setLightDirectionIntensity = (r) => {
        lightDirectionIntensity = normPlot3dOpt('lightDirectionIntensity', r)
        lightDirection.intensity = lightDirectionIntensity
        render()
    }

    let setLightDirectionPos = (pos) => {
        lightDirectionPos = normPlot3dOpt('lightDirectionPos', pos)
        let x = get(lightDirectionPos, 0, 0)
        let y = get(lightDirectionPos, 1, 0)
        let z = get(lightDirectionPos, 2, 0)
        lightDirection.position.set(x, y, z)
        render()
    }

    let gasp = (w, h) => {
        let r = 1
        if (h > 0) {
            r = w / h
        }
        // console.log('gasp', 'w', w, 'h', h, 'r', r)
        return r
    }

    //cameraAspect
    let cameraAspect = gasp(rendererWidth, rendererHeight)

    //viewYShiftRatio, 視區中心上移之量對圖台高度之比例: 視區取自較圖台高該比例之全高(getFullHeight)之下緣
    let viewYShiftRatio = 0.08
    let getFullHeight = () => rendererHeight + viewYShiftRatio * rendererHeight

    //getOrthoRight, 由正交相機之上緣計算右緣: 上下緣之間對應全高, 故左右緣依寬對全高之比例計算, 縱橫每像素所代表之長度才相同
    //透視相機由setViewOffset以同一比例更新aspect, 不須另算
    let getOrthoRight = (top) => top * gasp(rendererWidth, getFullHeight())

    //viewIni, 相機之起始位置, 與未給方位角、極角時所用之角度
    let viewIni = calcCameraView(cameraPos)

    //camera
    let camera = null
    let createPerspectiveCamera = () => {
        camera = new THREE.PerspectiveCamera(
            cameraFov, //攝像機視錐體垂直視野角度
            cameraAspect, //攝像機視錐體長寬比
            cameraNear, //攝像機視錐體近端面
            cameraFar, //攝像機視錐體遠端面
        )
    }
    let createOrthographicCamera = () => {
        let s = cameraOrthographicRatio
        let r = getOrthoRight(s)
        camera = new THREE.OrthographicCamera(
            -r, // left: 攝像機視錐體左側面
            r, // right: 攝像機視錐體右側面
            s, // top: 攝像機視錐體上側面
            -s, // bottom : 攝像機視錐體下側面
            cameraNear, //攝像機視錐體近端面
            cameraFar, //攝像機視錐體遠端面
        )
    }

    //applyCameraAspect, 改尺寸後令相機採用現行之寬高比: 透視相機由aspect計算; 正交相機只看四個邊界, 故由上緣換算左右(同建立時), 縱向範圍不變
    let applyCameraAspect = () => {
        camera.aspect = cameraAspect
        if (camera.isOrthographicCamera) {
            camera.right = getOrthoRight(camera.top)
            camera.left = -camera.right
        }
        camera.updateProjectionMatrix()
    }
    let viewCenter = () => {

        //視區中心稍微往上
        let fullWidth = rendererWidth
        let fullHeight = getFullHeight()
        let widthOffset = 0
        let heightOffset = viewYShiftRatio * rendererHeight
        let viewWidth = rendererWidth
        let viewHeight = rendererHeight
        camera.setViewOffset(fullWidth, fullHeight, widthOffset, heightOffset, viewWidth, viewHeight)

    }
    let setCameraPosCore = (pos) => {
        let x = get(pos, 0, 0)
        let y = get(pos, 1, 0)
        let z = get(pos, 2, 0)
        camera.position.set(x, y, z) //旋轉物件面向世界空間中的一個點
    }
    let createCamera = () => {

        //create
        if (cameraType === 'perspective') {
            createPerspectiveCamera()
        }
        else if (cameraType === 'orthographic') {
            createOrthographicCamera()
        }

        //setCameraPosCore
        setCameraPosCore(viewIni.pos)

        //camera的z軸朝上
        camera.up.x = 0
        camera.up.y = 0
        camera.up.z = 1

        //viewCenter
        viewCenter()

    }
    let disposeCamera = () => {
        camera = null
    }
    createCamera()

    let getCameraType = () => {
        return cameraType
    }

    let syncViewAngle = () => {}
    let bindControlsEvents = () => {}

    let setCameraType = (c) => {
        cameraType = normPlot3dOpt('cameraType', c)
        disposeCamera() //camera無dispose
        createCamera()
        //因controls須由camera產生, 故變更camera也得要重產controls
        disposeControls()
        createControls()
        bindControlsEvents()
        render()
        emitConfigChange('cameraType', cameraType)
    }

    // let setCameraPos = (pos) => { //不提供直接修改camera position, 外部改變視角須改變azimuthAngle或polarAngle
    //     cameraPos = pos
    //     setCameraPosCore(pos)
    //     render()
    // }

    let setCameraFov = (r) => {
        cameraFov = normPlot3dOpt('cameraFov', r)
        camera.fov = cameraFov
        camera.updateProjectionMatrix()
        render()
    }

    let setCameraNear = (r) => {
        cameraNear = normPlot3dOpt('cameraNear', r)
        camera.near = cameraNear
        camera.updateProjectionMatrix()
        render()
    }

    let setCameraFar = (r) => {
        cameraFar = normPlot3dOpt('cameraFar', r)
        camera.far = cameraFar
        camera.updateProjectionMatrix()
        render()
    }

    let setCameraOrthographicRatio = (r) => {
        cameraOrthographicRatio = normPlot3dOpt('cameraOrthographicRatio', r)
        disposeCamera() //camera無dispose
        createCamera()
        //因controls須由camera產生, 故變更camera也得要重產controls
        disposeControls()
        createControls()
        bindControlsEvents()
        render()
    }

    //renderer
    let renderer = new THREE.WebGLRenderer({
        antialias: !lite,
        stencil: true, //切面重疊處只畫一次
    })
    renderer.setSize(rendererWidth, rendererHeight)
    // renderer.toneMapping = THREE.ACESFilmicToneMapping;
    // renderer.toneMappingExposure = 2.2;
    // renderer.physicallyCorrectLights = true;
    // renderer.outputEncoding = THREE.sRGBEncoding;
    domPanel.appendChild(renderer.domElement)

    //WebGL內容遺失與復原: 資源由three重建(其監聽先掛, 故先執行), 復原後畫布為空白, 須重畫
    let onContextLost = () => {
        notify('warn', () => ({ code: 'context-lost' }))
    }
    let onContextRestored = () => {
        fullPending = true
        render()
    }
    renderer.domElement.addEventListener('webglcontextlost', onContextLost)
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored)
    let disposeContextEvents = () => {
        renderer.domElement.removeEventListener('webglcontextlost', onContextLost)
        renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored)
    }

    //rendererLabels
    let rendererLabels = new CSS2DRenderer()
    rendererLabels.setSize(rendererWidth, rendererHeight)
    rendererLabels.domElement.style.position = 'absolute'
    rendererLabels.domElement.style.top = '0px'
    rendererLabels.domElement.style.left = '0px'
    domPanel.appendChild(rendererLabels.domElement)

    //controls
    CameraControls.install({ THREE })
    let controls = null
    let createControls = () => {

        //CameraControls
        controls = new CameraControls(camera, rendererLabels.domElement)

        //controls
        // // controls.target.set( 0, 0, -0.1 )
        // // controls.enableDamping = true
        // controls.enablePan=true //平移
        // controls.enableRotate=true //旋轉
        // controls.enableZoom=true //縮放
        // // controls.autoRotate=true //自動旋轉
        // // controls.screenSpacePanning=false
        // controls.zoomToCursor=true //針對滑鼠位置zoom
        controls.mouseButtons = { //PAN ROTATE DOLLY

            //鍵名大寫為OrbitControls使用
            // LEFT: THREE.MOUSE.PAN,
            // MIDDLE: THREE.MOUSE.DOLLY,
            // RIGHT: THREE.MOUSE.ROTATE,

            //鍵名小寫為CameraControls使用
            left: CameraControls.ACTION.ROTATE,
            middle: CameraControls.ACTION.DOLLY,
            right: CameraControls.ACTION.OFFSET,
            wheel: CameraControls.ACTION.ZOOM,

        }
        controls.touches = {

            //鍵名小寫為CameraControls使用
            one: CameraControls.ACTION.TOUCH_ROTATE,
            two: CameraControls.ACTION.TOUCH_DOLLY_OFFSET,
            three: CameraControls.ACTION.TOUCH_OFFSET,

        }

    }
    let disposeControls = () => {
        if (controls && isfun(controls.dispose)) {
            controls.dispose()
        }
        controls = null
    }
    createControls()

    let getCameraViewAngle = () => {
        let az = get(controls, 'azimuthAngle')
        let polar = get(controls, 'polarAngle')
        az *= toDeg
        polar *= toDeg
        az = az % 360
        if (az < 0) {
            az += 360
        }
        polar = polar % 360
        if (polar < 0) {
            polar += 360
        }
        return {
            azimuthAngle: az,
            polarAngle: polar,
        }
    }

    //setCameraViewAngle, 未給或無效之角度取viewIni者
    let setCameraViewAngle = (az, polar) => {
        az = normPlot3dOpt('cameraAzimuthAngle', az)
        polar = normPlot3dOpt('cameraPolarAngle', polar)
        set(controls, 'azimuthAngle', (az === null ? viewIni.azimuthAngle : az) * toRad)
        set(controls, 'polarAngle', (polar === null ? viewIni.polarAngle : polar) * toRad)
        syncViewAngle({ renderNow: true })
    }

    //dollyTo( distance, enableTransition )
    //zoomTo( zoom, enableTransition )

    let iniCameraViewAngle = () => {
        setCameraViewAngle(cameraAzimuthAngle, cameraPolarAngle)
    }
    iniCameraViewAngle()

    let setCameraAzimuthAngle = (r) => {
        cameraAzimuthAngle = normPlot3dOpt('cameraAzimuthAngle', r)
        setCameraViewAngle(cameraAzimuthAngle, cameraPolarAngle)
    }

    let setCameraPolarAngle = (r) => {
        cameraPolarAngle = normPlot3dOpt('cameraPolarAngle', r)
        setCameraViewAngle(cameraAzimuthAngle, cameraPolarAngle)
    }

    let _viewAngle = null //前次viewAngle
    let onControlsUpdate = () => {
        syncViewAngle({ renderNow: false })
    }
    syncViewAngle = (opt = {}) => {

        let renderNow = get(opt, 'renderNow', null)
        if (!isbol(renderNow)) {
            renderNow = false
        }

        let viewAngle = getCameraViewAngle()
        if (!isEqual(viewAngle, _viewAngle)) {
            // console.log('viewAngle', viewAngle)

            //update
            _viewAngle = viewAngle

            //autoDisplayAxis
            autoDisplayAxis()

            //更新顯隱座標標題、軸與刻度
            if (renderNow) {
                render()
            }

            //emit
            emit('change-view-angle', viewAngle)

        }
        else if (renderNow) {
            render()
        }
    }
    bindControlsEvents = () => {
        if (controls && isfun(controls.addEventListener)) {
            controls.addEventListener('update', onControlsUpdate)
            move.bind(controls)
        }
    }
    bindControlsEvents()

    //視窗失去焦點時瀏覽器不再送來放開之事件; 控制器仍留著按下之指標, 不清除則其後改按他鍵並放開時不發controlend
    let win = get(domPanel, 'ownerDocument.defaultView')
    let onBlur = () => {
        controls.cancel()
        move.release()
    }
    if (isfun(get(win, 'addEventListener'))) {
        win.addEventListener('blur', onBlur)
    }
    let disposeBlur = () => {
        if (isfun(get(win, 'removeEventListener'))) {
            win.removeEventListener('blur', onBlur)
        }
    }

    //group
    let group = createGroup(scene)

    //axis
    let axisLines = []
    let axisLabels = []
    let axisRela = []
    let axisKpRela = {
        axisLines,
        axisLabels,
    }
    let createAxis = () => {

        //check
        if (!useAxis) {
            return
        }

        //座標軸之設定值, 各軸之set*函數改寫opts後重建
        let {
            axisXTitle, axisXTitleColor, axisXTitleFontSize, axisXTitleFontFamily, axisXTitleDistance, axisXLineColor, axisXLineWidth,
            axisXTickLineColor, axisXTickLineWidth, axisXTickLineLength, axisXTickNum, axisXTickLabelDistance, axisXTickLabelDig,
            axisXTickLabelColor, axisXTickLabelFontSize, axisXTickLabelFontFamily, axisXGridLineColor, axisXGridLineWidth,
            axisYTitle, axisYTitleColor, axisYTitleFontSize, axisYTitleFontFamily, axisYTitleDistance, axisYLineColor, axisYLineWidth,
            axisYTickLineColor, axisYTickLineWidth, axisYTickLineLength, axisYTickNum, axisYTickLabelDistance, axisYTickLabelDig,
            axisYTickLabelColor, axisYTickLabelFontSize, axisYTickLabelFontFamily, axisYGridLineColor, axisYGridLineWidth,
            axisZTitle, axisZTitleColor, axisZTitleFontSize, axisZTitleFontFamily, axisZTitleDistance, axisZLineColor, axisZLineWidth,
            axisZTickLineColor, axisZTickLineWidth, axisZTickLineLength, axisZTickNum, axisZTickLabelDistance, axisZTickLabelDig,
            axisZTickLabelColor, axisZTickLabelFontSize, axisZTickLabelFontFamily, axisZGridLineColor, axisZGridLineWidth,
        } = opts

        let ts
        let ldxy = [ //x,y軸標題與刻度
            //0: 標題與刻度之平移布林, 代表指定x,y軸位於的基本側與對象側
            //1: x,y向正負向, 代表指定x,y軸刻度之朝向
            //2: x,y與z向, 代表繪製x,y向或z向
            [0, -1, 0],
            [1, 1, 0],
            [0, 0, -1],
            [1, 0, -1],
        ]
        let ldz = [ //z軸標題與刻度
            //0: x向刻度之平移布林
            //1: y向刻度之平移布林
            //2: x向標題之平移布林
            //3: y向標題之平移布林
            [0, 0, -1, -1],
            [1, 0, 1, -1],
            [1, 1, 1, 1],
            [0, 1, -1, 1],
        ]
        let lda = [ //x,y,z軸線
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 1],
        ]

        //genTks, 沿軸等分之n個刻度, 由(cx,cy,cz)起, 全長為(dx,dy,dz)
        let genTks = (cx, cy, cz, n, dx, dy, dz, tlx, tly, tlz, tnx, tny, tnz) => {
            let vs = map(range(n), (i) => {
                let x1
                let y1
                let z1
                let x2
                let y2
                let z2
                let xt
                let yt
                let zt
                let f = i / Math.max(n - 1, 1) //由序號直接算出而不累加, 使首尾恰為外框兩端
                x1 = cx + dx * f
                y1 = cy + dy * f
                z1 = cz + dz * f
                x2 = x1 + tlx
                y2 = y1 + tly
                z2 = z1 + tlz
                xt = x1 + tnx
                yt = y1 + tny
                zt = z1 + tnz
                return {
                    x1,
                    y1,
                    z1,
                    x2,
                    y2,
                    z2,
                    xt,
                    yt,
                    zt,
                }

            })
            return vs
        }

        //x-y grids, grid先繪製才能被axis與tick繪製時覆蓋
        if (true) {

            each([0, 1], (l, kl) => {

                //x grid
                ts = genTks(
                    csr.rxmin, csr.rymin, csr.rzmin + l * csr.rzrng,
                    axisXTickNum,
                    csr.rxrng, 0, 0,
                    0, 1 * csr.ryrng, 0,
                    0, 0, 0,
                )
                each(ts, (t, i) => {
                    let objLine = createLine(
                        scene,
                        t.x1, t.y1, t.z1,
                        t.x2, t.y2, t.z2,
                        {
                            color: axisXGridLineColor,
                            width: axisXGridLineWidth,
                        })
                    axisLines.push(objLine)
                    axisRela.push({
                        key: 'xy-grid-line',
                        id: `s${kl}`,
                        rela: 'axisLines',
                        ind: size(axisLines) - 1,
                    })
                })

                //y grid
                ts = genTks(
                    csr.rxmin, csr.rymin, csr.rzmin + l * csr.rzrng,
                    axisYTickNum,
                    0, csr.ryrng, 0,
                    1 * csr.rxrng, 0, 0,
                    0, 0, 0,
                )
                each(ts, (t, i) => {
                    let objLine = createLine(
                        scene,
                        t.x1, t.y1, t.z1,
                        t.x2, t.y2, t.z2,
                        {
                            color: axisYGridLineColor,
                            width: axisYGridLineWidth,
                        })
                    axisLines.push(objLine)
                    axisRela.push({
                        key: 'xy-grid-line',
                        id: `s${kl}`,
                        rela: 'axisLines',
                        ind: size(axisLines) - 1,
                    })
                })

            })

        }

        //x-z grids, grid先繪製才能被axis與tick繪製時覆蓋
        if (true) {

            each([0, 1], (l, kl) => {

                //x grid
                ts = genTks(
                    csr.rxmin, csr.rymin + l * csr.ryrng, csr.rzmin,
                    axisZTickNum,
                    0, 0, csr.rzrng,
                    1 * csr.rxrng, 0, 0,
                    0, 0, 0,
                )
                each(ts, (t, i) => {
                    let objLine = createLine(
                        scene,
                        t.x1, t.y1, t.z1,
                        t.x2, t.y2, t.z2,
                        {
                            color: axisXGridLineColor,
                            width: axisXGridLineWidth,
                        })
                    axisLines.push(objLine)
                    axisRela.push({
                        key: 'xz-grid-line',
                        id: `s${kl}`,
                        rela: 'axisLines',
                        ind: size(axisLines) - 1,
                    })
                })

                //z grid
                ts = genTks(
                    csr.rxmin, csr.rymin + l * csr.ryrng, csr.rzmin,
                    axisXTickNum,
                    csr.rxrng, 0, 0,
                    0, 0, 1 * csr.rzrng,
                    0, 0, 0,
                )
                each(ts, (t, i) => {
                    let objLine = createLine(
                        scene,
                        t.x1, t.y1, t.z1,
                        t.x2, t.y2, t.z2,
                        {
                            color: axisZGridLineColor,
                            width: axisZGridLineWidth,
                        })
                    axisLines.push(objLine)
                    axisRela.push({
                        key: 'xz-grid-line',
                        id: `s${kl}`,
                        rela: 'axisLines',
                        ind: size(axisLines) - 1,
                    })
                })

            })

        }

        //y-z grids, grid先繪製才能被axis與tick繪製時覆蓋
        if (true) {

            each([0, 1], (l, kl) => {

                //y grid
                ts = genTks(
                    csr.rxmin + l * csr.rxrng, csr.rymin, csr.rzmin,
                    axisZTickNum,
                    0, 0, csr.rzrng,
                    0, 1 * csr.ryrng, 0,
                    0, 0, 0,
                )
                each(ts, (t, i) => {
                    let objLine = createLine(
                        scene,
                        t.x1, t.y1, t.z1,
                        t.x2, t.y2, t.z2,
                        {
                            color: axisYGridLineColor,
                            width: axisYGridLineWidth,
                        })
                    axisLines.push(objLine)
                    axisRela.push({
                        key: 'yz-grid-line',
                        id: `s${kl}`,
                        rela: 'axisLines',
                        ind: size(axisLines) - 1,
                    })
                })

                //z grid
                ts = genTks(
                    csr.rxmin + l * csr.rxrng, csr.rymin, csr.rzmin,
                    axisYTickNum,
                    0, csr.ryrng, 0,
                    0, 0, 1 * csr.rzrng,
                    0, 0, 0,
                )
                each(ts, (t, i) => {
                    let objLine = createLine(
                        scene,
                        t.x1, t.y1, t.z1,
                        t.x2, t.y2, t.z2,
                        {
                            color: axisZGridLineColor,
                            width: axisZGridLineWidth,
                        })
                    axisLines.push(objLine)
                    axisRela.push({
                        key: 'yz-grid-line',
                        id: `s${kl}`,
                        rela: 'axisLines',
                        ind: size(axisLines) - 1,
                    })
                })

            })

        }

        //x-axis title
        if (true) {
            each(ldxy, (l, kl) => {
                let objLabel = createLabel(
                    scene,
                    axisXTitle,
                    0, csr.rymin + l[0] * csr.ryrng + l[1] * axisXTitleDistance, csr.rzmin + l[2] * axisXTitleDistance,
                    {
                        textColor: axisXTitleColor,
                        textFontSize: axisXTitleFontSize,
                        textFontFamily: axisXTitleFontFamily,
                    })
                axisLabels.push(objLabel)
                axisRela.push({
                    key: 'x-title',
                    id: `s${kl}`,
                    rela: 'axisLabels',
                    ind: size(axisLabels) - 1,
                })
            })
        }

        //x-axis line
        if (true) {
            each(lda, (l, kl) => {
                let objLine = createLine(
                    scene,
                    csr.rxmin, csr.rymin + l[0] * csr.ryrng, csr.rzmin + l[1] * csr.rzrng,
                    csr.rxmax, csr.rymin + l[0] * csr.ryrng, csr.rzmin + l[1] * csr.rzrng,
                    {
                        color: axisXLineColor,
                        width: axisXLineWidth,
                    })
                axisLines.push(objLine)
                axisRela.push({
                    key: 'x-axis-line',
                    id: `s${kl}`,
                    rela: 'axisLines',
                    ind: size(axisLines) - 1,
                })
            })
        }

        //x-axis ticks
        each(ldxy, (l, kl) => {

            ts = genTks(
                csr.rxmin, csr.rymin + l[0] * csr.ryrng, csr.rzmin,
                axisXTickNum,
                csr.rxrng, 0, 0,
                0, l[1] * axisXTickLineLength, l[2] * axisXTickLineLength,
                0, l[1] * axisXTickLabelDistance, l[2] * axisXTickLabelDistance,
            )

            each(ts, (t, i) => {

                let objLine = createLine(
                    scene,
                    t.x1, t.y1, t.z1,
                    t.x2, t.y2, t.z2,
                    {
                        color: axisXTickLineColor,
                        width: axisXTickLineWidth,
                    })
                axisLines.push(objLine)
                axisRela.push({
                    key: 'x-tick-line',
                    id: `s${kl}`,
                    rela: 'axisLines',
                    ind: size(axisLines) - 1,
                })

                //text, 該刻度位置之原始座標
                let text = toOriginalText(csr, 'x', t.x1, axisXTickLabelDig)

                let objLabel = createLabel(
                    scene, text,
                    t.xt, t.yt, t.zt,
                    {
                        textColor: axisXTickLabelColor,
                        textFontSize: axisXTickLabelFontSize,
                        textFontFamily: axisXTickLabelFontFamily,
                    })
                axisLabels.push(objLabel)
                axisRela.push({
                    key: 'x-tick-label',
                    id: `s${kl}`,
                    rela: 'axisLabels',
                    ind: size(axisLabels) - 1,
                })

            })

        })

        //y-axis title
        if (true) {
            each(ldxy, (l, kl) => {
                let objLabel = createLabel(
                    scene,
                    axisYTitle,
                    csr.rxmin + l[0] * csr.rxrng + l[1] * axisYTitleDistance, 0, csr.rzmin + l[2] * axisYTitleDistance,
                    {
                        textColor: axisYTitleColor,
                        textFontSize: axisYTitleFontSize,
                        textFontFamily: axisYTitleFontFamily,
                    })
                axisLabels.push(objLabel)
                axisRela.push({
                    key: 'y-title',
                    id: `s${kl}`,
                    rela: 'axisLabels',
                    ind: size(axisLabels) - 1,
                })
            })
        }

        //y-axis line
        if (true) {
            each(lda, (l, kl) => {
                let objLine = createLine(
                    scene,
                    csr.rxmin + l[0] * csr.rxrng, csr.rymin, csr.rzmin + l[1] * csr.rzrng,
                    csr.rxmin + l[0] * csr.rxrng, csr.rymax, csr.rzmin + l[1] * csr.rzrng,
                    {
                        color: axisYLineColor,
                        width: axisYLineWidth,
                    })
                axisLines.push(objLine)
                axisRela.push({
                    key: 'y-axis-line',
                    id: `s${kl}`,
                    rela: 'axisLines',
                    ind: size(axisLines) - 1,
                })
            })
        }

        //y-axis ticks
        each(ldxy, (l, kl) => {

            ts = genTks(
                csr.rxmin + l[0] * csr.rxrng, csr.rymin, csr.rzmin,
                axisYTickNum,
                0, csr.ryrng, 0,
                l[1] * axisYTickLineLength, 0, l[2] * axisYTickLineLength,
                l[1] * axisYTickLabelDistance, 0, l[2] * axisYTickLabelDistance,
            )

            each(ts, (t, i) => {

                let objLine = createLine(
                    scene,
                    t.x1, t.y1, t.z1,
                    t.x2, t.y2, t.z2,
                    {
                        color: axisYTickLineColor,
                        width: axisYTickLineWidth,
                    })
                axisLines.push(objLine)
                axisRela.push({
                    key: 'y-tick-line',
                    id: `s${kl}`,
                    rela: 'axisLines',
                    ind: size(axisLines) - 1,
                })

                //text, 該刻度位置之原始座標
                let text = toOriginalText(csr, 'y', t.y1, axisYTickLabelDig)

                let objLabel = createLabel(
                    scene,
                    text,
                    t.xt, t.yt, t.zt,
                    {
                        textColor: axisYTickLabelColor,
                        textFontSize: axisYTickLabelFontSize,
                        textFontFamily: axisYTickLabelFontFamily,
                    })
                axisLabels.push(objLabel)
                axisRela.push({
                    key: 'y-tick-label',
                    id: `s${kl}`,
                    rela: 'axisLabels',
                    ind: size(axisLabels) - 1,
                })

            })

        })

        //z-axis title
        if (true) {
            each(ldz, (l, kl) => {
                let xt = csr.rxmin + l[0] * csr.rxrng + l[2] * axisZTitleDistance / 1.414
                let yt = csr.rymin + l[1] * csr.ryrng + l[3] * axisZTitleDistance / 1.414
                let objLabel = createLabel(
                    scene,
                    axisZTitle,
                    xt, yt, 0,
                    {
                        textColor: axisZTitleColor,
                        textFontSize: axisZTitleFontSize,
                        textFontFamily: axisZTitleFontFamily,
                    })
                axisLabels.push(objLabel)
                axisRela.push({
                    key: 'z-title',
                    id: `s${kl}`,
                    rela: 'axisLabels',
                    ind: size(axisLabels) - 1,
                })
            })
        }

        //z-axis line
        if (true) {
            each(lda, (l, kl) => {
                let objLine = createLine(
                    scene,
                    csr.rxmin + l[0] * csr.rxrng, csr.rymin + l[1] * csr.ryrng, csr.rzmin,
                    csr.rxmin + l[0] * csr.rxrng, csr.rymin + l[1] * csr.ryrng, csr.rzmax,
                    {
                        color: axisZLineColor,
                        width: axisZLineWidth,
                    })
                axisLines.push(objLine)
                axisRela.push({
                    key: 'z-axis-line',
                    id: `s${kl}`,
                    rela: 'axisLines',
                    ind: size(axisLines) - 1,
                })
            })
        }

        //z-axis ticks
        each(ldz, (l, kl) => {

            ts = genTks(
                csr.rxmin + l[0] * csr.rxrng, csr.rymin + l[1] * csr.ryrng, csr.rzmin,
                axisZTickNum,
                0, 0, csr.rzrng,
                l[2] * axisZTickLineLength / 1.414, l[3] * axisZTickLineLength / 1.414, 0,
                l[2] * axisZTickLabelDistance / 1.414, l[3] * axisZTickLabelDistance / 1.414, 0,
            )

            each(ts, (t, i) => {

                let objLine = createLine(
                    scene,
                    t.x1, t.y1, t.z1,
                    t.x2, t.y2, t.z2,
                    {
                        color: axisZTickLineColor,
                        width: axisZTickLineWidth,
                    })
                axisLines.push(objLine)
                axisRela.push({
                    key: 'z-tick-line',
                    id: `s${kl}`,
                    rela: 'axisLines',
                    ind: size(axisLines) - 1,
                })

                //text, 該刻度位置之原始座標
                let text = toOriginalText(csr, 'z', t.z1, axisZTickLabelDig)

                let objLabel = createLabel(
                    scene,
                    text,
                    t.xt, t.yt, t.zt,
                    {
                        textColor: axisZTickLabelColor,
                        textFontSize: axisZTickLabelFontSize,
                        textFontFamily: axisZTickLabelFontFamily,
                    })
                axisLabels.push(objLabel)
                axisRela.push({
                    key: 'z-tick-label',
                    id: `s${kl}`,
                    rela: 'axisLabels',
                    ind: size(axisLabels) - 1,
                })

            })

        })

    }
    let displayObj = (key, id, show) => {
        each(axisRela, (v) => {
            let b1 = true
            if (isestr(key)) {
                b1 = v.key === key
            }
            let b2 = true
            if (isestr(id)) {
                b2 = v.id === id
            }
            let b = b1 && b2
            // console.log(v, b)
            if (b) {

                //o
                let o = get(axisKpRela, `${v.rela}.${v.ind}`)
                // console.log('o', o)

                //check
                if (!iseobj(o)) {
                    return true //跳出換下一個
                }

                if (get(o, 'ele')) {
                    let visibility = show ? 'visible' : 'hidden'
                    o.ele.style.visibility = visibility
                }
                else if (get(o, 'line')) {
                    o.line.visible = show
                }
                else {
                    logError('w-threejs-vue: an axis object has neither a line nor a label')
                }

            }
        })
    }
    let disposeAxis = () => {
        disposeLines(scene, axisLines)
        disposeLabels(scene, axisLabels)
        axisLines.length = 0 //axisKpRela指向此二陣列, 故就地清空而不換新陣列
        axisLabels.length = 0
        axisRela = []
    }

    let displayObjAndTitleAndTickAndGrid = (ax, id) => {
        displayObj(`${ax}-title`, 's0', id === 's0')
        displayObj(`${ax}-tick-label`, 's0', id === 's0')
        displayObj(`${ax}-tick-line`, 's0', id === 's0')
        displayObj(`${ax}-title`, 's1', id === 's1')
        displayObj(`${ax}-tick-label`, 's1', id === 's1')
        displayObj(`${ax}-tick-line`, 's1', id === 's1')
        displayObj(`${ax}-title`, 's2', id === 's2')
        displayObj(`${ax}-tick-label`, 's2', id === 's2')
        displayObj(`${ax}-tick-line`, 's2', id === 's2')
        displayObj(`${ax}-title`, 's3', id === 's3')
        displayObj(`${ax}-tick-label`, 's3', id === 's3')
        displayObj(`${ax}-tick-line`, 's3', id === 's3')
        displayObj(`${ax}-grid-line`, 's0', id === 's0')
        displayObj(`${ax}-grid-line`, 's1', id === 's1')
    }

    let autoDisplayAxis = () => {

        //check
        if (!useAxis) {
            return
        }

        //check
        if (!iseobj(_viewAngle)) {
            return
        }

        let azimuthAngle = get(_viewAngle, 'azimuthAngle')
        let polarAngle = get(_viewAngle, 'polarAngle')

        let b1
        let b2
        let b

        //x axis tick
        b1 = azimuthAngle >= 0 && azimuthAngle <= 90 //0~90
        b2 = azimuthAngle >= 270 && azimuthAngle <= 360 //270~360
        b = b1 || b2
        if (b) {
            displayObjAndTitleAndTickAndGrid('x', 's0')
            displayObjAndTitleAndTickAndGrid('xz', 's1')
        }
        else {
            displayObjAndTitleAndTickAndGrid('x', 's1')
            displayObjAndTitleAndTickAndGrid('xz', 's0')
        }
        if (cameraType === 'orthographic') {
            if (Math.abs(polarAngle - 90) < 0.2) {
                if (Math.abs(azimuthAngle - 90) < 0.2 || Math.abs(azimuthAngle - 270) < 0.2) {
                    displayObjAndTitleAndTickAndGrid('x', 'none')
                }
                else if (b) {
                    displayObjAndTitleAndTickAndGrid('x', 's2')
                }
                else {
                    displayObjAndTitleAndTickAndGrid('x', 's3')
                }
            }
        }

        //y axis tick
        b1 = azimuthAngle >= 180 && azimuthAngle <= 360 //180~360
        b2 = false
        b = b1 || b2
        if (b) {
            displayObjAndTitleAndTickAndGrid('y', 's0')
            displayObjAndTitleAndTickAndGrid('yz', 's1')
        }
        else {
            displayObjAndTitleAndTickAndGrid('y', 's1')
            displayObjAndTitleAndTickAndGrid('yz', 's0')
        }
        if (cameraType === 'orthographic') {
            if (Math.abs(polarAngle - 90) < 0.2) {
                if (Math.abs(azimuthAngle) < 0.2 || Math.abs(azimuthAngle - 180) < 0.2) {
                    displayObjAndTitleAndTickAndGrid('y', 'none')
                }
                else if (b) {
                    displayObjAndTitleAndTickAndGrid('y', 's2')
                }
                else {
                    displayObjAndTitleAndTickAndGrid('y', 's3')
                }
            }
        }

        //z axis tick
        if (azimuthAngle <= 90) {
            displayObjAndTitleAndTickAndGrid('z', 's0')
        }
        else if (azimuthAngle <= 180) {
            displayObjAndTitleAndTickAndGrid('z', 's1')
        }
        else if (azimuthAngle <= 270) {
            displayObjAndTitleAndTickAndGrid('z', 's2')
        }
        else {
            displayObjAndTitleAndTickAndGrid('z', 's3')
        }
        if (cameraType === 'orthographic') {
            if (Math.abs(polarAngle) < 0.2 || Math.abs(polarAngle - 180) < 0.2) {
                displayObjAndTitleAndTickAndGrid('z', 'none')
            }
        }

        //x-y grid
        if (polarAngle <= 90) {
            displayObjAndTitleAndTickAndGrid('xy', 's0')
        }
        else {
            displayObjAndTitleAndTickAndGrid('xy', 's1')
        }

    }

    //rebuildAxis, 重建座標軸之唯一出口: 先釋放現有者, 已正規化而有範圍時才重建; 顯示邊於此直接收斂, 不可依賴syncViewAngle(角度未變會被短路)
    let rebuildAxis = () => {
        disposeAxis()
        if (fitted && useAxis && hasRange()) {
            createAxis()
            autoDisplayAxis()
        }
    }

    let axisRefreshPending = false

    let refreshAxisCore = () => {
        rebuildAxis()
        render()
    }
    let refreshAxis = () => {
        if (batchUpdateDepth > 0) {
            axisRefreshPending = true
            return
        }
        refreshAxisCore()
    }
    let beginBatchUpdate = () => {
        batchUpdateDepth++
    }
    let endBatchUpdate = () => {
        batchUpdateDepth = Math.max(batchUpdateDepth - 1, 0)
        if (batchUpdateDepth === 0) {
            flushRefresh()
            if (renderPending) {
                render()
            }
        }
    }
    let flushRefresh = () => {
        if (helperGridRefreshPending) {
            helperGridRefreshPending = false
            refreshHelperGridCore()
        }
        if (axisRefreshPending) {
            axisRefreshPending = false
            refreshAxisCore()
        }
    }

    //meshs
    let meshs = []

    //hasRange, 是否有可計算範圍之模型(空模型無範圍)
    let hasRange = () => {
        return meshs.some((mesh) => !isEmptyMesh(mesh))
    }

    //slices, 剖面; 監聽者可於change-slices內再改動清單, 故該事件依改動之次序發送
    let emitSlices = createEmitQueue('change-slices', () => disposed)
    let slices = createSlices({
        scene,
        getRenderer: () => renderer,
        getMeshs: () => meshs,
        getCsr: () => csr,
        getLabelStyle: () => {
            return { textColor: labelTextColor, textFontSize: labelTextFontSize, textFontFamily: labelTextFontFamily }
        },
        render,
        onChange: (vs, done) => {
            if (inited) {
                emitSlices(vs, { done })
            }
        },
        warn,
        logError,
        sliceStyle: opts.sliceStyle,
        sliceTexts: opts.sliceTexts,
    })
    slices.setOptSlices(opts.slices)

    let setSliceStyle = (v) => {
        slices.setSliceStyle(normPlot3dOpt('sliceStyle', v, warn))
    }

    let setSliceTexts = (v) => {
        slices.setSliceTexts(normPlot3dOpt('sliceTexts', v, warn))
    }

    //loads, 進行中之載入, 銷毀時全部中止
    let loads = new Set()

    //createLoad, 登記一次載入; signalOuter中止時一併中止, 已銷毀者自始即為中止, 結束時須呼叫end以移除登記與監聽; onProg為接收進度之函數, 未給者發prog事件
    let logProgError = genLogError(logError, 'w-threejs-vue: a listener of prog failed')
    let createLoad = (signalOuter, onProg) => {
        if (!isAbortSignal(signalOuter)) { //不為AbortSignal者視為未給
            signalOuter = null
        }
        if (!isfun(onProg)) {
            onProg = (msg) => {
                emit('prog', msg)
            }
        }
        let ac = new AbortController()
        let abort = () => {
            ac.abort()
        }
        if (signalOuter) {
            signalOuter.addEventListener('abort', abort)
        }
        if (disposed || (signalOuter && signalOuter.aborted)) {
            abort()
        }
        let load = {
            signal: ac.signal,
            abort,
            sendProg: (msg) => { //已中止者不發; 下載途中沒有呼叫端可接錯誤, 故監聽者拋錯者印出, 該檔照常載入
                if (ac.signal.aborted) {
                    return
                }
                try {
                    onProg(msg)
                }
                catch (err) {
                    logProgError(err)
                }
            },
            end: () => {
                loads.delete(load)
                if (signalOuter) {
                    signalOuter.removeEventListener('abort', abort)
                }
            },
        }
        loads.add(load)
        return load
    }

    //buildMeshCore, 下載並產生一個模型, 回傳{ mesh, warns }, warns為解析時之提示
    let buildMeshCore = async (v, load) => {

        //type
        let type = get(v, 'type', '')
        type = isestr(type) ? type.toLowerCase() : getUrlType(v.url)
        if (!types.includes(type)) {
            throw new Error(`invalid mesh type[${type}], support stl/vtp only`)
        }

        //gc, a, 顏色未給或無法解析者取預設
        let color = normMeshColor(get(v, 'color'))
        let c = oc.toRgba(color)
        let gc = oc.toRgbString(c)
        let a = c.a
        // console.log('addStl before', c, gc, a)

        let addMesh
        if (type === 'vtp') {
            addMesh = await loadAddVtp()
        }
        else {
            addMesh = await loadAddStl()
        }

        //load
        let warns = []
        let mesh = await addMesh({ emit: (name, msg) => load.sendProg(msg) }, v.url, {
            color: gc,
            opacity: a,
            signal: load.signal,
            calc: calcLoad,
            onWarn: (msg) => {
                warns.push(msg)
            },
        })

        //add name and color, 以及標註之文字與顯隱
        mesh.name = v.name
        mesh.color = color
        mesh.labelText = v.name
        mesh.labelVisible = true
        // console.log('mesh', mesh)

        return { mesh, warns }
    }

    let isObject3D = (v) => {
        return v && v.isObject3D
    }

    let disposeDetachedMeshs = (vs) => {
        if (size(vs) === 0) {
            return
        }
        let groupTemp = new THREE.Group()
        each(vs, (mesh) => {
            if (isObject3D(mesh)) {
                groupTemp.add(mesh)
            }
        })
        disposeGroup(null, groupTemp)
    }

    //buildMeshs, 載入各檔(同時至多2檔), 各自成敗; 回傳與vs同序之{ mesh, warns, seq }或{ err, seq }, seq為完成之次序; 已中止而未開始者為null
    let buildMeshs = async (vs, load) => {
        let seq = 0
        if (size(vs) === 0) {
            return []
        }
        return pmMap(vs, async (v) => {
            if (load.signal.aborted) {
                return null
            }
            try {
                let r = await buildMeshCore(v, load)
                return { ...r, seq: seq++ }
            }
            catch (err) {
                return { err, seq: seq++ }
            }
        }, 2)
    }

    //endLoad, 結束一次載入, 須於await之後、更動場景之前同步呼叫; 已中止者(含銷毀)釋放所得之模型並回傳false, 呼叫端不得採用
    let endLoad = (load, rs) => {
        load.end()
        if (load.signal.aborted) {
            disposeDetachedMeshs(map(rs, 'mesh'))
            return false
        }
        return true
    }

    //pushMeshs, 加入各檔之模型, 失敗者略過; 回傳待發送之提示與錯誤, 由呼叫端於場景更新後以sendMsgs發送
    let pushMeshs = (rs, vs) => {
        let msgs = []
        each(rs, (r, i) => {
            if (!isObject3D(r.mesh)) {
                let err = genItemError(r.err, i, get(vs, i))
                msgs.push({ seq: r.seq, name: 'error', genMsg: () => err })
                return
            }
            meshs.push(r.mesh)
            slices.addMesh(r.mesh) //保存原始頂點與範圍, 正規化與剖面共用
            group.add(r.mesh)
            each(r.warns, ({ code, count }) => {
                let genMsg = () => { //送出前模型已被移除者不送
                    let index = meshs.indexOf(r.mesh)
                    return index < 0 ? null : { code, index, count }
                }
                msgs.push({ seq: r.seq, name: 'warn', genMsg })
            })
        })
        lods.touch()
        return sortBy(msgs, 'seq')
    }
    let sendMsgs = (msgs, load) => {
        sendFallback(load)
        each(msgs, ({ name, genMsg }) => {
            notify(name, genMsg)
        })
    }

    //failLoad, 載入類方法失敗時發error並拋出該錯誤, error之監聽者拋錯者亦同; 已銷毀者不發不拋
    let failLoad = (err, load) => {
        if (disposed) {
            return
        }
        guard(() => {
            sendFallback(load)
            emit('error', err)
        }, [err])
    }

    //adoptMeshs, 採用一次載入之結果, 更新場景並發送提示; clear為加入前清除既有者之函數, onMeshs為加入後、重算與重繪之前呼叫之函數
    let adoptMeshs = (rs, vs, load, { clear, onMeshs } = {}) => {
        guard(() => {
            if (isfun(clear)) {
                clear()
            }
            let msgs = pushMeshs(rs, vs)
            if (isfun(onMeshs)) {
                call(onMeshs)
            }
            fitMeshs()
            emitMeshChange()
            sendMsgs(msgs, load)
        })
    }

    //起始載入, opt.signal中止者不加入模型; 進度交給opt.onProg
    let loadInit = createLoad(get(opt, 'signal'), get(opt, 'onProg'))
    let rsInit = await buildMeshs(items, loadInit)
    if (endLoad(loadInit, rsInit)) {
        sendMsgs(pushMeshs(rsInit, items), loadInit)
    }

    let addMesh = async (v) => {
        let load
        try {
            load = createLoad()
            let rs = await buildMeshs([v], load)
            if (!endLoad(load, rs)) {
                return
            }
            if (!isObject3D(rs[0].mesh)) { //只有一檔, 失敗時由下方發error並reject; 不以err判定, 失敗之原因可為undefined
                throw genItemError(rs[0].err, 0, v)
            }
            adoptMeshs(rs, [v], load)
        }
        catch (err) {
            failLoad(err, load)
        }
    }

    let addMeshs = async (vs) => {
        let load
        try {
            load = createLoad()
            let rs = await buildMeshs(vs, load)
            if (!endLoad(load, rs)) {
                return
            }
            adoptMeshs(rs, vs, load)
        }
        catch (err) {
            failLoad(err, load)
        }
    }

    //clearGroup, 移除全部模型; 先disposeGroup才能釋放舊mesh的geometry/material(靠group.traverse找子mesh), 不可先group.remove清空group
    let clearGroup = () => {
        disposeGroup(scene, group)
        meshs = []
        lods.touch()
        group = createGroup(scene)
    }

    //setMeshs, 以vs取代全部模型; 再次呼叫, 或opt.signal中止時, 前一次尚未完成之載入即中止, 其結果不採用; opt.onMeshs為換上新模型之後、重算與重繪之前呼叫之函數
    let loadSet = null
    let setMeshs = async (vs, opt = {}) => {
        let load
        try {
            if (loadSet !== null) {
                loadSet.abort()
            }
            load = createLoad(get(opt, 'signal'))
            loadSet = load
            let rs = await buildMeshs(vs, load)
            if (!endLoad(load, rs)) {
                return
            }
            adoptMeshs(rs, vs, load, { clear: clearGroup, onMeshs: get(opt, 'onMeshs') })
        }
        catch (err) {
            failLoad(err, load)
        }
    }

    let getMeshsInfor = () => {
        let rs = map(meshs, (v, ind) => {
            // console.log('ind', v)
            let color = get(v, 'color', '')
            let label = get(meshLabels, `${ind}.ele`)
            let labelText = isEle(label) ? label.textContent : v.name //空模型無標註, 以名稱供圖例顯示
            let labelTextColor = get(label, 'style.color', '')
            let labelTextFontSize = get(label, 'style.fontSize', '')
            let labelTextFontFamily = get(label, 'style.fontFamily', '')
            return {
                visible: v.visible,
                color,
                labelText,
                labelTextColor,
                labelTextFontSize,
                labelTextFontFamily,
            }
        })
        return rs
    }

    let emitMeshChange = () => {
        emit('mesh-change', getMeshsInfor())
    }

    //isVisibleFlag, 顯隱旗標於寫入時判定: 非布林值者不採用, 沿用原值; 新模型之visible由three預設為true, 故模型之visible恆為布林值, 讀取端直接使用
    let isVisibleFlag = (visible, nameFun) => {
        if (isbol(visible)) {
            return true
        }
        warn(`${nameFun}.visible`, 'a boolean')
        return false
    }

    let setMeshVisibleCore = (ind, visible) => {
        let mesh = get(meshs, ind)
        if (!iseobj(mesh)) {
            return null
        }
        try {
            meshs[ind].visible = visible
        }
        catch (err) {
            logError('w-threejs-vue: failed to show or hide a model', err)
        }
    }

    //setMeshLabelVisibleCore, 標註之顯隱存於模型本身, 供重建標註時沿用; 標註尚未建立者於建立時採用
    let setMeshLabelVisibleCore = (ind, visible) => {
        let mesh = get(meshs, ind)
        if (!iseobj(mesh)) {
            return null
        }
        mesh.labelVisible = visible
        let label = get(meshLabels, `${ind}.ele`)
        if (!isEle(label)) {
            return null
        }
        try {
            //無法用display控制顯隱
            label.style.visibility = visible ? 'visible' : 'hidden'
        }
        catch (err) {
            logError('w-threejs-vue: failed to show or hide a label', err)
        }
    }

    let setMeshVisible = (ind, visible) => {
        if (isVisibleFlag(visible, 'setMeshVisible')) {
            setMeshVisibleCore(ind, visible)
            setMeshLabelVisibleCore(ind, visible)
        }
        slices.touch()
        emitMeshChange()
    }

    let setMeshColor = (ind, color) => {
        let mesh = get(meshs, ind)
        if (!iseobj(mesh)) {
            return null
        }
        try {
            let c = oc.toRgba(color)
            // console.log('color', color)
            // console.log('c', c)
            let gc = oc.toRgbString(c)
            let a = c.a
            // console.log('gc', gc)
            // console.log('a', a)
            let transparent = a < 1
            let setMat = (material) => {
                if (!material) {
                    return
                }
                if (material.color && material.color.set) {
                    material.color.set(gc)
                }
                //切換transparent須needsUpdate才會重編material program
                if (material.transparent !== transparent) {
                    material.transparent = transparent
                    material.needsUpdate = true
                }
                material.opacity = a
            }
            let material = meshs[ind].material
            if (Array.isArray(material)) {
                each(material, (m) => setMat(m))
            }
            else {
                setMat(material)
            }
            meshs[ind].color = color
        }
        catch (err) {
            logError('w-threejs-vue: failed to change the color of a model', err)
        }
        slices.touch()
        emitMeshChange()
    }

    //csr
    let csr = {}
    let calcCsr = (opt = {}) => {

        //onlyVisible
        let onlyVisible = get(opt, 'onlyVisible', null)
        if (!isbol(onlyVisible)) {
            onlyVisible = true
        }

        //ms, 空模型不計入
        let ms = meshs.filter((m) => !isEmptyMesh(m))
        if (onlyVisible) {
            let vis = ms.filter((m) => m.visible)
            if (size(vis) > 0) {
                ms = vis
            }
        }

        //csrd
        let csrd = getCsrdFromMeshs(ms)
        // console.log('csrd', csrd)

        //r
        let r = 1
        if (csrd.rd > 0) {
            r = 1 / csrd.rd
        }

        //rxrng, rxmin, rxmax, ryrng, rymin, rymax, rzrng, rzmin, rzmax
        let rxrng = 1
        let rxmin = -0.5
        let rxmax = rxmin + rxrng
        let ryrng = 1
        let rymin = -0.5
        let rymax = rymin + ryrng
        let rzrng = 1
        let rzmin = -0.5
        let rzmax = rzmin + rzrng

        //csr
        csr = {
            ...csrd,
            rx: r,
            ry: r,
            rz: r,
            rd: csrd.rd,
            rxrng,
            rxmin,
            rxmax,
            ryrng,
            rymin,
            rymax,
            rzrng,
            rzmin,
            rzmax,
        }
        // console.log('csr', csr)

    }

    //meshLabels
    let meshLabels = []
    let createMeshLabels = () => {
        if (size(meshs) === 0) {
            meshLabels = []
            return
        }
        let vs = map(meshs, (mesh) => {
            if (isEmptyMesh(mesh)) { //空模型不顯示標註
                return null
            }
            if (mesh.geometry.boundingSphere == null) {
                mesh.geometry.computeBoundingSphere()
            }
            let c = mesh.geometry.boundingSphere.center //get(mesh, 'geometry.boundingSphere.center')
            let text = mesh.labelText
            let x = c.x
            let y = c.y
            let z = c.z
            return {
                text,
                x,
                y,
                z,
            }
        })
        meshLabels = createLabels(
            scene,
            vs,
            {
                textColor: labelTextColor,
                textFontSize: labelTextFontSize,
                textFontFamily: labelTextFontFamily,
            })

        //重建標註後, 將個別設定之顯隱與樣式同步回標註; 文字、顯隱與樣式皆存於模型本身, 故不受索引改變影響, 模型移除即一併移除
        each(meshs, (mesh, ind) => {
            let label = get(meshLabels, `${ind}.ele`)
            if (!isEle(label)) {
                return
            }
            label.style.visibility = mesh.labelVisible ? 'visible' : 'hidden'
            Object.assign(label.style, mesh.labelStyle)
        })
    }
    let disposeMeshLabels = () => {
        disposeLabels(scene, meshLabels)
    }

    //rebuildMeshLabels, 重建各模型之標註, 先釋放現有者
    let rebuildMeshLabels = () => {
        disposeMeshLabels()
        createMeshLabels()
    }

    //fitMeshs, 依現有模型正規化並重建標註與座標軸, 全程同步, 使未正規化之模型沒有機會被畫出
    //onlyVisibleFirst, 首次正規化之範圍是否只計顯示中之模型, 其前之resetView所要求者記於此
    let onlyVisibleFirst = true
    let fitMeshs = () => {
        let onlyVisible = onlyVisibleFirst
        onlyVisibleFirst = true
        fitted = true

        //空場景不進行csr/label/axis計算, 避免延用前次資料
        if (size(meshs) === 0) {
            disposeMeshLabels()
            disposeAxis()
            slices.refit()
            return
        }

        //calcCsr
        calcCsr({ onlyVisible })

        //須有csr各mesh才能translate與scale
        calcTransform(csr, meshs)
        lods.sync()

        //剖面範圍與切割座標隨模型而變
        slices.refit()

        //須mesh已translate與scale才能取得center並給予label座標
        rebuildMeshLabels()

        //須有csr才能繪製axis與tick
        rebuildAxis()

        //sync view angle and update axis visibility
        syncViewAngle({ renderNow: false })

        //更新平移與縮放後渲染
        render()

    }

    let setMeshLabelVisible = (ind, visible) => {
        if (isVisibleFlag(visible, 'setMeshLabelVisible')) {
            setMeshLabelVisibleCore(ind, visible)
        }
        render()
        emitMeshChange()
    }

    let setMeshLabelText = (ind, text) => {
        let label = get(meshLabels, `${ind}.ele`)
        if (!isEle(label)) {
            return null
        }
        try {
            label.textContent = text
            meshs[ind].labelText = label.textContent
        }
        catch (err) {
            logError('w-threejs-vue: failed to change the text of a label', err)
        }
        render()
        emitMeshChange()
    }

    //genSetMeshLabelStyle, 產生設定標註某項樣式之公開函數; 設定後讀回之值存於模型之labelStyle供重建時沿用, 使瀏覽器不採用之值不被保存
    let genSetMeshLabelStyle = (key) => {
        return (ind, value) => {
            let label = get(meshLabels, `${ind}.ele`)
            if (!isEle(label)) {
                return null
            }
            try {
                label.style[key] = value
                meshs[ind].labelStyle = { ...meshs[ind].labelStyle, [key]: label.style[key] }
            }
            catch (err) {
                logError('w-threejs-vue: failed to change the style of a label', err)
            }
            render()
            emitMeshChange()
        }
    }
    let setMeshLabelTextColor = genSetMeshLabelStyle('color')
    let setMeshLabelTextFontSize = genSetMeshLabelStyle('fontSize')
    let setMeshLabelTextFontFamily = genSetMeshLabelStyle('fontFamily')

    let cleanMeshs = () => {
        clearGroup()
        disposeMeshLabels()
        disposeAxis()
        slices.refit()
        emitMeshChange()
    }

    let resize = () => {
        // console.log('resize')
        if (disposed || renderer === null || rendererLabels === null || scene === null || camera === null) {
            return
        }

        //rendererWidth, rendererHeight, cameraAspect
        let rwh = gs(domPanel)
        rendererWidth = rwh.w
        rendererHeight = rwh.h
        cameraAspect = gasp(rendererWidth, rendererHeight)
        // console.log('resize rendererWidth', rendererWidth)
        // console.log('resize rendererHeight', rendererHeight)
        // console.log('resize cameraAspect', cameraAspect)

        //update camera
        applyCameraAspect()

        //viewCenter
        viewCenter()

        //update renderer
        renderer.setSize(rendererWidth, rendererHeight)
        rendererLabels.setSize(rendererWidth, rendererHeight)

        //render
        render()

    }

    //第1次渲染
    delay(0)
        .then(async() => {
            if (disposed) {
                return null
            }
            let errs = [] //各監聽者拋出之錯誤, init與補發之提示皆發出後才拋出第一個
            collect(fitMeshs, errs)
            await null //待畫之要求先於此執行, 使init發出時畫面已為正規化後之模型
            if (disposed) {
                return null
            }
            guard(() => {
                ready = true
                emitMeshChange()
                inited = true
                emit('init')
                flushNotices()
            }, errs)
            return ev
        })
        .catch((err) => {
            if (disposed) {
                return null
            }
            readyError = err
            emit('error', err)
            return null
        })

    //stop
    let stop = false

    // let iAnimate = 0
    let idAnimate = null
    let logAnimateError = genLogError(logError, 'w-threejs-vue: failed to update a frame')
    let animate = () => {
        // iAnimate++
        // console.log('animate', iAnimate)
        if (stop) {
            // console.log('animate stop')
            return
        }

        //requestAnimationFrame, 先排程再更新, 使一格之更新拋錯時動畫仍持續
        idAnimate = requestAnimationFrame(animate)

        try {
            guard(update)
        }
        catch (err) {
            logAnimateError(err)
        }
    }

    //update, 一格之更新
    let update = () => {

        //delta
        tm.update()
        let delta = tm.getDelta()
        // console.log('delta',delta)

        //hasControlsUpdated
        let hasControlsUpdated = controls.update(delta)
        // console.log('hasControlsUpdated',hasControlsUpdated)
        if (stop) { //更新時會發change-view-angle, 監聽者可於其中銷毀圖台
            return
        }
        if (!hasControlsUpdated) {
            move.settle()
        }
        let shouldRender = hasControlsUpdated || (drawnMoving && !isMoving()) //移動結束之該格畫完整模型

        //useAutoRotate
        if (useAutoRotate) {
            let az = -autoRotateDeg * toRad * delta
            // console.log('az', az)
            controls.azimuthAngle += az
            syncViewAngle({ renderNow: false })
            shouldRender = true
        }

        //check
        if (shouldRender) {
            // console.log('shouldRender')
            render()
        }
    }

    //animate
    animate()

    let disposeAll = () => {
        // console.log('disposeAll')

        //check
        if (disposed) {
            return
        }
        disposed = true

        //中止進行中之載入, 丟棄尚未補發之提示
        loads.forEach((load) => {
            load.abort()
        })
        notices = []

        //dispose之監聽者拋錯者, 仍釋放全部資源後才拋出
        guard(() => {
            emit('dispose')
            release()
        })
    }

    //release, 停止動畫並釋放全部資源
    let release = () => {
        released = true

        //stop, 已排程之下一格一併取消
        stop = true
        cancelAnimationFrame(idAnimate)

        //disposePick(移除點擊偵測監聽)
        disposePick()

        //disposeBlur
        disposeBlur()

        //disposeContextEvents, 須先於renderer之釋放(釋放時會使WebGL內容遺失)
        disposeContextEvents()

        //lods
        lods.dispose()

        //slices
        slices.dispose()

        //disposeGroup
        disposeGroup(scene, group)

        //disposeHelperAxes
        disposeHelperAxes(scene, helperAxes)

        //disposeHelperGrid
        disposeHelperGrid(scene, helperGrid)

        //disposeLightAmbient
        disposeLightAmbient(scene, lightAmbient)

        //disposeLightPoints
        disposeLightPoints(scene, lightPoints)

        //disposeLightDirection
        disposeLightDirection(scene, lightDirection)

        //disposeAxis
        disposeAxis()

        // labelDiv=document.querySelector('#labelDiv'); // same beginning
        // allLabelsToDelete=document.querySelectorAll('#labelDiv .label') // takes children of class "label" like in moon-earth example
        // forEach (elem in allLabelsToDelete ) {
        //     labelDiv.removeChild(elem)
        // }

        //disposeMeshLabels
        disposeMeshLabels()

        //disposeScene
        disposeScene(scene)

        //remove
        // console.log('renderer.domElement',renderer.domElement)
        // console.log('rendererLabels.domElement',rendererLabels.domElement)
        // document.body.remove(renderer.domElement)
        // document.body.remove(rendererLabels.domElement)
        // renderer.domElement.remove()
        // rendererLabels.domElement.remove()
        domRemove(renderer.domElement)
        domRemove(rendererLabels.domElement)

        //dispose & free renderer
        renderer.dispose()
        try {
            if (isfun(renderer.forceContextLoss)) {
                renderer.forceContextLoss()
            }
        }
        catch (err) {
            logError('w-threejs-vue: failed to release the WebGL context', err)
        }
        // rendererLabels.dispose()
        renderer = null
        rendererLabels = null

        //free tm
        tm.dispose()
        tm = null

        //disposeControls
        disposeControls()

        //disposeCamera
        disposeCamera()

        //free scene
        // scene.dispose()
        scene = null

    }

    let resetView = (opt = {}) => {
        // console.log('resetView')

        //onlyVisible
        let onlyVisible = get(opt, 'onlyVisible', null)
        if (!isbol(onlyVisible)) {
            onlyVisible = true
        }

        //resetCamera
        let resetCamera = get(opt, 'resetCamera', null)
        if (!isbol(resetCamera)) {
            resetCamera = true
        }

        //check
        if (size(meshs) === 0) {
            return
        }

        guard(() => {

            if (fitted) {
                calcCsr({ onlyVisible }) //以可見集合重算 csr
                calcTransform(csr, meshs) //用新 csr 由原始頂點重新正規化全部 mesh
                lods.sync()
                rebuildMeshLabels()
                rebuildAxis()
            }
            else {
                onlyVisibleFirst = onlyVisible //模型尚未正規化而無可重設者, 範圍之要求於首次正規化時採用
            }

            //iniCameraViewAngle
            if (resetCamera) {
                iniCameraViewAngle()
            }

            //render, 剖面須換為新之正規化座標
            slices.touch()

        })

    }

    //mesh pick(點擊物件偵測, 命中對象泛稱target, 可能為Mesh/Points/Line等)
    let raycaster = new THREE.Raycaster()
    let pickPointerDown = null //pointerdown起點, 用於辨別click與drag
    let pickDomTarget = rendererLabels.domElement //與controls同層, 接收指標事件
    let findMeshIndexByObject = (obj) => {
        let o = obj
        while (o) {
            let ind = meshs.indexOf(o)
            if (ind >= 0) {
                return ind
            }
            o = o.parent
        }
        return -1
    }
    let onPickPointerDown = (e) => {
        if (e.isPrimary !== true) {
            pickPointerDown = null //第二指按下(雙指操作)即清除起點, 不發點選
            return
        }
        if (e.button !== 0) {
            return //只收主要按鍵, 右鍵、中鍵不發點選
        }
        pickPointerDown = { x: e.clientX, y: e.clientY, id: e.pointerId }
    }
    let onPickPointerCancel = () => {
        pickPointerDown = null //指標取消時清空起點, 避免下次pointerup誤判
    }
    let onPickPointerUp = (e) => {

        //check
        if (disposed || !fitted || camera === null || renderer === null) {
            return
        }
        let start = pickPointerDown
        pickPointerDown = null //放開代表該次操作結束, 起點只用一次(同時按住兩鍵時, 最後放開者可能非主要按鍵)
        if (start === null) {
            return
        }
        if (e.button !== 0 || e.isPrimary !== true || e.pointerId !== start.id) {
            return //放開須為主要指標之主要按鍵, 且與按下同一指標
        }

        //辨別click與drag(移動量過大視為拖曳, 不觸發點擊)
        let dx = e.clientX - start.x
        let dy = e.clientY - start.y
        if (Math.sqrt(dx * dx + dy * dy) > 5) {
            return
        }

        //ndc, 以webgl canvas為基準計算正規化座標
        let rect = renderer.domElement.getBoundingClientRect()
        if (rect.width === 0 || rect.height === 0) {
            return
        }
        let ndc = {
            x: ((e.clientX - rect.left) / rect.width) * 2 - 1,
            y: -((e.clientY - rect.top) / rect.height) * 2 + 1,
        }

        //raycast(three的Raycaster不檢查visible, 隱藏mesh仍會被命中, 須自行過濾)
        raycaster.setFromCamera(ndc, camera)
        let intersects = raycaster.intersectObjects(meshs, true)
        if (size(intersects) === 0) {
            return
        }

        //ind, 取最近的「可見」命中(intersects已按距離排序; 隱藏區塊略過, 且不遮擋其後方可見區塊)
        let it = null
        let ind = -1
        for (let v of intersects) {
            let i = findMeshIndexByObject(v.object)
            if (i < 0) {
                continue
            }
            let m = get(meshs, i)
            if (!m.visible) {
                continue //隱藏區塊略過
            }
            if (slices.isClipped(v.point)) {
                continue //被剖面切除而未畫出者略過, Raycaster不理會裁切平面
            }
            it = v
            ind = i
            break
        }
        if (ind < 0) {
            return
        }

        //target, 被點擊命中的物件
        let target = get(meshs, ind)

        //emit, 點擊位置為原始座標, 與刻度標籤、剖面座標一致
        let toPoint = (key) => toOriginal(csr, key, it.point[key])
        emit('click-mesh', {
            index: ind,
            name: get(target, 'name', ''),
            color: get(target, 'color', ''),
            visible: get(target, 'visible', true),
            point: { x: toPoint('x'), y: toPoint('y'), z: toPoint('z') },
        })

    }
    pickDomTarget.addEventListener('pointerdown', onPickPointerDown)
    pickDomTarget.addEventListener('pointerup', onPickPointerUp)
    pickDomTarget.addEventListener('pointercancel', onPickPointerCancel)
    let disposePick = () => {
        if (pickDomTarget) {
            pickDomTarget.removeEventListener('pointerdown', onPickPointerDown)
            pickDomTarget.removeEventListener('pointerup', onPickPointerUp)
            pickDomTarget.removeEventListener('pointercancel', onPickPointerCancel)
            pickDomTarget = null
        }
    }

    //getRenderStats, 繪圖之現況, calls與triangles為最近一次繪製者; 已銷毀者為null
    let getRenderStats = () => {
        if (disposed) {
            return null
        }
        let device = getGlDevice(renderer.getContext())
        let { calls, triangles } = renderer.info.render
        return { device, isSoftware: isSoftwareDevice(device), lite, lod: drawnLod, calls, triangles }
    }

    //save
    ev.render = renderSync
    ev.getRenderStats = getRenderStats
    ev.setUseMoveLod = setUseMoveLod
    ev.resize = resize
    ev.dispose = disposeAll
    ev.getReady = getReady
    ev.getReadyError = getReadyError
    ev.beginBatchUpdate = beginBatchUpdate
    ev.endBatchUpdate = endBatchUpdate

    ev.getUseAutoRotate = getUseAutoRotate
    ev.setUseAutoRotate = setUseAutoRotate
    ev.setAutoRotateDeg = setAutoRotateDeg

    ev.setCameraViewAngle = setCameraViewAngle
    ev.getCameraViewAngle = getCameraViewAngle
    ev.setCameraAzimuthAngle = setCameraAzimuthAngle
    ev.setCameraPolarAngle = setCameraPolarAngle

    ev.setBackgroundColor = setBackgroundColor

    ev.getUseHelperAxes = getUseHelperAxes
    ev.setUseHelperAxes = setUseHelperAxes
    ev.setHelperAxesLengthRatio = setHelperAxesLengthRatio

    ev.getUseHelperGrid = getUseHelperGrid
    ev.setUseHelperGrid = setUseHelperGrid

    ev.setHelperGridLengthRatio = setHelperGridLengthRatio
    ev.setHelperGridDensity = setHelperGridDensity
    ev.setHelperGridPositionRatioZ = setHelperGridPositionRatioZ

    ev.setUseLightAmbient = setUseLightAmbient
    ev.setLightAmbientColor = setLightAmbientColor

    ev.setUseLightPoint = setUseLightPoint
    ev.setLightPointPoss = setLightPointPoss
    ev.setLightPointColor = setLightPointColor
    ev.setLightPointIntensity = setLightPointIntensity
    ev.setLightPointDistance = setLightPointDistance
    ev.setLightPointDecay = setLightPointDecay

    ev.setUseLightDirection = setUseLightDirection
    ev.setLightDirectionColor = setLightDirectionColor
    ev.setLightDirectionIntensity = setLightDirectionIntensity
    ev.setLightDirectionPos = setLightDirectionPos

    ev.getCameraType = getCameraType
    ev.setCameraType = setCameraType
    // ev.setCameraPos = setCameraPos
    ev.setCameraFov = setCameraFov
    ev.setCameraNear = setCameraNear
    ev.setCameraFar = setCameraFar
    ev.setCameraOrthographicRatio = setCameraOrthographicRatio

    ev.getUseAxis = getUseAxis
    ev.setUseAxis = setUseAxis

    ev.addMesh = addMesh
    ev.addMeshs = addMeshs
    ev.setMeshs = setMeshs
    ev.getMeshsInfor = getMeshsInfor
    ev.setMeshVisible = setMeshVisible
    ev.setMeshColor = setMeshColor
    ev.resetView = resetView
    ev.setMeshLabelVisible = setMeshLabelVisible
    ev.setMeshLabelText = setMeshLabelText
    ev.setMeshLabelTextColor = setMeshLabelTextColor
    ev.setMeshLabelTextFontSize = setMeshLabelTextFontSize
    ev.setMeshLabelTextFontFamily = setMeshLabelTextFontFamily
    ev.cleanMeshs = cleanMeshs

    ev.getSlices = slices.getSlices
    ev.setSlices = slices.setSlices
    ev.addSlice = slices.addSlice
    ev.updateSlice = slices.updateSlice
    ev.removeSlice = slices.removeSlice
    ev.getSliceBounds = slices.getSliceBounds
    ev.setOptSlices = slices.setOptSlices //供元件套用opt.slices, 不發change-slices
    ev.setSliceStyle = setSliceStyle
    ev.setSliceTexts = setSliceTexts

    //座標軸各鍵之set*函數: 依設定表正規化後寫入opts, 再重建座標軸
    each(keysPlot3dAxis, (key) => {
        ev[`set${key.charAt(0).toUpperCase()}${key.slice(1)}`] = (v) => {
            opts[key] = normPlot3dOpt(key, v)
            refreshAxis()
        }
    })

    //圖台釋放後上列各公開方法皆不動作亦不拋錯, 使仍持有本物件者(例如銷毀後才完成之非同步工作)不須自行判斷; resultsReleased為其時之回傳值, 未列者為undefined
    //事件之方法(on、off等)在原型上, 不在此列
    let resultsReleased = {
        getRenderStats: () => null,
        getReady: () => false,
        getReadyError: () => null,
        addMesh: async () => {},
        addMeshs: async () => {},
        setMeshs: async () => {},
        getMeshsInfor: () => [],
        getSlices: () => [],
        addSlice: () => null,
        updateSlice: () => false,
        removeSlice: () => false,
        getSliceBounds: () => null,
    }
    each(Object.entries(ev).filter(([, fun]) => isfun(fun)), ([name, fun]) => {
        ev[name] = (...args) => released ? get(resultsReleased, name, () => {})() : fun(...args)
    })

    //識別由three於產生模型時給予, 不重複
    meshKeys.set(ev, () => map(meshs, 'uuid'))

    slicePanels.set(ev, slices.panel)

    return ev
}


export {
    getMeshKeys,
    getSlicePanel
}

export default plot3d
