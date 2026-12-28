//剖面之介面文字(opt.sliceTexts)之子鍵與預設; 大括號內為代入位置, 自訂文字未含者不代入


let sliceTexts = {

    //自動名稱, {n}為流水號
    nameX: 'X{n}',
    nameY: 'Y{n}',
    nameLine: 'Oblique {n}',
    nameXSplit: 'X multi {n}',
    nameYSplit: 'Y multi {n}',
    nameLineSplit: 'Oblique multi {n}',

    //標題列
    head: 'Slice tool',
    dock: 'Position',
    dockTopLeft: 'Top left',
    dockTopRight: 'Top right',
    dockBottomLeft: 'Bottom left',
    dockBottomRight: 'Bottom right',
    close: 'Close',
    dragWidth: 'Drag to change width, double-click to reset',

    //群組
    groupX: 'X slices',
    groupY: 'Y slices',
    groupLine: 'Oblique slices',
    fold: 'Collapse',
    unfold: 'Expand',
    empty: 'No slice yet',
    add: 'Add single slice',
    split: 'Add multiple slices',
    showAll: 'Show all',
    hideAll: 'Hide all',
    rulerTip: 'Double-click to add a slice here',
    shiftTip: 'Distance from the model center',

    //列
    show: 'Show',
    hide: 'Hide',
    edit: 'Edit',
    remove: 'Delete',
    move: 'Drag to reorder',
    rename: 'Double-click to rename',

    //編輯區
    name: 'Name',
    pos: 'Position',
    shift: 'Shift',
    azimuth: 'Azimuth',
    dip: 'Dip',
    elevation: 'Elevation of the tilt axis',
    pointA: 'Point A',
    pointB: 'Point B',
    coordX: 'X',
    coordY: 'Y',
    splitNum: 'Slices',
    splitRange: 'Range',
    splitFrom: 'From',
    splitTo: 'To',
    splitSummary: '{num} slices, {blocks} blocks', //{blocks}為片數加1
    splitSize: '{size} per block',
    explode: 'Break into single slices',
    sectPosition: 'Position',
    sectStyle: 'Appearance',
    opacity: 'Face opacity',
    opacityHint: 'The filled face of the slice',
    frame: 'Frame line',
    frameHint: 'The outer outline of the slice',
    line: 'Intersection lines',
    lineHint: 'Where the slice crosses each solid',
    lineWidth: 'Line width',
    lineColor: 'Line color',
    applyAll: 'Apply lines to all slices',

    //切除
    clip: 'Clip model',
    clipNone: 'None',
    clipXPositive: 'Larger X side',
    clipXNegative: 'Smaller X side',
    clipYPositive: 'Larger Y side',
    clipYNegative: 'Smaller Y side',
    clipLinePositive: 'Right side of A to B',
    clipLineNegative: 'Left side of A to B',

    //復原與警告
    undo: 'Undo',
    warnOpenMesh: 'The model is not closed, so part of this slice is not filled',
    warnRepeatedFace: 'The model has repeated or missing triangles, so part of this slice may be wrong',
    warnFillMismatch: 'Part of this slice could not be filled, so only its lines are drawn',

    //選色器
    colorConfirm: 'Confirm',
    colorField: 'Color field',
    colorPalette: 'Palette',
    colorPick: 'Pick from screen',
    colorHue: 'Hue',
    colorAlpha: 'Alpha',
    colorOri: 'Current',
    colorNew: 'New',

}


//設定表之列[鍵名, 種類, 預設值]
let rowsSliceTexts = Object.entries(sliceTexts).map(([key, text]) => [key, 'str', text])


/**
 * 將文字內之{鍵名}換為所給之值, 未給值之鍵名維持原文
 *
 * @param {String} text 輸入文字
 * @param {Object} values 輸入{ 鍵名: 值 }
 * @returns {String} 回傳代入後之文字
 */
let fillText = (text, values) => text.replace(/\{(\w+)\}/g, (s, key) => Object.hasOwn(values, key) ? String(values[key]) : s)


/**
 * 取得選色器(WColorSelect)各文字屬性
 *
 * @param {Object} texts 輸入文字表
 * @returns {Object} 回傳WColorSelect之屬性
 */
let getColorTexts = (texts) => ({
    btnText: texts.colorConfirm,
    menuIconHsvaTooltip: texts.colorField,
    menuIconLumpTooltip: texts.colorPalette,
    menuIconEyeDropperTooltip: texts.colorPick,
    hueTooltip: texts.colorHue,
    alphaTooltip: texts.colorAlpha,
    colorBlockOriTooltip: texts.colorOri,
    colorBlockNewTooltip: texts.colorNew,
})


export {
    sliceTexts,
    rowsSliceTexts,
    fillText,
    getColorTexts
}
