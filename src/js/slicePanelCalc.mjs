import estimateTicks from 'wsemi/src/estimateTicks.mjs'
import { ratioPlane, getMaxSpan, getAxes, getDefPoints, getBaseOffset, getPlanes, moveLine } from './sliceMesh.mjs'


//剖面面板之純計算: 步進、刻度、標記位置與其對應之剖面鍵值、新增剖面之位置、讓位排序
//slice, 為getSlices()之元素(各鍵皆為現行有效值); bounds, 為getSliceBounds()之結果, 無模型時為null
//軌道值, 位置軌道與共用刻度之座標: X、Y群組為模型座標; 斜向群組為偏移, 即平面沿其法向距剖面範圍中心之距離


//相鄰刻度文字之最小間距, 單位px
let gapTick = 6


//面板未指定寬度時之預設, 與最小寬度, 單位px
let widthPanel = 420
let widthPanelMin = 300
let heightPanelBar = 38 //標題列與復原列各自之高度


//去除浮點數運算之尾差
let clean = (v) => Number(v.toPrecision(14))


let clamp = (v, [lo, hi]) => Math.min(Math.max(v, lo), hi)


let toDef = (slice) => ({ num: null, ...slice })


/**
 * 計算步進: 剖面範圍水平較大邊長之千分之一以下之10之次方
 *
 * @param {Object|null} bounds 輸入剖面範圍
 * @returns {Number} 回傳步進, 無模型或水平範圍為0時為1
 */
let getStep = (bounds) => {
    let span = bounds === null ? 0 : Math.max(bounds.x[1] - bounds.x[0], bounds.y[1] - bounds.y[0])
    return Number(`1e${Number(span.toExponential().split('e')[1]) - 3}`) * Math.sign(span) || 1
}


//取至步進之倍數
let snapTo = (v, step) => clean(Math.round(v / step) * step)


//軌道之範圍[小,大], 斜向為 ± 範圍盒對角線之半; 無模型為null
let getTrackRange = (type, bounds) => {
    if (bounds === null) {
        return null
    }
    if (type !== 'line') {
        return bounds[type]
    }
    let r = Math.hypot(...['x', 'y', 'z'].map((k) => bounds[k][1] - bounds[k][0])) / 2
    return [-r, r]
}


//軌道值於軌道上之比例, 超出範圍者取端點; 範圍為0者取中央
let getRatio = (v, [lo, hi]) => hi > lo ? (clamp(v, [lo, hi]) - lo) / (hi - lo) : 0.5


//斜剖面之偏移: 單一者為平面沿法向距剖面範圍中心之距離, 等分者為基準點之該距離(軌道值 = from + 本值); 兩點之距離溢位而無平面者為null
let getShift = (slice, bounds) => {
    let def = toDef(slice)
    let [shift = null] = def.num === null ? getPlanes(def, def, bounds).offsets : [getBaseOffset(def, def.z, bounds, getAxes(def).n)]
    return shift === null ? null : clean(shift)
}


/**
 * 計算剖面於軌道上之標記
 *
 * @param {Object} slice 輸入剖面
 * @param {Object|null} bounds 輸入剖面範圍
 * @returns {Object} 回傳{ marks: [{ key, value }], parts: [各片之軌道值] }, 單一剖面之key為'pos'(斜向者為'shift'), 等分剖面為'from'與'to'; 無模型時皆為空陣列
 */
let getMarks = (slice, bounds) => {
    if (bounds === null) {
        return { marks: [], parts: [] }
    }
    let isLine = slice.type === 'line'
    if (toDef(slice).num === null) {
        let mark = isLine ? { key: 'shift', value: getShift(slice, bounds) } : { key: 'pos', value: slice.pos }
        return { marks: mark.value === null ? [] : [mark], parts: [] }
    }
    let base = isLine ? getShift(slice, bounds) : 0
    let [from, to] = [slice.from, slice.to].map((v) => clean(v + base))
    let parts = Array.from({ length: slice.num }, (_, i) => from + (to - from) * (i + 1) / (slice.num + 1))
    return { marks: [{ key: 'from', value: from }, { key: 'to', value: to }], parts }
}


/**
 * 計算標記可移動之範圍: 起點與終點維持原次序, 兩者至少相距1個步進
 *
 * @param {Object} slice 輸入剖面
 * @param {String} key 輸入標記之key
 * @param {Object} bounds 輸入剖面範圍
 * @returns {Array} 回傳[小,大], 軌道值
 */
let getLimits = (slice, key, bounds) => {
    let [lo, hi] = getTrackRange(slice.type, bounds)
    if (key !== 'from' && key !== 'to') {
        return [lo, hi]
    }
    let { marks } = getMarks(slice, bounds)
    let step = getStep(bounds)
    let v = marks.find((mark) => mark.key === key).value
    let other = marks.find((mark) => mark.key !== key).value
    let isBefore = slice.from <= slice.to ? key === 'from' : key === 'to' //本標記是否在另一標記之前
    let r = isBefore ? [lo, Math.min(hi, clean(other - step))] : [Math.max(lo, clean(other + step)), hi]
    return r[0] <= r[1] ? r : [v, v] //另一標記已在邊界而無處可移
}


/**
 * 產生將標記移至某軌道值之更新內容, 供updateSlice使用
 *
 * @param {Object} slice 輸入剖面, 斜向者為按下時之內容, 使連續拖曳不累積誤差
 * @param {String} key 輸入標記之key
 * @param {Number} value 輸入軌道值
 * @param {Object} bounds 輸入剖面範圍
 * @returns {Object} 回傳更新內容, 只含所改之鍵
 */
let getMovePatch = (slice, key, value, bounds) => {
    if (key === 'shift') {
        let { a, b } = moveLine(slice, value - getShift(slice, bounds))
        return { a: a.map(clean), b: b.map(clean) }
    }
    let base = slice.type === 'line' ? getShift(slice, bounds) : 0
    return { [key]: clean(value - base) }
}


/**
 * 決定新增單一剖面之位置
 *
 * @param {String} type 輸入剖面種類
 * @param {Array} slices 輸入現有之全部剖面
 * @param {Object|null} bounds 輸入剖面範圍
 * @returns {Object} 回傳位置鍵: 範圍中點尚無同型之平面者為{}(未定, 隨模型中點), 否則為最大空隙之中點
 */
let getNewPlace = (type, slices, bounds) => {
    if (bounds === null) {
        return {}
    }

    //沿新剖面法向之半長與現有同向平面之位置, 皆以範圍中心為原點
    let def = toDef({ type, dip: 90 })
    let { n } = getAxes(def, getDefPoints(bounds))
    let half = ['x', 'y', 'z'].reduce((r, k, i) => r + Math.abs(n[i]) * (bounds[k][1] - bounds[k][0]) / 2, 0)
    let tol = getMaxSpan(bounds) * ratioPlane
    let ds = slices.filter((slice) => slice.type === type).flatMap((slice) => {
        let { axes, offsets } = getPlanes(toDef(slice), slice, bounds)
        let c = axes.n.reduce((r, v, i) => r + v * n[i], 0)
        return Math.abs(Math.abs(c) - 1) < ratioPlane ? offsets.map((d) => d * Math.sign(c)) : []
    })
    if (!ds.some((d) => Math.abs(d) <= tol)) {
        return {}
    }

    //gap, 相鄰者間最大之空隙, 相同者取前者
    let ps = [-half, ...ds.filter((d) => Math.abs(d) < half).sort((a, b) => a - b), half]
    let i = ps.slice(1).reduce((r, p, k) => p - ps[k] > ps[r + 1] - ps[r] + tol ? k : r, 0)
    return getPlaceAt(type, (ps[i] + ps[i + 1]) / 2 + (type === 'line' ? 0 : (bounds[type][0] + bounds[type][1]) / 2), bounds)
}


//於某軌道值新增單一剖面之位置鍵, 斜向者為預設走向、傾角90
let getPlaceAt = (type, value, bounds) => {
    if (type !== 'line') {
        return { pos: clean(value) }
    }
    let { a, b } = moveLine({ ...getDefPoints(bounds), dip: 90 }, value)
    return { a: a.map(clean), b: b.map(clean) }
}


/**
 * 產生共用刻度: 刻度皆落在範圍內, 個數依文字寬度取可放下之最多者; 兩端之文字超出軌道容許外伸者內移
 *
 * @param {Array|null} range 輸入軌道範圍[小,大]
 * @param {Number} width 輸入軌道寬度, 單位px
 * @param {Function} measure 輸入量測文字寬度之函數, 格式為(text)=>寬度px
 * @param {Number} [pad=0] 輸入文字於軌道兩端各可外伸之寬度, 單位px, 預設0
 * @returns {Array} 回傳[{ value, text, x, xText }], x為刻度之位置, xText為文字中心之位置, 單位px; 無模型或寬度為0時為空陣列
 */
let pickTicks = (range, width, measure, pad = 0) => {
    if (range === null || !(width > 0)) {
        return []
    }
    for (let n = 11; n >= 1; n--) {
        let { tickPositions, tickDig } = estimateTicks(...range, { inRange: true, testTickNums: [n] })
        let ticks = tickPositions.map((value) => {
            let text = value.toFixed(Math.min(tickDig, 100))
            let w = measure(text)
            let x = getRatio(value, range) * width
            return { value, text, w, x, xText: clamp(x, [w / 2 - pad, Math.max(width + pad - w / 2, w / 2 - pad)]) }
        })
        if (ticks.every((t, i) => i === 0 || (t.xText - t.w / 2) - (ticks[i - 1].xText + ticks[i - 1].w / 2) >= gapTick)) {
            return ticks.map(({ value, text, x, xText }) => ({ value, text, x, xText }))
        }
    }
    return []
}


/**
 * 計算拖曳列時各列之位移
 *
 * @param {Array} boxes 輸入按下時各列之{ top, height }, 依序
 * @param {Number} from 輸入被拖曳列之索引
 * @param {Number} move 輸入指標之移動量, 單位px
 * @returns {Object} 回傳{ index, shifts }, index為放開後之索引, shifts為各列之位移; 被拖曳列不移出清單
 */
let calcReorder = (boxes, from, move) => {
    let box = boxes[from]
    let last = boxes[boxes.length - 1]
    let d = clamp(move, [boxes[0].top - box.top, last.top + last.height - box.top - box.height])
    let index = from
    for (let i = 0; i < boxes.length; i++) { //越過某列之中線即換至其後或其前
        let mid = boxes[i].top + boxes[i].height / 2
        if (i > from && box.top + box.height + d > mid) {
            index = i
        }
        if (i < from && box.top + d < mid) {
            index = Math.min(index, i)
        }
    }
    let shifts = boxes.map((_, i) => {
        if (i === from) {
            return d
        }
        if (i > from && i <= index) {
            return -box.height
        }
        return i < from && i >= index ? box.height : 0
    })
    return { index, shifts }
}


/**
 * 計算面板之版面
 *
 * @param {Object} v 輸入{ width, menu, legend, space, want }, width為圖台寬度, menu為選單右緣之位置, legend為圖例寬度(不顯示為0), space為間距, want為指定之寬度(未指定為null), 單位px
 * @returns {Object} 回傳{ isLegend, width, widthMax, left }, isLegend為是否仍顯示圖例, left為停駐左側時之位置
 */
let calcPanelLayout = ({ width, menu, legend, space, want }) => {
    let left = menu + space + (legend > 0 ? legend + space : 0)
    let max = width - left - space
    if (legend > 0 && max < widthPanelMin) { //窄畫布: 不顯示圖例, 未指定寬度者用滿
        max = width - menu - space * 2
        return { isLegend: false, width: Math.max(Math.min(want === null ? max : want, max), 0), widthMax: Math.max(max, 0), left: menu + space }
    }
    return { isLegend: true, width: Math.max(Math.min(want === null ? widthPanel : want, max), 0), widthMax: Math.max(max, 0), left }
}


/**
 * 計算面板之上下位置與最大高度, 任何情形皆不超出圖台上下緣; 圖台低於標題列與復原列合計者除外
 *
 * @param {Object} msg 輸入{ height, start, space, want }: 圖台高、停駐側之間距(停駐上緣者含選單之位移, 可為負或超出圖台)、另一側之間距、指定之最大高度(null為未指定)
 * @returns {Object} 回傳{ start, heightMax }, start為停駐側之間距, heightMax為最大高度
 */
let calcPanelHeight = ({ height, start, space, want }) => {
    let r = clamp(start, [0, Math.max(height - 2 * heightPanelBar, 0)]) //清單高為0時仍留有標題列與復原列
    let h = height - r - space
    return { start: r, heightMax: Math.max(want === null ? h : Math.min(h, want), 0) }
}


export {
    widthPanelMin,
    heightPanelBar,
    calcPanelHeight,
    clean,
    clamp,
    getStep,
    snapTo,
    getTrackRange,
    getRatio,
    getShift,
    getMarks,
    getLimits,
    getMovePatch,
    getNewPlace,
    getPlaceAt,
    pickTicks,
    calcReorder,
    calcPanelLayout
}
