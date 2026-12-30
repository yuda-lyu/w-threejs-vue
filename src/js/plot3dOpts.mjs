import isenum from 'wsemi/src/isenum.mjs'
import iseint from 'wsemi/src/iseint.mjs'
import isestr from 'wsemi/src/isestr.mjs'
import isbol from 'wsemi/src/isbol.mjs'
import isearr from 'wsemi/src/isearr.mjs'
import oc from 'wsemi/src/color.mjs'
import getOptReader from 'wsemi/src/getOptReader.mjs'
import { mdiBoxCutter } from '@mdi/js/mdi.js'
import { sliceTexts, rowsSliceTexts } from './sliceTexts.mjs'
import { rowsSliceColors } from './sliceThemes.mjs'


//設定表: 每鍵一列[鍵名, 種類, 預設值, 範圍]. 初始化(readPlot3dOpts)與各set*函數(normPlot3dOpt)共用本表, 未給(undefined、null)、讀取拋錯、種類不符或超出範圍者一律回到預設值
//種類: str非空字串; color可由wsemi之color解析之顏色字串(解析拋錯者無效); bol布林(只收true、false); num有限數或數字字串(isenum, 範圍為gt、min、lt、max); int整數或整數字串(iseint, 範圍為use、min、max);
//      enum列舉(範圍為允許值, 嚴格相等); pos座標[x,y,z](非空陣列, 前3元素為有限數或數字字串, 未給之元素視為0); poss座標清單(非空陣列, 各元素為座標陣列);
//      arr陣列(元素由使用處另行正規化); list陣列(範圍為允許之元素, 其餘元素與重複者濾除); obj一般物件(範圍為其子鍵之列, 逐子鍵套用同一規則); pos2平面座標[x,y](陣列之前2元素皆須為有限數或數字字串); str之範圍為max(最多字數)


//座標軸之同名鍵由同一組列產生, A為X、Y、Z
let rowsAxis = (A) => [
    [`axis${A}Title`, 'str', A],
    [`axis${A}TitleColor`, 'str', '#fff'],
    [`axis${A}TitleFontSize`, 'str', '1.0rem'],
    [`axis${A}TitleFontFamily`, 'str', 'Microsoft JhengHei'],
    [`axis${A}TitleDistance`, 'num', 0.22],
    [`axis${A}LineColor`, 'color', '#fff'],
    [`axis${A}LineWidth`, 'num', 1, { min: 0 }], //WebGL限制只能為1
    [`axis${A}TickLineColor`, 'color', '#fff'],
    [`axis${A}TickLineWidth`, 'num', 1, { min: 0 }], //WebGL限制只能為1
    [`axis${A}TickLineLength`, 'num', 0.03, { min: 0 }],
    [`axis${A}TickNum`, 'int', 11, { min: 1, max: 1000 }], //上限避免極大值卡死頁面
    [`axis${A}TickLabelDistance`, 'num', 0.11],
    [`axis${A}TickLabelDig`, 'int', 0, { use: 'digits' }],
    [`axis${A}TickLabelColor`, 'str', '#fff'],
    [`axis${A}TickLabelFontSize`, 'str', '0.7rem'],
    [`axis${A}TickLabelFontFamily`, 'str', 'Microsoft JhengHei'],
    [`axis${A}GridLineColor`, 'color', 'transparent'],
    [`axis${A}GridLineWidth`, 'num', 1, { min: 0 }], //WebGL限制只能為1
]


//剖面樣式之子鍵, sliceStyle與slices之元素共用
let rowsSliceStyle = [
    ['opacity', 'num', 1, { min: 0, max: 1 }],
    ['frameWidth', 'num', 1, { min: 0, max: 20 }], //0為不畫
    ['frameColor', 'color', 'rgba(255,255,255,0.45)'],
    ['lineWidth', 'num', 1, { min: 0, max: 20 }], //0為不畫
    ['lineColor', 'color', 'rgba(26,26,26,1)'],
]


//plot3d之設定鍵(座標軸鍵另由rowsAxis產生)
let rowsBase = [
    ['backgroundColor', 'color', '#222'],
    ['useHelperAxes', 'bol', true],
    ['helperAxesLengthRatio', 'num', 1, { min: 0 }],
    ['useHelperGrid', 'bol', true],
    ['helperGridLengthRatio', 'num', 5, { min: 0 }],
    ['helperGridDensity', 'num', 50, { min: 0, max: 100000 }], //上限避免極大值卡死頁面
    ['helperGridPositionRatioZ', 'num', -1],
    ['useLightAmbient', 'bol', true],
    ['lightAmbientColor', 'color', '#999'],
    ['useLightPoint', 'bol', false],
    ['lightPointPoss', 'poss', [[5, 5, 5], [-5, 5, 5], [5, -5, 5]]],
    ['lightPointColor', 'color', '#fff'],
    ['lightPointIntensity', 'num', 100, { min: 0 }],
    ['lightPointDistance', 'num', 0, { min: 0 }], //0為無限遠
    ['lightPointDecay', 'num', 2, { min: 0 }],
    ['useLightDirection', 'bol', true],
    ['lightDirectionColor', 'color', '#fff'],
    ['lightDirectionIntensity', 'num', 3, { min: 0 }],
    ['lightDirectionPos', 'pos', [10, 10, 10]],
    ['cameraType', 'enum', 'perspective', ['perspective', 'orthographic']],
    ['cameraFov', 'num', 35, { gt: 0, lt: 180 }],
    ['cameraNear', 'num', 0.1, { gt: 0 }],
    ['cameraFar', 'num', 1000, { gt: 0 }],
    ['cameraOrthographicRatio', 'num', 0.5, { gt: 0 }],
    ['cameraPos', 'pos', null], //null代表取calcCameraView之預設位置
    ['cameraAzimuthAngle', 'num', null], //null代表依cameraPos, 其亦未給者取calcCameraView之預設角度
    ['cameraPolarAngle', 'num', null], //同上
    ['labelTextColor', 'str', '#fff'],
    ['labelTextFontFamily', 'str', 'Microsoft JhengHei'],
    ['labelTextFontSize', 'str', '0.8rem'],
    ['useAutoRotate', 'bol', false],
    ['autoRotateDeg', 'num', 20],
    ['useAxis', 'bol', false],
    ['useLiteRender', 'bol', null], //null代表依繪圖裝置判定, 只在初始化時讀
    ['useMoveLod', 'bol', null], //null代表隨精簡繪圖
    ['slices', 'arr', []], //元素由normSlices正規化
    ['sliceStyle', 'obj', Object.fromEntries(rowsSliceStyle.map((row) => [row[0], row[2]])), rowsSliceStyle],
    ['sliceTexts', 'obj', sliceTexts, rowsSliceTexts],
]


let rowsPlot3d = [...rowsBase, ...rowsAxis('X'), ...rowsAxis('Y'), ...rowsAxis('Z')]


//座標軸之全部鍵名, 供plot3d以同一份清單產生各軸之set*函數
let keysPlot3dAxis = ['X', 'Y', 'Z'].flatMap((A) => rowsAxis(A).map((row) => row[0]))


//元件層之數值鍵、顏色鍵與剖面面板之全部鍵(其他布林與字串鍵只於元件之單一讀取處判定)
let rowsComp = [
    ['width', 'num', 0, { min: 0 }],
    ['height', 'num', 0, { min: 0 }],
    ['menuYShift', 'num', 0],
    ['legendHeight', 'num', null, { gt: 0 }], //null代表不套用樣式
    ['legendHeightMax', 'num', null, { gt: 0 }],
    ['legendBackgroundColor', 'color', 'rgba(90,90,90,0.5)'],
    ['useSlice', 'bol', false],
    ['useMenuItemSlice', 'bol', true],
    ['menuSliceIcon', 'str', mdiBoxCutter],
    ['menuSliceTooltip', 'str', 'Slice'],
    ['sliceGroupsFold', 'list', [], ['x', 'y', 'line']],
    ['slicePanelPosition', 'enum', 'top-left', ['top-left', 'top-right', 'bottom-left', 'bottom-right']],
    ['slicePanelWidth', 'num', null, { min: 300 }], //null代表由面板決定
    ['slicePanelHeightMax', 'num', null, { gt: 0 }], //null代表圖台高度減上下間距
    ['sliceTheme', 'enum', 'dark', ['dark', 'light']],
    ['sliceColors', 'obj', {}, rowsSliceColors], //子鍵為null代表取主題色
]


//confWorker, 背景執行緒之常數, 時間單位為ms, 大小單位為位元組
let confWorker = {
    sizeMin: { stl: 1e6, vtp: 1e5 }, //小於此者於主執行緒計算不逾一格(16ms), 不起執行緒; vtp以壓縮者為準
    numLoadMax: 2, //整頁同時載入之執行緒數
    numLodMax: 1, //整頁同時簡化之執行緒數
    timeout: 30000, //時限為timeout加每1e7位元組timeoutPer10MB
    timeoutPer10MB: 10000,
    numFailMax: 2, //連續失敗達此次數後, 該圖台不再嘗試
}


//confLod, 移動中所用簡化模型之常數
let confLod = {
    numTotal: 50000, //全部模型之三角形總數, 不逾此者不簡化
    numMin: 2000, //不逾此之模型不簡化, 簡化者至少分配此數
    numKeep: 1000, //簡化後少於此者不採用
    ratioRange: 0.01, //簡化後任一軸之範圍改變逾模型範圍盒對角線之此倍數者不採用
}


//confMove, 控制器拖曳時之平滑時間(秒), smoothTimePan為以平移動作按住期間
let confMove = {
    smoothTime: 0.125,
    smoothTimePan: 0.02,
}


//模型顏色未給或無效時之預設
let defMeshColor = '#fff'


//-0正規化為0; 字串之前後空白由Number略過
let toNum = (v) => {
    let n = Number(v)
    return n === 0 ? 0 : n
}


//座標陣列之轉換: 回傳新陣列(至多3元素), 任一元素無效回傳undefined; undefined、null之元素視為0
let toPos = (v) => {
    let r = []
    let n = Math.min(v.length, 3)
    for (let i = 0; i < n; i++) {
        let e = v[i]
        if (e === undefined || e === null) {
            r.push(0)
            continue
        }
        if (!isenum(e)) {
            return undefined
        }
        r.push(toNum(e))
    }
    return r
}


let toPoss = (v) => {
    let r = []
    for (let i = 0; i < v.length; i++) {
        let p = v[i]
        if (!Array.isArray(p)) {
            return undefined
        }
        let q = toPos(p)
        if (q === undefined) {
            return undefined
        }
        r.push(q)
    }
    return r
}


//平面座標之轉換: 前2元素皆須有效, 其後之元素不看
let toPos2 = (v) => {
    let r = [v[0], v[1]] //各只讀一次
    return r.every((e) => isenum(e)) ? r.map(toNum) : undefined
}


//字數是否在上限內(以字元計, 不以UTF-16編碼單元計); 先以編碼單元數排除過長者, 避免展開極長字串
let isShort = (v, max) => v.length <= max * 2 && [...v].length <= max


//是否為可解析之顏色, 解析拋錯者視為無效
let isColor = (v) => {
    try {
        oc.toRgba(v)
        return true
    }
    catch (err) {
        return false
    }
}


//各種類之判定與轉換, 不合格回傳undefined
let kinds = {
    str: (v, spec) => isestr(v) && (spec === undefined || isShort(v, spec.max)) ? v : undefined,
    color: (v) => isestr(v) && isColor(v) ? v : undefined,
    bol: (v) => isbol(v) ? v : undefined,
    num: (v, spec = {}) => isenum(v, spec) ? toNum(v) : undefined,
    int: (v, spec) => iseint(v, spec) ? toNum(v) : undefined,
    enum: (v, list) => list.includes(v) ? v : undefined,
    pos: (v) => isearr(v) ? toPos(v) : undefined,
    poss: (v) => isearr(v) ? toPoss(v) : undefined,
    arr: (v) => Array.isArray(v) ? v : undefined,
    list: (v, list) => Array.isArray(v) ? list.filter((x) => v.includes(x)) : undefined,
    pos2: (v) => Array.isArray(v) ? toPos2(v) : undefined,
}


//陣列型預設值每次給新副本, 避免呼叫端改寫設定表
let copyDef = (def) => Array.isArray(def) ? def.map((x) => Array.isArray(x) ? [...x] : x) : def
let orDef = (r, def) => r === undefined ? copyDef(def) : r


//各種類之說明文字, 供診斷訊息使用(只含程式常數, 不含輸入值)
let descRow = (row) => {
    let [, kind, , spec] = row
    let range = () => spec === undefined ? '' : ` from ${spec.min} to ${spec.max}`
    let kp = {
        str: () => spec === undefined ? 'a non-empty string' : `a non-empty string of at most ${spec.max} characters`,
        color: () => 'a color string',
        bol: () => 'a boolean',
        num: () => `a number${range()}`,
        int: () => `an integer${range()}`,
        enum: () => `one of ${spec.map((x) => `'${x}'`).join(', ')}`,
        arr: () => 'an array',
        list: () => `an array of ${spec.map((x) => `'${x}'`).join(', ')}`,
        obj: () => 'an object',
        pos2: () => 'an array of 2 numbers',
    }
    return kp[kind]()
}


//單一值之判定與轉換, 無效回傳undefined; 給了而無效者以warn(鍵名, 說明)提示
let parseRow = (row, v, warn) => {
    let [key, kind, , spec] = row
    let r
    if (v !== undefined && v !== null) {
        try {
            r = kinds[kind](v, spec)
        }
        catch (err) {} //讀取陣列元素拋錯(存取器、已撤銷之Proxy)者視為無效
        if (r === undefined && warn) {
            warn(key, descRow(row))
        }
    }
    return r
}


//讀取rd之一鍵並判定, 讀取拋錯者視為未給而另提示
let readRow = (row, rd, warn) => {
    if (rd.status(row[0]) === 'unreadable' && warn) {
        warn(row[0], descRow(row))
    }
    return parseRow(row, rd.read(row[0]), warn)
}


//單一值之正規化: 初始化與更新共用
let normRow = (row, v, warn) => {
    let [key, kind, def, spec] = row
    if (kind === 'obj') { //物件之子鍵逐一套用其列, 非一般物件者全部子鍵取預設
        let rd = getOptReader('w-threejs-vue', v)
        if (rd.opt !== 'object' && rd.opt !== 'absent' && warn) {
            warn(key, descRow(row))
        }
        let warnSub = warn && ((k, desc) => warn(`${key}.${k}`, desc))
        return Object.fromEntries(spec.map((sub) => [sub[0], orDef(readRow(sub, rd, warnSub), sub[2])]))
    }
    return orDef(parseRow(row, v, warn), def)
}


let mapPlot3d = new Map(rowsPlot3d.map((row) => [row[0], row]))
let mapComp = new Map(rowsComp.map((row) => [row[0], row]))


/**
 * 依設定表正規化plot3d之單一設定值, 供各set*函數使用
 *
 * @param {String} key 輸入設定鍵名字串, 須為設定表內之鍵
 * @param {*} v 輸入新值, 未給或無效回傳預設值
 * @param {Function} [warn] 輸入值無效時之提示函數, 格式為(key, desc)=>{}, 只含鍵名與說明, 不含輸入值
 * @returns {*} 回傳正規化後之值
 */
let normPlot3dOpt = (key, v, warn) => normRow(mapPlot3d.get(key), v, warn)


/**
 * 依設定表正規化元件層之單一設定
 *
 * @param {String} key 輸入設定鍵名字串, 須為rowsComp所列之鍵
 * @param {*} v 輸入值, 未給或無效回傳預設值
 * @returns {*} 回傳正規化後之值, 或預設值
 */
let normCompOpt = (key, v) => normRow(mapComp.get(key), v)


/**
 * 正規化模型顏色(items[].color)
 *
 * @param {*} v 輸入顏色, 未給或無法解析者回傳預設顏色'#fff'
 * @returns {String|Object} 回傳可解析之顏色
 */
let normMeshColor = (v) => isColor(v) ? v : defMeshColor


/**
 * 依設定表讀取plot3d之全部設定鍵, 只讀opt之自有屬性且每鍵一次
 *
 * 剖面之鍵(slices、sliceStyle、sliceTexts)給了而無效者, 於opt.debug為true時提示
 *
 * @param {Object} opt 輸入設定物件
 * @param {Object} [rd] 輸入opt之讀取函數(getOptReader之回傳), 未給則自行建立
 * @returns {Object} 回傳{ 鍵名: 正規化後之值 }
 */
let readPlot3dOpts = (opt, rd = getOptReader('w-threejs-vue plot3d', opt)) => {
    let r = {}
    for (let row of rowsPlot3d) {
        let [key] = row
        r[key] = normRow(row, rd.read(key), ['slices', 'sliceStyle', 'sliceTexts'].includes(key) ? rd.warn : undefined)
    }
    return r
}


export {
    confWorker,
    confLod,
    confMove,
    rowsPlot3d,
    rowsComp,
    rowsSliceStyle,
    keysPlot3dAxis,
    readRow,
    normPlot3dOpt,
    normCompOpt,
    normMeshColor,
    readPlot3dOpts
}
