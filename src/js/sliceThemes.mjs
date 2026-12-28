import oc from 'wsemi/src/color.mjs'


//剖面面板之主題色(opt.sliceTheme、opt.sliceColors)
//對比之下限: 文字4.5; 圖示、邊框、軌道、範圍、標記、焦點框3. 面板底色為半透明, 故以疊在白底與黑底場景後各算一次, 皆須達下限
//例外: 標記疊在等分範圍上時兩者顏色相近, 改以標記外之2px外框線(markOutline)辨識
let sliceThemes = {
    dark: {
        panelBackground: 'rgba(32,33,36,0.94)',
        headBackground: '#2b2d31', //標題列、彈窗
        groupBackground: '#45484f',
        inputBackground: '#141518',
        text: '#e8e8ea',
        subText: '#b4b6bb',
        hiddenText: '#a0a2a7', //只用於面板底色上
        tickText: '#d0d2d6',
        icon: '#c3c5c9',
        border: '#85888f',
        track: '#7a7d84', //滑桿、位置軌道、寬度把手
        range: '#e4e6ea', //等分範圍
        mark: '#ffffff',
        focus: '#5cc8e6', //焦點框、作用中圖示
        warn: '#ffc861',
    },
    light: {
        panelBackground: 'rgba(255,255,255,0.96)',
        headBackground: '#f0f1f3',
        groupBackground: '#e2e4e8',
        inputBackground: '#ffffff',
        text: '#24262a',
        subText: '#54575d',
        hiddenText: '#62656b',
        tickText: '#54575d',
        icon: '#4a4d53',
        border: '#7c8087',
        track: '#868a91',
        range: '#33363b',
        mark: '#0f1114',
        focus: '#0b6f8c',
        warn: '#8a5200',
    },
}


//設定表之列[鍵名, 種類, 預設值], 預設null代表取主題色
let rowsSliceColors = Object.keys(sliceThemes.dark).map((key) => [key, 'color', null])


/**
 * 取得面板所用之全部顏色
 *
 * @param {String} theme 輸入主題, 可選'dark'、'light'
 * @param {Object} colors 輸入各子鍵之自訂顏色, 為null者取主題色
 * @returns {Object} 回傳各子鍵之顏色, 另含hover與press(滑過與按下時疊加於底色上之顏色, 為主要文字色之10%與16%)、markOutline(標記之外框線, 為面板底色之不透明值)
 */
let getSliceColors = (theme, colors) => {
    let r = Object.fromEntries(Object.entries(sliceThemes[theme]).map(([key, color]) => [key, colors[key] === null ? color : colors[key]]))
    let withAlpha = (color, ratio) => {
        let c = oc.toRgba(color)
        return oc.toRgbaString({ ...c, a: c.a * ratio })
    }
    return {
        ...r,
        hover: withAlpha(r.text, 0.1),
        press: withAlpha(r.text, 0.16),
        markOutline: oc.toRgbaString({ ...oc.toRgba(r.panelBackground), a: 1 }),
    }
}


export {
    sliceThemes,
    rowsSliceColors,
    getSliceColors
}
