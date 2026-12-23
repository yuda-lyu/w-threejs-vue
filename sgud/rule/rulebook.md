# 規則帳本

本檔為套件設計與開發階段之規則帳本(藍圖),為要求程式碼須長成什麼樣,或由規格產出之測試(項目/說明/流程)有哪些,包含軸、單一擁有者、已知限制、破壞性變更紀錄,以及對應是哪些測試檔案或指令等,由agent自行編列、擴充與維護.當前已做到哪些記於`sgud/state/state.md`.過長時依類型拆為`rulebook_<類型>.md`,本檔只留索引.

## 索引

| 規則 | 主題 | 測試 |
|---|---|---|
| R01 | three、@kitware/vtk.js 宣告與已安裝版本一致,且不低於本輪目標 | `test/unit-three-vtk-api.test.mjs` R01 |
| R02 | 程式碼不使用已移除或遷移指南要求處理之 API | 同檔 R02 |
| R03 | 本套件呼叫之 three／camera-controls 生命週期 API 仍存在 | 同檔 R03 |
| R04 | 場景元件之建立與釋放(光源、輔助軸、網格、線、群組、場景) | 同檔 R04 |
| R05 | STL 載入(`addStl`) | 同檔 R05 |
| R06 | VTP 載入(vtk.js 讀取、三角化、轉 `BufferGeometry`) | 同檔 R06 |
| R07 | 真瀏覽器渲染煙霧:起頁、畫布尺寸、色彩、互動、銷毀釋放 WebGL、再掛載 | `test/e2e-render-smoke.test.mjs` |
| R08 | 升版視覺回歸程序(並排比對,不新增標準圖) | 程序(見該條) |
| R09 | 測試與工具不直接匯入未宣告之相依 | 盤點指令(見該條) |
| R10 | 設定鍵只在設定表定義一次;初始化與更新共用同一套檢測;點選只收主要按鍵與主要指標 | `test/unit-plot3d-opts.test.mjs`、`test/unit-plot3d-runtime.test.mjs`、`test/unit-component-opts.test.mjs`、`test/unit-mesh-input.test.mjs`、`test/e2e-render-smoke.test.mjs`(設定更新與點選) |

## 破壞性變更紀錄(相依升級對本套件之影響)

| 日期 | 升級 | 對外 API | 結論 |
|---|---|---|---|
| 2026-11-09 | three 0.185.1→0.187.0;@kitware/vtk.js 36.5.2→38.0.4 | 無改變 | 見 R02 之站點全集;視覺回歸 0 差異 |
| 2026-12-12 | @kitware/vtk.js 38.1.1→38.2.2(three 不變) | 無改變 | 兩發布包除 `.map` 外僅 11 個檔不同(`HalfFloat`、`ImageMarchingCubes` 各含 `.d.ts`,另 `PLYWriter`、`MTLReader`、`OBJWriter`、`OrientationMarkerWidget`、`OpenGL/Texture`、`WebGPU/Texture`、`package.json`),皆不在本套件所用 `XMLPolyDataReader`、`TriangleFilter` 之相對 import 封閉集(43 檔)內;依賴宣告無變動;重編 UMD 與升版前逐位元組相同;視覺回歸 53 張(含合成 VTP 四種編碼)0 差異;VTP 解析雜湊逐位相同 |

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
| `setModelTransformMatrix` | vtk.js 37(改 column-major) | 未使用 | vtk.js 僅用於讀 VTP 與三角化,不用相機 |
| `getColorTexture`、`setAverageIPScalarRange`、`vtk-lite`、`Point` 型別 | vtk.js 38 | 未使用 | — |

使用中且已驗證仍存在之 API(R03、R04):`WebGLRenderer`(`setSize`、`dispose`、`forceContextLoss`)、`Timer`、`Fog`、`PerspectiveCamera`、`OrthographicCamera`、`Raycaster`、`MOUSE`、`Color`、`Group`、`MeshLambertMaterial`、`DoubleSide`、`BufferGeometry`／`BufferAttribute`、`Line`／`LineBasicMaterial`、`AmbientLight`／`DirectionalLight`／`PointLight`(及其 `dispose`)、`AxesHelper`／`GridHelper`(及其 `dispose`)、`three/addons/loaders/STLLoader.js`、`three/addons/renderers/CSS2DRenderer.js`、vtk.js `IO/XML/XMLPolyDataReader.js` 與 `Filters/General/TriangleFilter.js`.

注意:three 0.187 中 `async dispose()` 屬 WebGPU 之 `renderers/common/Renderer.js`;本套件用之 `WebGLRenderer.dispose` 仍為同步(`WebGLRenderer.js` 之 `this.dispose = function`),銷毀流程中其後立即呼叫之 `forceContextLoss()` 順序無須改動(R07 銷毀案驗證 context 確實釋放;移除 `forceContextLoss` 之變異使該案轉紅).

## R03–R06 單元規則(`test/unit-three-vtk-api.test.mjs`)

- R03:`WebGLRenderer` 為類別(其方法掛於實例且需 WebGL,於 R07 驗證)、`Timer` 可 `update/getDelta/dispose`、其餘類別存在、`CameraControls.install({ THREE })` 可執行、`CSS2DObject` 與 `STLLoader` 可由 `three/addons` 載入.
- R04:光源/輔助軸/網格/線之建立參數(位置、強度、距離、衰減、顏色、可見性、軸長、網格範圍與位移)與 `dispose*` 後自場景移除;`disposeGroup`、`disposeScene` 釋放 geometry 與 material(以 `dispose` 事件計數).
- R05:二進位 STL 解析(頂點數、包圍盒);`addStl` 由 HTTP URL 載入,回傳雙面 `MeshLambertMaterial`、顏色依 rgba 字串、`opacity<1` 時 `transparent`、補齊包圍盒與包圍球.Node 無 `ProgressEvent` 全域,測試檔頂端補最小墊片(three `FileLoader` 回報進度時使用).
- R06:ASCII 與 binary(base64)之 VTP 解析結果相同;四邊形(連同三角形)三角化為 9 個索引;`vtkCellArrayToIndices` 之三角形/扇形展開/略過少於 3 點;無點、無多邊形、非 ArrayBuffer/TypedArray 輸入之錯誤訊息.

## R07 真瀏覽器渲染煙霧(`test/e2e-render-smoke.test.mjs`)

- 規則:以 `rollupFiles`(同 `toolg/gDistRollupComps.mjs` 之選項)把 `src/components/WThreejsVue.vue` 編為 UMD 至 `test/_tmp/e2e-render-smoke/`(測完刪除),以 `w-package-tools-e2e` 之 `launchBrowser`(確定性渲染旗標)加 SwiftShader 旗標(`--use-angle=swiftshader --use-gl=angle --enable-unsafe-swiftshader --ignore-gpu-blocklist`)headless 起頁.
- 案例(各於 `deviceScaleFactor` 1 與 2 執行,每案 fresh context):①起頁觸發 `init`、無頁面錯誤、畫布位元與 CSS 尺寸皆等於 `opt`、立方體以指定色呈現於深色背景(像素計數);②真滑鼠拖曳旋轉與滾輪縮放後畫面改變;③元件銷毀後畫布自 DOM 移除、舊畫布之 WebGL context 已丟失、無頁面錯誤,再掛載後可重新顯示.
- 設定更新與點選案(dpr 1,R10):①`axisXTickNum` 由 5 改為刪鍵後,X 軸刻度標籤數由 20 回到 44(4 側各 11);②`cameraFov` 設 `null` 後視角回到 35 度(由上傳至 WebGL 之投影矩陣反算,元件以 `setViewOffset` 上移視區中心故 m[5] 含 `1-m[9]` 因子);③左鍵點模型發一次 `click-mesh`,右鍵、中鍵、拖曳、雙指觸控皆不發(每個否定操作後接一次左鍵點擊作哨兵,單指輕點為觸控正對照).
- 同步方式:以 `init` 事件與 DOM 狀態為同步點,畫面穩定以共用函數 `captureStable`(`w-package-tools-e2e`;間隔 300 ms 連拍至相鄰兩張位元組相同,30 次仍未穩定即拋錯)判定;無固定延時作為唯一同步(銷毀後 1 秒觀察窗僅用於否定斷言)。像素統計(顏色接近目標色之像素數、兩張任一通道差 >16 之像素數)於頁內以 canvas 解碼 PNG 計算(`analyzePng`),本檔不匯入未宣告之 `pngjs`(見 R09).
- 限制:無 pixel 標準圖(視覺長相由 R08 於升版時比對);銷毀不發 `dispose` 事件為既有行為,故不以該事件為同步點.
- 變異證據(2026-11-09):移除 `plot3d.mjs` 之 `renderer.forceContextLoss()` → 銷毀案兩個 dpr 均轉紅(「銷毀後WebGL context應已釋放」),還原後全綠.
- 變異證據(2026-12-13,像素統計與穩定判定改共用函數後,於測試檔副本植入,各跑一次):立方體色改藍 → 案①③轉紅(4 案);拖曳不移動 → 案②轉紅(2 案);頁內差異門檻改為永不成立 → 案②轉紅(2 案);頁內顏色計數改為永不成立 → 案①③轉紅(4 案).頁內解碼與 `pngjs` 之統計對 53 張截圖(4 組顏色與相鄰兩張之差異數)逐值相同.

## R08 升版視覺回歸程序

規則:升級 three 或 vtk.js 時,於升版前先以現行安裝編出 UMD 至暫存夾並以 headless Chromium(軟體 WebGL;`launchBrowser` 預設旗標即可,2026-12-13 實測與加 SwiftShader 旗標之輸出逐像素相同)載入 `test-html/ex-*.html` 範例(CDN 之 vue/lodash/wsemi/w-jsonview-tree 與 STL 資源經 `createCdnLocal` 離線改由本機檔供應,CSS 與字型、polyfill 回空內容,清單外之請求一律中止並記為違規〔`_meta.json` 之 `violations`,有違規則結束碼為 1;`violations` 為累計值,多輪時後一輪含前輪,與改前同;清單由代表頁 HTML 靜態掃描網址而得,執行期才注入或寫法特殊〔如 `&amp;`〕之網址不在清單內即成違規而非靜默放行,須擴充掃描或 `cdnFile`〕,`../dist/` 改指暫存 UMD;啟動後先以探針確認可建立 WebGL context,不能者報錯結束,免前後版皆為空白畫面而被判為 0 差異),對代表性頁面(基本、mesh、標籤、光源三種、相機、輔助軸/網格、座標軸、圖例)各頁截初始與前三個按鈕之畫面;升版後重編並以相同程序再拍,逐像素比對並產並排圖目視.升版前同版須先連拍兩輪確認為決定性.不新增標準圖(`test/pics` 不存在).結論須記入該輪報告:場景、光影、尺寸有無異常;差異像素數與其成因.

- `test-html/` 為 `.gitignore` 之本機產物(`toolg/gExtractHtml.mjs` 自範例原始檔產出);本機無此夾時須先產出,否則截圖工具報檔案不存在.
- **範例頁不含 VTP**:`test-html/ex-*.html` 一百頁只載入 STL,上列截圖不經過 vtk.js;故須另加一張合成 VTP 頁(四種編碼並排:ASCII、base64 未壓縮、appended raw 未壓縮、appended raw zlib 壓縮,幾何含四邊形、五邊形、三角帶),並以 Node 側之雜湊比對(`vtpGeomHash`)佐證解析結果逐位相同.
- **視角變更用公開方法**(`getInst().setCameraViewAngle`)而非真滑鼠拖曳:拖曳後 `camera-controls` 之阻尼收斂隨幀時序,同版兩輪實測即有 292 像素(邊緣,通道差 ≤ 51)不同,不可作為比對依據;真滑鼠拖曳與滾輪由 R07 以語意斷言(畫面改變)驗證.
- **工具(入版控,不放 `./tmp/`)**:`test/tools/visualShots.mjs`(編 UMD、截圖;`--label`、`--stl-dir`、`--rounds`、`--out`;穩定判定為 `captureStable` 連續兩次之結果逐位元相同才算,即至少 4 張相同,未穩定者於 `_meta.json` 記 `settled: false`;STL 載入同步點以 `pollUntil` 等請求完成數)、`test/tools/visualCompare.mjs`(經 `compareImageDirs` 逐像素比對,差異者〔RGBA 不相同且尺寸相同〕寫並排圖 `sbs-<檔名>`〔A|B|差異遮罩〕,輸出 `summary.json`〔鍵:`dirA`、`dirB`、`nA`、`nB`、`nCompared`、`onlyA`、`onlyB`、`nIdentical`、`nDiffer`、`totalDiffPixels`、`differ[{file,diffPixels,maxChannelDelta,bbox,sbs}或{file,sizeDiff}]`,與 2026-12-12 以前之報告相容〕;全同者不產並排圖,第 5 參數已移除,傳入只印警告,代表性畫面直接取 `<dirA>/<檔名>`;任一資料夾不存在即報錯;比對中途拋錯〔如含損毀 PNG〕時暫存夾 `_sbs_stage` 亦清除;兩夾檔名僅大小寫不同者報錯〔`compareImageDirs` 以 `existsSync` 判存在,於 Windows 不分大小寫,不擋則 `foo.png` 對 `FOO.png` 被當同一檔比對而 `nB` 多算一筆,改前為 `onlyA`/`onlyB` 各一〕)、`test/tools/vtpGen.mjs`(合成 VTP)、`test/tools/vtpGeomHash.mjs`(VTP 解析雜湊)、`test/tools/vtkClosureDiff.mjs`(兩版 vtk.js 發布包自進入檔展開之封閉集逐檔比對);STL 範例取自 `w-demores` 發布包(`npm pack w-demores` 解壓後之 `res/model/stl`).指令範例:`node test/tools/visualShots.mjs --label before --stl-dir <STL夾> --rounds 2`;升版後同指令改 `--label after`;`node test/tools/visualCompare.mjs <out>/shots/before-r1 <out>/shots/after-r1 <out>/cmp`(先以 `before-r1` 對 `before-r2` 驗同版決定性,應 0 差異).
- 取兩版發布包比對:`npm pack @kitware/vtk.js@<舊>`、`@<新>` 解壓後 `node test/tools/vtkClosureDiff.mjs <舊package根> <新package根> <out.json>`;本套件用到之進入檔(XMLPolyDataReader、TriangleFilter)之封閉集內皆無差異者,可不改碼升版.

## R09 測試與工具不直接匯入未宣告之相依(以 `pngjs` 為例)

- 規則:`test/` 下之測試與工具不直接 `import` 未列於 `package.json` 之套件(`pngjs` 僅為 `w-package-tools-e2e` 之傳遞相依);圖像逐檔比對、截圖穩定判定、CDN 離線供應、瀏覽器啟動、輪詢等待一律經 `w-package-tools-e2e` 之共用函數(`compareImageDirs`、`captureStable`、`createCdnLocal`、`launchBrowser`、`pollUntil`),不自寫同類功能;需在測試內讀像素者,於瀏覽器頁內以 canvas 解碼(R07 之 `analyzePng`;`createImageBitmap` 帶 `colorSpaceConversion: 'none'`、`premultiplyAlpha: 'none'`).
- 盤點指令:`git grep -n "from 'pngjs'" -- test` 須無輸出.
- 站點全集(2026-12-13):`test/tools/visualCompare.mjs`(已套:原匯入 `pngjs`,改 `compareImageDirs`)、`test/e2e-render-smoke.test.mjs`(已套:原匯入 `pngjs`,改 `captureStable` 加頁內解碼)、`test/tools/visualShots.mjs`(已套:原不匯入 `pngjs`,但自寫三連拍雜湊穩定判定與 CDN 路由,改 `captureStable`、`createCdnLocal`、`pollUntil`).
- 刻意不套:`visualShots.mjs` 之 STL 載入同步點(以 `requestfinished` 計 `.stl` 完成數,頁面之 `init` 由頁面自行接收,無共用函數可取代;僅以 `pollUntil` 包裝等待).

## R10 設定鍵只在設定表定義一次

- 規則:凡 `opt` 之設定鍵(`plot3d` 層 87 鍵;元件層之數值鍵 `width`、`height`、`menuYShift`、`legendHeight`、`legendHeightMax`)於 `src/js/plot3dOpts.mjs` 各有一列(鍵名、種類、預設值、範圍);三軸同名鍵由 `rowsAxis` 一組列產生.`plot3d` 初始化以 `readPlot3dOpts` 讀表,每個 `set*` 以 `normPlot3dOpt` 正規化後才做原更新動作;元件層以 `normCompOpt`.未給、`null`、`undefined`、刪鍵、種類不合、超出範圍一律取預設;數字收數字字串(`isenum`),整數收整數字串(`iseint`).新增鍵須同時:表加一列、`unit-plot3d-opts` 之獨立預期表加一列、元件 `@vue-prop` 寫範圍;座標軸鍵之 `set*` 由表產生,不手寫.
- 刻意不入表:容器尺寸之讀取(`gs`)、`domPanel`、方法選項(`renderNow`、`onlyVisible`、`resetCamera`)、mesh 層之 `set*`(`setMeshColor`、`setMeshLabelText` 等,非 `opt` 設定鍵)、元件之字串與真布林鍵(原有單一讀取處).
- 點選:只收 `button === 0` 且 `isPrimary` 之按下與放開,放開之 `pointerId` 須等於按下者;非主要指標(第二指)按下即清除起點;移動超過 5 px 不發.
- 盤點指令:①`git grep -nE "\b(isnum|ispint|isp0int|cdbl|cint)\b" -- src/js` 須無輸出;②`git grep -nE "get\(opt, *'" -- src/js/plot3d.mjs` 只列 `domPanel`、`renderNow`、`onlyVisible`(2 處)、`resetCamera` 共 5 處;③`git grep -n "normCompOpt(" -- src/components/WThreejsVue.vue` 列出元件層 5 處(匯入另計).
- 站點全集(2026-12-22):`plot3d.mjs` 之初始化讀取 87 鍵(全部經表)、設定用 `set*` 84 個(54 個座標軸者由表產生;30 個非座標軸者逐個呼叫 `normPlot3dOpt`,含 `setCameraViewAngle`;`cameraPos`、`labelText*` 四鍵無 `set*`;另 8 個 mesh 操作之 `set*` 不屬設定鍵)、元件層 5 個數值鍵;`addStl`／`addVtp` 之 `opacity` 以 `isenum(…, { use: 'ratio' })`,`vtkPolyDataToBufferGeometry` 之 ArrayBuffer 以 `isab`.

## 改動範圍 → 測試對照

| 改動範圍 | 須跑 |
|---|---|
| `package.json` 之 three/vtk.js/camera-controls、`package-lock.json` | 全套 `npm test`,並依 R08 做視覺回歸(含兩版發布包封閉集比對、合成 VTP 頁與雜湊) |
| `test/tools/visual*.mjs`、`vtp*.mjs`、`vtkClosureDiff.mjs` | `node --check` 各檔,並於下次升版時依 R08 實跑;改動 `visualCompare.mjs` 後須以改前版(`git show HEAD:<路徑>` 存於 `./tmp/`)對同輸入逐鍵比對 `summary.json` 與並排圖逐像素:同版兩輪、少一檔、多一檔(兩個方向)、改一像素、改尺寸、只改 alpha、改一個 5×5 區塊、多變異並存、`sbs=0`;改動 `visualShots.mjs` 後須新版連拍兩輪 0 差異、與改前版同輸入比對 0 差異,並以含清單外請求之測試頁驗違規仍被記錄,另以停用 3D API 之副本驗 WebGL 探針報錯而不截圖;`visualCompare.mjs` 另以含損毀 PNG 之輸入驗拋錯後不殘留 `_sbs_stage`,並以下列邊界輸入對改前版逐項比對:兩邊皆空夾、輸入為檔案、副檔名大寫、兩邊同一夾、輸出夾連跑兩次之殘留、檔名僅大小寫不同(前五項新舊同;末項新版報錯)(2026-12-13 驗過,見 `sgud/exp/experience.md`) |
| `test/e2e-render-smoke.test.mjs` | 全套 `npm test`,並於測試檔副本植入變異各跑一次(色改藍、拖曳不移動、頁內差異門檻與顏色計數改為永不成立),預期對應案轉紅(2026-12-13 驗過,見 R07) |
| `src/js/plot3d.mjs`(renderer、相機、控制、銷毀) | `unit-three-vtk-api`(R02)+ `unit-plot3d-runtime` + `e2e-render-smoke` |
| `src/js/plot3dOpts.mjs`、`plot3d.mjs` 之讀取與 `set*` 或點選 | `unit-plot3d-opts`、`unit-plot3d-runtime`、`unit-component-opts`、`e2e-render-smoke`,並依 R08 做視覺回歸 |
| `src/js/at*.mjs`、`addStl.mjs` | `unit-three-vtk-api`(R04、R05)+ `unit-mesh-input` + `e2e-render-smoke` |
| `src/js/vtkPolyDataToBufferGeometry.mjs`、`addVtp.mjs` | `unit-three-vtk-api`(R06)+ `unit-mesh-input` |
| `src/components/WThreejsVue.vue`、選單/圖例/樣式 | `unit-component-opts` + `e2e-render-smoke`,並以 R08 目視代表頁 |
