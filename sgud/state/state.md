# 現況(state)

本檔記當前已開發功能之最新狀態,只記現況不寫過程(過程見 `sgud/exp/experience.md`);藍圖(規則)見 `sgud/rule/rulebook.md`,兩者比對即知尚未做到者.

## 版本與相依(2026-12-28 驗證)

| 項 | 現況 |
|---|---|
| 套件版號 | 以 `package.json` 為準(版號、發布與 `dist/`、`docs/` 之產製不屬本檔,由發布流程處理) |
| three | `^0.187.0`(已安裝 0.187.0) |
| @kitware/vtk.js | `^38.3.1`(已安裝 38.3.1) |
| w-gis | `^1.1.86`(已安裝 1.1.86);剖面只用 `calcMeshSection`、`buildCalcMeshSection` |
| camera-controls | `^3.1.2`(peer `three >=0.126.1`,與 three 0.187.0 共用同一份) |
| Vue / 工具鏈 | Vue 2.7 與 `@vue/cli-service` 5,維持現狀 |

## 功能(對外為單一 Vue2 元件 `WThreejsVue`,以 `opt` 設定)

- 載入並顯示三維模型:`opt.items[]`(STL 以自有之 `parseStl` 解析;VTP 之純文字三角形檔以快速解析,其餘由 `readVtpPieces` 讀取各 Piece 之 `Points` 與 `Polys`,其他區段不解析,壓縮者以 three 內附之 fflate 逐區塊解壓,vtk.js 只用於多邊形三角化;兩者皆合併相同頂點為有索引而無 `normal` 之 `BufferGeometry`,以面法線上色;R13);每項可設 `name`、`color`(含透明度);顯示圖例(可開關、可設高度)與各 mesh 之標籤(`CSS2DRenderer`).
- 場景:背景色、尺寸(`opt.width/height`,畫布位元尺寸等於設定值,**不乘 `devicePixelRatio`**)、相機(透視/正交,fov/near/far/比例,方位角/極角)、自動旋轉、環境光/點光源(可多個)/平行光、輔助軸(`AxesHelper`)與輔助網格(`GridHelper`)、座標軸(X/Y/Z 之標題、軸線、刻度、刻度標籤、網格線,皆可設色/寬/字型/距離).刻度標籤為該刻度位置所對應之模型原始座標,首尾刻度恰為外框兩端;三軸範圍不同者各依自己之方向(R17).
- 各模型之個別設定:以 `setMeshLabelText`、`setMeshLabelVisible`、`setMeshLabelTextColor`、`setMeshLabelTextFontSize`、`setMeshLabelTextFontFamily` 設定之標註文字、顯隱與樣式跟著模型保存,重設視角、增減模型後沿用;`setMeshVisible` 與 `setMeshLabelVisible` 以後設定者為準;顯隱旗標只收布林值,其他值沿用原值(R18).
- 互動:`camera-controls` 作用於標籤層(拖曳旋轉、滾輪縮放、平移),左側選單(設定、輔助軸、網格、透視、座標軸、自動旋轉、XY/XZ/YZ 視角、圖例);點擊 mesh 觸發 `click-mesh`,其 `point` 為原始座標(R17).對外沒有場景座標;只供輸入之場景座標鍵列於 README〈座標〉.
- 載入成敗:各檔各自成敗,失敗者略過並各發一次 `error`(`itemIndex`、`itemName`);不完整、個數與宣告不符、索引超出範圍、面不為 3 個頂點(純文字 STL)、沒有面者皆為失敗,訊息固定;含非有限座標之三角形剔除並發 `warn`;再次更新 `items`、再次呼叫 `setMeshs` 或 `init`、銷毀元件時中止前一次之下載(R13).
- 背景執行緒載入(R13、R21):STL 1 MB、VTP 100 KB 以上者,解析、剔除、合併頂點於背景執行緒計算,整頁同時至多 2 個,用完即終止;較小者直接於主執行緒.逾時(30 秒加每 10 MB 10 秒)、執行緒本身失敗者以已下載之內容於主執行緒重算,每個圖台發一次 `warn`(`code: 'worker-fallback'`),連續 2 次失敗後不再嘗試;檔案有錯者直接回報,不重算.兩條路之結果逐位相同.剖面之計算仍於主執行緒.
- 精簡繪圖(R20):選項 `useLiteRender`(只於初始化讀取,預設依繪圖裝置名稱自動判定是否為軟體繪圖)關閉邊緣平滑;選項 `useMoveLod`(預設隨前者,執行中可改,另有 `setUseMoveLod`)於移動中以簡化模型繪製,三角形總數逾 5 萬者簡化至約 5 萬,停止後以完整模型重畫.簡化於背景執行緒計算,不能執行者移動中照畫完整模型.有顯示卡者預設不變.
- 平移期間模型緊跟指標,放開即停(平滑時間 0.02,其他動作 0.125;R20).`getInst().getRenderStats()` 回傳繪圖裝置名稱、是否軟體繪圖、是否精簡、最近一次是否以簡化模型繪製與其繪製次數、三角形數.
- 模型之顯示座標一律由另存之原始頂點算出,任何次數之增減、顯隱、重設視角後與單獨載入時逐位相同;首次正規化之前呼叫 `resetView` 等方法不損壞模型(R12、R13).
- 進度:首次載入期間之 `prog` 亦送達使用端(R13);`opt.debug`、`opt.funLog` 於執行期改變即生效(R10).
- 事件之監聽者(`getInst().on`)拋錯時,該操作先做完再拋出第一個錯誤;`dispose` 仍釋放全部資源(R12).
- 單一圖台:元件任一時刻只有一個圖台實例,再次呼叫 `init()` 者先釋放前一個(R13);場景恆只有一份座標軸(R12).
- 繪製:內部只提出要求,同一段同步程式之多次設定於微任務合併畫一次;`getInst().render()` 立即畫;首次載入完成正規化前不畫;WebGL 內容復原後自動重畫(R12).
- 選單與圖例恆在標註之上;`useSetting`、`useLegend` 只在該鍵本身改變時覆寫使用者之切換;圖例各列以模型之識別為鍵,更換模型後不留前一個模型未確認之顏色(R11).
- 剖面核心(1.0.144;R14、R15、R16):`opt.slices`、`opt.sliceStyle` 與 `getInst()` 之 `getSlices`、`setSlices`、`addSlice`、`updateSlice`、`removeSlice`、`getSliceBounds`,事件 `change-slices`.可設垂直 X、垂直 Y、斜剖面三種,各可單一或等分 1～100 片;畫切面(封閉而填滿,取模型現色,可設不透明度)、交線、外框、名稱;單一剖面可切除模型之一側,點選略過被切除者;網格不封閉、有重複面、填滿不符者發 `warn`.算得之位置不是有限數之片視為在模型範圍外;單一剖面更新拋錯時只略過該剖面.重疊處之上下層以填滿之區域判定是否包住,穿過或蓋住孔洞者依模型順序.沒有剖面時畫面與行為不變.
- 剖面面板(晚於 1.0.146;R19):左側選單「剖面」項開啟,停駐圖台四個角落之一,寬度可拖(300 以上,預設 420);以滑鼠或鍵盤新增、移動、調整、排序、命名、顯示隱藏、切除、拆開等分、套用樣式至全部、刪除剖面,刪除、拆開、套用後可復原一步.一切改動經 `change-slices`,程式改 `slices` 者面板同步;使用端於其處理函數內再改動者,各處理函數依改動之次序收到,最後一次即現況(R12).停駐左側時清單捲軸在寬度把手之內側,兩者各自可拖.選項 `useMenuItemSlice`、`menuSliceIcon`、`useSlice`、`slicePanelPosition`、`slicePanelWidth`、`sliceTheme`、`sliceColors`、`sliceTexts`,事件 `change-slice-panel` 等以 README〈剖面面板〉為準.面板關閉時不建立內容.
- 圖例之選色器為扁平版面;圖例最寬 200 px,名稱單行省略.
- 元件只讀 `opt` 之副本(`copyOpt`,R10):讀取拋錯之鍵視為未給,不使初始化失敗.剖面兩鍵一律先樣式後剖面套用,首次下載期間所改者於 `init` 之前生效,載入被使用端之 `setMeshs` 取代者仍套用(R14).
- 事件:`init`、`loading`、`prog`、`error`、`warn`、`resize`、`change-view-angle`、`click-mesh`、`dispose`(見下〈已知缺口〉)等;方法:`getInst`、`resetView`、`getMeshs`、`getMeshColor`、`setMeshColor`、`getParam`、`setParam` 等.
- 設定鍵(`plot3d` 層 92 鍵、元件層 16 鍵)之種類、預設值與範圍只定義於 `src/js/plot3dOpts.mjs`(規則帳本 R10):初始化與更新(`opt` 變更、`set*`)共用同一套檢測,無效、`null`、刪鍵一律回預設;會被解析之顏色鍵無法解析時亦取預設,模型之 `color` 取 `'#fff'`;點選只收主要按鍵與主要指標.
- 對外 props、事件、方法名稱與預設值未改;晚於 1.0.141 之各版行為改變見 README〈Breaking changes〉.

## 測試(`npm test` = `mocha --parallel "test/*.test.mjs" --timeout 180000`)

| 檔 | 層 | 案數 | 對應規則 |
|---|---|---|---|
| `test/all.test.mjs` | 佔位 | 1 | — |
| `test/unit-three-vtk-api.test.mjs` | unit | 45 | R01–R06 |
| `test/unit-plot3d-opts.test.mjs` | unit | 120 | R10(表之內容、每鍵初始化=更新、讀取方式) |
| `test/unit-plot3d-runtime.test.mjs` | unit(假 three/控制器跑真 `plot3d`) | 166 | R10(各 `set*`、點選)、R12(含動畫排程、首次正規化之前)、R13、R18(各模型之個別設定) |
| `test/unit-plot3d-listener.test.mjs` | unit(同上) | 124 | R12(事件 × 監聽者拋錯、銷毀、再呼叫公開方法) |
| `test/unit-plot3d-original.test.mjs` | unit(同上) | 7 | R13(原始頂點不失真,隨機 200 組操作) |
| `test/unit-plot3d-axis.test.mjs` | unit(同上) | 13 | R17(刻度標籤之數值、刻度數 2～200) |
| `test/unit-component-opts.test.mjs` | unit(多為真 Vue 實例) | 38 | R10(元件層數值鍵與顏色鍵、`debug`)、R11、R12、R13(含首次載入之進度)、選單與事件轉發 |
| `test/unit-mesh-input.test.mjs` | unit | 9 | R10(`opacity`)、R13(上色、剔除、下載進度與中止) |
| `test/unit-stl-load.test.mjs` | unit | 25 | R13(STL 二進位與純文字之讀取、檢查、檔尾附資料) |
| `test/unit-vtp-load.test.mjs` | unit | 141 | R06、R13(91 案對照集、解析、壓縮區塊、檢查、下載) |
| `test/unit-worker-load.test.mjs` | unit(真執行緒跑產物,失敗情形以假執行緒) | 31 | R13(背景計算、逾時、失敗、中止、門檻、佇列) |
| `test/unit-worker-build.test.mjs` | unit(於沙箱以子行程執行產製腳本) | 4 | R06、R21(產物與原始檔同步、產製失敗之離開碼)、R22(匯入界線) |
| `test/unit-lod.test.mjs` | unit(假 three/控制器/執行緒跑真 `plot3d`) | 41 | R20(軟體繪圖之判定、簡化之條件與釋放、移動判定、平滑時間)、R22 |
| `test/unit-weld.test.mjs` | unit | 10 | R13(剔除非有限頂點、頂點合併、平移縮放) |
| `test/unit-copy-opt.test.mjs` | unit | 5 | R10(`opt` 之逐鍵複製、讀取拋錯、循環) |
| `test/unit-slice-opts.test.mjs` | unit | 50 | R14(元素各鍵、`patch`、名稱、樣式) |
| `test/unit-slice-mesh.test.mjs` | unit | 103 | R15(平面、容許值、55 個對照案之面積、順序無關、等於聯集、上下層) |
| `test/unit-slice-runtime.test.mjs` | unit(假 three 之渲染器,真 `plot3d` 與真 Vue 元件) | 78 | R14、R15、R16(事件、切除、點選、外觀、重算範圍、釋放、元件套用)、R17(剖面位置、點選座標與刻度標籤一致) |
| `test/unit-slice-panel-calc.test.mjs` | unit | 31 | R19(文字、主題色與對比、步進、刻度、標記、新增位置、排序、版面) |
| `test/unit-slice-panel.test.mjs` | unit(真 `plot3d` 與真 Vue 元件) | 45 | R19(選項、開關、事件、面板通道、復原)、R13(下載期間改設定) |
| `test/unit-watch-esc.test.mjs` | unit(假 `window`) | 5 | R19(拖曳中之 Esc:攔截一次、組字、失焦、卸除) |
| `test/e2e-slice-panel.test.mjs` | e2e(真滑鼠真鍵盤之語意斷言,無標準圖) | 73 | R19(操作、版面、焦點、彈窗、釋放、告知中改動清單、手勢中斷與多指、輸入法組字、捲軸) |
| `test/e2e-slice.test.mjs` | e2e(像素之語意斷言,無標準圖) | 12 | R15、R16(切除、重疊、半透明、共面、點選、標註、50 輪釋放、內容復原) |
| `test/e2e-lite.test.mjs` | e2e(真滑鼠與觸控之逐次繪製斷言,無標準圖) | 19 | R13、R20、R21(精簡繪圖、移動中簡化、停止後與未啟用者逐像素相同、20 次換模型之釋放、頁面安全性原則 4 種) |
| `test/e2e-render-smoke.test.mjs` | e2e(語意斷言,無標準圖) | 16(dpr 1、2 各 3;設定更新與點選 4;疊放 1;圖例 1;圖台 1;重繪 3) | R07、R10、R11、R12、R17、R18 |

最近一次驗證:2026-12-28(th1542h 及其外審修正),three 0.187.0 / vtk.js 38.3.1 / w-gis 1.1.86 / wsemi 1.9.129 / w-component-vue 2.5.125 / `w-package-tools-e2e` 1.0.103,w-jsonview-tree 1.0.60,`npm test`(經測試閘取鎖)1212 passing、0 failing、0 pending.e2e 以軟體 WebGL(SwiftShader)headless 執行.

視覺回歸(R08)2026-12-28(th1542h,背景執行緒載入與精簡繪圖):範例頁與 VTP 頁 53 張,1.0.147 對現況而給 `useLiteRender: false` 者全部逐像素相同.精簡繪圖之畫面(邊緣不平滑)與移動中之簡化模型由 `e2e-lite` 驗,不在上列張數之內.

視覺回歸(R08)2026-12-28(th1542f、th1542g,剖面面板及其外審修正):範例頁與 VTP 頁 53 張,1.0.146 對現況而以 `useMenuItemSlice: false` 收起新選單項者逐像素相同;以預設值者差異只落在左側選單末端(新增之一項,與原末項下緣之圓角).面板之畫面由 `e2e-slice-panel` 驗,不在上列張數之內.

視覺回歸(R08)2026-12-27(th1677b,頂點改由原始頂點正規化):改前對改後 118 張(範例頁與 VTP 頁 53、三軸範圍不同而開啟座標軸 6,各加一輪隱藏標註層者)中 116 張逐像素相同;`vtp-03-add.png` 差 60 像素(有無標註層各 1 張),為加入與既有模型完全重疊之模型時,改前因捨入誤差而穿插之像素,改後消失.有剖面之畫面由 `e2e-slice` 驗,不在上列張數之內.

視覺回歸(R08)2026-12-26(晚於 1.0.142 之三批改善與其修正):16 個範例頁加合成 VTP 頁共 53 張(dpr=1),改前對改後 47 張有差、共 3242 像素,其中 46 張每通道最大差 1,一張(`AppCmSetCameraViewAngle-02`)有 2 個孤立之邊緣像素差 25、15.差異來自改用面法線上色(單變數對照:改前程式只加 `flatShading: true`,同頁即得相同畫面),已核可;標註疊放、顏色檢測、合併重繪三者本身為 0 像素差.本輪外審修正(th1542c)改前對改後 53 張逐像素相同.

視覺回歸工具(`test/tools/visualShots.mjs`、`visualCompare.mjs`)與 `e2e-render-smoke` 之像素統計、穩定判定自 2026-12-13 起改經 `w-package-tools-e2e` 之共用函數(`compareImageDirs`、`captureStable`、`createCdnLocal`、`launchBrowser`、`pollUntil`),`test/` 下不再匯入未宣告之 `pngjs`(R09);`summary.json` 之鍵與 CLI 參數不變(第 5 參數已移除、全同者不再產並排圖).驗證:新版截圖連拍兩輪 53 張逐像素相同(未穩定 0、違規 0),新舊版同輸入比對 0 差異;比對工具新舊差異測試 17 案 `summary.json` 逐位元相同、並排圖逐位元相同(預期差異只有全同者之並排圖與錯誤訊息文字).

視覺回歸(R08)2026-12-12(vtk.js 38.1.1→38.2.2):16 個範例頁加 1 個合成 VTP 頁(ASCII、base64、appended 未壓縮、appended zlib 四種編碼),共 53 張(dpr=1),升版前後逐像素相同(差異像素 0),同版連拍兩輪亦相同;Node 端 VTP 解析幾何雜湊(四種編碼)升版前後相同;兩發布包之入口 import 閉包 43 檔逐位元組相同;重編之 UMD 與升版前位元組相同.範例頁本身全為 STL、不經 vtk.js,故 VTP 頁、幾何雜湊與閉包比對才是 vtk.js 面向之證據.
視覺回歸(R08)2026-11-09(three/vtk.js 大版升級):16 個範例頁(共 52 張,dpr=1)與 4 頁(13 張,dpr=2)於升版前後逐像素相同(差異像素 0);升版前同版連拍兩輪亦逐像素相同(基準為決定性).

## 剖面需求之進度(2026-12-28)

依使用端需求分批改善:前三批(既有缺陷、載入改寫、合併重繪)發布於 1.0.143,第四批(剖面核心)發布於 1.0.144,第五批(剖面面板)及其外審修正發布於 1.0.147,第六批(背景執行緒載入與精簡繪圖)已完成(功能見上).剖面之切割不在第六批範圍,仍於主執行緒進行.

## 已知缺口與待辦

- 事件之監聽者於首次初始化時銷毀圖台者,同一段之其餘事件(`init`)仍會發出;不影響釋放.
- 同一事件掛有多個監聽者而前一個拋錯時,其後之監聽者收不到該次事件(eventemitter3 之行為);`change-slices` 不在此限,其餘監聽者照常收到.
- 沒有移除單一模型之方法;須以 `setMeshs` 整批更換,或以 `setMeshVisible` 隱藏.
- 標註之文字與樣式須於 `init` 之後設定;首次正規化之前標註尚未建立,呼叫者不動作.
- 剖面之設計事實(已寫入 README 或 JSDoc):模型內有封閉面與外框接觸於一點且面方向相同者視為實體;兩實體穿插且共面而其中一個面方向全部相反者,重疊之一部分可能不填;厚度小於模型最大邊長約 2e-5 倍之層可能不填滿.
- 剖面 1～100 片等分於大模型時,每次改變位置皆於主執行緒計算,片數多者操作不順;背景執行緒目前只用於載入與簡化模型.
- 以背景執行緒載入時,主執行緒仍有一段停頓:取回結果、建幾何、正規化與首次繪製(100 萬個三角形約 60 ms);軟體繪圖者另有一段為瀏覽器讀回首次畫面(20 萬約 36 ms、100 萬約 86 ms),不用執行緒者亦有.故含首次顯示之停頓不是每種檔案都降到改前之 25% 以下(20 萬之純文字 VTP 與 STL、100 萬之 STL 未達).
- 背景執行緒之產物由 `w-package-tools` 產製,其訊息形式不支援轉移記憶體,位元組與結果各複製一次.
- 頁面之安全性原則不允許 `blob:` 之執行緒或要求 Trusted Types 者,瀏覽器於主控台印出違規訊息,載入改於主執行緒,無簡化模型;本套件無法消除該訊息.
- 更換文字表而兩種剖面名稱之範本相同者,後者改取未使用之號碼,改回後不恢復原號碼(主控 2026-12-28 裁示不修;README 與 R19 已寫明,辨識用 `id`).
- 由程式(非關閉鈕)關閉剖面面板時,原在面板內之鍵盤焦點不移至選單.
- 選色彈窗中沒有改變顏色而以滑鼠按確認者,焦點落在 `body`;改了顏色或以鍵盤確認者回到色塊.屬 `w-component-vue` 選色元件之行為,已列回饋 #40.
- 圖台寬度小於 360 時面板用滿可用寬度而可能小於 300,各控制項仍可操作,版面未另行設計.
- 剖面之上下層以輪廓上至多 500 個取樣點判定是否包住,小於取樣間距之突出處可能不被察覺,只影響重疊處之顏色.
- `opt` 為類別實例時,啟動時三維場景設定全取預設,其後改鍵仍經 `set*` 套用;元件層之鍵(寬高、選單、圖例)照舊讀取.主控 2026-12-26 裁示維持,已寫入 README〈Breaking changes〉.
- 範圍值之取捨(主控 2026-12-26 同意):`helperGridDensity` 收 0～100000 之非整數、`axis*TickNum` 上限 1000、`axis*TitleDistance`／`TickLabelDistance` 任意有限數、`cameraFar` 僅須大於 0、座標陣列之 `null` 元素取 0 且只取前 3 個.
- `addMesh` 與 `setMeshs` 並行時,先後次序取決於下載完成之時刻:`addMesh` 較晚完成者,其模型加在新清單之後.須確定次序者由使用端依序 `await`.
- 元件銷毀時(`beforeDestroy`)不會向父層發出 `dispose` 事件:`beforeDestroy` 先置 `disposed = true`,隨後 `ev.on('dispose')` 之處理器見 `disposed` 即早退(`src/components/WThreejsVue.vue`).此為既有行為,與 three/vtk 版本無關;若 JSDoc 與使用端預期銷毀時會收到 `dispose`,須另行裁示是否修正.
- 元件未呼叫 `renderer.setPixelRatio`,高 DPI 螢幕上畫布為 1:1 位元尺寸再由瀏覽器放大(較模糊).此為既有行為;three r187 起 pixelRatio 僅於 `setViewport()`／`setScissor()` 套用,本套件不呼叫此二者,故無影響.
- VTP 只顯示 polys:帶(strips)、線(lines)與頂點(verts)不顯示(合成網格含一條三角帶時,少該帶之 4 個三角形:723 對 727).此為既有行為、與 vtk.js 版本無關;若使用端之 VTP 含 strips 而期望顯示,須另行裁示是否先轉換.
- 座標接近單精度上限(約 3e38)之模型不支援:平移縮放時溢位而無法顯示(非工程資料,不處理).
- 純文字 VTP 之宣告個數與實際不符而未超過整檔位元組數者不拒絕:缺少之點視為不存在(被引用時為索引錯誤),多出之數值不讀;對照集以此為既有行為.主控 2026-12-26 裁示維持:改前可顯示之檔不因此失敗.
- 無像素標準圖(`test/pics` 不存在);視覺回歸為升版時之一次性並排比對,程序與工具(`test/tools/visual*.mjs`、`vtp*.mjs`、`vtkClosureDiff.mjs`)見規則帳本 R08.
- `visualShots.mjs` 之 STL 載入同步點仍為自訂(以請求完成數計,無共用函數可取代,R09 刻意不套);`test/` 之 `e2e-render-smoke` 之穩定判定較改前嚴(改前為任一通道差 ≤16 視為相同,現為位元組相同),三次全套、單檔連跑 5 次(共 8 次)與四個變異驗證下無偶發,若日後於負載機器偶發未穩定,先查是否為 SwiftShader 之非決定性再議.
