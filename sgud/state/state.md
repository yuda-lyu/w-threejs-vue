# 現況(state)

本檔記當前已開發功能之最新狀態,只記現況不寫過程(過程見 `sgud/exp/experience.md`);藍圖(規則)見 `sgud/rule/rulebook.md`,兩者比對即知尚未做到者.

## 版本與相依(2026-12-12 驗證)

| 項 | 現況 |
|---|---|
| 套件版號 | 以 `package.json` 為準(版號、發布與 `dist/`、`docs/` 之產製不屬本檔,由發布流程處理) |
| three | `^0.187.0`(已安裝 0.187.0) |
| @kitware/vtk.js | `^38.2.20`(已安裝 38.2.20) |
| camera-controls | `^3.1.2`(peer `three >=0.126.1`,與 three 0.187.0 共用同一份) |
| Vue / 工具鏈 | Vue 2.7 與 `@vue/cli-service` 5,維持現狀 |

## 功能(對外為單一 Vue2 元件 `WThreejsVue`,以 `opt` 設定)

- 載入並顯示三維模型:`opt.items[]`(STL 以 three `STLLoader`;VTP 以 vtk.js `XMLPolyDataReader` 讀入、`TriangleFilter` 三角化後轉為 three `BufferGeometry`);每項可設 `name`、`color`(含透明度);顯示圖例(可開關、可設高度)與各 mesh 之標籤(`CSS2DRenderer`).
- 場景:背景色、尺寸(`opt.width/height`,畫布位元尺寸等於設定值,**不乘 `devicePixelRatio`**)、相機(透視/正交,fov/near/far/比例,方位角/極角)、自動旋轉、環境光/點光源(可多個)/平行光、輔助軸(`AxesHelper`)與輔助網格(`GridHelper`)、座標軸(X/Y/Z 之標題、軸線、刻度、刻度標籤、網格線,皆可設色/寬/字型/距離).
- 互動:`camera-controls` 作用於標籤層(拖曳旋轉、滾輪縮放、平移),左側選單(設定、輔助軸、網格、透視、座標軸、自動旋轉、XY/XZ/YZ 視角、圖例);點擊 mesh 觸發 `click-mesh`.
- 事件:`init`、`loading`、`prog`、`error`、`resize`、`change-view-angle`、`click-mesh`、`dispose`(見下〈已知缺口〉)等;方法:`getInst`、`resetView`、`getMeshs`、`getMeshColor`、`setMeshColor`、`getParam`、`setParam` 等.
- 設定鍵(`plot3d` 層 87 鍵與元件層數值鍵)之種類、預設值與範圍只定義於 `src/js/plot3dOpts.mjs`(規則帳本 R10):初始化與更新(`opt` 變更、`set*`)共用同一套檢測,無效、`null`、刪鍵一律回預設;點選只收主要按鍵與主要指標.
- 對外 props、事件、方法名稱與預設值未改;晚於 1.0.141 之行為改變見 README〈Breaking changes〉.

## 測試(`npm test` = `mocha --parallel "test/*.test.mjs" --timeout 180000`)

| 檔 | 層 | 案數 | 對應規則 |
|---|---|---|---|
| `test/all.test.mjs` | 佔位 | 1 | — |
| `test/unit-three-vtk-api.test.mjs` | unit | 47 | R01–R06 |
| `test/unit-plot3d-opts.test.mjs` | unit | 102 | R10(表之內容、每鍵初始化=更新、讀取方式) |
| `test/unit-plot3d-runtime.test.mjs` | unit(假 three/控制器跑真 `plot3d`) | 102 | R10(各 `set*`、點選) |
| `test/unit-component-opts.test.mjs` | unit | 3 | R10(元件層數值鍵) |
| `test/unit-mesh-input.test.mjs` | unit | 4 | R10(`opacity`、ArrayBuffer) |
| `test/e2e-render-smoke.test.mjs` | e2e(語意斷言,無標準圖) | 9(dpr 1、2 各 3;設定更新與點選 3) | R07、R10 |

最近一次驗證:2026-12-22,three 0.187.0 / vtk.js 38.2.20 / wsemi 1.9.122 / `w-package-tools-e2e` 1.0.97,`npm test`(經 `quiet-run --lock`)268 passing、0 failing、0 pending,一次全綠.e2e 以軟體 WebGL(SwiftShader)headless 執行.

視覺回歸(R08)2026-12-22(設定表收斂):既有工具拍 16 個範例頁加合成 VTP 頁共 53 張(dpr=1),改前連拍兩輪逐像素相同,改前對改後逐像素相同(差異像素 0).

視覺回歸工具(`test/tools/visualShots.mjs`、`visualCompare.mjs`)與 `e2e-render-smoke` 之像素統計、穩定判定自 2026-12-13 起改經 `w-package-tools-e2e` 之共用函數(`compareImageDirs`、`captureStable`、`createCdnLocal`、`launchBrowser`、`pollUntil`),`test/` 下不再匯入未宣告之 `pngjs`(R09);`summary.json` 之鍵與 CLI 參數不變(第 5 參數已移除、全同者不再產並排圖).驗證:新版截圖連拍兩輪 53 張逐像素相同(未穩定 0、違規 0),新舊版同輸入比對 0 差異;比對工具新舊差異測試 17 案 `summary.json` 逐位元相同、並排圖逐位元相同(預期差異只有全同者之並排圖與錯誤訊息文字).

視覺回歸(R08)2026-12-12(vtk.js 38.1.1→38.2.2):16 個範例頁加 1 個合成 VTP 頁(ASCII、base64、appended 未壓縮、appended zlib 四種編碼),共 53 張(dpr=1),升版前後逐像素相同(差異像素 0),同版連拍兩輪亦相同;Node 端 VTP 解析幾何雜湊(四種編碼)升版前後相同;兩發布包之入口 import 閉包 43 檔逐位元組相同;重編之 UMD 與升版前位元組相同.範例頁本身全為 STL、不經 vtk.js,故 VTP 頁、幾何雜湊與閉包比對才是 vtk.js 面向之證據.
視覺回歸(R08)2026-11-09(three/vtk.js 大版升級):16 個範例頁(共 52 張,dpr=1)與 4 頁(13 張,dpr=2)於升版前後逐像素相同(差異像素 0);升版前同版連拍兩輪亦逐像素相同(基準為決定性).

## 本輪紀錄(th1126,2026-12-22)

設定表收斂(`plot3d.mjs` 3134→2433 行)、點選按鍵/指標限制、`opacity` 與 ArrayBuffer 判定修正;對拍 273 組輸入 0 差異;R08 範例頁改前改後逐像素比對結果與驗證數字見上〈測試〉.

## 已知缺口與待辦

- `opt` 為類別實例時,啟動時三維場景設定全取預設,其後改鍵仍經 `set*` 套用;元件層之鍵(寬高、選單、圖例)照舊讀取.處置待主控裁示(甲:維持;乙:交給 `plot3d` 前淺拷成一般物件).
- 範圍值之取捨待主控審:`helperGridDensity` 收 0～100000 之非整數、`axis*TickNum` 上限 1000、`axis*TitleDistance`／`TickLabelDistance` 任意有限數、`cameraFar` 僅須大於 0、座標陣列之 `null` 元素取 0 且只取前 3 個.
- 元件銷毀時(`beforeDestroy`)不會向父層發出 `dispose` 事件:`beforeDestroy` 先置 `disposed = true`,隨後 `ev.on('dispose')` 之處理器見 `disposed` 即早退(`src/components/WThreejsVue.vue:394-399`、`:1131-1137`).此為既有行為,與 three/vtk 版本無關;若 JSDoc 與使用端預期銷毀時會收到 `dispose`,須另行裁示是否修正.
- 元件未呼叫 `renderer.setPixelRatio`,高 DPI 螢幕上畫布為 1:1 位元尺寸再由瀏覽器放大(較模糊).此為既有行為;three r187 起 pixelRatio 僅於 `setViewport()`／`setScissor()` 套用,本套件不呼叫此二者,故無影響.
- VTP 之 `TriangleFilter` 只處理 polys:帶(strips)、線(lines)與頂點(verts)在三角化時被丟棄,頂點亦不共用(合成網格含一條三角帶時,輸出少該帶之 4 個三角形:723 對 727).此為既有行為、與 vtk.js 版本無關(38.1.1 與 38.2.2 相同);若使用端之 VTP 含 strips 而期望顯示,須另行裁示是否於 `buildTrianglePolyData` 前先轉換.
- 無像素標準圖(`test/pics` 不存在);視覺回歸為升版時之一次性並排比對,程序與工具(`test/tools/visual*.mjs`、`vtp*.mjs`、`vtkClosureDiff.mjs`)見規則帳本 R08.
- `visualShots.mjs` 之 STL 載入同步點仍為自訂(以請求完成數計,無共用函數可取代,R09 刻意不套);`test/` 之 `e2e-render-smoke` 之穩定判定較改前嚴(改前為任一通道差 ≤16 視為相同,現為位元組相同),三次全套、單檔連跑 5 次(共 8 次)與四個變異驗證下無偶發,若日後於負載機器偶發未穩定,先查是否為 SwiftShader 之非決定性再議.
