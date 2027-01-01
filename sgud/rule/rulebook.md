# 規則帳本

本檔為套件設計與開發階段之規則帳本(藍圖),為要求程式碼須長成什麼樣,或由規格產出之測試(項目/說明/流程)有哪些,包含軸、單一擁有者、已知限制、破壞性變更紀錄,以及對應是哪些測試檔案或指令等,由agent自行編列、擴充與維護.當前已做到哪些記於`sgud/state/state.md`.過長時依類型拆為`rulebook_<類型>.md`,本檔只留索引.

## 分冊索引

2026-12-30 起依類型分冊(只搬移,條號、節號、標題與內容不變).他處所引之「rulebook.md 之某條」依下表找到所在之檔.新增時編號續用、寫入所屬分冊,並更新本表.

| 檔 | 內容 | 條號或節 |
|---|---|---|
| `rulebook.md`(本檔) | 索引、R10 設定鍵只在設定表定義一次、改動範圍 → 測試對照 | 〈索引〉、R10、〈改動範圍 → 測試對照〉 |
| `rulebook_upgrade.md` | 破壞性變更紀錄；R01 宣告與版本；R02 已移除之 API；R03–R06 單元規則；R07 真瀏覽器渲染煙霧；R08 升版視覺回歸程序；R09 不直接匯入未宣告之相依 | R01～R09 |
| `rulebook_render.md` | R11 選單與圖例之疊放及顯示開關；R12 重繪出口；R17 顯示給人看之座標；R18 各模型之個別設定；R20 重繪出口與簡化模型之界線；R24 所接住之錯誤之提示出口 | R11、R12、R17、R18、R20、R24 |
| `rulebook_load.md` | R13 載入；R21 背景執行緒之產物與原始檔同步；R22 主執行緒之匯入界線；R23 下載失敗之錯誤內之網址 | R13、R21～R23 |
| `rulebook_slice.md` | R14 剖面之元素與套用；R15 計算與繪製；R16 更新時機與釋放；R19 剖面面板 | R14～R16、R19 |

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
| R10 | 設定鍵只在設定表定義一次;初始化與更新共用同一套檢測;起始視角;點選只收主要按鍵與主要指標 | `test/unit-demo-page.test.mjs`(圖示字型)、`test/unit-calc-camera-view.test.mjs`(起始視角)、`test/unit-plot3d-opts.test.mjs`、`test/unit-plot3d-runtime.test.mjs`、`test/unit-component-opts.test.mjs`、`test/unit-mesh-input.test.mjs`、`test/e2e-render-smoke.test.mjs`(設定更新與點選) |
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
| R23 | 下載失敗之錯誤只帶網址之來源與路徑,不附回應物件 | `test/unit-mask-url.test.mjs` |
| R24 | 所接住而沒有呼叫端可交出之錯誤只經 `logDiag` 提示:預設只有固定文字與錯誤類型;元件與 `src/js` 不直接使用 `console` | `test/unit-log-diag.test.mjs`、`test/unit-plot3d-runtime.test.mjs`、`test/unit-plot3d-listener.test.mjs`、`test/unit-slice-runtime.test.mjs` |

## R10 設定鍵只在設定表定義一次

- 規則:凡 `opt` 之設定鍵(`plot3d` 層 92 鍵;元件層之數值鍵 `width`、`height`、`menuYShift`、`legendHeight`、`legendHeightMax`、顏色鍵 `legendBackgroundColor` 與剖面面板之 10 鍵)於 `src/js/plot3dOpts.mjs` 各有一列(鍵名、種類、預設值、範圍);三軸同名鍵由 `rowsAxis` 一組列產生.`plot3d` 初始化以 `readPlot3dOpts` 讀表,每個 `set*` 以 `normPlot3dOpt` 正規化後才做原更新動作;元件層以 `normCompOpt`.未給、`null`、`undefined`、刪鍵、種類不合、超出範圍一律取預設;數字收數字字串(`isenum`),整數收整數字串(`iseint`).物件類之鍵(種類 `obj`)以子鍵之列為範圍,逐子鍵套用同一規則;陣列類之鍵(種類 `arr`)只判是否為陣列,元素由使用處正規化(R14);元素限於固定清單者用種類 `list`,濾除未知與重複者,次序依清單.新增鍵須同時:表加一列、`unit-plot3d-opts` 之獨立預期表加一列、元件 `@vue-prop` 寫範圍;座標軸鍵之 `set*` 由表產生,不手寫.
- 顏色鍵分兩類:會被 wsemi `color` 解析者用種類 `color`(解析拋錯即無效,取預設,不得使初始化失敗);只寫入 CSS 者(`labelTextColor`、座標軸之標題與刻度文字顏色)用種類 `str`,不檢測.站點全集:`backgroundColor`、`lightAmbientColor`、`lightPointColor`、`lightDirectionColor`、三軸各 `LineColor`／`TickLineColor`／`GridLineColor`、`legendBackgroundColor` 共 14 鍵.`items[].color` 不入表,以同檔之 `normMeshColor` 判定,未給或無法解析取 `'#fff'`.新增會被解析之顏色鍵時種類須為 `color`.
- 刻意不入表:容器尺寸之讀取(`gs`)、`domPanel`、`signal`、`onMeshs`、`onProg`(元件交給 `plot3d` 之中止訊號、換上新模型時之回呼、首次載入之進度回呼,非使用端設定)、方法選項(`renderNow`、`onlyVisible`、`resetCamera`)、mesh 層之 `set*`(`setMeshColor`、`setMeshLabelText` 等,非 `opt` 設定鍵)、元件之字串與真布林鍵(原有單一讀取處).
- 點選:只收 `button === 0` 且 `isPrimary` 之按下與放開,放開之 `pointerId` 須等於按下者;非主要指標(第二指)按下即清除起點;移動超過 5 px 不發.
- 盤點指令:①`git grep -nE "\b(isnum|ispint|isp0int|cdbl|cint)\b" -- src/js` 須無輸出;②`git grep -nE "get\(opt, *'" -- src/js/plot3d.mjs` 只列 `domPanel`、`signal`(2 處)、`onProg`、`onMeshs`、`renderNow`、`onlyVisible`(2 處)、`resetCamera` 共 9 處(8 行,起始載入之一行含 `signal` 與 `onProg`);③`git grep -n "normCompOpt(" -- src/components/WThreejsVue.vue` 列出元件層 16 處,每鍵 1 處(匯入另計).
- 站點全集(2026-12-28):`plot3d.mjs` 之初始化讀取 92 鍵(全部經表)、設定用 `set*` 88 個(含剖面之 `setSliceStyle`、`setSliceTexts` 與 `setOptSlices`,後者之元素由 `normSlices` 正規化)(54 個座標軸者由表產生;31 個非座標軸者逐個呼叫 `normPlot3dOpt`,含 `setCameraViewAngle`;`cameraPos`、`labelText*` 四鍵與只在初始化時讀取之 `useLiteRender` 無 `set*`;另 8 個 mesh 操作之 `set*` 不屬設定鍵)、元件層 5 個數值鍵、1 個顏色鍵與剖面面板之 10 鍵;`addStl`／`addVtp` 之 `opacity` 以 `isenum(…, { use: 'ratio' })`.
- 元件對 `opt` 之讀取只有一處:計算屬性 `optNow`,以 `src/js/copyOpt.mjs` 逐層逐鍵複製,讀取拋錯之鍵視為未給(陣列之元素為 `undefined`),其餘鍵照常;元件內其他各處一律讀 `optNow`.盤點:`git grep -nE "vo\.opt\b|this\.opt\b|'opt'" -- src/components/WThreejsVue.vue` 只列 1 處.測試:`test/unit-copy-opt.test.mjs` 與 `test/unit-slice-runtime.test.mjs`([介-1]).
- 起始視角:`cameraPos`、`cameraAzimuthAngle`、`cameraPolarAngle` 三鍵於表內之預設皆為 `null`(未給),由 `calcCameraView.mjs` 一處換為位置與角度:給 `cameraPos` 者角度取自原點看向該處之方向,三者皆未給者為位置 [1,1,1]、方位角 130、極角 50;給了任一角度者該軸以角度為準.起始、`setCameraViewAngle` 之無效值、重建控制器、`resetView` 皆用同一份結果,不得另寫 130 與 50.盤點:`git grep --untracked -nE "viewIni|\b(130|50)\b" -- src/js/plot3d.mjs` 之 130、50 不得作為角度.
- 圖示鍵(`menu*Icon`)收 SVG 路徑或字型圖示之類名;後者須由頁面自行載入該字型之樣式表.本套件之三個頁面(`public/index.html`、`toolg/gDistApp.mjs`、`toolg/gExtractHtml.mjs`)所載入之樣式表須相同(`unit-demo-page`).
- 初始化失敗之提示不受 `debug` 控制,只有固定文字與錯誤類型(內容由 `error` 事件交出);其他所接住之錯誤見 R24.
- `debug`、`funLog` 與 `logDetail` 不入表,於每次提示時讀取現值:圖台之 `warn` 不得於初始化時取用一次後沿用;元件交給圖台者為讀取 `optNow` 之存取器.

## 改動範圍 → 測試對照

| 改動範圍 | 須跑 |
|---|---|
| `package.json` 之 three/vtk.js/camera-controls、`package-lock.json` | 全套 `npm test`,並依 R08 做視覺回歸(含兩版發布包封閉集比對、合成 VTP 頁與雜湊) |
| `test/tools/visual*.mjs`、`vtp*.mjs`、`vtkClosureDiff.mjs` | `node --check` 各檔,並於下次升版時依 R08 實跑;改動 `visualCompare.mjs` 後須以改前版(`git show HEAD:<路徑>` 存於 `./tmp/`)對同輸入逐鍵比對 `summary.json` 與並排圖逐像素:同版兩輪、少一檔、多一檔(兩個方向)、改一像素、改尺寸、只改 alpha、改一個 5×5 區塊、多變異並存、`sbs=0`;改動 `visualShots.mjs` 後須新版連拍兩輪 0 差異、與改前版同輸入比對 0 差異,並以含清單外請求之測試頁驗違規仍被記錄,另以停用 3D API 之副本驗 WebGL 探針報錯而不截圖;`visualCompare.mjs` 另以含損毀 PNG 之輸入驗拋錯後不殘留 `_sbs_stage`,並以下列邊界輸入對改前版逐項比對:兩邊皆空夾、輸入為檔案、副檔名大寫、兩邊同一夾、輸出夾連跑兩次之殘留、檔名僅大小寫不同(前五項新舊同;末項新版報錯)(2026-12-13 驗過,見 `sgud/exp/experience.md`) |
| `test/e2e-render-smoke.test.mjs` | 全套 `npm test`,並於測試檔副本植入變異各跑一次(色改藍、拖曳不移動、頁內差異門檻與顏色計數改為永不成立),預期對應案轉紅(2026-12-13 驗過,見 R07) |
| `src/js/plot3d.mjs`(renderer、重繪、動畫、相機、控制、銷毀) | `unit-three-vtk-api`(R02)+ `unit-plot3d-runtime` + `e2e-render-smoke` |
| `src/js/plot3d.mjs` 之座標軸、`calcCsr`,`atTransform.mjs`、`getCsrdFromMeshs.mjs` | `unit-plot3d-axis` + `unit-plot3d-original` + `unit-plot3d-runtime` + `unit-slice-runtime`(標註)+ `unit-weld` + `e2e-render-smoke`,並依 R08 做視覺回歸(R13、R17) |
| `src/js/calcCameraView.mjs`,`plot3d.mjs` 之相機建立與改尺寸 | `unit-calc-camera-view` + `unit-plot3d-runtime`(改變尺寸、起始視角)+ `unit-plot3d-opts` + `e2e-lite`([R10])+ `e2e-slice`([R12]) |
| `public/index.html`、`toolg/gDistApp.mjs`、`toolg/gExtractHtml.mjs` | `unit-demo-page` |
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
| `src/js/logDiag.mjs`,元件與 `src/js` 內任何 `catch` 之提示 | `unit-log-diag` + `unit-plot3d-runtime` + `unit-plot3d-listener` + `unit-slice-runtime` + `unit-component-opts`(R24) |
| `src/js/maskUrl.mjs`,`addStl.mjs`、`loadVtpAsGeometry.mjs`、`loadArrayBuffer.mjs` 之錯誤 | `unit-mask-url` + `unit-three-vtk-api`(R05)+ `unit-vtp-load`(下載)(R23) |
| `src/js/copyOpt.mjs`、元件之 `optNow` | `unit-copy-opt` + `unit-component-opts` + `unit-slice-runtime`(元件) |
| `src/components/WThreejsVue.vue`、選單/圖例/樣式 | `unit-component-opts` + `e2e-render-smoke`,並以 R08 目視代表頁 |
