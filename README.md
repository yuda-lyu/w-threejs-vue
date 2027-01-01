# w-threejs-vue
A vue component for three.js.

![language](https://img.shields.io/badge/language-JavaScript-orange.svg) 
[![language](https://img.shields.io/badge/vue-2.x-brightgreen.svg)](https://github.com/vuejs/vue) 
[![npm version](http://img.shields.io/npm/v/w-threejs-vue.svg?style=flat)](https://npmjs.org/package/w-threejs-vue) 
[![license](https://img.shields.io/npm/l/w-threejs-vue.svg?style=flat)](https://npmjs.org/package/w-threejs-vue) 
[![npm download](https://img.shields.io/npm/dt/w-threejs-vue.svg)](https://npmjs.org/package/w-threejs-vue) 
[![npm download](https://img.shields.io/npm/dm/w-threejs-vue.svg)](https://npmjs.org/package/w-threejs-vue) 
[![jsdelivr download](https://img.shields.io/jsdelivr/npm/hm/w-threejs-vue.svg)](https://www.jsdelivr.com/package/npm/w-threejs-vue)

## 定位

以three.js顯示STL與VTP三維模型之Vue2元件

## 何時用 / 不適用

- 適用:以 `opt.items`(網址、名稱、顏色)載入並檢視 STL 或 VTP 模型,可旋轉縮放
- 適用:需要座標軸、輔助網格、燈光、透視或正交相機、圖例顯隱與點選模型事件
- 適用:需要模型之垂直或傾斜剖面、等分剖面,或以剖面切除模型,並可由使用者以面板新增、移動、編輯
- 不適用:地圖上的 3D 地形請用 w-maplibregl-vue
- 不適用:3D 統計圖表請用 w-echarts-vue

## API 一覽

<!-- wpt:api:start files=components/WThreejsVue.vue -->

| 名稱 | 參數 | 說明 |
| --- | --- | --- |
| WThreejsVue | [opt], [opt.width], [opt.height], [opt.items], opt.items[].url, [opt.items[].type], [opt.items[].name], [opt.items[].color], [opt.backgroundColor], [opt.useAutoRotate], [opt.autoRotateDeg], [opt.useLiteRender], [opt.useMoveLod], [opt.useHelperAxes], [opt.helperAxesLengthRatio], [opt.useHelperGrid], [opt.helperGridLengthRatio], [opt.helperGridDensity], [opt.helperGridPositionRatioZ], [opt.useLightAmbient], [opt.lightAmbientColor], [opt.useLightPoint], [opt.lightPointPoss], [opt.lightPointColor], [opt.lightPointIntensity], [opt.lightPointDistance], [opt.lightPointDecay], [opt.useLightDirection], [opt.lightDirectionColor], [opt.lightDirectionIntensity], [opt.lightDirectionPos], [opt.useAxis], [opt.axisXTitle], [opt.axisXTitleColor], [opt.axisXTitleFontSize], [opt.axisXTitleFontFamily], [opt.axisXTitleDistance], [opt.axisXLineColor], [opt.axisXLineWidth], [opt.axisXTickLineColor], [opt.axisXTickLineWidth], [opt.axisXTickLineLength], [opt.axisXTickNum], [opt.axisXTickLabelDistance], [opt.axisXTickLabelDig], [opt.axisXTickLabelColor], [opt.axisXTickLabelFontSize], [opt.axisXTickLabelFontFamily], [opt.axisXGridLineColor], [opt.axisXGridLineWidth], [opt.axisYTitle], [opt.axisYTitleColor], [opt.axisYTitleFontSize], [opt.axisYTitleFontFamily], [opt.axisYTitleDistance], [opt.axisYLineColor], [opt.axisYLineWidth], [opt.axisYTickLineColor], [opt.axisYTickLineWidth], [opt.axisYTickLineLength], [opt.axisYTickNum], [opt.axisYTickLabelDistance], [opt.axisYTickLabelDig], [opt.axisYTickLabelColor], [opt.axisYTickLabelFontSize], [opt.axisYTickLabelFontFamily], [opt.axisYGridLineColor], [opt.axisYGridLineWidth], [opt.axisZTitle], [opt.axisZTitleColor], [opt.axisZTitleFontSize], [opt.axisZTitleFontFamily], [opt.axisZTitleDistance], [opt.axisZLineColor], [opt.axisZLineWidth], [opt.axisZTickLineColor], [opt.axisZTickLineWidth], [opt.axisZTickLineLength], [opt.axisZTickNum], [opt.axisZTickLabelDistance], [opt.axisZTickLabelDig], [opt.axisZTickLabelColor], [opt.axisZTickLabelFontSize], [opt.axisZTickLabelFontFamily], [opt.axisZGridLineColor], [opt.axisZGridLineWidth], [opt.cameraType], [opt.cameraFov], [opt.cameraNear], [opt.cameraFar], [opt.cameraOrthographicRatio], [opt.cameraAzimuthAngle], [opt.cameraPolarAngle], [opt.cameraPos], [opt.labelTextColor], [opt.labelTextFontFamily], [opt.labelTextFontSize], [opt.slices], opt.slices[].type, [opt.slices[].id], [opt.slices[].name], [opt.slices[].visible], [opt.slices[].num], [opt.slices[].pos], [opt.slices[].a], [opt.slices[].b], [opt.slices[].z], [opt.slices[].dip], [opt.slices[].azimuth], [opt.slices[].from], [opt.slices[].to], [opt.slices[].clip], [opt.slices[].opacity], [opt.slices[].frameWidth], [opt.slices[].frameColor], [opt.slices[].lineWidth], [opt.slices[].lineColor], [opt.sliceStyle], [opt.useSlice], [opt.sliceGroupsFold], [opt.slicePanelPosition], [opt.slicePanelWidth], [opt.slicePanelHeightMax], [opt.sliceTexts], [opt.sliceTheme], [opt.sliceColors], [opt.menuYShift], [opt.useSetting], [opt.menuSettingIcon], [opt.menuSettingTooltip], [opt.useMenuItemHelperAxes], [opt.menuHelperAxesIcon], [opt.menuHelperAxesTooltip], [opt.useMenuItemHelperGrid], [opt.menuHelperGridIcon], [opt.menuHelperGridTooltip], [opt.useMenuItemPerspective], [opt.menuPerspectiveIcon], [opt.menuPerspectiveTooltip], [opt.useMenuItemAxis], [opt.menuAxisIcon], [opt.menuAxisTooltip], [opt.useMenuItemAutoRotate], [opt.menuAutoRotateIcon], [opt.menuAutoRotateTooltip], [opt.useMenuItemViewXY], [opt.menuViewXYIcon], [opt.menuViewXYTooltip], [opt.useMenuItemViewXZ], [opt.menuViewXZIcon], [opt.menuViewXZTooltip], [opt.useMenuItemViewYZ], [opt.menuViewYZIcon], [opt.menuViewYZTooltip], [opt.useMenuItemSlice], [opt.menuSliceIcon], [opt.menuSliceTooltip], [opt.useLegend], [opt.useMenuItemLegend], [opt.menuLegendIcon], [opt.menuLegendTooltip], [opt.legendBackgroundColor], [opt.legendHeight], [opt.legendHeightMax], [opt.debug], [opt.funLog], [opt.logDetail] | 事件:init、loading、resize、change-view-angle、dispose、error、warn、prog、click-mesh、change-slices、change-slice-panel |

<!-- wpt:api:end -->

## Example
To view some examples for more understanding, visit examples:

> **all examples:** [web](https://yuda-lyu.github.io/w-threejs-vue/examples/app.html) [[source code](https://github.com/yuda-lyu/w-threejs-vue/blob/master/docs/examples/app.html)]

## Installation

### Using npm(ES6 module):
```alias
npm i w-threejs-vue
```

### In a browser(UMD module):

Add script for vue.
```alias
<script src="https://cdn.jsdelivr.net/npm/vue@2.x/dist/vue.min.js"></script>
```

Add script for w-threejs-vue.
```alias
<script src="https://yuda-lyu.github.io/w-threejs-vue/dist/w-threejs-vue.umd.js"></script>
```

## 用法

以 `opt.items` 載入 STL 模型(取自 `src/AppBasicSize.vue`,網址改為相對路徑):

```vue
<template>
    <w-threejs-vue :opt="opt"></w-threejs-vue>
</template>

<script>
import WThreejsVue from 'w-threejs-vue'

export default {
    components: { WThreejsVue },
    data: function() {
        return {
            opt: {
                width: 800,
                height: 600,
                items: [
                    { url: './wheel-hub.stl', name: 'Wheel Hub', color: 'rgba(214, 92, 92, 0.9)' },
                ],
            },
        }
    },
}
</script>
```

`opt.items` 之元素:

| 鍵 | 說明 |
| --- | --- |
| `url` | 模型檔之網址,必填 |
| `type` | 格式,`'stl'` 或 `'vtp'`,不分大小寫.未給時取 `url` 之副檔名,不計第一個 `?` 或 `#` 以後之部分(`./a.stl?v=2` 為 STL).`url` 沒有副檔名(如 `blob:` 網址)者必填,否則該檔載入失敗 |
| `name` | 名稱,用於圖例與模型之標籤 |
| `color` | 顏色,可含透明度,未給或無法解析時為 `'#fff'` |

全部設定鍵見 [WThreejsVue](https://yuda-lyu.github.io/w-threejs-vue/WThreejsVue.html).`opt.debug` 為 `true` 時提示被略過之剖面與無效之引數;提示預設寫到瀏覽器主控台,給 `opt.funLog`(格式 `(msg, info) => {}`)者改交給它.

元件自行接住而沒有 `error` 事件之錯誤(繪製失敗、`dispose` 之監聽者拋錯等),不論 `opt.debug` 皆於主控台輸出一行固定文字與錯誤類型.要看錯誤內容時給 `opt.logDetail: true`,或給 `opt.funLog`,其第三個引數即為該錯誤;兩者之帳密與憑證一律遮蔽.

### 事件與銷毀

| 事件 | 引數 | 發出時機 |
| --- | --- | --- |
| `loading` | 布林值 | 首次載入開始時為 `true`,結束(含失敗)時為 `false`.其後更換 `opt.items` 者不發出 |
| `init` | 無 | 首次載入結束,圖台可用.此時可由 `getInst()` 取得圖台 |
| `prog` | `{ url, prog, loaded, total }` | 下載模型檔期間 |
| `error` | `Error` | 初始化或某一檔載入失敗.後者另帶 `itemIndex` 與 `itemName`,其餘模型照常顯示 |
| `warn` | `{ code, … }` | 發生不影響使用之狀況 |
| `resize` | `{ sold, snew, from, … }` | 圖台依元件或瀏覽器視窗之尺寸調整後 |
| `change-view-angle` | `{ azimuthAngle, polarAngle }` | 視角改變,含使用者操作、自動旋轉與以方法變更者,單位度 |
| `click-mesh` | `{ index, name, color, visible, point }` | 點擊模型 |
| `change-slices`、`change-slice-panel` | 見下 | 改動剖面;改變剖面面板 |
| `dispose` | 無 | 圖台被銷毀,發出一次:元件被移除,或呼叫 `getInst().dispose()`.圖台尚未建立即移除元件者不發出 |

圖台銷毀後,先前以 `getInst()` 取得之物件可繼續持有:其各方法皆不動作,不拋錯也不發事件.此時之回傳值:

| 方法 | 銷毀後之回傳 |
| --- | --- |
| `getMeshsInfor()`、`getSlices()` | `[]` |
| `addSlice()`、`getSliceBounds()`、`getRenderStats()`、`getReadyError()` | `null` |
| `updateSlice()`、`removeSlice()`、`getReady()` | `false` |
| `addMesh()`、`addMeshs()`、`setMeshs()` | 完成而無內容之 Promise |
| 其餘 | `undefined` |

### 視角

`cameraPos` 給相機之初始位置,相機由該處看向原點.`cameraAzimuthAngle`(方位角)與 `cameraPolarAngle`(極角)以角度給同一件事,單位度:

- 只給 `cameraPos` 者,兩個角度由它算出;另給了任一角度者,該角度以所給為準.
- 三者皆未給者為 130 度與 50 度.
- 正上方與正下方(例如 `[0, 0, 5]`)沒有方位角,取 0 度,即畫面右側為 +x.
- `cameraPos` 只決定方向,只在初始化時讀取;遠近由 `cameraFov` 與模型範圍決定.兩個角度可隨時改變,改為未給時依上列規則取值.

### 剖面

以 `opt.slices` 給剖面,座標一律為模型座標:

```js
let opt = {
    items: [
        { url: './wheel-hub.stl', name: 'Wheel Hub', color: 'rgba(214, 92, 92, 0.9)' },
    ],
    slices: [
        { type: 'x' }, //垂直X軸, 位置未給時取模型範圍之中點
        { type: 'y', pos: 12.5, clip: 'positive' }, //垂直Y軸, 並切除法向(+y)所指側之模型
        { type: 'line', a: [0, 0], b: [30, 20], dip: 60 }, //通過兩點之斜剖面, 由a看向b時朝右側向下傾60度
        { type: 'x', num: 5 }, //沿X軸等分5片
        { type: 'line', num: 5, azimuth: 45, dip: 60 }, //斜向等分5片, 走向由+y起順時針45度
    ],
    sliceStyle: { opacity: 0.8, lineWidth: 2 }, //全部剖面之共用樣式
}
```

各鍵見 [WThreejsVue](https://yuda-lyu.github.io/w-threejs-vue/WThreejsVue.html) 之 `opt.slices[]` 與 `opt.sliceStyle`.某鍵未給或無效時取預設;`type` 無效,或 `num` 給了而無效者,該筆略過.未給位置之剖面於模型增刪更換後,依新的範圍重新取位置.

`getInst()` 回傳之物件有下列方法:

| 方法 | 回傳 | 說明 |
| --- | --- | --- |
| `getSlices()` | 剖面陣列 | 各鍵皆為現行有效值,含 `id`、實際位置與樣式;尚無模型而位置未定者為 `null` |
| `setSlices(slices)` | 無 | 整份替換;與現有剖面 `id` 相同者沿用其切面,只重算位置有變者.無效之元素略過而不影響其餘;全部無效,或給的不是陣列時,清單成為空的 |
| `addSlice(slice)` | 新剖面之 `id` | 無效時回 `null`,清單不變 |
| `updateSlice(id, patch)` | 布林值 | 查無 `id` 回 `false`;`patch` 之鍵給 `null` 為恢復預設,`undefined` 或無效者不改 |
| `removeSlice(id)` | 布林值 | 查無 `id` 回 `false` |
| `getSliceBounds()` | `{ x, y, z }` | 各為 `[小, 大]`,為全部模型(含隱藏者)之範圍;無模型回 `null` |

事件:

- `change-slices`:以剖面面板或上列方法改動剖面且內容確有變更時發出,引數為 `(slices, { done })`;於面板拖曳之過程 `done` 為 `false`,放開或取消時為 `true`,其餘皆為 `true`.改 `opt.slices` 不發出.
  - 於處理函數內再改動剖面者,該次改動之事件排在本次之後才發出,各處理函數收到之順序與改動之順序相同,最後一次即現況.
  - 處理函數每次收到都再改動剖面,以致同一次操作發出逾 100 次者,停止發出並拋出錯誤.
- `warn`:剖面另有三種 `code`,皆帶模型索引 `index` 與剖面之 `sliceId`.`slice-open-mesh` 為模型不封閉,`slice-repeated-face` 為模型有部分重複或缺少之面,`slice-fill-mismatch` 為某塊切面無法正確填滿而只畫交線.

使用限制:

- `opt.slices` 與 `setSlices` 皆為整份替換,不保留原有之剖面.其中無效之元素略過,不拋錯也不發 `error`;`opt.debug` 為 `true` 時於瀏覽器主控台逐一提示.
- 沒有水平剖面;`type: 'z'` 之元素略過.
- 重新給予內容相同之 `opt.slices` 不動作,不會還原以面板或方法所作之修改;要還原須呼叫 `setSlices`.
- `getSlices()` 之結果再交給 `setSlices` 時,各鍵皆視為明確給過,其樣式不再隨 `sliceStyle` 改變,位置也不再隨模型改變.
- 可辨識之最小厚度約為模型最大邊長之 2e-5 倍,更薄之層可能不填滿.
- 切面依面之封閉與方向判定實體:模型內另有不接觸外框之封閉面時視為孔洞;該封閉面與外框接觸而方向相同時視為實體;兩實體互相穿插且有共面,而其中一個之面方向全部相反時,重疊處可能有一部分不填.
- 不封閉之模型不自動補面:圍不成區域之部分只畫交線.

### 剖面面板

使用者可於畫面上之面板新增、移動、調整與切除剖面.左側選單之剖面項切換面板之顯示;`opt.useSlice: true` 使面板一開始即顯示:

```js
let opt = {
    items: [
        { url: './wheel-hub.stl', name: 'Wheel Hub', color: 'rgba(214, 92, 92, 0.9)' },
    ],
    slices: [{ type: 'x' }],
    useSlice: true,
    slicePanelPosition: 'top-right',
    sliceTheme: 'light',
    sliceColors: { focus: '#a3336b' }, //只換所給之顏色, 其餘取主題之顏色
    sliceTexts: { head: '剖面', groupX: '東西向剖面', nameX: '東西{n}' }, //只換所給之文字, 其餘為英文
}
```

| 設定 | 預設 | 說明 |
| --- | --- | --- |
| `useSlice` | `false` | 是否顯示面板.關閉時不建立面板之內容 |
| `slicePanelPosition` | `'top-left'` | 停駐角落,可為 `'top-left'`、`'top-right'`、`'bottom-left'`、`'bottom-right'`.左側兩角者位於選單與圖例右方,不蓋住它們 |
| `slicePanelWidth` | `null` | 寬度,單位 px,至少 300;未給時為 420,空間不足時縮小 |
| `slicePanelHeightMax` | `null` | 最大高度,單位 px;未給時為圖台高度減上下間距(各 10 px).停駐上緣者之上間距另加 `menuYShift`,停駐下緣者不受其影響.面板一律不超出圖台上下緣,內容超過時只捲動清單 |
| `sliceGroupsFold` | `[]` | 收合之群組,元素為 `'x'`、`'y'`、`'line'` |
| `sliceTheme` | `'dark'` | 主題,`'dark'` 或 `'light'` |
| `sliceColors` | `{}` | 自訂顏色,子鍵見下 |
| `sliceTexts` | 英文 | 自訂文字,子鍵見下 |
| `useMenuItemSlice` | `true` | 選單是否有剖面項 |
| `menuSliceIcon` | 內建圖示 | 剖面項之圖示,SVG path 或圖示字型之類名,見下 |
| `menuSliceTooltip` | `'Slice'` | 剖面項之提示文字 |

- 選單之各圖示鍵(`menuSliceIcon`、`menuSettingIcon` 等)可給 SVG path(如 `@mdi/js` 所匯出者),或圖示字型之類名(如 `'mdi-cog'`、`'fas fa-cog'`).給類名者,該字型之樣式表由使用端自行載入,未載入時該圖示為空白.
- `useSlice`、`slicePanelPosition`、`slicePanelWidth`、`sliceGroupsFold` 為起始值與變更指令:使用者於畫面上改變後,只有該鍵本身之值改變時才再套用.
- 事件 `change-slice-panel`:使用者改變面板之顯示、角落、寬度、收合時發出,內容為 `{ show, position, width, folds }`,`width` 未指定者為 `null`.面板之現況不寫回 `opt`;要以 `opt.useSlice` 再次切換者,於此事件將 `show` 寫回.
- 以面板所作之修改與以方法所作者相同:`getSlices()` 讀得,亦發 `change-slices`.只需於操作完成後存檔者,略過 `done` 為 `false` 之事件.
- 圖台寬度不足以在圖例旁放下 300 px 之面板時,面板開啟期間不顯示圖例,關閉後恢復.圖台寬度宜為 360 px 以上.
- 以面板之關閉鈕關閉後,鍵盤焦點移至選單之剖面項;沒有該項(不提供或選單收起)者移至選單之第一項.選單沒有任何可聚焦之項者不移動焦點,由使用端於 `change-slice-panel` 之 `show` 為 `false` 時自行決定.

操作:

| 要做的事 | 滑鼠 | 鍵盤 |
| --- | --- | --- |
| 新增剖面 | 按群組之 `+`,或於刻度上雙擊 | 焦點於按鈕按 Enter |
| 移動 | 拖曳軌道上之標記;按 Esc 取消 | 焦點於標記:左右鍵移動 1 個步進,加 Shift 或按 PageUp、PageDown 為 10 個,Home、End 至兩端 |
| 改名 | 雙擊名稱 | 焦點於名稱按 Enter;Enter 確定,Esc 取消 |
| 切除模型 | 按列上之切除鈕,依序切換兩側與不切除 | 同左,按 Enter |
| 改變順序 | 拖曳列首之把手 | 焦點於列或把手按 Alt 加上下鍵 |
| 復原刪除、拆開、套用至全部 | 按面板底部之復原鈕 | 同左,按 Enter |
| 調整面板寬度 | 拖曳面板側邊,雙擊恢復預設 | 焦點於側邊按左右鍵,每次 20 px |

以 Tab 進入清單後,上下鍵換列,Enter 或 F2 進入該列之各控制項,Esc 返回.Esc 不關閉面板.

`sliceColors` 之子鍵:`panelBackground`、`headBackground`、`groupBackground`、`inputBackground`、`text`、`subText`、`hiddenText`、`tickText`、`icon`、`border`、`track`、`range`、`mark`、`focus`、`warn`.兩個主題之預設顏色皆達 WCAG AA 之對比;自訂者由使用端自行確認.

`sliceTexts` 之子鍵與預設:

| 位置 | 子鍵與預設 |
| --- | --- |
| 名稱 | `nameX` X{n}、`nameY` Y{n}、`nameLine` Oblique {n}、`nameXSplit` X multi {n}、`nameYSplit` Y multi {n}、`nameLineSplit` Oblique multi {n} |
| 標題列 | `head` Slice tool、`dock` Position、`dockTopLeft` Top left、`dockTopRight` Top right、`dockBottomLeft` Bottom left、`dockBottomRight` Bottom right、`close` Close、`dragWidth` Drag to change width, double-click to reset |
| 群組 | `groupX` X slices、`groupY` Y slices、`groupLine` Oblique slices、`fold` Collapse、`unfold` Expand、`empty` No slice yet、`add` Add single slice、`split` Add multiple slices、`showAll` Show all、`hideAll` Hide all、`rulerTip` Double-click to add a slice here、`shiftTip` Distance from the model center |
| 列 | `show` Show、`hide` Hide、`edit` Edit、`remove` Delete、`move` Drag to reorder、`rename` Double-click to rename |
| 編輯區 | `name` Name、`pos` Position、`shift` Shift、`azimuth` Azimuth、`dip` Dip、`elevation` Elevation of the tilt axis、`pointA` Point A、`pointB` Point B、`coordX` X、`coordY` Y、`splitNum` Slices、`splitRange` Range、`splitFrom` From、`splitTo` To、`splitSummary` {num} slices, {blocks} blocks、`splitSize` {size} per block、`explode` Break into single slices、`sectPosition` Position、`sectStyle` Appearance、`opacity` Face opacity、`opacityHint` The filled face of the slice、`frame` Frame line、`frameHint` The outer outline of the slice、`line` Intersection lines、`lineHint` Where the slice crosses each solid、`lineWidth` Line width、`lineColor` Line color、`applyAll` Apply lines to all slices |
| 切除 | `clip` Clip model、`clipNone` None、`clipXPositive` Larger X side、`clipXNegative` Smaller X side、`clipYPositive` Larger Y side、`clipYNegative` Smaller Y side、`clipLinePositive` Right side of A to B、`clipLineNegative` Left side of A to B |
| 復原與警告 | `undo` Undo、`warnOpenMesh` The model is not closed, so part of this slice is not filled、`warnRepeatedFace` The model has repeated or missing triangles, so part of this slice may be wrong、`warnFillMismatch` Part of this slice could not be filled, so only its lines are drawn |
| 選色器 | `colorConfirm` Confirm、`colorField` Color field、`colorPalette` Palette、`colorPick` Pick from screen、`colorHue` Hue、`colorAlpha` Alpha、`colorOri` Current、`colorNew` New |

- `{n}` 為自動編號,`{num}`、`{blocks}`、`{size}` 分別為片數、塊數、每塊之寬度;自訂之文字可不含.
- 更換 `nameX` 等名稱時,未命名過之剖面即改用新名稱,使用者命名者不變.兩種名稱因此相同者,後者改取未使用之號碼,之後改回原文字也不恢復原號碼;辨識剖面請用 `id`,不用名稱.
- 選色器之文字(`color` 開頭者)亦用於圖例之選色器.

### 座標

對外之座標一律為原始座標,即模型檔內之數值,同一位置在下列各處讀到之值一致:

- 座標軸之刻度標籤.
- `click-mesh` 事件之 `point`:`{ x, y, z }`,為點擊處於模型表面之位置.
- 剖面:`opt.slices`、剖面之各方法與 `change-slices` 事件.

顯示時模型經平移縮放,使範圍之最長邊為 1、中心位於原點.下列設定以此顯示用之座標計,不隨模型之大小改變,且只供輸入,沒有事件或方法會交出這種座標:

- 相機與光源:`cameraPos`、`cameraNear`、`cameraFar`、`lightPointPoss`、`lightPointDistance`、`lightDirectionPos`.
- 輔助軸與網格:`helperAxesLengthRatio`、`helperGridLengthRatio`、`helperGridPositionRatioZ`.
- 座標軸各軸之 `TitleDistance`、`TickLineLength`、`TickLabelDistance`,例如 `axisXTitleDistance`.

`getInst().getMeshsInfor()` 只含各模型之顯隱、顏色與標註,不含座標;`change-view-angle` 事件只含角度.

### 大型模型與無顯示卡之電腦

較大之模型檔(STL 約 1 MB 以上、VTP 約 100 KB 以上)於背景執行緒解析,期間畫面仍可操作.無顯示卡(以軟體繪圖)之電腦上另自動精簡繪圖,兩個設定鍵皆可不給:

| 設定鍵 | 預設 | 說明 |
| --- | --- | --- |
| `useLiteRender` | `null` | 是否精簡繪圖(關閉邊緣平滑).`null` 為自動,只在無顯示卡時使用;`false` 為一律不精簡.只在初始化時讀取 |
| `useMoveLod` | `null` | 移動視角期間是否以簡化模型繪製.`null` 為使用精簡繪圖時才啟用;可隨時改變 |

- 簡化只用於移動期間(拖曳、滾輪、觸控、自動旋轉),停止後即恢復完整模型.全部模型合計不逾 50,000 個三角形者不簡化;單一模型不逾 2,000 個三角形者一律不簡化,故由許多小模型組成之場景於移動期間可能仍為完整模型.
- 點選、範圍、剖面之計算與 `getInst().render()` 一律取自完整模型.
- `getInst().getRenderStats()` 回傳繪圖之現況 `{ device, isSoftware, lite, lod, calls, triangles }`,依序為繪圖裝置名稱、是否為軟體繪圖、是否精簡繪圖、最近一次繪製是否畫出簡化模型、最近一次繪製之呼叫次數與三角形數.

頁面設有內容安全性原則(CSP)者,建議加上:

```
Content-Security-Policy: script-src 'self' 'wasm-unsafe-eval'; worker-src blob:
```

- `worker-src blob:`:使用背景執行緒所需.未允許時改於主執行緒解析,結果相同而解析期間畫面停頓,並於該次載入完成時發出一次 `warn` 事件,內容為 `{ code: 'worker-fallback' }`.設有 `require-trusted-types-for 'script'` 者亦同.
- `'wasm-unsafe-eval'`:簡化模型所需.未允許時移動期間畫完整模型,其他功能不受影響.

## Breaking changes

Changes after 1.0.149:

- **With the orthographic camera, a model is shown with its true proportions.** It used to be drawn about 8% taller than it is wide. The vertical size is the same as before; everything is 8% wider, so a model close to the left or right edge may need a larger `cameraOrthographicRatio`. The perspective camera is unchanged.
- **The error of an STL file that the server refuses no longer has `response`.** Its `message` still names the address and the status.
- The address in the message of an `error` event keeps the origin and the path only. The query, the fragment, the user name and the password are left out, also when the browser reports that the file could not be downloaded. Compare `itemIndex` or `itemName` of the error, not the address in its message.
- **An error that the component catches itself is printed as one fixed line with the type of the error.** This covers a scene that can not be created or drawn, a setting that can not be applied, a slice that can not be cut, and a listener of `dispose` or `prog` that throws. The whole error used to be printed. Give `opt.logDetail: true` to print it again, with user names, passwords and tokens masked, or give `opt.funLog`, which now receives these lines as `(msg, info, err)` instead of the console, whether `opt.debug` is `true` or not. An error that also has an `error` event is not repeated: read it from the event.
- The menu no longer reaches below the bottom edge of a low scene when `menuYShift` is given; its other items are reached by scrolling. The menu and the legend no longer start above the top edge when `menuYShift` is less than -10, or below the scene when it is very large.

Changes after 1.0.148:

- **`cameraPos` now sets the direction of the view.** It used to be ignored: the view always started at 130 and 50 degrees. When `cameraPos` is given and `cameraAzimuthAngle` or `cameraPolarAngle` is not, the missing angle is calculated from it, so a page which gives `cameraPos` may start with another view. Remove `cameraPos`, or give `cameraAzimuthAngle: 130, cameraPolarAngle: 50`, to keep the previous view. Nothing changes when `cameraPos` is not given.
- The models stop when the pointer is released after panning. They used to keep sliding for up to half a second. Rotating and zooming are unchanged.
- With the orthographic camera, the models keep their proportions when the size of the component changes. They used to be stretched until the camera was created again.
- **The component emits `dispose` when it is removed from the page.** It used to be emitted only when `getInst().dispose()` was called. A listener that starts something again on `dispose` must check that the component is still in use.
- After the scene is disposed, every function of the object returned by `getInst()` does nothing. Some of them used to throw, and some still emitted events. `getUseAxis()`, `getCameraType()` and the other functions which return a setting now return `undefined` at that time; read the settings before the scene is disposed.
- An item whose `url` has a query or a fragment, such as `./a.stl?v=2`, is loaded without `type`. It used to fail with `invalid mesh type`.
- When `opt` is `null` or is not an object, the component starts with the default settings. It used to fail with an `error` event.
- The panel of the slices at the bottom of the scene is no longer made shorter by `menuYShift`, and a panel at the top stays inside the scene when `menuYShift` is negative or very large.
- The menu shows at once whether an item is active after it is clicked. For the items of the settings and of the legend it used to take a moment.
- When a loading that could not use a background thread is aborted, for example because `opt.items` was replaced, the `warn` event with `{ code: 'worker-fallback' }` waits for the next loading that needs a background thread and cannot use one. It used to be sent with the next loading of any size.
- When a listener added with `getInst().on(...)` throws, the other listeners of the same event still receive it, and then the first error is thrown. The listeners after it used to be skipped.
- Slices are calculated much faster when many models lie inside one another: from more than 6 seconds to less than 1 second for 100 models. The result is the same.

Changes after 1.0.147:

- **On a computer without a graphics card, the edges are no longer smoothed.** The component detects software rendering from the name of the WebGL device and creates its canvas without antialiasing, which makes large models much faster to move. Give `useLiteRender: false` to keep the smooth edges. Nothing changes on a computer with a graphics card.
- On such a computer, models with more than 50,000 triangles in total are drawn with fewer triangles while the view is moving, and completely again when it stops. A model with 2,000 triangles or fewer is always drawn completely. Picking, slices and `getInst().render()` always use the complete models. Give `useMoveLod: false` to turn it off, or `true` to use it on every computer.
- Larger model files are parsed in a background thread. The result is the same. When the page does not allow it, the file is parsed in the page as before and one `warn` event is emitted with `{ code: 'worker-fallback' }` when that loading ends. A page with a Content Security Policy needs `worker-src blob:`, and also `'wasm-unsafe-eval'` in `script-src` for the item above.
- While the view is being panned, the models follow the pointer closely. They used to lag behind it. Rotating and zooming are unchanged.
- When the window loses the focus while a mouse button is held, the drag ends. It used to go on.
- A VTP file with damaged compressed data fails with `invalid vtp: must have as many values as declared`. The message used to be that of the library which decompresses the data. The checksum of the compressed data is now verified as well; a file which does not match it used to be shown.
- `getInst().getRenderStats()` is available.

Changes after 1.0.146:

- A panel for the slices is available: `opt.useSlice`, `opt.slicePanelPosition`, `opt.slicePanelWidth`, `opt.slicePanelHeightMax`, `opt.sliceGroupsFold`, `opt.sliceTheme`, `opt.sliceColors`, `opt.sliceTexts` and the `change-slice-panel` event. It is closed by default.
- **The menu has one more item**, which opens and closes the panel. It is the last one, below the item of the legend. Give `useMenuItemSlice: false` to remove it.
- `done` of the `change-slices` event is `false` while the user drags something in the panel. It is still always `true` for the functions of `getInst()`.
- When a listener of `change-slices` changes the slices again, that event is sent after all the listeners have received the current one, so every listener receives the changes in the order they were made. It used to be sent in the middle of the current one, and a later listener received the older list last. More than 100 events caused by one call throw an error; it used to be a stack overflow.
- The legend is at most 200 px wide, and the name of a model is kept in one line: a longer name ends with an ellipsis and is shown completely in its `title`. It used to wrap and to make the legend wider.
- The color picker of the legend shows all its controls in one dark panel. Its texts are in English and can be changed with `opt.sliceTexts`.
- A setting that is changed and then changed back while new models are loading no longer keeps the value in between.

Changes after 1.0.144:

- The number at each tick of the axes is now the original coordinate of that position. **Coordinates read from the axes of earlier versions are wrong**, in two ways. The step between labels was the range divided by the number of ticks instead of the number of intervals, so every label except the first was too small: with the default 11 ticks the last one was off by 9% of the range, with 2 ticks by 50%. In addition, when the extent of the models is not the same in the three directions, the labels of the shorter axes used the extent of that axis, although the frame is a cube with the length of the longest one, so their first label was wrong as well. Only the numbers change: the models, the frame, the ticks and the grid lines are drawn as before.
- The first and last ticks are exactly at the two ends of the frame, and a label is rounded from the coordinate of its tick: 0.15 with one decimal is `0.2`, where it could be `0.1` before. When all the models are one single point, the axes run from 0.5 below that point to 0.5 above it; every label used to show the same number.
- `point` of the `click-mesh` event is now in the original coordinates, the same as the labels of the axes and the positions of the slices. It used to be the position in the scene, between -0.5 and 0.5. **Remove any conversion made on your side.** The other fields are unchanged.
- What is given to the label of one model stays with that model when other models are added and when `resetView` is called: the text (`setMeshLabelText`), the visibility (`setMeshLabelVisible`), the color, the font size and the font family (`setMeshLabelTextColor`, `setMeshLabelTextFontSize`, `setMeshLabelTextFontFamily`). They used to return to the name of the model, to the visibility of the model and to the common style. They are removed together with the model. `setMeshVisible` still sets the visibility of the label as well, so the later of the two calls decides.
- The positions of the models no longer drift after models have been added, removed, hidden or shown, or after repeated calls of `resetView`: they are always computed from the coordinates in the file. This takes about 6 MB more memory per million triangles.
- `resetView` called before the first models are ready no longer damages the models; it takes effect when they are ready.
- `setMeshVisible` and `setMeshLabelVisible` ignore a value that is not a boolean, and print a warning when `opt.debug` is `true`. Such a value used to leave the model, its label and the legend in different states.
- When the reason of a failed load is not an `Error`, the message of the `error` event is the readable content of that reason, or `load mesh failed` when there is none. It used to be text such as `[object Object]` or `undefined`, and some reasons made the whole initialization fail. When `itemIndex` and `itemName` cannot be added to the reason, the event carries a new `Error` with the reason in `cause`.
- `addMesh` rejects for every failed load. It used to resolve when the reason was `undefined`, `null`, an empty string, `0` or `false`, although no model was added.
- The `prog` event is also emitted while the first models are loading. It used to be emitted only for models loaded after `init`.
- When a listener added with `getInst().on(...)` throws, the operation that emitted the event is finished first, and then the first error is thrown. It used to stop halfway: for example, a listener of `dispose` that throws left the canvas and the animation running.
- After the models are replaced, a color that was being picked in the legend is discarded. It could be applied to the new model at the same position.
- `opt.debug` can be changed at any time. The hints about the 3D scene used to follow its first value.
- `prog` of the `prog` event never exceeds 100. It used to when the server compresses the file, because `loaded` counts the bytes after decompression. `loaded` and `total` are reported unchanged.
- The scene keeps moving after an error in one frame; it used to stop for good. The same error in successive frames is printed once.

Changes after 1.0.143:

- Slices are available: `opt.slices`, `opt.sliceStyle`, six functions of the object returned by `getInst()`, the `change-slices` event and three more `warn` codes. A scene without slices is drawn as before.
- The component works on its own copy of `opt`. A key that throws when it is read is treated as not given; it used to make the initialization fail.
- The `index` of a `warn` event is the position of the model at the moment the event is emitted. The event is not emitted when the model has already been removed.

Changes after 1.0.142:

- Drawing is deferred: any number of `set*` calls made in the same synchronous code are drawn once, in the microtask that follows. Code that reads the canvas pixels right after changing a setting must call `getInst().render()` first; that call draws immediately.
- A new `warn` event is emitted with `{ code: 'context-lost' }` when the browser drops the WebGL context, and with `{ code: 'non-finite-vertex', index, count }` when triangles that contain non-finite coordinates are removed from a model. The scene is drawn again automatically after the context is restored.
- The geometry of a loaded model is indexed, identical vertices are merged, and it has no `normal` attribute: models are shaded with face normals. Code that reads `mesh.geometry.attributes.normal` must compute it (`geometry.computeVertexNormals()` on a copy).
- The normals stored in an STL file are ignored. Files whose normals are zero or reversed used to look dark or black and are now shaded correctly.
- Every `Piece` of a VTP file is shown; only the first one used to be.
- A VTP file whose connectivity refers to a point that does not exist now fails with `invalid vtp.connectivity: must be an index of a point`. Such an index used to be read as another point silently. The original value is checked, whatever the declared integer type is.
- Only the `Points` and `Polys` of a VTP file are read. Other sections, such as `FieldData`, `PointData` and `CellData`, are not parsed, so their contents can no longer make a file fail. Comments and character references inside numeric data are handled; the numbers after a comment used to be lost. Inline binary files with 64-bit values and a 32-bit header, which used to fail, can be read.
- A VTP file that declares more values than it can contain, or binary data whose length differs from the declared count, fails with `invalid vtp: must have as many values as declared`.
- An incomplete STL file, a file that is not an STL file, and an STL file without triangles now fail with `invalid stl: must be a complete binary or ASCII STL with triangles`; they used to be loaded as a partial or empty model. An ASCII facet that does not have exactly 3 vertices fails with `invalid stl.facet: must have 3 vertices`. Binary files whose header starts with `solid`, or that have extra bytes at the end, are read normally.
- Calling `init()` of the component again aborts the downloads in progress and disposes the previous scene before the new one is created. The previous scene used to stay in the page.
- An aborted or superseded `setMeshs` call no longer clears the scene, even when it is given an empty list.
- Each item is loaded on its own. When some of them fail, the others are shown, `init` is still emitted, and `error` is emitted once for each failed item with `itemIndex` and `itemName`. The `setMeshs` and `addMeshs` functions no longer reject in that case; `addMesh` still does. Mesh indices follow the order of the items that were loaded.
- `src/js/vtkPolyDataToBufferGeometry.mjs` and its five exports (`loadVtpAsPolyData`, `parseVtpArrayBuffer`, `buildTrianglePolyData`, `vtkCellArrayToIndices`, `vtkPolyDataToBufferGeometry`) are removed. Use `src/js/loadVtpAsGeometry.mjs` instead.

Changes after 1.0.141:

- Setting values that arrive after initialization (an `opt` update, or a `set*` function of the object returned by `getInst()`) are now validated with the same rules as the initial values. An invalid value, `null`, `undefined` or a removed key falls back to the default instead of being applied as is. For example, `axisXTickNum: null` used to remove every tick label and now restores the default 11.
- Non-finite numbers, strings such as `'0x10'` and values outside the range of a key are treated as not given (for example `width: Infinity` or a negative width). The accepted range of each key is listed in the `@vue-prop` notes of the component.
- `click-mesh` is emitted only when the primary button of the primary pointer is pressed and released on a mesh. Right clicks, middle clicks and multi-finger gestures no longer emit it.
- The `opacity` of an item must be between 0 and 1; other values are treated as 1.
- The 3D scene settings read when the component starts are taken only from the own properties of a plain object. If `opt` is an instance of a class, those settings take their default values at start.

## Documentation
To view documentation or get support, visit [docs](https://yuda-lyu.github.io/w-threejs-vue/module-WThreejsVue.html).
