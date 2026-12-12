# 累積經驗

本檔為執行工作時特有之累積經驗,留給後續之嘗試、執行與判斷,由agent自行編列、擴充與維護.過長時抽出舊者為`experience_<年月日>.md`,並於本檔註明何時抽出.

## 2026-11-09 three 0.185.1→0.187.0、@kitware/vtk.js 36.5.2→38.0.4 遷移要點

- 本套件用到之 three 面向很窄:`WebGLRenderer`(只 `setSize`、`dispose`、`forceContextLoss`)、`Timer`、基本光源/輔助軸/網格/線、`MeshLambertMaterial`、`STLLoader`、`CSS2DRenderer`;無陰影、無 render target、無 texture、不設 pixelRatio.遷移指南所列移除項(`TextureSource` 改名、PCFSoftShadowMap、render target viewport、pixelRatio 僅於 viewport/scissor 套用)皆不觸及,升版後程式碼 0 改動.
- 「renderer `dispose()` 改 async」屬 WebGPU 之 `Renderer`;`WebGLRenderer.dispose` 在 0.187.0 仍同步.調研文字若寫「renderer dispose 改 async」,先讀 `node_modules/three/src/renderers/WebGLRenderer.js` 與 `renderers/common/Renderer.js` 辨別是哪個 renderer,不要據以改 await.
- vtk.js 只用 `XMLPolyDataReader` 與 `TriangleFilter` 兩個深層路徑(`@kitware/vtk.js/IO/XML/XMLPolyDataReader.js`、`.../Filters/General/TriangleFilter.js`),38.0.4 路徑與行為不變(ASCII 與 binary VTP 解析、四邊形三角化皆與舊版一致).38 新增依賴 `@webgpu/types`、`fflate` 升 0.7.5、`wslink` 範圍放寬,不影響本套件.
- `npm i three@… @kitware/vtk.js@…` 會把 `package.json` 補上結尾換行(原檔無)並把鎖檔根 `version` 同步為 `package.json` 之版號;換行已還原,版號未被修改.
- 升版驗證之可行作法:升版前先用舊安裝編 UMD 至 `./tmp/`(`rollupFiles` 同 `toolg/gDistRollupComps.mjs` 選項、`fdTar` 改暫存夾),headless Chromium 以 SwiftShader(`--use-angle=swiftshader --use-gl=angle --enable-unsafe-swiftshader --ignore-gpu-blocklist`)載入 `test-html/ex-*.html`(以 `page.route` 把 CDN 之 vue/lodash/wsemi/w-jsonview-tree 換成 `node_modules` 本機檔、STL 換成已下載之副本),軟體 WebGL 輸出為決定性(連拍兩輪 52 張逐像素相同),故升版前後可直接逐像素比對.minify 後 bundle 以 `"185"`/`"187"` 字串可確認 three 版本(`REVISION`).
- three 之 `FileLoader`(STLLoader 用)回報進度時使用瀏覽器全域 `ProgressEvent`,Node 無此全域;在 Node 內單元測試 `addStl` 須補墊片,否則為未捕捉之 `ReferenceError`,mocha 以逾時呈現(非明確失敗).
- `WebGLRenderer` 之方法(`dispose`、`forceContextLoss`、`setSize`、`render`)於建構時掛為實例屬性,`WebGLRenderer.prototype.dispose` 為 `undefined`;無 WebGL 之 Node 環境無法實例化,須於真瀏覽器驗證.
- 元件銷毀不向父層發 `dispose` 事件(`beforeDestroy` 先置 `disposed=true` 使處理器早退),e2e 以 DOM 狀態(畫布移除、舊 context `isContextLost()`)為同步點.
- 驗證測試是否抓得到問題:移除 `forceContextLoss` 之變異使 e2e 銷毀案轉紅,是檢查「context 已釋放」斷言有效之最小變異.
- `npm test` 含 e2e 時(約 40–60 秒)用 `quiet-run --lock` 執行,同套件依序;e2e 以 `launchBrowser`(`w-package-tools-e2e`)起 Chromium,版本不在本機時會先下載.

## 2026-12-12 @kitware/vtk.js 38.1.1→38.2.2 修訂版升級要點

- 結論:本套件之 vtk.js 面向(`XMLPolyDataReader`、`TriangleFilter` 兩入口之相對 import 閉包共 43 檔)於 38.1.1 與 38.2.2 兩發布包逐位元組相同;兩包差異僅 11 檔(`HalfFloat`、`ImageMarchingCubes` 各含 `.d.ts`,另 `PLYWriter`、`MTLReader`、`OBJWriter`、`OrientationMarkerWidget`、`OpenGL/Texture`、`WebGPU/Texture`、`package.json`)與 `.map`,皆不在閉包內.升版後以 `src/` 0 改動重編之 UMD 與升版前逐位元組相同.
- **範例頁不含 VTP**:`test-html/ex-*.html` 全為 STL,只截範例頁**測不到 vtk.js**,逐像素 0 差異不能單獨當作 vtk.js 無影響之證據.須另備:①合成 VTP 頁(ASCII、base64、appended 未壓縮、appended zlib 四種編碼,產生器 `test/tools/vtpGen.mjs`;含四邊形、五邊形與三角帶);②Node 端 `test/tools/vtpGeomHash.mjs` 以 `parseVtpArrayBuffer`、`buildTrianglePolyData`、`vtkPolyDataToBufferGeometry` 解析並取幾何雜湊,升版前後比對;③以 `vtkClosureDiff.mjs` 比兩發布包之 import 閉包(升版有無影響之主證據).
- vtk.js 之 `XMLReader`(appended 編碼分支)用全域 `Node`,只有瀏覽器有;在 Node 內解析須補 `globalThis.Node = { ELEMENT_NODE: 1 }`(只放探測腳本,不入 `src/`).
- **視覺比對不要用真滑鼠拖曳**:`camera-controls` 有阻尼,真拖曳之結果不決定性(同版兩輪即差 292 像素,最大差值 51);改以公開方法 `getInst().setCameraViewAngle(…)` 設視角,連拍兩輪 53 張逐像素相同.
- vtk.js `TriangleFilter` 只處理 polys,strips、lines、verts 被丟棄且頂點不共用(合成網格含三角帶時,輸出三角形少了帶之 4 個,723 對 727).此為既有行為,與版本無關,見 state〈已知缺口〉.
- 取發布包比對用 `npm pack @kitware/vtk.js@<版> --pack-destination <暫存夾>`;npm 設定若有 `min-release-age`(冷卻期),剛發布未滿期之版本會裝不到,升版目標須已過冷卻期.
- npm 12 安裝時有 3 個依賴之安裝腳本被擋(`@parcel/watcher`、`core-js`、`yorkie`;離開碼仍為 0,只有 `npm warn install-scripts`);本輪未重裝它們(版本不變),未動 `allowScripts`.
- 升版前後之截圖、雜湊與閉包比對之指令見規則帳本 R08;工具已入 `test/tools/`(不帶 `.test.` 中綴,`mocha "test/*.test.mjs"` 不會收進),下次不必重寫.
