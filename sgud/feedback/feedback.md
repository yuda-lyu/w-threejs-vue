# 回饋(feedback)

任務中發現之自有套件、全域技能、全域設定之調整與抽提提案(只增不改,處置結果另記一列).一條一列:日期、類別、對象、內容、依據.

| 日期 | 類別 | 對象 | 內容 | 依據 |
|---|---|---|---|---|
| 2026-11-09 | 自有套件 | w-package-tools-e2e | 提案於 README 補「WebGL 頁面(three.js 等)之 e2e 啟動旗標」:`launchBrowser` 之六旗標含 `--disable-gpu`,WebGL 頁需另經 `opt.args` 附加 `--use-angle=swiftshader --use-gl=angle --enable-unsafe-swiftshader --ignore-gpu-blocklist` 才能在無 GPU 環境建立 WebGL context 並得到決定性輸出;或提供官方之 WebGL 旗標組常數,避免各套件各自試出 | `test/e2e-render-smoke.test.mjs` 之 `launchBrowser` 呼叫;同旗標下升版前後 52 張截圖連拍兩輪逐像素相同 |
| 2026-12-12 | 自有套件 | w-package-tools-e2e | 提案 `compareImageDirs` 增加兩項:①對 RGBA 相異之檔另輸出並排圖(A｜B｜差異遮罩)與各檔最大通道差,供升版前後視覺比對附證;②依輸出夾逐檔回報 `onlyInA`(現僅 `onlyInB`).本輪因事前未查而於 `test/tools/visualCompare.mjs` 自寫了約 80 行之同類比對(核心之逐像素相異計數與外接框與其重疊),待套件擴充後可改用並刪去自寫 | `node_modules/w-package-tools-e2e/src/compareImageDirs.mjs`(無並排圖、無最大通道差、無 `onlyInA`);`test/tools/visualCompare.mjs` |
| 2026-12-12 | 自有套件 | w-package-tools-e2e | 提案於 README 之 `createCdnLocal` 補「升版視覺比對(離線、固定本機副本)之範例」:`opt.sources` 可由本機檔離線供應清單內網址(須先建 sha256 與大小之清單).本輪 `test/tools/visualShots.mjs` 自寫了約 40 行之 CDN 導向本機檔(未列網址一律中止並記錄),事前未查而重複;日後改用該函式時再刪自寫 | `node_modules/w-package-tools-e2e/src/createCdnLocal.mjs`(`opt.sources`、清單外請求拋錯);`test/tools/visualShots.mjs` |
| 2026-12-12 | 全域技能 | role-coder-for-test(升版視覺比對之作法) | 提案於升版驗證之作法補一條:「範例頁若未載入該相依之功能(本套件之範例頁全為 STL,不載入 vtk.js),逐像素 0 差異不能單獨證明相依升版無影響;須另備觸及該相依之合成輸入頁,並以相依發布包之 import 閉包逐位元組比對為主證據」 | 本輪 53 張截圖 0 差異而其中無任一張經過 vtk.js;主證據為 43 檔閉包相同與 UMD 位元組相同(`sgud/rule/rulebook.md` R08) |
