# 規則帳本

本檔為套件設計與開發階段之規則帳本(藍圖),為要求程式碼須長成什麼樣,或由規格產出之測試(項目/說明/流程)有哪些,包含軸、單一擁有者、已知限制、破壞性變更紀錄,以及對應是哪些測試檔案或指令等,由agent自行編列、擴充與維護.當前已做到哪些記於`sgud/state/state.md`.過長時依類型拆為`rulebook_<類型>.md`,本檔只留索引.

## 索引

| 規則 | 主題 | 測試 |
|---|---|---|
| R01 | three、@kitware/vtk.js 宣告與已安裝版本一致,且不低於本輪目標 | `test/unit-three-vtk-api.test.mjs` R01 |
| R02 | 程式碼不使用已移除或遷移指南要求處理之 API | 同檔 R02 |
| R03 | 本套件呼叫之 three／camera-controls 生命週期 API 仍存在 | 同檔 R03 |
| R04 | 場景元件之建立與釋放(光源、輔助軸、網格、線、群組、場景) | 同檔 R04 |
| R05 | STL 載入(`addStl`、`parseStl`) | 同檔 R05、`test/unit-stl-load.test.mjs`、`test/unit-mesh-input.test.mjs` |
| R06 | VTP 載入時 vtk.js 只用於多邊形之三角化 | 同檔 R06、`test/unit-vtp-load.test.mjs`、`test/unit-worker-build.test.mjs`([R06]) |
| R07 | 真瀏覽器渲染煙霧:起頁、畫布尺寸、色彩、互動、銷毀釋放 WebGL、再掛載 | `test/e2e-render-smoke.test.mjs` |
| R08 | 升版視覺回歸程序(並排比對,不新增標準圖) | 程序(見該條) |
| R09 | 測試與工具不直接匯入未宣告之相依 | 盤點指令(見該條) |
| R10 | 設定鍵只在設定表定義一次;初始化與更新共用同一套檢測;點選只收主要按鍵與主要指標 | `test/unit-plot3d-opts.test.mjs`、`test/unit-plot3d-runtime.test.mjs`、`test/unit-component-opts.test.mjs`、`test/unit-mesh-input.test.mjs`、`test/e2e-render-smoke.test.mjs`(設定更新與點選) |
| R11 | 選單與圖例:永遠在標註之上;使用者手動切換之顯示與否,只由該鍵本身之變更覆寫;圖例各列以模型之識別為鍵 | `test/unit-component-opts.test.mjs`([態-1]、[R11])、`test/e2e-render-smoke.test.mjs`([畫-1]) |
| R12 | 重繪出口:內部只提出要求,於微任務合併畫一次;對外之 `render()` 立即畫;未正規化與已銷毀者不畫;WebGL 內容復原後重畫;監聽者拋錯時先做完再拋出 | `test/unit-plot3d-runtime.test.mjs`(重繪)、`test/unit-plot3d-listener.test.mjs`、`test/unit-component-opts.test.mjs`([繪-1]、[繪-3]、[敗-4]、[敗-5])、`test/e2e-render-smoke.test.mjs`([繪-2]、[繪-4]、[敗-4]) |
| R13 | 載入:解析與檢查、頂點合併、面法線上色、空模型、逐檔成敗、中止、單一圖台、提示之補發、進度、由原始頂點正規化 | `test/unit-vtp-load.test.mjs`、`test/unit-stl-load.test.mjs`、`test/unit-weld.test.mjs`、`test/unit-mesh-input.test.mjs`、`test/unit-plot3d-runtime.test.mjs`(載入、首次正規化之前)、`test/unit-plot3d-original.test.mjs`、`test/unit-component-opts.test.mjs`(載入) |
| R14 | 剖面之元素與套用:正規化只在 `normSlices.mjs`;未給者保留未定;`opt.slices` 為整份替換指令,內容相同者不動作 | `test/unit-slice-opts.test.mjs`、`test/unit-slice-runtime.test.mjs`(清單與事件、元件) |
| R15 | 剖面之計算與繪製:切割與歸組只用 w-gis;切面座標、容許值、上下層、共面、切除、重疊處不加深 | `test/unit-slice-mesh.test.mjs`、`test/unit-slice-runtime.test.mjs`(切除、點選、上下層與外觀)、`test/e2e-slice.test.mjs` |
| R16 | 剖面之更新時機與釋放:只標記待更新,繪製前一次算完;只重算平面有變之片;模型清單改變之各入口 | `test/unit-slice-runtime.test.mjs`(各入口、重算範圍)、`test/e2e-slice.test.mjs`([態-8]、[敗-4]) |
| R17 | 顯示給人看之座標一律為原始座標,且由同一反算(`toOriginal`)得出 | `test/unit-plot3d-axis.test.mjs`、`test/unit-slice-runtime.test.mjs`(標註)、`test/e2e-render-smoke.test.mjs`(設定更新) |
| R18 | 各模型之個別設定跟著模型保存;顯隱旗標於寫入時判定,恆為布林值 | `test/unit-plot3d-runtime.test.mjs`(各模型之個別設定)、`test/e2e-render-smoke.test.mjs`(設定更新) |
| R19 | 剖面面板:與公開方法共用同一清單與同一告知出口;計算、文字、顏色各只有一處;拖曳、鍵盤、焦點、版面 | `test/unit-slice-panel-calc.test.mjs`、`test/unit-slice-panel.test.mjs`、`test/e2e-slice-panel.test.mjs` |
| R20 | 重繪出口與簡化模型之界線:只有移動中之自動重繪用簡化模型,其他讀取一律為完整模型;移動判定只讀控制器之事件與公開狀態 | `test/unit-lod.test.mjs`、`test/e2e-lite.test.mjs` |
| R21 | 背景執行緒之產物須與原始檔同步 | `test/unit-worker-build.test.mjs`([R21]) |
| R22 | 主執行緒不匯入簡化程式庫與背景計算之原始檔 | `test/unit-worker-build.test.mjs`([R22])、`test/e2e-lite.test.mjs`([敗-3]) |

## 破壞性變更紀錄(相依升級對本套件之影響)

| 日期 | 升級 | 對外 API | 結論 |
|---|---|---|---|
| 2026-11-09 | three 0.185.1→0.187.0;@kitware/vtk.js 36.5.2→38.0.4 | 無改變 | 見 R02 之站點全集;視覺回歸 0 差異 |
| 2026-12-12 | @kitware/vtk.js 38.1.1→38.2.2(three 不變) | 無改變 | 兩發布包除 `.map` 外僅 11 個檔不同(`HalfFloat`、`ImageMarchingCubes` 各含 `.d.ts`,另 `PLYWriter`、`MTLReader`、`OBJWriter`、`OrientationMarkerWidget`、`OpenGL/Texture`、`WebGPU/Texture`、`package.json`),皆不在本套件所用 `XMLPolyDataReader`、`TriangleFilter` 之相對 import 封閉集(43 檔)內;依賴宣告無變動;重編 UMD 與升版前逐位元組相同;視覺回歸 53 張(含合成 VTP 四種編碼)0 差異;VTP 解析雜湊逐位相同 |

| 2026-12-28 | @kitware/vtk.js 38.2.20→38.3.1(three 不變) | 無改變 | 見 `sgud/exp/experience.md`〈剖面面板之外審修正(th1542g)〉:包內之 `BREAKING_CHANGES.md` 沒有 38.0 以後之項目;以新版重新產生 R13 之對照集,91 案中 90 案與基準逐位相同,其餘 1 案為 R13 所述之訊息;`unit-three-vtk-api`、`unit-vtp-load` 全過;本機沒有舊版,未比對兩發布包 |
| 2026-12-22 | 設定鍵集中至設定表(本輪,非相依升級) | 有改變(見 README〈Breaking changes〉) | 更新時之無效值改回到預設值(改前直接賦值);非主要按鍵與非主要指標不再發 `click-mesh`;`opacity` 超出 0～1 取 1;有效值之行為與畫面不變(R08 逐像素相同) |

## R01 宣告與版本

- 規則:`package.json` 之 `three`、`@kitware/vtk.js` 須宣告為 `^` 範圍;已安裝版本須與宣告同主版號(`0.x` 視為同次版號)且不低於宣告;`THREE.REVISION` 等於 three 次版號.本輪目標(2026-12-12):three `^0.187.0`、vtk.js `^38.2.2`.
- 盤點:`npm ls three @kitware/vtk.js camera-controls`(camera-controls 須 `deduped` 至同一份 three).
- 判準:`unit-three-vtk-api` R01 三案;升版前以 HEAD 之宣告套用同判斷為紅(2026-12-12 輪:`^38.1.1` 低於目標而紅),升版後為綠.

## R02 已移除或須遷移之 API(站點全集:0 處命中)

規則:下列識別字不得出現於 `src/js`、`src/components`(註解除外);日後若確需使用(如啟用陰影、改 pixelRatio、使用 render target),須先依該版本遷移指南檢視並補測試,再自清單移除該項.盤點指令:`Grep` 各識別字於 `src/`(測試內以去註解後之正則掃描,並附正例自測,避免掃描範圍壞掉時假綠).

| 識別字／行為 | 版本 | 本套件 | 備註 |
|---|---|---|---|
| `sRGBEncoding`、`LinearEncoding`、`outputEncoding`、`physicallyCorrectLights`、`THREE.Geometry`、`THREE.Math`、`Face3` | 更早已移除 | 未使用 | `plot3d.mjs` 僅於註解中出現 `sRGBEncoding`、`ACESFilmicToneMapping`(已停用之舊設定) |
| `THREE.Source`(改名 `TextureSource`) | r187 | 未使用 | 本套件無自建 texture |
| `PCFSoftShadowMap`、`renderer.shadowMap`、`castShadow`、`receiveShadow` | r187(PCFSoft 移除) | 未使用 | `atLightDirection.mjs` 僅於註解有 `castShadow` |
| `setPixelRatio`、`setViewport`、`setScissor` | r187(pixelRatio 僅於 viewport/scissor 套用) | 未使用 | 只呼叫 `renderer.setSize`;畫布位元尺寸等於 `opt.width/height`,於 R07 以 dpr 1、2 驗證 |
| `WebGLRenderTarget`、`setRenderTarget` | r186(viewport 不再乘 pixelRatio) | 未使用 | — |
| `setModelTransformMatrix` | vtk.js 37(改 column-major) | 未使用 | vtk.js 僅用於多邊形之三角化,不用相機 |
| `getColorTexture`、`setAverageIPScalarRange`、`vtk-lite`、`Point` 型別 | vtk.js 38 | 未使用 | — |

使用中且已驗證仍存在之 API(R03、R04):`WebGLRenderer`(`setSize`、`dispose`、`forceContextLoss`)、`Timer`、`Fog`、`PerspectiveCamera`、`OrthographicCamera`、`Raycaster`、`MOUSE`、`Color`、`Group`、`MeshLambertMaterial`、`DoubleSide`、`BufferGeometry`／`BufferAttribute`、`Line`／`LineBasicMaterial`、`AmbientLight`／`DirectionalLight`／`PointLight`(及其 `dispose`)、`AxesHelper`／`GridHelper`(及其 `dispose`)、`three/addons/renderers/CSS2DRenderer.js`、vtk.js `Common/DataModel/PolyData.js` 與 `Filters/General/TriangleFilter.js`、three 內附之 `libs/fflate.module.js`(解壓)與 `libs/meshopt_simplifier.module.js`(只在背景執行緒,R22).

注意:three 0.187 中 `async dispose()` 屬 WebGPU 之 `renderers/common/Renderer.js`;本套件用之 `WebGLRenderer.dispose` 仍為同步(`WebGLRenderer.js` 之 `this.dispose = function`),銷毀流程中其後立即呼叫之 `forceContextLoss()` 順序無須改動(R07 銷毀案驗證 context 確實釋放;移除 `forceContextLoss` 之變異使該案轉紅).

## R03–R06 單元規則(`test/unit-three-vtk-api.test.mjs`)

- R03:`WebGLRenderer` 為類別(其方法掛於實例且需 WebGL,於 R07 驗證)、`Timer` 可 `update/getDelta/dispose`、其餘類別存在、`CameraControls.install({ THREE })` 可執行、`CSS2DObject` 可由 `three/addons` 載入.
- R04:光源/輔助軸/網格/線之建立參數(位置、強度、距離、衰減、顏色、可見性、軸長、網格範圍與位移)與 `dispose*` 後自場景移除;`disposeGroup`、`disposeScene` 釋放 geometry 與 material(以 `dispose` 事件計數).
- R05:`addStl` 由 HTTP URL 載入,回傳雙面且 `flatShading` 之 `MeshLambertMaterial`、顏色依 rgba 字串、`opacity<1` 時 `transparent`;geometry 有索引、相同頂點合併、無 `normal`、已有包圍盒與包圍球;下載失敗之訊息與 `response`.
- R06:ASCII 與 binary(base64)之 VTP 解析結果相同;四邊形(連同三角形)三角化為 9 個索引;少於 3 點之面略過;無點、無多邊形之錯誤訊息.

## R07 真瀏覽器渲染煙霧(`test/e2e-render-smoke.test.mjs`)

- 規則:以 `rollupFiles`(同 `toolg/gDistRollupComps.mjs` 之選項)把 `src/components/WThreejsVue.vue` 編為 UMD 至 `test/_tmp/e2e-render-smoke/`(測完刪除),以 `w-package-tools-e2e` 之 `launchBrowser`(確定性渲染旗標)加 SwiftShader 旗標(`--use-angle=swiftshader --use-gl=angle --enable-unsafe-swiftshader --ignore-gpu-blocklist`)headless 起頁.
- 案例(各於 `deviceScaleFactor` 1 與 2 執行,每案 fresh context):①起頁觸發 `init`、無頁面錯誤、畫布位元與 CSS 尺寸皆等於 `opt`、立方體以指定色呈現於深色背景(像素計數);②真滑鼠拖曳旋轉與滾輪縮放後畫面改變;③元件銷毀後畫布自 DOM 移除、舊畫布之 WebGL context 已丟失、無頁面錯誤,再掛載後可重新顯示.
- 設定更新與點選案(dpr 1,R10):①`axisXTickNum` 由 5 改為刪鍵後,X 軸刻度標籤數由 20 回到 44(4 側各 11);②`cameraFov` 設 `null` 後視角回到 35 度(由上傳至 WebGL 之投影矩陣反算,元件以 `setViewOffset` 上移視區中心故 m[5] 含 `1-m[9]` 因子);③左鍵點模型發一次 `click-mesh`,右鍵、中鍵、拖曳、雙指觸控皆不發(每個否定操作後接一次左鍵點擊作哨兵,單指輕點為觸控正對照).
- 圖台案(dpr 1):圖台之寬高等於 `opt.width`、`opt.height`;起始下載期間不顯示(`opacity` 0),載入後顯示.
- 同步方式:以 `init` 事件與 DOM 狀態為同步點,畫面穩定以共用函數 `captureStable`(`w-package-tools-e2e`;間隔 300 ms 連拍至相鄰兩張位元組相同,30 次仍未穩定即拋錯)判定;無固定延時作為唯一同步(銷毀後 1 秒觀察窗僅用於否定斷言)。像素統計(顏色接近目標色之像素數、兩張任一通道差 >16 之像素數)於頁內以 canvas 解碼 PNG 計算(`analyzePng`),本檔不匯入未宣告之 `pngjs`(見 R09).
- 收尾:`before` 逾時後 mocha 即執行 `after`,而前置之程式仍在執行;`after` 記下已收尾,前置結束時見此即再收尾一次,使其後才開之伺服器與瀏覽器一併關閉.驗法:於測試檔副本把 `this.timeout` 改為 2000,mocha 須自行結束而無殘留瀏覽器與 `test/_tmp`.
- 限制:無 pixel 標準圖(視覺長相由 R08 於升版時比對);銷毀不發 `dispose` 事件為既有行為,故不以該事件為同步點.
- 變異證據(2026-11-09):移除 `plot3d.mjs` 之 `renderer.forceContextLoss()` → 銷毀案兩個 dpr 均轉紅(「銷毀後WebGL context應已釋放」),還原後全綠.
- 變異證據(2026-12-13,像素統計與穩定判定改共用函數後,於測試檔副本植入,各跑一次):立方體色改藍 → 案①③轉紅(4 案);拖曳不移動 → 案②轉紅(2 案);頁內差異門檻改為永不成立 → 案②轉紅(2 案);頁內顏色計數改為永不成立 → 案①③轉紅(4 案).頁內解碼與 `pngjs` 之統計對 53 張截圖(4 組顏色與相鄰兩張之差異數)逐值相同.

## R08 升版視覺回歸程序

規則:升級 three 或 vtk.js 時,於升版前先以現行安裝編出 UMD 至暫存夾並以 headless Chromium(軟體 WebGL;`launchBrowser` 預設旗標即可,2026-12-13 實測與加 SwiftShader 旗標之輸出逐像素相同)載入 `test-html/ex-*.html` 範例(CDN 之 vue/lodash/wsemi/w-jsonview-tree 與 STL 資源經 `createCdnLocal` 離線改由本機檔供應,CSS 與字型、polyfill 回空內容,清單外之請求一律中止並記為違規〔`_meta.json` 之 `violations`,有違規則結束碼為 1;`violations` 為累計值,多輪時後一輪含前輪,與改前同;清單由代表頁 HTML 靜態掃描網址而得,執行期才注入或寫法特殊〔如 `&amp;`〕之網址不在清單內即成違規而非靜默放行,須擴充掃描或 `cdnFile`〕,`../dist/` 改指暫存 UMD;啟動後先以探針確認可建立 WebGL context,不能者報錯結束,免前後版皆為空白畫面而被判為 0 差異),對代表性頁面(基本、mesh、標籤、光源三種、相機、輔助軸/網格、座標軸、圖例)各頁截初始與前三個按鈕之畫面;升版後重編並以相同程序再拍,逐像素比對並產並排圖目視.升版前同版須先連拍兩輪確認為決定性.不新增標準圖(`test/pics` 不存在).結論須記入該輪報告:場景、光影、尺寸有無異常;差異像素數與其成因.

- `test-html/` 為 `.gitignore` 之本機產物(`toolg/gExtractHtml.mjs` 自範例原始檔產出);本機無此夾時須先產出,否則截圖工具報檔案不存在.
- **範例頁不含 VTP**:`test-html/ex-*.html` 一百頁只載入 STL,上列截圖不經過 vtk.js;故須另加一張合成 VTP 頁(四種編碼並排:ASCII、base64 未壓縮、appended raw 未壓縮、appended raw zlib 壓縮,幾何含四邊形、五邊形、三角帶),並以 Node 側之雜湊比對(`vtpGeomHash`)佐證解析結果逐位相同.
- **視角變更用公開方法**(`getInst().setCameraViewAngle`)而非真滑鼠拖曳:拖曳後 `camera-controls` 之阻尼收斂隨幀時序,同版兩輪實測即有 292 像素(邊緣,通道差 ≤ 51)不同,不可作為比對依據;真滑鼠拖曳與滾輪由 R07 以語意斷言(畫面改變)驗證.
- **工具(入版控,不放 `./tmp/`)**:`test/tools/visualShots.mjs`(編 UMD、截圖;`--label`、`--stl-dir`、`--rounds`、`--out`;穩定判定為 `captureStable` 連續兩次之結果逐位元相同才算,即至少 4 張相同,未穩定者於 `_meta.json` 記 `settled: false`;STL 載入同步點以 `pollUntil` 等請求完成數)、`test/tools/visualCompare.mjs`(經 `compareImageDirs` 逐像素比對,差異者〔RGBA 不相同且尺寸相同〕寫並排圖 `sbs-<檔名>`〔A|B|差異遮罩〕,輸出 `summary.json`〔鍵:`dirA`、`dirB`、`nA`、`nB`、`nCompared`、`onlyA`、`onlyB`、`nIdentical`、`nDiffer`、`totalDiffPixels`、`differ[{file,diffPixels,maxChannelDelta,bbox,sbs}或{file,sizeDiff}]`,與 2026-12-12 以前之報告相容〕;全同者不產並排圖,第 5 參數已移除,傳入只印警告,代表性畫面直接取 `<dirA>/<檔名>`;任一資料夾不存在即報錯;比對中途拋錯〔如含損毀 PNG〕時暫存夾 `_sbs_stage` 亦清除;兩夾檔名僅大小寫不同者報錯〔`compareImageDirs` 以 `existsSync` 判存在,於 Windows 不分大小寫,不擋則 `foo.png` 對 `FOO.png` 被當同一檔比對而 `nB` 多算一筆,改前為 `onlyA`/`onlyB` 各一〕)、`test/tools/vtpGen.mjs`(合成 VTP)、`test/tools/vtpGeomHash.mjs`(VTP 解析雜湊)、`test/tools/vtkClosureDiff.mjs`(兩版 vtk.js 發布包自進入檔展開之封閉集逐檔比對);STL 範例取自 `w-demores` 發布包(`npm pack w-demores` 解壓後之 `res/model/stl`).指令範例:`node test/tools/visualShots.mjs --label before --stl-dir <STL夾> --rounds 2`;升版後同指令改 `--label after`;`node test/tools/visualCompare.mjs <out>/shots/before-r1 <out>/shots/after-r1 <out>/cmp`(先以 `before-r1` 對 `before-r2` 驗同版決定性,應 0 差異).
- 取兩版發布包比對:`npm pack @kitware/vtk.js@<舊>`、`@<新>` 解壓後 `node test/tools/vtkClosureDiff.mjs <舊package根> <新package根> <out.json>`;本套件用到之進入檔(PolyData、TriangleFilter)之封閉集內皆無差異者,可不改碼升版.

## R09 測試與工具不直接匯入未宣告之相依(以 `pngjs` 為例)

- 規則:`test/` 下之測試與工具不直接 `import` 未列於 `package.json` 之套件(`pngjs` 僅為 `w-package-tools-e2e` 之傳遞相依);圖像逐檔比對、截圖穩定判定、CDN 離線供應、瀏覽器啟動、輪詢等待一律經 `w-package-tools-e2e` 之共用函數(`compareImageDirs`、`captureStable`、`createCdnLocal`、`launchBrowser`、`pollUntil`),不自寫同類功能;需在測試內讀像素者,於瀏覽器頁內以 canvas 解碼(R07 之 `analyzePng`;`createImageBitmap` 帶 `colorSpaceConversion: 'none'`、`premultiplyAlpha: 'none'`).
- 盤點指令:`git grep -n "from 'pngjs'" -- test` 須無輸出.
- 站點全集(2026-12-13):`test/tools/visualCompare.mjs`(已套:原匯入 `pngjs`,改 `compareImageDirs`)、`test/e2e-render-smoke.test.mjs`(已套:原匯入 `pngjs`,改 `captureStable` 加頁內解碼)、`test/tools/visualShots.mjs`(已套:原不匯入 `pngjs`,但自寫三連拍雜湊穩定判定與 CDN 路由,改 `captureStable`、`createCdnLocal`、`pollUntil`).
- 刻意不套:`visualShots.mjs` 之 STL 載入同步點(以 `requestfinished` 計 `.stl` 完成數,頁面之 `init` 由頁面自行接收,無共用函數可取代;僅以 `pollUntil` 包裝等待).

## R10 設定鍵只在設定表定義一次

- 規則:凡 `opt` 之設定鍵(`plot3d` 層 92 鍵;元件層之數值鍵 `width`、`height`、`menuYShift`、`legendHeight`、`legendHeightMax`、顏色鍵 `legendBackgroundColor` 與剖面面板之 10 鍵)於 `src/js/plot3dOpts.mjs` 各有一列(鍵名、種類、預設值、範圍);三軸同名鍵由 `rowsAxis` 一組列產生.`plot3d` 初始化以 `readPlot3dOpts` 讀表,每個 `set*` 以 `normPlot3dOpt` 正規化後才做原更新動作;元件層以 `normCompOpt`.未給、`null`、`undefined`、刪鍵、種類不合、超出範圍一律取預設;數字收數字字串(`isenum`),整數收整數字串(`iseint`).物件類之鍵(種類 `obj`)以子鍵之列為範圍,逐子鍵套用同一規則;陣列類之鍵(種類 `arr`)只判是否為陣列,元素由使用處正規化(R14);元素限於固定清單者用種類 `list`,濾除未知與重複者,次序依清單.新增鍵須同時:表加一列、`unit-plot3d-opts` 之獨立預期表加一列、元件 `@vue-prop` 寫範圍;座標軸鍵之 `set*` 由表產生,不手寫.
- 顏色鍵分兩類:會被 wsemi `color` 解析者用種類 `color`(解析拋錯即無效,取預設,不得使初始化失敗);只寫入 CSS 者(`labelTextColor`、座標軸之標題與刻度文字顏色)用種類 `str`,不檢測.站點全集:`backgroundColor`、`lightAmbientColor`、`lightPointColor`、`lightDirectionColor`、三軸各 `LineColor`／`TickLineColor`／`GridLineColor`、`legendBackgroundColor` 共 14 鍵.`items[].color` 不入表,以同檔之 `normMeshColor` 判定,未給或無法解析取 `'#fff'`.新增會被解析之顏色鍵時種類須為 `color`.
- 刻意不入表:容器尺寸之讀取(`gs`)、`domPanel`、`signal`、`onMeshs`、`onProg`(元件交給 `plot3d` 之中止訊號、換上新模型時之回呼、首次載入之進度回呼,非使用端設定)、方法選項(`renderNow`、`onlyVisible`、`resetCamera`)、mesh 層之 `set*`(`setMeshColor`、`setMeshLabelText` 等,非 `opt` 設定鍵)、元件之字串與真布林鍵(原有單一讀取處).
- 點選:只收 `button === 0` 且 `isPrimary` 之按下與放開,放開之 `pointerId` 須等於按下者;非主要指標(第二指)按下即清除起點;移動超過 5 px 不發.
- 盤點指令:①`git grep -nE "\b(isnum|ispint|isp0int|cdbl|cint)\b" -- src/js` 須無輸出;②`git grep -nE "get\(opt, *'" -- src/js/plot3d.mjs` 只列 `domPanel`、`signal`(2 處)、`onProg`、`onMeshs`、`renderNow`、`onlyVisible`(2 處)、`resetCamera` 共 9 處(8 行,起始載入之一行含 `signal` 與 `onProg`);③`git grep -n "normCompOpt(" -- src/components/WThreejsVue.vue` 列出元件層 16 處,每鍵 1 處(匯入另計).
- 站點全集(2026-12-28):`plot3d.mjs` 之初始化讀取 92 鍵(全部經表)、設定用 `set*` 88 個(含剖面之 `setSliceStyle`、`setSliceTexts` 與 `setOptSlices`,後者之元素由 `normSlices` 正規化)(54 個座標軸者由表產生;31 個非座標軸者逐個呼叫 `normPlot3dOpt`,含 `setCameraViewAngle`;`cameraPos`、`labelText*` 四鍵與只在初始化時讀取之 `useLiteRender` 無 `set*`;另 8 個 mesh 操作之 `set*` 不屬設定鍵)、元件層 5 個數值鍵、1 個顏色鍵與剖面面板之 10 鍵;`addStl`／`addVtp` 之 `opacity` 以 `isenum(…, { use: 'ratio' })`.
- 元件對 `opt` 之讀取只有一處:計算屬性 `optNow`,以 `src/js/copyOpt.mjs` 逐層逐鍵複製,讀取拋錯之鍵視為未給(陣列之元素為 `undefined`),其餘鍵照常;元件內其他各處一律讀 `optNow`.盤點:`git grep -nE "vo\.opt\b|this\.opt\b|'opt'" -- src/components/WThreejsVue.vue` 只列 1 處.測試:`test/unit-copy-opt.test.mjs` 與 `test/unit-slice-runtime.test.mjs`([介-1]).
- `debug` 與 `funLog` 不入表,於每次提示時讀取現值:圖台之 `warn` 不得於初始化時取用一次後沿用;元件交給圖台者為讀取 `optNow` 之存取器.

## R11 選單與圖例之疊放及顯示開關

- 疊放:圖台(`ref="panel"`)以 `isolation: isolate` 自成堆疊層,標註(`CSS2DRenderer` 依深度給 `z-index`)不得越出圖台;選單與圖例不以加大 `z-index` 對抗.圖台內不放須蓋過選單之元素.
- 顯示開關:`opt.useSetting`、`opt.useLegend` 與剖面面板之 `useSlice`、`slicePanelPosition`、`slicePanelWidth`、`sliceGroupsFold` 為起始值與變更指令.`updateMenus` 只在該鍵本身之值與最近一次套用者(`optSwitch`)不同時寫入,其他選單鍵改變時保留使用者手動切換之現況;刪鍵視為改變,回到該鍵之預設.各鍵各自獨立.
- 列之鍵:圖例各列以模型本身之識別為 `:key`(`meshKeys`,取自 `plot3d.mjs` 之 `getMeshKeys`,與 `getMeshsInfor()` 同序),不以索引;使未確認之顏色、開啟中之選色器、停留狀態隨模型移除.`getMeshKeys` 為內部函數,不掛於 `getInst()`.選單各項為固定寫出者,沒有 `v-for`.盤點:`git grep -nE ":key=|v-for=" -- src/components/WThreejsVue.vue` 各 1 處.
- 圖例:最寬 200 px,名稱單行省略而完整文字於 `title`;選色器為扁平版面.剖面面板開啟而可用寬度不足 300 px 時,圖例以 `visibility: hidden` 隱藏,不改 `useLegend`,關閉面板即恢復.
- 盤點:`git grep -nE "vo\.(useSetting|useLegend|\[k\]) = |vo\[k\] = " -- src/components` 之寫入站點為 `updateMenus`(逐鍵比對)與 `ckItem`(使用者切換);剖面面板者另由 `showSlicePanel`、`onPanelChange` 寫入,皆經 `emitSlicePanel` 告知而不寫回 `opt`.
- 測試與變異:恢復無條件覆寫 → [態-1] 轉紅;移除 `isolation` → [畫-1] 轉紅(取樣點為標註與選單或圖例重疊處之中心;分區計數,圖例至少 33 個、選單至少 10 個.改前只有圖例會被蓋住,只取選單者測不出).

## R12 重繪出口

- 內部一律呼叫 `render()`:只登記要求並排一個微任務,同一段同步程式不論呼叫幾次只畫一次.`plot3d.mjs` 內直接呼叫 `renderer.render`、`rendererLabels.render` 者只有 `draw()` 一處(移動中是否改畫簡化模型亦只在此決定,R20);新增之設定函數、事件處理不得自行畫,也不得以旗標參數要求「不畫」.標註層於同一次 `draw()` 以同一場景與相機繪製;繪製拋錯者記於主控台而不外拋.
- 對外之 `ev.render` 為 `renderSync()`:先執行批次中被延後之輔助網格與座標軸重建,再立即畫;呼叫返回時畫布已是現況,且不使批次提早結束.
- 批次更新(`beginBatchUpdate`／`endBatchUpdate`)期間不自動畫,結束時才提出要求.元件之批次只包同步套用設定之段落,不得把 `await` 下載包在內(否則下載期間視角改變不會重繪).
- 首次載入完成正規化(`fitMeshs()`)前不畫(`fitted`),`init` 發出時畫面已是正規化後之模型.
- 銷毀後不再畫:`draw()` 查 `disposed`,元件於銷毀時取消尚未執行之 `dbcRefresh`.
- 座標軸只經 `rebuildAxis()` 重建(先釋放現有者,已正規化且有範圍時才建立),不得直接呼叫 `createAxis`:加入模型、更換模型、`resetView`、設定變更皆同,場景恆只有一份座標軸.盤點:`git grep -nE "\bcreateAxis\(|rebuildAxis\(\)" -- src/js/plot3d.mjs` 之 `createAxis(` 只在 `rebuildAxis` 內 1 處,`rebuildAxis()` 之呼叫為 `refreshAxisCore`、`fitMeshs`、`resetView` 3 處.
- 座標軸重建時,`disposeAxis` 釋放後就地清空 `axisLines`、`axisLabels`(`axisKpRela` 指向此二陣列,不可換新陣列);不清空者每次重建都再釋放一次先前全部之物件,且不得回收.
- WebGL 內容遺失發 `warn`(`code: 'context-lost'`),復原後提出重繪要求.兩個畫布監聽於 `renderer.dispose()` 之前移除(釋放時 `forceContextLoss()` 會觸發遺失事件).
- 動畫(`animate`):先以 `requestAnimationFrame` 排定下一格再更新,使一格之錯誤不使畫面自此停住;銷毀時以 `cancelAnimationFrame` 取消已排定者,於更新途中被監聽者銷毀時該格即返回.每格執行之處(`animate`、`draw`)之錯誤經 `genLogError` 印出,訊息與前一次相同者不再印.
- 監聽者拋錯:事件一律經 `createGuard.mjs` 之 `emit` 發送,使用端給予之函數(`onMeshs`)經 `call` 執行.發送之後尚有必要步驟(重算、重繪、釋放、其後之事件)之公開方法,以 `guard` 包住整段:監聽者拋出之錯誤先收集,全部步驟做完後拋出第一個;步驟本身之錯誤照常停在該處.監聽者內再呼叫之方法不屬於外層之段落,其錯誤照常交給該監聽者.
- 會被監聽者再次引起之事件(現為 `change-slices`)改用 `createGuard.mjs` 之 `createEmitQueue`:派發中之新告知排入佇列,依序送完才由最外層返回,故其監聽者之錯誤一律由最外層拋出第一個.逐一呼叫監聽者,一個拋錯不影響其餘;圖台釋放後佇列不再送;同一次最外層呼叫逾 100 筆者清空佇列並拋錯,以此錯誤為先.新增此類事件者亦用它,不另寫旗標.
- 上項之例外為沒有呼叫端可接錯誤者,改印於主控台而不外拋:下載途中之 `prog`、動畫每格內之 `change-view-angle`.初始化完成時之各事件以 `error` 告知第一個錯誤;微任務重繪時之 `warn` 於畫完後拋出,由瀏覽器報為未捕捉之錯誤.
- 銷毀(`dispose`)可重複呼叫而只執行一次;於任何事件之監聽者內銷毀者,其後之步驟須查 `disposed`,不得再建立物件、排動畫或補發提示.
- 首次正規化之前(`fitted` 為假)呼叫之公開方法不得使用 `csr`:沒有可重設者不動作,`resetView` 之 `onlyVisible` 留待首次正規化時採用.
- 盤點:`git grep --untracked -nE "ev\.emit\(" -- src/js` 只列 `createGuard.mjs`、`addStl.mjs`、`addVtp.mjs` 各 1 處(後二者之 `ev` 為該次載入自己之事件物件,不是圖台).新增事件或新增發送事件之公開方法時,於 `unit-plot3d-listener` 之 `ops` 表加一列.
- 盤點:`git grep -nE "renderer(Labels)?\.render\(" -- src/js` 只列 `draw()` 內之 2 處;`git grep -nE "requestAnimationFrame\(|cancelAnimationFrame\(" -- src/js` 各 1 處.
- 測試與變異:更新後才排程、銷毀不取消、不去除重複之錯誤,各使「動畫」之案轉紅;移除合併、批次期間仍自動畫、`render()` 改走微任務、不先執行延後之重建、銷毀後仍畫、未正規化亦畫、復原後不重畫、銷毀未移除監聽、元件之批次含下載、不清空 `axisLines` 或 `axisLabels`,各使對應案轉紅.`unit-plot3d-listener` 以「事件與操作 × 監聽者拋錯、於其中銷毀、於其中再呼叫公開方法」為表,各與監聽者不作任何事者相比.

## R13 載入

- 入口:VTP 只經 `loadVtpAsGeometry(url, opt)`,STL 只經 `addStl`;兩者之下載都經 `loadArrayBuffer`、計算都經 `calcMesh`(剔除非有限座標 → `weldArrays` 合併)、幾何都經 `bufferToGeometry`(→ `arraysToGeometry` 建幾何、範圍盒與範圍球),產出 geometry 恆有 `position` 與 `index`、無 `normal`;材質恆為 `flatShading: true`,STL 內附之法線不採用.
- 載入程式(`addStl.mjs`、`addVtp.mjs`)用到時才以 `import()` 匯入,不自行保留匯入之 Promise:成功者由模組系統保留;失敗者(區塊下載失敗)若被保留,其後之載入恆失敗.兩個背景執行緒之產物亦同.盤點:`git grep -nE "import\(" -- "src/js/*.mjs"` 只列 `plot3d.mjs` 內之 2 處、`createLoadCalc.mjs` 與 `atLod.mjs` 各 1 處,且無模組層變數保存其結果.
- STL 不用 three 之 `FileLoader`:它對同一網址之並行請求共用一個下載,中止其一會連累其他.
- VTP 先以 `parseVtpText` 快速解析,只收單一 Piece、純文字、全為三角形且個數相符之 `PolyData`;不符者回 `null`,由 `readVtpPieces` 讀取,不得自行猜測.兩路徑之結果須相同,索引檢查與錯誤訊息亦同.
- VTP 只讀 `Points` 與 `Polys`,其他區段一律不解析,檔案內容不得整份交給 vtk.js.zlib 區塊以 three 內附之 `fflate` 逐區塊解壓(`decodeVtpArray.mjs`),逐區塊核對解得之長度與區塊結尾之 Adler-32 校驗值(解壓函數不核對後者,由 `calcAdler32` 自算),多、少、毀損皆以固定訊息拒絕,不得把第三方之訊息交給使用端.vtk.js 只用於多邊形之三角化(只交已檢查之點與面).附加資料各段之起訖以全部 `appended` 元素之位移劃分,不因該元素未使用而略過.
- 數值內容先略去註解、取出 CDATA、還原數字之字元參照後才解析.快速解析不處理字元參照,見之即回 `null`.
- 索引與面偏移量以檔內原值檢查後才轉型:純文字於存入前比對,二進位之 64 位元者連同高位比對;不得先存為該型別再查.
- 個數:純文字宣告超過整檔位元組數者、二進位解得個數與宣告不同者以固定訊息拒絕;配置記憶體以內容所能容納之個數為限,不依宣告.純文字之宣告多於或少於實際而未超過上述者,缺少之點視為不存在(被引用時為索引錯誤),多出者不讀.
- 檢查先於讀取:根元素、壓縮器、位元組序、標頭型別、必要元素、索引;錯誤訊息固定,不得出現程式內部之讀取位置.
- STL 只經 `parseStl`:檔長足以容納所宣告之面數者為二進位(不看是否以 `solid` 開頭,檔尾多出者不讀),否則為純文字.截斷、關鍵字次序不符、頂點缺值、0 面者整檔失敗;純文字之面不為 3 個頂點者整檔失敗,不得以全部頂點依序每 3 個成一面.
- 頂點合併以三個單精度值之位元相同為準(`-0` 視同 `0`),不以距離合併;三角形數、順序、各頂點座標不變.
- 空模型(剔除後無三角形)占一個模型索引,圖例仍列出,但不計入範圍、不顯示標註、不使座標軸出現(起始、改座標軸設定、`resetView` 三處皆同);判定一律以 `isEmptyMesh`.
- 各檔各自成敗:失敗者略過並各發一次 `error`(自有屬性 `itemIndex`、`itemName`),其餘照常;只有 `addMesh` 於失敗時 reject.模型索引依已載入者之順序.成敗以有無模型判定,不以錯誤之真假值判定(失敗之原因可為 `undefined`);原因不為錯誤物件,或為錯誤物件而無法加上該二屬性、讀取其 `message` 或 `stack` 即拋錯者(唯讀、凍結、存取即拋錯、已撤銷之 `Proxy`),改用新的 `Error`:訊息以 wsemi `getErrorMessage` 取得,沒有者為 `load mesh failed`,原值置於 `cause`.先試讀後加屬性,以免所加之屬性被當成訊息內容.名稱之讀取拋錯者視為未給.
- 進度之 `prog` 限於 0～100(壓縮傳輸時 `loaded` 為解壓後之量而可大於 `total`),總長度未知為 `null`;`loaded`、`total` 照實回報.首次載入者早於使用端可掛監聽之時點,由元件以 `onProg` 直接接收並轉發,與其後載入者同一出口(`emitProg`);該次建立已被取代或元件已銷毀者不發.
- 中止:`setMeshs` 再次呼叫、`opt.items` 變更當下、元件銷毀、`opt.signal` 中止時,前一次未開始者不再開始、進行中者中斷、已得之模型釋放,不發 `error` 亦不 reject.凡掛於外部 `signal` 之監聽於結束時移除.每次載入以 `endLoad` 結束:於 `await` 之後、更動場景之前同步查中止與銷毀,兩者之間不得再有 `await`;空清單亦同.
- 單一圖台:元件之 `init` 先中止前一次之載入並釋放前一個圖台,前一次之建立尚未返回者等其返回並釋放後才建立(`creating`),任一時刻只有一個圖台實例.被取代者不發事件,其 `init()` 之 Promise 照常了結.
- `warn` 與逐檔之 `error` 一律經 `notify`:`init` 發出前暫存,發出後依發生之次序補發,銷毀時丟棄.
- 平移縮放(`atTransform`):一律由原始頂點算出正規化後之頂點(`calcTransform`),不得由已正規化之頂點還原後再算,否則捨入誤差隨每次加入、移除、隱藏、重設累積.原始頂點、範圍盒與範圍球於加入模型時存一份(`keepOriginal`,每百萬三角形約多 6 MB),範圍計算(`getCsrdFromMeshs`)與剖面(`atSlices`)共用.首次之結果與 three 之 `translate` 後 `scale` 逐位相同(含倍率為 0 時得 `+0`).不得有由正規化後之頂點還原之函數.
- 對照集:`test/baseline/vtp-load.json` 為 91 個 VTP 輸入以「只取第一個 Piece、一律經 `TriangleFilter`」所得之逐面座標(超過長度者存雜湊),由 `node test/tools/cmpVtpLoad.mjs <輸出json>` 以 vtk.js 直接計算;`unit-vtp-load` 之 `diffs` 列出 40 個刻意不同者及其規則,其餘 51 個須逐面相同.vtk.js 升版後重跑產生程式,結果須不變;惟「appended raw 截斷末200位元組」一案之基準為本套件自己之錯誤訊息,產生程式所得為 `Invalid typed array length: 288`,該案之訊息不同者不計.
- 盤點:①`git grep --untracked -nE "FileLoader|STLLoader|XMLPolyDataReader|TriangleFilter.newInstance" -- "src/js/*.mjs"` 只列 `calcVtp.mjs` 之三角化 1 處;②`git grep -nE "emit\('warn'" -- src/js` 須無輸出(一律經 `notify`);③`git grep -nE "await buildMeshs|endLoad\(" -- src/js/plot3d.mjs` 之 4 個 `await buildMeshs` 次行皆為 `endLoad`;④`git grep -nE "resetTransform|calcTransform\(" -- src/js/plot3d.mjs` 只列 `calcTransform(`,為首次與增刪後之正規化、`resetView` 2 處.
- 計算之分工:檔案內容 → `position`、`index`、剔除數之計算為 `calcStl.mjs`、`calcVtp.mjs`,只收送陣列,不匯入 three 本體、不使用 DOM;背景執行緒(`workerLoad.mjs`)與主執行緒用同一份.平移縮放需全部模型之範圍,留在主執行緒.
- 背景計算只經 `createLoadCalc.mjs`(每個圖台一份)與 `createWorkerRunner.mjs`:小於門檻(`confWorker.sizeMin`,依格式)者直接於主執行緒計算,不起執行緒亦不告知;每檔起一個執行緒,不論成功、拋錯、逾時、中止皆於結束時終止;同時執行之個數有上限(`numLoadMax`),整頁共用一個佇列,中止者於排隊中即結束並放掉所送之內容(其工作至排到前仍留在佇列).時限自排到後起算,為 30 秒加每 10 MB 10 秒.
- 背景計算之失敗處置:不能建立、拋錯、逾時、無回應者,以**已下載之內容**於主執行緒計算,不得重新下載;連續 2 次失敗後該圖台不再嘗試,停用後才完成之先前成功者不使其恢復;每個圖台至多發一次 `warn`(`{ code: 'worker-fallback' }`),不帶第三方之訊息,且只記下而於該次載入完成時才與其他提示一併發出(`sendFallback`;失敗者先於 `error`),使監聽者拋錯時載入已做完(R12).檔案內容本身有錯(計算以 `Error` 拋出固定訊息)不是執行緒之失敗:不重算,以原訊息回報.送往執行緒者為副本,原內容於其後仍須可用.測試與變異:逾時後不終止、失敗後重新下載、逐檔告知、時限不隨檔案大小增加、結束後不清除計時器、同時載入之個數不受限,於 `unit-worker-load` 各使對應案轉紅(2026-12-28).
- 更新設定:元件之 `refreshCore` 以 `optTemp`(最近一次套用者)比對差異,同步套用之段落結束即更新 `optTemp`(載入模型者其 `items` 除外,載入完成而未中止才更新).於整次更新(含下載)結束才更新者,下載期間改為中間值又改回之設定會殘留中間值.

## R14 剖面之元素與套用

- 剖面元素(`opt.slices`、`setSlices`、`addSlice`、`updateSlice`)之判定只在 `src/js/normSlices.mjs`,種類與轉換沿用設定表之 `readRow`,不另寫檢測.各鍵於六種輸入狀態之處置見該檔檔頭之表.
- `type` 無效、`num` 給了而無效者整筆略過(不得退為單一剖面);其餘鍵無效取預設,不夾到邊界、不拋錯.先正規化全部元素,再改動清單.清單為整份替換:無效元素略過而不影響其餘,全部無效即為空清單,不保留原有者;容器本身讀取拋錯(已撤銷之 Proxy、`length` 拋錯)者視為空清單;`opt.debug` 為 `true` 時逐一提示.
- `updateSlice` 後 `a`、`b` 皆為未定者一律接受,不檢測預設兩點之距離(由位置之決定函數處理).
- 未定(`null`)之位置鍵與樣式鍵在清單內保留為未定:位置依當時之剖面範圍、樣式依當時之 `sliceStyle`,於讀取與繪製時才決定,不得把算得之值寫回清單.`sliceStyle` 每次以固定預設為底.
- 剖面範圍為全部非空模型(含隱藏者)載入時範圍盒之聯集,以模型座標計;不得取自 `calcCsr`.
- `id` 可為任何非空字串,一律以 `Map`、`Set` 存放.
- `opt.slices`、`opt.sliceStyle` 、`opt.sliceTexts` 由元件之 `applyOptSlice` 與最近一次套用者(`optSlice`)比對,內容相同者不動作;不以 `optTemp` 之差異為準.次序固定為 `sliceStyle`、`sliceTexts`(兩者為 `applySliceLook`)、`slices`,一律經 `applySlices`,共五個時機:①圖台建立後、第一次繪製前;②發出 `init` 之前(其後不再套用舊值,否則還原監聽者以方法所作之修改);③換上新模型之當下(`setMeshs` 之 `onMeshs`,與新模型同一次畫出);④載入返回而外部訊號未中止者(由使用端之 `setMeshs` 取代時不會呼叫 `onMeshs`);⑤未更換模型之更新.另於批次開頭先套用 `applySliceLook`.
- `change-slices` 只由四個方法與剖面面板引起且 `getSlices()` 之內容確有變更時發出(面板拖曳之過程 `done` 為 `false`,其餘為 `true`;放開與取消各只發一次 `true`,不先補 `false`),`init` 之前與 `opt` 之套用不發.監聽者內再改動剖面者,各監聽者收到之順序與改動之順序相同,最後一筆即現況(R12 之佇列).是否放行以「`init` 已發出」(`inited`)為準,不以 `ready` 為準:`mesh-change` 於兩者之間發出.提示(`warn`)於畫完後經 `notify` 發送,監聽者可再改動剖面;交給 `notify` 者為函數,於送出當下才取模型之現行索引並判定,模型或剖面已不存在者不送,亦不算已告知.
- 元件自身不得有與剖面方法同名之方法.
- 盤點:①`git grep -nE "emitSlices\(|createEmitQueue\(" -- src/js` 只列 `plot3d.mjs` 建立與發送各 1 處,`git grep -nE "emit\('change-slices'" -- src/js` 為 0 處;②`git grep -nE "applyOptSlice\(" -- src/components` 之呼叫為 3 處(`applySliceLook` 內 2 處,`applySlices` 內 1 處);③`git grep -nE "vo\.applySlices" -- src/components` 為上列五個時機各 1 處.
- 名稱:未明確給過者依 `sliceTexts` 之現行文字與流水號決定,更換文字表時以 `renameSlices` 重組,不把組出之名稱記為明確給過.名稱確有改變才增加版次(只換標題等文字者不影響復原).

## R15 剖面之計算與繪製

- 網格切割、輪廓歸組、減點只用 w-gis 之 `calcMeshSection`、`buildCalcMeshSection`,本套件不另寫;平面參數、三角化與自檢、上下層在 `src/js/sliceMesh.mjs`(不碰場景).
- 三種座標不得混用:模型座標(對外)、切割座標(載入後第一次正規化之值,`resetView` 後不變,以 `root` 之縮放平移對映)、切面座標(各片之 `group` 內,原點為剖面範圍中心於平面上之投影).
- 減點與貼邊內移以全部模型之尺度計:平面貼在模型邊界者朝模型內移 2 倍平面判定容許值.平面判定與合點用 w-gis 之預設(依該模型之尺度,不大於全部模型之尺度者);原始座標之單精度間距較大時,合點容許值由本套件明給.
- 三角化後逐塊比對面積,不符者不填滿並發 `slice-fill-mismatch`.
- 算得之位置不是有限數,或法向不是單位向量(兩點之距離溢位)之片,視為在模型範圍外:不產生切面、外框、標註,亦不切除,不拋錯(`getPlanes` 之 `offsets` 不列入).
- 上下層(`orderSections`):被包住者在上,其餘依模型順序而後者在上.「包住」以填滿之區域判定:A 之外環取樣點全在 B 之填滿區內,且 B 沒有孔洞落在 A 之填滿區內;穿過、蓋住孔洞或位於孔洞內者不算.輸入須為各塊之全部環(外環與內環),只給外環者判不出孔洞.取樣點至多 500 個,小於取樣間距之突出處可能不被察覺.
- 切面顏色取模型現行顏色且不受光照,不透明度只取剖面者;同一片之各模型依 `orderSections` 之上下層由上至下寫入,重疊處以 stencil 只留最先畫者,故半透明時不加深.每個物件用不同之 stencil 值,用盡時清除.`WebGLRenderer` 須給 `stencil: true`.
- 共面:深度由前至後為線、模型表面、切面.有顯示中之剖面時模型材質之 `polygonOffset` 倍率為 2(同一像素內至多相距 √2 像素,斜向坡度至多再差 √2 倍),切面再加線之半寬乘 √2;沒有顯示中之剖面時復原.線不推移;切除平面朝保留側內縮(去除與切面共面之模型表面),套用於其他剖面者朝外放寬.
- 切除以材質之 `clippingPlanes`,每次更新套用於現行全部模型;點選以 `isClipped` 略過被切除之命中點.`renderer.localClippingEnabled` 隨有無切除平面設定,沒有時為 `false`.
- 盤點:①`git grep -nE "from 'w-gis" -- src` 只列 `sliceMesh.mjs` 2 處;②`git grep -nE "\.clippingPlanes" -- src/js` 只列 `atSlices.mjs` 2 處(剖面之材質、模型之材質).

## R16 剖面之更新時機與釋放

- 任何改動只標記待更新並經 `render()` 提出重繪(R12),由 `draw()` 於繪製前呼叫 `prepare()` 一次更新;不得於操作當下計算切面或自行繪製.
- 每片以平面(局部軸與位置)為鍵沿用,只計算平面有變者;改顯示、樣式、`clip`、`name`、模型之顯隱與顏色、`resetView` 皆不重算交線.模型增刪更換後全部重算.
- 模型清單改變之入口與所呼叫者:起始載入、`addMesh`、`addMeshs`、`setMeshs`(皆經 `pushMeshs` 登記範圍盒、經 `fitMeshs` 呼叫 `refit`);`cleanMeshs` 與空清單 → `refit`;`setMeshVisible`、`setMeshColor`、`resetView` → `touch`;銷毀與再次 `init` → `dispose`;WebGL 內容復原 → 只重畫.新增會改變模型清單、模型外觀或正規化參數之入口時,須呼叫三者之一並加案.
- 模型沿法向之投影範圍依現行各剖面(含不顯示者)之法向保留,只改外觀時不得再掃描頂點;不再使用之法向於每次 `prepare` 末尾移除(`keepExtents`).
- 新片算完即登記於 `view.pieces`,全部完成後才釋放不再使用者,任一步拋錯時全部物件仍可由該剖面釋放.單一剖面更新拋錯者,印出錯誤、移除其場景物件而略過,不參與切除;其餘剖面、模型與該次重繪照常.
- 移除剖面、平面改變、更換模型、銷毀時,其幾何、材質、標註 DOM 即釋放;銷毀後各方法不拋錯、不動作.
- 盤點:`git grep -nE "slices\.(refit|touch|addMesh|prepare|dispose|isClipped)\(" -- src/js/plot3d.mjs` 為 `prepare` 1、`addMesh` 1、`refit` 3、`touch` 3、`dispose` 1、`isClipped` 1 處.

## R17 顯示給人看之座標

- 模型載入後以同一組 `csr`(中心 `xc`、`yc`、`zc` 與倍率 `rx`、`ry`、`rz`)正規化,場景內之位置皆為正規化座標.凡把座標之數字顯示給人看者,一律為原始座標,且只由 `atTransform.mjs` 之 `toOriginal(csr, 軸名, 位置)`(中心 + 位置 / 倍率)換回,取位成文字者用 `toOriginalText`(先消去浮點尾差再取位,使恰在進位界線上之值依該處之座標進位);不得另以範圍、刻度數等自行推算.公開事件與方法交出之座標亦同,對外不得有兩種座標.
- 刻度之位置由 `genTks` 以 `i / (n - 1)` 逐個算出,不累加,首尾恰為外框兩端;三軸同一函數.
- 傳入之位置須取自繪製所用之同一個值(刻度標籤用刻度線之起點 `t.x1`、`t.y1`、`t.z1`),使標籤與畫面不可能各算各的.
- 外框為正立方體,邊長為三軸範圍之最大者,置中於各軸之中心;故較短之軸,其刻度超出模型在該方向之範圍,標籤亦須如實標出該處之座標.只有一個點(範圍為 0)時倍率為 1,外框邊長亦為 1,刻度由該點 -0.5 至 +0.5.
- 站點全集與判定:

| 站點 | 判定 |
|---|---|
| X、Y、Z 軸之刻度標籤(`plot3d.mjs`,三處) | 已套 |
| 剖面之 `pos`、`a`、`b`、`z`、`from`、`to`,`getSlices()`、`getSliceBounds()` | 不適用:取自載入時之原始範圍盒,未經正規化;與刻度標籤一致由測試核對 |
| 剖面標註、模型標註、圖例 | 不適用:只有名稱,沒有座標 |
| 剖面面板之刻度、標記、數字欄 | 不適用:取自 `getSlices()`、`getSliceBounds()`,未經正規化 |
| `click-mesh` 事件之 `point`(`plot3d.mjs`,`toPoint`) | 已套;與刻度標籤、剖面座標一致由測試核對 |
| `getMeshsInfor()`、`change-view-angle` | 不適用:不含座標 |
| 只供輸入之場景座標(相機、光源、輔助軸與網格、座標軸之距離鍵) | 刻意不套:不隨模型大小改變,README〈座標〉列出全部鍵;不得由任何事件或方法交出 |

- 盤點:①`git grep -nE "toOriginal(Text)?\(" -- src/js` 只列 `plot3d.mjs` 之 `toOriginalText(` 3 處(刻度標籤)與 `toOriginal(` 1 處(點選),及 `atTransform.mjs` 內 `toOriginalText` 自用之 1 處;②`git grep -nE "csr\.[xyz](min|max|rng)\b" -- src/js` 須無輸出(原始範圍不得直接拿來組標籤);③`git grep -nE "csr\.[xyz]c\b" -- src/js` 只列 `atTransform.mjs` 1 行(正規化)與 `atSlices.mjs` 1 行(切割座標之對映).
- 測試之預期值不得由 `csr` 或範圍推得:於已知座標放極小模型,由其在場景中之實際位置反推各刻度之座標.
- 刻度數 2～200 之標籤以有理數(BigInt)算出之值逐一核對.
- 六個面之格線、各軸四側之刻度線與標籤,其位置由外框之定義(-0.5～0.5)逐條核對,三軸刻度數各不相同.
- 測試與變異:標籤改回以範圍與刻度數推算、三軸任一誤用他軸、倍率改為相乘、刻度改為累加、取位前不消去尾差,各使對應案轉紅.

## R18 各模型之個別設定

- 個別設定之標註文字(`mesh.labelText`)、標註顯隱(`mesh.labelVisible`)、顏色、字級、字型(`mesh.labelStyle`)存於模型本身,標註重建時(加入模型、`resetView`)沿用;不以索引另存對照表.模型移除即隨之移除,更換為同名同網址之模型亦為預設.
- 保存設定後讀回之值而非傳入之值:瀏覽器不採用之樣式值不得取代原值.新增可個別設定之樣式時,經 `genSetMeshLabelStyle` 產生.
- 未設定過文字者為模型名稱,未設定過標註顯隱者依模型之顯隱.`setMeshVisible` 使標註隨模型顯隱並取代先前之標註設定,`setMeshLabelVisible` 只改標註;以後設定者為準.
- 首次正規化之前(標註尚未建立)設定之顯隱亦保存,於標註建立時套用;文字與樣式須讀回標註之值才保存,故此時呼叫者不動作.
- 模型之 `visible` 恆為布林值:寫入時判定(`isVisibleFlag`),不為布林值者不採用而沿用原值,`opt.debug` 為 `true` 時提示;新模型為 three 之預設 `true`.讀取端直接使用,不得再各自寫 `!== false`、`=== true` 等判法.
- 盤點:`git grep -nE "visible (!==|===) (true|false)" -- src/js` 須無輸出.
- 測試與變異:不保存樣式、文字或顯隱,重建時不套用、保存傳入之值、移除寫入時之判定,各使對應案轉紅.

## R19 剖面面板

- 檔案:元件在 `src/components/slice/`(`SlicePanel` 為唯一之狀態持有者,以 `provide` 交給其下各元件);純計算在 `src/js/slicePanelCalc.mjs`;文字表在 `sliceTexts.mjs`,主題色在 `sliceThemes.mjs`.元件內不得另寫步進、刻度、範圍、排序之算式,亦不得寫死文字或顏色(陰影除外).`WThreejsVue.vue` 只負責選單項、停駐、寬度與事件轉發.
- 改動剖面只經 `atSlices.mjs` 之清單:面板以 `getSlicePanel(ev)` 取得內部通道(以 `WeakMap` 存放,不掛於 `getInst()` 之物件),其新增、修改、移除即公開方法之同一函數;公開方法無法表達者(一次改多個而只告知一次、改順序、拆開、拖曳過程之 `done: false`、含未定鍵之還原)亦經同一個 `operate` 告知.面板不另存一份清單,只持有最近一次讀得之副本.
- 同步:清單、樣式、文字、範圍、警告有變即經 `watch` 通知,面板於下一個微任務讀取一次.拖曳中者以拖曳所得為準,改名中者之草稿保留,其餘照程式所改者更新.警告屬於已算出之切面:更換模型時全部清除,隱藏期間位置改變者於下次繪製時清除,皆至重新顯示時才再判.有焦點之列被移除時,焦點移至下一列、上一列或群組之新增鈕,不落在 `body`.
- 復原只有一步,以清單之版本(`rev`)判斷期間有無他改:操作前後之版次恰差 1 才提供復原,告知途中由使用端另行改動者(差 2 以上)不提供,否則復原會抹掉該次改動;還原者含未定之位置與未明確給過之樣式,其後仍隨模型與 `sliceStyle` 改變.
- 步進為 10 之冪:`10^(floor(log10(x、y 範圍之較大者)) - 3)`.拖曳所得取至步進之倍數,回到按下處即為原值;鍵盤以現值加減步進,再消去浮點尾差.顯示值即實際值,不另取整.
- 刻度與標記共用同一條軸(`.w-threejs-slice-axis`,左右界相同)與同一個 `getTrackRange`;不得各自以像素推算.
- 版面:列高、欄寬、分界寬度(560)、最小寬度(300)、預設寬度(420)為固定值;左側兩角之起點為選單與圖例之右緣加間距.清單內容之寬度直接給面板寬度(停駐左側者減去把手之寬),不取捲動面板之內容寬(其量得原生捲軸寬度之前會暫時較寬).
- 寬度把手與清單捲軸不得重疊:停駐左側者把手在右緣,清單自右緣讓出把手之寬(`gapHandle`,12),捲軸在把手內側;停駐右側者把手在左緣,原即不重疊.兩側之列寬相同.把手不在捲動區內,其上之滾輪由 `onWheelWidth` 代為捲動清單.改版面者以 `elementFromPoint` 逐像素確認兩者各自完整可按.
- 指標拖曳一律用 `domDragPointer`,掛在面板根節點一次,以 `data-w-threejs-slice-drag` 分辨標記、握把、寬度把手;非主要按鍵不起始.元件移除時清除,進行中之標記拖曳視同放開.滑桿(`SliceNum.vue`)之值由瀏覽器更新,仍以它辨識同一指標之按下與結束;`cancel` 一律還原.不自行監聽 `pointerup`、`pointercancel`.
- 拖曳中之 Esc 一律用 `watchEsc.mjs`:掛在 `window` 捕獲階段,按一次、放開、取消、移除、視窗失去焦點,任一發生即卸除,不得留下會攔截他處按鍵之監聽.
- 拖曳標記之界限於每次移動時以當時之另一端、傾斜軸高程與剖面範圍重算,不用按下時所得者;放開時亦以當時之界限為準.
- 凡可輸入文字之處,其按鍵處理(含外層以冒泡收到者)於 `isComposing` 時一律不動作.新增文字欄者,以真輸入法事件按 Esc 與 Enter 各驗一次.
- 鍵盤:列層與控制項層兩層焦點,每個群組之清單只有一個 Tab 停點;Esc 一次只做一項(彈窗、離開控制項層、收起編輯區),不關閉面板.新增控制項時須給 `:tabindex="tabindex"`,否則 Tab 停點隨片數增加.
- 彈窗之開合以自己之布林值控制,不用 `WPopup` 內容插槽所給之 `funHide`(`w-component-vue` 2.5.125 起兩者作用相同;先前之版本不回報 `input`,綁 `v-model` 者會停在 `true` 而使下一次點擊無反應).
- 關閉鈕於放開 Enter 時才關閉:關閉後焦點交給左側選單,而選單項於放開 Enter 時觸發;若於按下時關閉,同一次按鍵會再開啟面板.其他會把焦點移到面板外之按鈕亦同.
- 使用端可能於 `change-slices`、`change-slice-panel` 之處理函數內關閉面板、移除或銷毀元件、改動清單.凡改動清單或面板狀態之後才執行之步驟(移動焦點、捲動、取某列),先判該元素或該列是否仍在;須用之參照於告知前取得.目標已不在者以 `SlicePanel.vue` 之 `focusAt(種類, 列序)` 移至同位置之列,無列者移至群組之新增鈕;關閉面板後選單沒有剖面項者移至選單第一項.新增此類步驟者,於 `e2e-slice-panel` 之「使用端於告知中…」各案加一種操作.
- 顏色:新增之前景與底色組合須列入 `unit-slice-panel-calc` 之對比表(文字 4.5,圖示、邊框、標記、焦點框 3;半透明之底色分別疊白與黑計).標記疊在等分範圍上不靠顏色分辨,以 2 px 外框線辨識.
- 文字:新增者於 `sliceTexts.mjs` 加一列,並於 `test/tools/sliceWants.mjs` 之獨立預期表與 README 各加一列.
- 已知限制:更換文字表而兩種名稱範本相同者,後者改取未使用之號碼,改回後不恢復原號碼;名稱之號碼不是識別,識別為 `id`(README 已寫明).
- 盤點:①`git grep --untracked -nE "#[0-9a-fA-F]{3,8}\b|rgba?\(" -- src/components/slice` 只列 `SlicePanel.vue` 之陰影 2 處;②`git grep --untracked -nE "addEventListener|setTimeout|setInterval" -- src/components/slice src/js/watchEsc.mjs` 只列 `watchEsc.mjs` 2 處;`git grep --untracked -nE "watchEsc\(|domDragPointer\(" -- src/components/slice` 為 `SliceNum.vue`、`SlicePanel.vue` 各 1 處,各於拖曳結束與元件移除時呼叫所回傳之清除函數;③`git grep --untracked -nE "getSlicePanel\(" -- src` 之呼叫只列 `WThreejsVue.vue` 1 處.
- 對照(規格之每句 → 測試):見三個測試檔之案名所標之編號.

## R20 重繪出口與簡化模型之界線

- 簡化模型(`atLod.mjs`)只在 `plot3d.mjs` 之 `draw()` 內、於移動中之自動重繪時代替完整模型,畫完該次即換回:`mesh.geometry` 在 `draw()` 以外恆為完整模型.對外之 `render()`、WebGL 內容復原後之重畫、點選、範圍、剖面之計算、事件內容一律為完整模型.切面不簡化.
- 移動判定只有 `createMoveState.mjs` 一處,只讀控制器之 `controlstart`、`control`、`controlend` 事件、`update()` 之回傳值與 `currentAction`,不自行計算滑鼠鍵與觸控:
  - 開始:`controlstart` 或 `control`(滾輪只發後者).
  - 結束:未按住,且該格 `update()` 回 `false`;該格以完整模型畫一次.按住不動仍為移動中,期間因設定改變而重繪者仍用簡化模型.
  - 不得以控制器之 `active` 或兩次重繪之間隔判定.起始、程式設定視角、`resetView`、改尺寸不算移動.
  - 重建控制器時歸為靜止並重掛監聽;視窗失去焦點、指標被系統取消者視為放開,失去焦點時另以控制器之 `cancel()` 放掉所留之指標(不放掉者,其後改按他鍵並放開時不發 `controlend`,狀態停在按住);自動旋轉期間為移動中.
- 移動中標註不重排前後次序(`rendererLabels.sortObjects`),停止後之該次恢復.停止後之畫面與停用簡化者逐像素相同.
- 平移動作(`currentAction` 含 `OFFSET`、`TOUCH_OFFSET`、`TOUCH_DOLLY_OFFSET`)按住期間 `draggingSmoothTime` 為 0.02,放開、取消、失去焦點、重建控制器後皆為 0.125;其他動作一律 0.125.新增含平移之動作綁定時一併加入該集合.
- 精簡繪圖(`useLiteRender`)只於建立繪圖器時決定,只影響邊緣平滑與簡化模型之預設;是否為軟體繪圖由 `isSoftwareGl.mjs` 判定,同一頁只判定一次,不能建立 WebGL 者不沿用其結果.
- `getRenderStats().lod` 指該次有顯示中之模型以簡化模型畫出,模型皆隱藏者為 `false`.簡化於完整模型畫出之後才開始,算完之前移動者畫完整模型;不能簡化(無執行緒、不允許 WebAssembly、任一軸之任一端改變逾範圍盒對角線之 1%、所餘過少)者移動中畫完整模型,不發警告.
- 釋放:模型移除或取代、停用、銷毀時立即釋放其簡化模型並終止計算中之執行緒.簡化模型為另一份幾何,不與完整模型共用緩衝;不得以更換完整模型之索引代替(釋放時只移除當下掛著之緩衝).
- 常數於 `plot3dOpts.mjs` 之 `confLod`、`confMove`、`confWorker`,數值之依據見 `sgud/exp/experience.md`〈背景執行緒載入與精簡繪圖(th1542h)〉.
- 盤點:`git grep --untracked -nE "lods\.draw\(|sortObjects|draggingSmoothTime" -- "src/js/*.mjs"` 之 `lods.draw(` 與 `sortObjects` 各 1 處(`draw()`),`draggingSmoothTime` 1 處(`createMoveState.mjs`).
- 瀏覽器測試以軟體繪圖執行,不指定即自動精簡:驗完整繪圖者(R07、R08、`e2e-slice*`)須明確給 `useLiteRender: false`.
- 測試與變異:停止後不換回完整模型、改以 `active` 判定、不聽 `control`、重建控制器後不歸為靜止、自動旋轉不算移動、不處理失去焦點、`render()` 依移動狀態畫、`useMoveLod` 為 `false` 仍產生、更換模型不釋放、標註次序不恢復、精簡仍開邊緣平滑、平移不改平滑時間,於 `unit-lod` 與 `e2e-lite` 各使對應案轉紅;加入模型後未更新沿用之簡化模型、重建控制器後仍算按住、中止後之拒絕未接、同時簡化之個數不受限,於 `unit-lod` 各使對應案轉紅(2026-12-28).

## R21 背景執行緒之產物與原始檔同步

- 原始檔為 `src/js/workerLoad.mjs`(解析、剔除、合併頂點)與 `src/js/workerLod.mjs`(簡化),產物為同名之 `.wk.umd.js`,只由 `node toolg/gDistRollupWorkerFuncs.mjs` 產生,不手改;產製失敗須以非 0 結束.兩者分開:簡化程式庫於匯入當下即啟動 WebAssembly,合為一個則不允許者連載入也不能用.
- 改動原始檔或其匯入者(`calcStl`、`calcVtp`、`calcMesh`、`parseStl`、`parseVtpText`、`readVtpPieces`、`decodeVtpArray`、`weldArrays`),或升級 three、vtk.js、w-package-tools 後,須重新產製並一併提交.
- 產物不列入 eslint 之檢查範圍(`npx eslint --ignore-pattern "*.wk.umd.js"`).
- 測試:`unit-worker-build` 於暫存處重新產製後與版控內者逐字比對;並以植入之原始檔改動確認比對會轉紅,植入語法錯誤者離開碼須非 0.產物缺少函數者由 `unit-worker-load` 之兩條路比對轉紅.

## R22 主執行緒之匯入界線

- 主執行緒之模組不得匯入 `meshopt_simplifier`、`workerLoad.mjs`、`workerLod.mjs`:簡化程式庫於匯入當下即啟動 WebAssembly,頁面之安全性原則不允許者即有未處理之拒絕.產物只以動態匯入載入,用到時才取.
- 盤點:`git grep --untracked -nE "meshopt_simplifier|workerLoad|workerLod" -- "src/js/*.mjs"`,`meshopt_simplifier` 只列 `workerLod.mjs`;兩個產物之匯入只在 `createLoadCalc.mjs` 與 `atLod.mjs`.

## 改動範圍 → 測試對照

| 改動範圍 | 須跑 |
|---|---|
| `package.json` 之 three/vtk.js/camera-controls、`package-lock.json` | 全套 `npm test`,並依 R08 做視覺回歸(含兩版發布包封閉集比對、合成 VTP 頁與雜湊) |
| `test/tools/visual*.mjs`、`vtp*.mjs`、`vtkClosureDiff.mjs` | `node --check` 各檔,並於下次升版時依 R08 實跑;改動 `visualCompare.mjs` 後須以改前版(`git show HEAD:<路徑>` 存於 `./tmp/`)對同輸入逐鍵比對 `summary.json` 與並排圖逐像素:同版兩輪、少一檔、多一檔(兩個方向)、改一像素、改尺寸、只改 alpha、改一個 5×5 區塊、多變異並存、`sbs=0`;改動 `visualShots.mjs` 後須新版連拍兩輪 0 差異、與改前版同輸入比對 0 差異,並以含清單外請求之測試頁驗違規仍被記錄,另以停用 3D API 之副本驗 WebGL 探針報錯而不截圖;`visualCompare.mjs` 另以含損毀 PNG 之輸入驗拋錯後不殘留 `_sbs_stage`,並以下列邊界輸入對改前版逐項比對:兩邊皆空夾、輸入為檔案、副檔名大寫、兩邊同一夾、輸出夾連跑兩次之殘留、檔名僅大小寫不同(前五項新舊同;末項新版報錯)(2026-12-13 驗過,見 `sgud/exp/experience.md`) |
| `test/e2e-render-smoke.test.mjs` | 全套 `npm test`,並於測試檔副本植入變異各跑一次(色改藍、拖曳不移動、頁內差異門檻與顏色計數改為永不成立),預期對應案轉紅(2026-12-13 驗過,見 R07) |
| `src/js/plot3d.mjs`(renderer、重繪、動畫、相機、控制、銷毀) | `unit-three-vtk-api`(R02)+ `unit-plot3d-runtime` + `e2e-render-smoke` |
| `src/js/plot3d.mjs` 之座標軸、`calcCsr`,`atTransform.mjs`、`getCsrdFromMeshs.mjs` | `unit-plot3d-axis` + `unit-plot3d-original` + `unit-plot3d-runtime` + `unit-slice-runtime`(標註)+ `unit-weld` + `e2e-render-smoke`,並依 R08 做視覺回歸(R13、R17) |
| `src/js/createGuard.mjs`,`plot3d.mjs` 之事件發送、公開方法之步驟次序 | `unit-plot3d-listener` + `unit-plot3d-runtime` + `unit-component-opts` + `unit-slice-panel`(`change-slices` 之佇列)(R12) |
| `src/js/plot3d.mjs` 之 `setMesh*` 與模型標註 | `unit-plot3d-runtime`(各模型之個別設定)+ `e2e-render-smoke`(R18) |
| `src/js/plot3dOpts.mjs`、`plot3d.mjs` 之讀取與 `set*` 或點選 | `unit-plot3d-opts`、`unit-plot3d-runtime`、`unit-component-opts`、`e2e-render-smoke`,並依 R08 做視覺回歸 |
| `src/js/at*.mjs`、`getCsrdFromMeshs.mjs`、`addStl.mjs`、`parseStl.mjs` | `unit-three-vtk-api`(R04、R05)+ `unit-stl-load` + `unit-weld`(平移縮放)+ `unit-mesh-input` + `unit-plot3d-runtime`(空模型之範圍與標註只在此驗)+ `e2e-render-smoke` |
| `src/js/loadVtpAsGeometry.mjs`、`parseVtpText.mjs`(`parseStl` 亦用其讀數函數)、`readVtpPieces.mjs`、`decodeVtpArray.mjs`、`calcMesh.mjs`、`calcStl.mjs`、`calcVtp.mjs`、`bufferToGeometry.mjs`、`arraysToGeometry.mjs`、`weldArrays.mjs`、`loadArrayBuffer.mjs`、`addVtp.mjs` | 先重新產製背景執行緒之產物(R21);`unit-worker-build` + `unit-worker-load` + `unit-vtp-load` + `unit-stl-load` + `unit-weld` + `unit-three-vtk-api`(R05、R06)+ `unit-mesh-input` |
| `src/js/workerLoad.mjs`、`createWorkerRunner.mjs`、`createLoadCalc.mjs`、`toolg/gDistRollupWorkerFuncs.mjs`,`w-package-tools` 升版 | 重新產製(R21);`unit-worker-build` + `unit-worker-load` + `unit-plot3d-runtime` + `e2e-lite`(R13、R21) |
| `src/js/workerLod.mjs`、`atLod.mjs`、`createMoveState.mjs`、`isSoftwareGl.mjs`,`plot3d.mjs` 之 `draw()`、`update()` 與控制器之建立,`camera-controls` 升版 | `unit-lod` + `unit-worker-build` + `unit-plot3d-runtime` + `e2e-lite` + `e2e-render-smoke`(R20、R22) |
| `src/js/plot3d.mjs`、`WThreejsVue.vue` 之載入、中止、提示 | `unit-plot3d-runtime` + `unit-component-opts` + `e2e-render-smoke` |
| `src/js/normSlices.mjs`、`sliceMesh.mjs`、`atSlices.mjs`,`plot3d.mjs` 與 `WThreejsVue.vue` 之剖面接線,`w-gis` 升版 | `unit-slice-opts` + `unit-slice-mesh` + `unit-slice-runtime` + `e2e-slice` |
| `src/components/slice/`、`src/js/slicePanelCalc.mjs`、`sliceTexts.mjs`、`sliceThemes.mjs`、`watchEsc.mjs`、`atSlices.mjs` 之面板通道,`w-component-vue` 或 `wsemi` 升版 | `unit-slice-panel-calc` + `unit-slice-panel` + `unit-watch-esc` + `e2e-slice-panel`(R19) |
| `src/js/copyOpt.mjs`、元件之 `optNow` | `unit-copy-opt` + `unit-component-opts` + `unit-slice-runtime`(元件) |
| `src/components/WThreejsVue.vue`、選單/圖例/樣式 | `unit-component-opts` + `e2e-render-smoke`,並以 R08 目視代表頁 |
