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
- 不適用:地圖上的 3D 地形請用 w-maplibregl-vue
- 不適用:3D 統計圖表請用 w-echarts-vue

## API 一覽

<!-- wpt:api:start files=components/WThreejsVue.vue -->

| 名稱 | 參數 | 說明 |
| --- | --- | --- |
| WThreejsVue | [opt], [opt.width], [opt.height], [opt.items], [opt.backgroundColor], [opt.useAutoRotate], [opt.autoRotateDeg], [opt.useHelperAxes], [opt.helperAxesLengthRatio], [opt.useHelperGrid], [opt.helperGridLengthRatio], [opt.helperGridDensity], [opt.helperGridPositionRatioZ], [opt.useLightAmbient], [opt.lightAmbientColor], [opt.useLightPoint], [opt.lightPointPoss], [opt.lightPointColor], [opt.lightPointIntensity], [opt.lightPointDistance], [opt.lightPointDecay], [opt.useLightDirection], [opt.lightDirectionColor], [opt.lightDirectionIntensity], [opt.lightDirectionPos], [opt.useAxis], [opt.axisXTitle], [opt.axisXTitleColor], [opt.axisXTitleFontSize], [opt.axisXTitleFontFamily], [opt.axisXTitleDistance], [opt.axisXLineColor], [opt.axisXLineWidth], [opt.axisXTickLineColor], [opt.axisXTickLineWidth], [opt.axisXTickLineLength], [opt.axisXTickNum], [opt.axisXTickLabelDistance], [opt.axisXTickLabelDig], [opt.axisXTickLabelColor], [opt.axisXTickLabelFontSize], [opt.axisXTickLabelFontFamily], [opt.axisXGridLineColor], [opt.axisXGridLineWidth], [opt.axisYTitle], [opt.axisYTitleColor], [opt.axisYTitleFontSize], [opt.axisYTitleFontFamily], [opt.axisYTitleDistance], [opt.axisYLineColor], [opt.axisYLineWidth], [opt.axisYTickLineColor], [opt.axisYTickLineWidth], [opt.axisYTickLineLength], [opt.axisYTickNum], [opt.axisYTickLabelDistance], [opt.axisYTickLabelDig], [opt.axisYTickLabelColor], [opt.axisYTickLabelFontSize], [opt.axisYTickLabelFontFamily], [opt.axisYGridLineColor], [opt.axisYGridLineWidth], [opt.axisZTitle], [opt.axisZTitleColor], [opt.axisZTitleFontSize], [opt.axisZTitleFontFamily], [opt.axisZTitleDistance], [opt.axisZLineColor], [opt.axisZLineWidth], [opt.axisZTickLineColor], [opt.axisZTickLineWidth], [opt.axisZTickLineLength], [opt.axisZTickNum], [opt.axisZTickLabelDistance], [opt.axisZTickLabelDig], [opt.axisZTickLabelColor], [opt.axisZTickLabelFontSize], [opt.axisZTickLabelFontFamily], [opt.axisZGridLineColor], [opt.axisZGridLineWidth], [opt.cameraType], [opt.cameraFov], [opt.cameraNear], [opt.cameraFar], [opt.cameraOrthographicRatio], [opt.cameraAzimuthAngle], [opt.cameraPolarAngle], [opt.cameraPos], [opt.labelTextColor], [opt.labelTextFontFamily], [opt.labelTextFontSize], [opt.menuYShift], [opt.useSetting], [opt.menuSettingIcon], [opt.menuSettingTooltip], [opt.useMenuItemHelperAxes], [opt.menuHelperAxesIcon], [opt.menuHelperAxesTooltip], [opt.useMenuItemHelperGrid], [opt.menuHelperGridIcon], [opt.menuHelperGridTooltip], [opt.useMenuItemPerspective], [opt.menuPerspectiveIcon], [opt.menuPerspectiveTooltip], [opt.useMenuItemAxis], [opt.menuAxisIcon], [opt.menuAxisTooltip], [opt.useMenuItemAutoRotate], [opt.menuAutoRotateIcon], [opt.menuAutoRotateTooltip], [opt.useMenuItemViewXY], [opt.menuViewXYIcon], [opt.menuViewXYTooltip], [opt.useMenuItemViewXZ], [opt.menuViewXZIcon], [opt.menuViewXZTooltip], [opt.useMenuItemViewYZ], [opt.menuViewYZIcon], [opt.menuViewYZTooltip], [opt.useLegend], [opt.useMenuItemLegend], [opt.menuLegendIcon], [opt.menuLegendTooltip], [opt.legendBackgroundColor], [opt.legendHeight], [opt.legendHeightMax] | 事件:error、warn |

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

## Breaking changes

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
