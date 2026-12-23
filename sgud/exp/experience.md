# 累積經驗

本檔為執行工作時特有之累積經驗,留給後續之嘗試、執行與判斷,由agent自行編列、擴充與維護.過長時抽出舊者為`experience_<年月日>.md`,並於本檔註明何時抽出.

## 2026-11-09 three 0.185.1→0.187.0、@kitware/vtk.js 36.5.2→38.0.4 遷移要點

- 本套件用到之 three 面向很窄:`WebGLRenderer`(只 `setSize`、`dispose`、`forceContextLoss`)、`Timer`、基本光源/輔助軸/網格/線、`MeshLambertMaterial`、`STLLoader`、`CSS2DRenderer`;無陰影、無 render target、無 texture、不設 pixelRatio.遷移指南所列移除項(`TextureSource` 改名、PCFSoftShadowMap、render target viewport、pixelRatio 僅於 viewport/scissor 套用)皆不觸及,升版後程式碼 0 改動.
- 「renderer `dispose()` 改 async」屬 WebGPU 之 `Renderer`;`WebGLRenderer.dispose` 在 0.187.0 仍同步.調研文字若寫「renderer dispose 改 async」,先讀 `node_modules/three/src/renderers/WebGLRenderer.js` 與 `renderers/common/Renderer.js` 辨別是哪個 renderer,不要據以改 await.
- vtk.js 只用 `XMLPolyDataReader` 與 `TriangleFilter` 兩個深層路徑(`@kitware/vtk.js/IO/XML/XMLPolyDataReader.js`、`.../Filters/General/TriangleFilter.js`),38.0.4 路徑與行為不變(ASCII 與 binary VTP 解析、四邊形三角化皆與舊版一致).38 新增依賴 `@webgpu/types`、`fflate` 升 0.7.5、`wslink` 範圍放寬,不影響本套件.
- `npm i three@… @kitware/vtk.js@…` 會把 `package.json` 補上結尾換行(原檔無)並把鎖檔根 `version` 同步為 `package.json` 之版號;換行已還原,版號未被修改.
- 升版驗證之可行作法:升版前先用舊安裝編 UMD 至 `./tmp/`(`rollupFiles` 同 `toolg/gDistRollupComps.mjs` 選項、`fdTar` 改暫存夾),headless Chromium 以 SwiftShader(`--use-angle=swiftshader --use-gl=angle --enable-unsafe-swiftshader --ignore-gpu-blocklist`;2026-12-13 起截圖工具改用 `launchBrowser` 預設旗標,輸出相同,見該日條目)載入 `test-html/ex-*.html`(以 `page.route` 把 CDN 之 vue/lodash/wsemi/w-jsonview-tree 換成 `node_modules` 本機檔、STL 換成已下載之副本),軟體 WebGL 輸出為決定性(連拍兩輪 52 張逐像素相同),故升版前後可直接逐像素比對.minify 後 bundle 以 `"185"`/`"187"` 字串可確認 three 版本(`REVISION`).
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

## 2026-12-22 設定表與更新時檢測(th1126)要點

- 缺陷成因是「規則寫兩份、其中一份空的」:初始化段逐鍵有檢測,`set*` 直接賦值;`set*` 之單元測試須對每鍵同時比「初始化(壞值)=更新(壞值)=預設」,只測初始化之舊測試全綠而看不到.
- 在 Node 內跑真 `plot3d`:`test/tools/plot3dHarness.mjs` 以 `module.registerHooks` 只把 `plot3d.mjs?harness` 所匯入之 `three`(`WebGLRenderer`、`Timer`)、`CSS2DRenderer`、`camera-controls` 換成替身,其餘場景與拾取皆真程式;傳入他處副本之網址即可做改前改後對拍(改前取值:副本 `plot3d.mjs` 於 `return ev` 前插入讀內部變數之一行).`plot3d` 建立時即呼叫一次 `animate`,自動旋轉之案須比單幀方位角差.
- 本地匯出覆蓋 `export * from 'three'` 之同名項時 eslint `import/export` 報錯,屬規格允許,以行註關閉.
- 真瀏覽器觀察未公開之相機:掛 `uniformMatrix4fv` 取投影矩陣;本元件 `setViewOffset` 上移視區,故垂直視角 = `2·atan((1-m[9])/m[5])`,直接用 `1/m[5]` 會得 32.55 度而非 35.
- 合成多指以 CDP `Input.dispatchTouchEvent`(不需 `hasTouch`);否定斷言(不發事件)以其後一次左鍵點擊作哨兵,避免固定等待.
- `wsemi` 之 `isearr` 把 `['']`、`[null]`、`[[]]` 視為空陣列,座標鍵之此類值取預設.
- 值比對勿用 `JSON.stringify`:它把 `-0` 印成 `0`,「-0 正規化為 0」之變異因此存活;改 `util.isDeepStrictEqual`,並在允許負數之鍵補 `-1`、`'-0'` 案.

## 2026-12-13 視覺比對工具與 e2e 穩定判定改用 `w-package-tools-e2e` 共用函數(1.0.85)要點

- **改前先查共用函數,自寫者多為重複**(承 2026-12-12 之回饋):自寫之逐像素比對、CDN 路由、三連拍雜湊穩定判定,共用套件皆已有;改用後 `test/` 不再匯入未宣告之 `pngjs`(R09).
- `compareImageDirs` 之落差與補法:①**不存在之資料夾視為空**(兩邊皆空即「0 差異」之假綠)→ 工具自行先檢查資料夾存在;②尺寸不同(`sizeMismatch`)時不回兩邊寬高 → 讀 PNG 標頭 IHDR 之位元組 16–23 補;③並排圖以**來源檔名**寫入指定夾(不加前綴),且只對「RGBA 不相同且尺寸相同」者寫 → 先寫入暫存夾再改名為 `sbs-<檔名>`,全同者不產(右欄必為均勻灰,無資訊);④不寫 `summary.json` → 由回傳欄位(`rgbaDiff`、`rgbaDiffBox`、`maxChannelDelta`、`onlyInA`、`onlyInB`)衍生,`maxChannelDelta` 含 alpha(只改 alpha 之案實測 55,與改前一致).
- **舊第 5 參數(全同者仍產並排圖)已移除**:全庫無工具讀取其輸出,只有歷史報告曾附全同者之並排圖作證據;代表性畫面直接取 `<dirA>/<檔名>`.
- `captureStable` 之預設不適合直接套用:預設 `initialWaitMs: 1500`、`fullPage: true`、`maxRetries: 8`;截圖工具與 e2e 煙霧測試皆改給 `initialWaitMs: 0`(沿用各自既有之等待)、`fullPage: false`、`strict: true`、`maxRetries: 30`;它另會把滑鼠移到 (0,0)、等樣式表與字型.**單次只保證相鄰兩張位元組相同**,為不弱於改前之「連續三張雜湊相同」,工具端取連續兩次 `captureStable` 之結果須逐位元相同(至少 4 張相同).
- **`launchBrowser` 預設旗標(含 `--disable-gpu`)即可得軟體 WebGL**:新版截圖工具不加 SwiftShader 旗標,與加旗標之舊版輸出 53 張逐像素相同(2026-12-13).`e2e-render-smoke` 維持原有之 SwiftShader 旗標不動.
- `createCdnLocal` 離線用法:清單 `manifest = { schema: 1, files: { <url>: { sha256, size, type } } }`、`sources`(url→本機檔)、`stubs`(清單外但要回空內容者:CSS 與字型、polyfill)、`offline: true`、`loopbackPorts: [本機伺服器埠]`;`await cdn.ensure()` 後 `cdn.routeBrowser(browser, { failOnClose: false })`,結束時以 `cdn.getViolations()` 統一判定(違規為累計值,與改前之陣列同義).掃頁面取網址之正則須允許括號(STL 檔名含括號,如 `3d_xxx(1).stl`),否則清單少一筆即變違規.**改前之截圖工具遇違規只記錄、結束碼仍為 0;現改為結束碼 1**(不弱於改前).清單外請求之負對照:測試頁加入未列網址之腳本、樣式、`fetch` 與其他埠之本機圖,新舊工具皆記錄同樣 4 筆違規(以 `--rounds 1` 測;多輪時 `_meta.json` 之 `violations` 為累計值,第 2 輪起含前輪,新舊同).**網址清單由代表頁 HTML 靜態掃描而得**:改前以實際請求之網址比對,執行期才注入或寫法特殊(如 `&amp;`)之網址,改前可被 `includes` 命中而放行,現不在清單內即成違規(結束碼 1,失敗為顯式而非靜默放行);代表頁新增此類寫法時須擴充掃描正則或 `cdnFile`.
- **不匯入 `pngjs` 讀像素之作法**:於頁內以 `createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })` 加 `OffscreenCanvas.getImageData` 解碼;與 `pngjs` 對 53 張實際截圖之 4 組顏色計數與相鄰兩張之差異數逐值相同(40 對差異 >0).取像素之 `page.evaluate` 傳入 base64.
- **比對工具改版之驗證法**(R08 之改動範圍表):舊版以 `git show HEAD:<路徑>` 或改前副本存於 `./tmp/`;同輸入(同版兩輪,另以一輪為基準衍生:少一檔、多一檔〔兩個方向〕、改一像素、尺寸少 1 欄、只改 alpha、5×5 區塊、多變異並存、關並排圖、舊第 5 參數)各跑新舊版,逐鍵比對 `summary.json`、逐位元比對並排圖、比對標準輸出;**先確認各案非空洞**(各案之 `summary.json` 確有 `onlyA`/`onlyB`/`sizeDiff`/`bbox`).2026-12-13 結果:17 案 `summary.json` 逐位元相同,並排圖逐位元相同;差異只有:全同者之並排圖(預期移除)、錯誤情形之訊息文字(兩版皆結束碼 1).
- 以測試檔副本植入變異驗證煙霧測試時,副本內 `dirRoot` 須改為 `path.resolve('.')`(副本不在 `test/` 下);`_tmp` 夾隨副本所在處建立並由 `after` 刪除.
- **外部審查(2026-12-13,審查副本 + 唯讀工具)之處理**:8 項發現中,①②④視為「改前同況或文件不精確」(改前 `settle` 未穩定亦只記 `settled:false`、`violations` 亦為累計陣列),僅補文件;③⑥為已知限制,寫入 R08;⑤`_sbs_stage` 於比對中途拋錯時殘留(以含損毀 PNG 之輸入重現,修前殘留、修後清除)→ 改 `try/finally`;①之 WebGL 空白假綠風險 → 加 WebGL 探針(停用 3D API 之副本驗得報錯、不截圖);⑥Windows 檔名僅大小寫不同(新版較改前弱,以 `foo.png` 對 `FOO.png` 實測:改前 `onlyA`/`onlyB` 各一,新版 `nCompared=1`、`nB` 多算)→ 工具加前置檢查報錯;⑦位元組穩定判定之偶發風險 → 煙霧測試單檔連跑 5 次加全套 3 次共 8 次,0 偶發.**外審指出之「驗證不足」類別宜自行補驗**:兩邊皆空夾、輸入為檔案、副檔名大寫、兩邊同一夾、輸出夾殘留等邊界輸入,補驗後只有大小寫案新舊不同.**審查副本須自行 `git init`**(opencode 之專案根邊界),證據檔須先去除本機絕對路徑.
- 逐頁等待之時間:新版截圖兩輪約 4 分鐘(改前約 4.2 分鐘),`npm test` 全套約 37 秒(改前記 1m43s,差異主要來自 `initialWaitMs: 0`,未逐項歸因).
