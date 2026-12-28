import genID from 'wsemi/src/genID.mjs'
import getOptReader from 'wsemi/src/getOptReader.mjs'
import { rowsSliceStyle, readRow } from './plot3dOpts.mjs'
import { fillText } from './sliceTexts.mjs'


//剖面元素(opt.slices、setSlices、addSlice、updateSlice)之正規化, 判定與轉換沿用設定表(plot3dOpts)之種類
//各鍵於六種輸入狀態之處置(未給含undefined; 除表列者外皆取該列預設值, 不夾到邊界亦不拋錯):
//  鍵              未給         null         種類不合   超出範圍   讀取拋錯   有效
//  type            整筆略過     整筆略過     整筆略過   整筆略過   整筆略過   照收
//  num             單一剖面     單一剖面     整筆略過   整筆略過   整筆略過   等分剖面
//  id              重新產生     重新產生     重新產生   -          重新產生   照收, 同一清單內重複之後者重新產生
//  name            自動名稱     自動名稱     自動名稱   自動名稱   自動名稱   照收
//  樣式鍵          隨sliceStyle 隨sliceStyle 同左       同左       同左       照收, 其後不隨sliceStyle改變
//  pos,z,from,to   未定         未定         未定       -          未定       照收, 其後不隨模型改變
//  a,b             未定         未定         兩點未定   -          兩點未定   照收; 兩點相同者兩點未定
//  visible,clip,dip,azimuth     預設         預設       預設       預設       照收
//updateSlice之patch: 未給(undefined)為不改, null為重設為上表之未給, 無效者保留原值
//清單為整份替換: 整筆略過者不影響其餘元素, 全部略過即為空清單, 不保留原有者; 清單本身不為陣列或讀取拋錯者亦為空清單


//共用鍵與位置鍵之列[鍵名, 種類, 預設值, 範圍]; 預設值null代表未定, 於繪製時依當時之模型決定
let rowType = ['type', 'enum', null, ['x', 'y', 'line']]
let rowNum = ['num', 'int', null, { min: 1, max: 100 }]
let rowId = ['id', 'str', null]
let rowName = ['name', 'str', null, { max: 60 }]
let rowVisible = ['visible', 'bol', true]
let rowsPlace = [
    ['clip', 'enum', 'none', ['none', 'positive', 'negative']],
    ['pos', 'num', null],
    ['a', 'pos2', null],
    ['b', 'pos2', null],
    ['z', 'num', null],
    ['dip', 'num', 90, { min: 1, max: 179 }],
    ['azimuth', 'num', 45],
    ['from', 'num', null],
    ['to', 'num', null],
]


//各種類適用之位置鍵, 不適用者不讀
let keysPlace = {
    x: ['clip', 'pos'],
    y: ['clip', 'pos'],
    line: ['clip', 'a', 'b', 'z', 'dip'],
    xSplit: ['from', 'to'],
    ySplit: ['from', 'to'],
    lineSplit: ['z', 'dip', 'azimuth', 'from', 'to'],
}


//各種類之自動名稱於文字表(sliceTexts)內之子鍵
let keysName = {
    x: 'nameX',
    y: 'nameY',
    line: 'nameLine',
    xSplit: 'nameXSplit',
    ySplit: 'nameYSplit',
    lineSplit: 'nameLineSplit',
}


let tag = 'w-threejs-vue slices'


//剖面之種類: 單一為type, 等分為type加Split
let getKind = (slice) => slice.num === null ? slice.type : `${slice.type}Split`


//位置鍵之預設值, 含不適用之鍵
let genPlace = () => Object.fromEntries(rowsPlace.map((row) => [row[0], row[2]]))


let isSamePoint = (a, b) => a !== null && b !== null && a[0] === b[0] && a[1] === b[1]


//讀取一鍵, 未給、null、無效皆取預設
let readDef = (row, rd, warn) => {
    let r = readRow(row, rd, warn)
    return r === undefined ? row[2] : r
}


//讀取patch之一鍵, 未給或無效保留原值, null取預設
let readPatch = (row, rd, cur, warn) => {
    if (rd.status(row[0]) === 'absent') {
        return rd.read(row[0]) === null ? row[2] : cur
    }
    let r = readRow(row, rd, warn)
    return r === undefined ? cur : r
}


/**
 * 正規化單一剖面
 *
 * @param {*} v 輸入剖面物件
 * @param {Function} [warn] 輸入值無效時之提示函數, 格式為(key, desc)=>{}
 * @returns {Object|null} 回傳剖面之內部定義, 未定者為null: { id, type, num, name, no, visible, style, clip, pos, a, b, z, dip, azimuth, from, to }, no為自動名稱之流水號(由nameSlices給定); 整筆無效者回傳null
 */
let normSlice = (v, warn) => {
    let rd = getOptReader(tag, v)

    //type, num: 無效即整筆略過, 等分數無效者不得退為單一剖面
    let type = readDef(rowType, rd, warn)
    let num = readDef(rowNum, rd, warn)
    if (type === null || (num === null && rd.status('num') !== 'absent')) {
        if (type === null && rd.status('type') === 'absent' && warn) {
            warn('type', 'one of \'x\', \'y\', \'line\'')
        }
        return null
    }

    let slice = {
        id: readDef(rowId, rd, warn),
        type,
        num,
        name: readDef(rowName, rd, warn),
        no: null,
        visible: readDef(rowVisible, rd, warn),
        style: Object.fromEntries(rowsSliceStyle.map((row) => {
            let r = readRow(row, rd, warn)
            return [row[0], r === undefined ? null : r]
        })),
        ...genPlace(),
    }
    let keys = keysPlace[getKind(slice)]
    for (let row of rowsPlace) {
        if (keys.includes(row[0])) {
            slice[row[0]] = readDef(row, rd, warn)
        }
    }

    //a, b: 任一給了而無效, 或兩點相同者, 兩點皆為未定
    let isBad = (k) => slice[k] === null && keys.includes(k) && rd.status(k) !== 'absent'
    if (isBad('a') || isBad('b') || isSamePoint(slice.a, slice.b)) {
        slice.a = null
        slice.b = null
    }
    return slice
}


//id未給或已被使用者重新產生
let fillId = (slice, has) => {
    while (slice.id === null || has(slice.id)) {
        slice.id = genID()
    }
    return slice
}


//陣列之長度, 非陣列或本身讀取拋錯者(已撤銷之Proxy、length拋錯)為0
let getLength = (vs) => {
    try {
        return Array.isArray(vs) ? vs.length : 0
    }
    catch (err) {
        return 0
    }
}


/**
 * 正規化剖面清單, 整筆無效之元素略過
 *
 * @param {Array} vs 輸入剖面物件陣列, 非陣列或本身讀取拋錯者視為空陣列
 * @param {Function} [warn] 輸入值無效時之提示函數, 格式為(key, desc)=>{}, key含元素之索引
 * @returns {Array} 回傳內部定義陣列, id皆不重複
 */
let normSlices = (vs, warn) => {
    let r = []
    let ids = new Set()
    let n = getLength(vs)
    for (let i = 0; i < n; i++) {
        let v
        try {
            v = vs[i]
        }
        catch (err) {} //讀取元素拋錯者視為未給而略過
        let slice = normSlice(v, warn && ((key, desc) => warn(`slices[${i}].${key}`, desc)))
        if (slice !== null) {
            fillId(slice, (id) => ids.has(id))
            ids.add(slice.id)
            r.push(slice)
        }
    }
    return r
}


/**
 * 以patch更新單一剖面, 不改動傳入者
 *
 * id與type不可改, 給了即忽略; num使單一與等分互換時, 位置鍵與切除回到預設, 再套用patch內適用之鍵
 *
 * @param {Object} slice 輸入剖面之內部定義
 * @param {*} patch 輸入更新內容
 * @param {Object} [opt={}] 輸入設定物件, 預設{}
 * @param {Function} [opt.warn] 輸入值無效時之提示函數, 格式為(key, desc)=>{}
 * @param {Function} [opt.isValidLine] 輸入判定斜剖面之兩點是否可用之函數, 格式為(slice)=>布林值, 未給則只檢測兩點是否相同
 * @returns {Object} 回傳更新後之內部定義
 */
let patchSlice = (slice, patch, opt = {}) => {
    let { warn, isValidLine } = opt
    let rd = getOptReader(tag, patch)
    let r = {
        ...slice,
        num: readPatch(rowNum, rd, slice.num, warn),
        name: readPatch(rowName, rd, slice.name, warn),
        visible: readPatch(rowVisible, rd, slice.visible, warn),
        style: Object.fromEntries(rowsSliceStyle.map((row) => {
            let [key, kind, , spec] = row
            return [key, readPatch([key, kind, null, spec], rd, slice.style[key], warn)]
        })),
    }
    if (r.name !== null) {
        r.no = null //流水號只由自動名稱占用
    }
    if (getKind(r) !== getKind(slice)) {
        Object.assign(r, genPlace(), { no: null })
    }
    let { a, b } = r
    let keys = keysPlace[getKind(r)]
    for (let row of rowsPlace) {
        let [key] = row
        if (keys.includes(key)) {
            r[key] = readPatch(row, rd, r[key], warn)
        }
    }

    //a, b: 改後不可用者兩點皆保留原值; 兩點皆未定者一律可用, 不檢測預設兩點之距離
    let isNone = r.a === null && r.b === null
    if ((r.a !== a || r.b !== b) && !isNone && (isSamePoint(r.a, r.b) || (isValidLine && !isValidLine(r)))) {
        r.a = a
        r.b = b
    }
    return r
}


//剖面之顯示名稱, texts為文字表
let getSliceName = (slice, texts) => slice.name === null ? fillText(texts[keysName[getKind(slice)]], { n: slice.no }) : slice.name


/**
 * 給定自動名稱之流水號: 已有者保留, 其餘依清單次序取同種類未使用之最小數, 並避開與明確給過之名稱相同者
 *
 * @param {Array} slices 輸入內部定義陣列, 其no會被寫入
 * @param {Object} texts 輸入文字表
 * @returns {Array} 回傳輸入之陣列
 */
let nameSlices = (slices, texts) => {
    let getName = (slice) => getSliceName(slice, texts)
    let auto = slices.filter((slice) => slice.name === null)
    let used = new Set([
        ...slices.filter((slice) => slice.name !== null).map((slice) => slice.name),
        ...auto.filter((slice) => slice.no !== null).map(getName),
    ])
    for (let slice of auto) {
        if (slice.no === null) {
            slice.no = 1
            while (used.has(getName(slice)) && getName(slice) !== getName({ ...slice, no: slice.no + 1 })) { //文字不含{n}者名稱不隨流水號改變, 不另編號
                slice.no++
            }
            used.add(getName(slice))
        }
    }
    return slices
}


/**
 * 文字表更換後重新檢視自動名稱之流水號: 保留原號, 只有與明確給過之名稱或前面之自動名稱相同者重編
 *
 * @param {Array} slices 輸入內部定義陣列, 其no會被寫入
 * @param {Object} texts 輸入更換後之文字表
 * @returns {Array} 回傳輸入之陣列
 */
let renameSlices = (slices, texts) => {
    let used = new Set(slices.filter((slice) => slice.name !== null).map((slice) => slice.name))
    for (let slice of slices) {
        if (slice.name === null) {
            let name = getSliceName(slice, texts)
            slice.no = used.has(name) ? null : slice.no
            used.add(name)
        }
    }
    return nameSlices(slices, texts)
}


//剖面之現行樣式: 明確給過者優先, 其餘取自sliceStyle
let getSliceStyle = (slice, sliceStyle) => Object.fromEntries(rowsSliceStyle.map(([key]) => [key, slice.style[key] === null ? sliceStyle[key] : slice.style[key]]))


/**
 * 產生剖面對外之現行有效值, 只含該種類適用之鍵
 *
 * @param {Object} slice 輸入內部定義
 * @param {Object} sliceStyle 輸入現行之sliceStyle
 * @param {Object} place 輸入已決定之位置鍵, 無模型而未定者為null
 * @param {Object} texts 輸入文字表
 * @returns {Object} 回傳新物件, 改動它不影響內部
 */
let outSlice = (slice, sliceStyle, place, texts) => {
    let r = { id: slice.id, type: slice.type, name: getSliceName(slice, texts), visible: slice.visible, ...getSliceStyle(slice, sliceStyle) }
    if (slice.num !== null) {
        r.num = slice.num
    }
    for (let key of keysPlace[getKind(slice)]) {
        let v = key in place ? place[key] : slice[key]
        r[key] = Array.isArray(v) ? [...v] : v
    }
    return r
}


export {
    normSlice,
    normSlices,
    patchSlice,
    fillId,
    nameSlices,
    renameSlices,
    getKind,
    getSliceName,
    getSliceStyle,
    outSlice
}
