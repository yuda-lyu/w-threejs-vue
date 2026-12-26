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

## 2026-12-25 標註疊放、顏色檢測、合併重繪(th1542)要點

- `CSS2DRenderer` 每次繪製都依深度重寫各標註之 `z-index`(可達模型數),外層元素之 `z-index` 不論給多大都不保險;於圖台加 `isolation: isolate` 使標註自成堆疊層即可,不必動選單.
- 顏色字串若交給 wsemi `color` 解析,無法解析時會拋錯而使整個初始化失敗;只看「是不是非空字串」之檢測擋不住,故設定表另設 `color` 種類.
- 合併重繪後,測試不可再以「呼叫 `set*` 後立即讀渲染次數」斷言:先等一個微任務;要驗「呼叫當下未畫」與「微任務後恰一次」兩件.假渲染器計次時一併記錄當下之場景狀態(模型是否已正規化、設定值),次數相同而內容過早者才看得出來.
- `forceContextLoss()` 會觸發 `webglcontextlost`,銷毀時須先移除監聽再釋放,否則銷毀後仍發 `warn`.復原之事件由 three 之監聽先處理(先掛先執行),本套件之監聽只需提出重繪.
- 批次更新若把下載之 `await` 包在內,下載期間整個畫面停住(旋轉視角不重繪);批次只可包同步段落.
- 真 Vue 實例之元件測試:以 `test/tools/compHarness.mjs` 掛載 `.vue`(只換掉渲染器與子元件),可驗 watcher、去抖、銷毀之次序;只測方法函數者看不到這類缺陷.
- 整機滿載時 e2e 之前置(編 UMD)可超過 180 秒而逾時,且 mocha 因留下之伺服器與瀏覽器而不結束;在副本上放寬前置時限並加 `--exit` 重跑,不改正式檔之斷言.
- 取樣式斷言(「33 個取樣點之最上層皆為選單或圖例」)須確認取樣點含改前會出錯之位置:改前標註只蓋住圖例,選單欄本來就在上層;[畫-1] 首三版之取樣點全落在選單欄,移除修正後仍通過,而更早之「改前轉紅」其實是取樣點不足.定案為選單、圖例分區計數、各自足量,以多個長名稱之模型使圖例恆與標註重疊,並先判違規再判足量.判定變異是否轉紅時須看失敗訊息,不只看紅綠.

## 2026-12-26 載入改寫(th1542)要點

- three `FileLoader` 對同一網址之並行請求只發一個下載,兩檔同網址時中止其一會連另一個一起斷;要能逐檔中止就不可用它.STL 改自寫下載後只用 `STLLoader.parse`,錯誤訊息與 `response` 照原樣保留.
- vtk.js 讀 VTP 之陷阱:見 `byte_order`、`compressor` 屬性即套用檢查,純文字檔亦因此被拒;多個 Piece 要逐一 `getOutputData(i)`;索引超出時不報錯而取到 `undefined`(成為 `NaN` 或頂點 0);缺元素時丟出程式內部之 `TypeError`.檢查都要在交給它之前做.
- 剔除非有限座標時,第一個壞三角形之前者須補抄到新索引;首版漏抄而測試資料之壞三角形恰在最前,全綠.此類「遇到才開始複製」之寫法,測試要有「好在前、壞在後」與「交錯」兩種次序.
- 頂點合併之雜湊:座標多為整齊之數,單精度位元之低位常全為 0,直接取低位當桶號會大量碰撞;先以高位元混入再取.`-0` 之位元為 `0x80000000`,要先換成 0.
- 科學記號快速換算只在有效數字不超過 2^53 且指數在 10^±22 內才與 `Number()` 逐位相同,超出者交 `Number()`;以固定種子之 20 萬個亂數與邊界值比對.
- 逐檔成敗後,模型索引與 `items` 索引不再相同:錯誤帶原 `items` 索引,`warn` 帶現行模型索引,名稱取自該檔本身而不以索引回查.
- 初始化完成前沒有實例可掛監聽,當時發出之事件沒有人收到;改為暫存至 `init` 之後補發.暫存與即發共用同一出口,次序才不會顛倒.
- 中止之判準要同時驗三件:連線真的斷(伺服端看到關閉)、不發 `error` 不 reject、外部 `signal` 上之監聽已移除;只驗畫面看不出殘留.
- 動態 `import()` 不必自行保留 Promise:成功者由模組系統(與 webpack 之區塊表)保留,重複匯入不重新下載;自行保留反而把失敗也留住,一次網路中斷即使其後之載入恆失敗.測試以 `registerHooks` 之 `resolve` 令指定之匯入拋錯 n 次即可重現,且要用另一份(網址帶不同查詢字串之)模組,否則載入程式早已匯入過.
- 「中止了下載」之斷言,於呼叫當下直接查交給 `fetch` 之 `signal.aborted`,不等 Promise 或伺服端之關閉:後者於沒有中止時只會逾時,失敗訊息看不出原因.測試內之等候函數一律有時限,否則條件不成立時 mocha 之案已逾時而輪詢仍在,行程不結束.
- 驗「空模型不計入範圍」時,正常模型不可以原點為中心:空模型若計入,是原點上之一點,對包住原點之模型沒有影響而測不出;測試改用遠離原點之模型.
- 解析純文字數值時,註解可緊接在最後一個數值之後(`0.5<!--x-->`),個數仍相符而值為 `NaN`;故標籤清單須保留註解項,使「文字後不是結尾標籤」者改交 vtk.js.註解內可含 `>` 與 `->`,只有 `-->` 才是結尾.機械變異指出這幾處原本沒有測試.
- 真 Vue 實例之元件測試,每建立一個實例約需 1 秒(`waitFun` 每秒查一次圖台元素),每次改 `opt` 約 0.3 秒(去抖);逐鍵各建一個實例之案會使整檔達 50 秒,機械變異之存活者每個即耗 50 秒.新案盡量於同一實例上連續驗多項,變異須分塊並估時.
- 「於初始化途中失敗」可用 `vm.$watch('ev', …)` 重現:它在圖台已建立、尚未發 `init` 之間執行,於其中使建立標註拋錯,即走到與「載入前失敗」不同之另一條路徑.
- 以替身觸發事件之測試(例 `XMLHttpRequest`),等待結果處一律加短時限:少呼叫一次中止或少接一個事件時,原寫法會一直等到測試逾時,失敗訊息看不出原因.
- 機械變異補案後之重跑,每塊首輪一結束就接著做,不集中到最後:集中者一旦時限不足,全部補案都沒有「能使該變異轉紅」之證據;而且重跑會找出補案寫錯者(2026-12-26 重跑 33 個,有 3 個仍存活,都是處置欄所列之案其實分辨不出該變異).

## 2026-12-26 載入檔之檢查、單一圖台、單一座標軸(th1542c)要點

- vtk.js 之 VTP 讀取器先把數值存入檔內宣告之型別才交出,事後再查索引已來不及:8 位元之 128 成為 -128,2 的 32 次方成為 0,皆可能落在有效範圍.原值檢查只能在存入之前做,故改為自行讀取 `Points` 與 `Polys`,vtk.js 只留解壓與三角化.
- 讀取器會解析整份文件之每個區段,用不到之區段內容不合時仍使整檔失敗或耗費時間.不把檔案整份交給它,比逐一去除區段可靠:去除會改變附加資料之位移,而各段之起訖又以全部元素之位移劃分,未使用者亦不可略過.
- vtk.js 之 zlib 解壓:解得少於宣告者留 0 而不報錯,多於者拋 `RangeError`.於末端附加一個已知內容之區塊,解得後查它是否在預期位置,兩種不符皆可得固定訊息.
- 宣告個數不可直接用來配置記憶體:以內容所能容納之個數為限(純文字每個數值至少 2 個位元組,deflate 壓縮倍率至多 1032),再與宣告比對.
- 二進位 STL 以檔長判定而不看檔頭:許多軟體輸出之二進位檔以 `solid` 開頭.純文字檔第 81 至 84 位元組換算為面數必超出檔長,故同一判準可分兩者;檔尾另附資料者照宣告面數讀取.
- 以樣式或逐段掃描解析外部檔案時,損毀之檔可使一個標籤或一行之文字長達整檔,重複掃描者耗時隨長度之平方增加,而正常檔與「有拋固定訊息」之斷言皆綠.以隨機改動位元組並記錄單檔最久耗時找出兩處;改為先切詞再配對、每行之結果快取後為線性,並各加一案以長度限定耗時.
- 為少見之情形先掃一遍全文(例:有無 `&`),快速路徑即慢約一成;改為讀到非數值時才回頭查,正常檔不受影響.
- 本機之 `process.cpuUsage` 與 `threadCpuUsage` 以 15.6 毫秒為一格,單次數毫秒之解析量不出來:每次量測重複執行至總長逾 100 毫秒再除以次數,改前與改後交錯執行,取中位數或最小值.
- 中止之檢查放在載入函數之末端時,呼叫端 `await` 其結果之間仍有數個微任務,其間中止者仍會被採用.檢查須與更動場景在同一段同步程式內(`endLoad`);測試以「模型產生後越過 n 個微任務才中止,n 由 0 遞增」涵蓋,並斷言兩種時機皆有發生.
- 同一資源有多個重建之處時,逐處補「先釋放」必有遺漏(改前 `refreshAxisCore`、`resetView`、`setMeshs` 皆有,加入模型所走之 `fitMeshs` 沒有,連加 5 次模型後線數為 6 倍);改為唯一出口,並以「每種操作連做 5 次後之內容,與一次載入相同模型者相同」驗.
- 「任一時刻只有一個圖台」須在每次建立之當下計數(攔截假渲染器清單之 `push` 取最大值),只看最後剩幾個者看不出中途曾有兩個.
- 再次初始化時,前一次之建立可能尚未返回而無實例可釋放:以 `creating` 串接,等其返回並釋放後才建立.發出 `loading` 之當下使用端即可再次初始化或銷毀元件,故等到後須再查一次是否已被取代.
- 機械變異以「檔、行、列」對應前次清單,跑完之前不可改 `src/`;新碼先於副本內完成並測試,變異跑完才搬回,兩者可同時進行.該工具只接受 git 工作樹之根:副本自行 `git init`(不提交)並以改前副本為基準,即可在副本內預估與執行新碼之變異,不必等工作樹空出;該副本沒有任何提交,重跑時同樣要給改前副本,否則離開碼 1.
- 變異之抽樣清單先以不執行之方式列出,逐項推想哪些看不住而先補案,省去一輪重跑.懷疑為等價者不以讀碼定論:把變異後之整個模組與原模組對同一批檔案(對照集與其隨機改動位元組者)各讀一次而逐一比對,並附一個非等價之變異證明比對有分辨力.
- 驗「某鍵之數種寫法應視為相同」時,須於同一次變更內另改一個鍵,並斷言該鍵已生效:設定更新先逐鍵比對新舊值,只換寫法者在該處即被略過,其後之函數根本沒執行,案雖綠而所要驗之比較從未走到(補案後重跑變異仍存活才發現).
- 計數「殘留計時器」之工具會把 Node 內建 `fetch` 首次連線時自建之計時器(499 毫秒)一併計入:整檔執行時前面之案已連過線而看不見,該案單獨執行或排第一時必紅.以建立當下之呼叫堆疊(`node:internal/deps/`)排除之;新案除整檔執行外,須以 `--grep` 單獨執行一次.
