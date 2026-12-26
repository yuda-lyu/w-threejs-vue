import isenum from 'wsemi/src/isenum.mjs'
import iseint from 'wsemi/src/iseint.mjs'
import isestr from 'wsemi/src/isestr.mjs'
import isbol from 'wsemi/src/isbol.mjs'
import isearr from 'wsemi/src/isearr.mjs'
import oc from 'wsemi/src/color.mjs'
import getOptReader from 'wsemi/src/getOptReader.mjs'


//設定表: 每鍵一列[鍵名, 種類, 預設值, 範圍]. 初始化(readPlot3dOpts)與各set*函數(normPlot3dOpt)共用本表, 未給(undefined、null)、讀取拋錯、種類不符或超出範圍者一律回到預設值
//種類: str非空字串; color可由wsemi之color解析之顏色字串(解析拋錯者無效); bol布林(只收true、false); num有限數或數字字串(isenum, 範圍為gt、min、lt、max); int整數或整數字串(iseint, 範圍為use、min、max);
//      enum列舉(範圍為允許值, 嚴格相等); pos座標[x,y,z](非空陣列, 前3元素為有限數或數字字串, 未給之元素視為0); poss座標清單(非空陣列, 各元素為座標陣列)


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
    ['cameraPos', 'pos', [1, 1, 1]],
    ['cameraAzimuthAngle', 'num', 130],
    ['cameraPolarAngle', 'num', 50],
    ['labelTextColor', 'str', '#fff'],
    ['labelTextFontFamily', 'str', 'Microsoft JhengHei'],
    ['labelTextFontSize', 'str', '0.8rem'],
    ['useAutoRotate', 'bol', false],
    ['autoRotateDeg', 'num', 20],
    ['useAxis', 'bol', false],
]


let rowsPlot3d = [...rowsBase, ...rowsAxis('X'), ...rowsAxis('Y'), ...rowsAxis('Z')]


//座標軸之全部鍵名, 供plot3d以同一份清單產生各軸之set*函數
let keysPlot3dAxis = ['X', 'Y', 'Z'].flatMap((A) => rowsAxis(A).map((row) => row[0]))


//元件層之數值鍵與顏色鍵(布林與字串鍵只於元件之單一讀取處判定)
let rowsComp = [
    ['width', 'num', 0, { min: 0 }],
    ['height', 'num', 0, { min: 0 }],
    ['menuYShift', 'num', 0],
    ['legendHeight', 'num', null, { gt: 0 }], //null代表不套用樣式
    ['legendHeightMax', 'num', null, { gt: 0 }],
    ['legendBackgroundColor', 'color', 'rgba(90,90,90,0.5)'],
]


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
    str: (v) => isestr(v) ? v : undefined,
    color: (v) => isestr(v) && isColor(v) ? v : undefined,
    bol: (v) => isbol(v) ? v : undefined,
    num: (v, spec = {}) => isenum(v, spec) ? toNum(v) : undefined,
    int: (v, spec) => iseint(v, spec) ? toNum(v) : undefined,
    enum: (v, list) => list.includes(v) ? v : undefined,
    pos: (v) => isearr(v) ? toPos(v) : undefined,
    poss: (v) => isearr(v) ? toPoss(v) : undefined,
}


//陣列型預設值每次給新副本, 避免呼叫端改寫設定表
let copyDef = (def) => Array.isArray(def) ? def.map((x) => Array.isArray(x) ? [...x] : x) : def


//單一值之正規化: 初始化與更新共用
let normRow = (row, v) => {
    let [, kind, def, spec] = row
    if (v !== undefined && v !== null) {
        try {
            let r = kinds[kind](v, spec)
            if (r !== undefined) {
                return r
            }
        }
        catch (err) {} //讀取陣列元素拋錯(存取器、已撤銷之Proxy)者視為無效
    }
    return copyDef(def)
}


let mapPlot3d = new Map(rowsPlot3d.map((row) => [row[0], row]))
let mapComp = new Map(rowsComp.map((row) => [row[0], row]))


/**
 * 依設定表正規化plot3d之單一設定值, 供各set*函數使用
 *
 * @param {String} key 輸入設定鍵名字串, 須為設定表內之鍵
 * @param {*} v 輸入新值, 未給或無效回傳預設值
 * @returns {*} 回傳正規化後之值
 */
let normPlot3dOpt = (key, v) => normRow(mapPlot3d.get(key), v)


/**
 * 依設定表正規化元件層之單一設定
 *
 * @param {String} key 輸入設定鍵名字串, 須為width、height、menuYShift、legendHeight、legendHeightMax、legendBackgroundColor之一
 * @param {*} v 輸入值, 未給或無效回傳預設值
 * @returns {Number|String|null} 回傳正規化後之值, 或預設值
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
 * @param {Object} opt 輸入設定物件
 * @returns {Object} 回傳{ 鍵名: 正規化後之值 }
 */
let readPlot3dOpts = (opt) => {
    let rd = getOptReader('w-threejs-vue plot3d', opt)
    let r = {}
    for (let row of rowsPlot3d) {
        r[row[0]] = normRow(row, rd.read(row[0]))
    }
    return r
}


export {
    rowsPlot3d,
    rowsComp,
    keysPlot3dAxis,
    normPlot3dOpt,
    normCompOpt,
    normMeshColor,
    readPlot3dOpts
}
