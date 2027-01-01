# 規則帳本:載入與背景執行緒

本檔為 `rulebook.md` 之分冊(2026-12-30 起,只搬移),總說明與索引見該檔.內文之「本檔」「上節」「下表」等為拆分前之說法,所引之條號與節依索引找到所在之檔.

## R13 載入

- 入口:VTP 只經 `loadVtpAsGeometry(url, opt)`,STL 只經 `addStl`;兩者之下載都經 `loadArrayBuffer`、計算都經 `calcMesh`(剔除非有限座標 → `weldArrays` 合併)、幾何都經 `bufferToGeometry`(→ `arraysToGeometry` 建幾何、範圍盒與範圍球),產出 geometry 恆有 `position` 與 `index`、無 `normal`;材質恆為 `flatShading: true`,STL 內附之法線不採用.
- 格式:給 `items[].type` 者以其為準;未給者取網址之副檔名(`getUrlType`):先去掉第一個 `?` 或 `#` 以後之部分,該處沒有可用之副檔名才看整個網址之結尾;兩者皆無(如 `blob:`)為固定訊息之錯誤.
- 載入程式(`addStl.mjs`、`addVtp.mjs`)用到時才以 `import()` 匯入,不自行保留匯入之 Promise:成功者由模組系統保留;失敗者(區塊下載失敗)若被保留,其後之載入恆失敗.兩個背景執行緒之產物亦同.盤點:`git grep -nE "import\(" -- "src/js/*.mjs"` 只列 `plot3d.mjs` 內之 2 處、`createLoadCalc.mjs` 與 `atLod.mjs` 各 1 處,且無模組層變數保存其結果.
- STL 不用 three 之 `FileLoader`:它對同一網址之並行請求共用一個下載,中止其一會連累其他.
- VTP 先以 `parseVtpText` 快速解析,只收單一 Piece、純文字、全為三角形且個數相符之 `PolyData`;不符者回 `null`,由 `readVtpPieces` 讀取,不得自行猜測.兩路徑之結果須相同,索引檢查與錯誤訊息亦同.
- VTP 只讀 `Points` 與 `Polys`,其他區段一律不解析,檔案內容不得整份交給 vtk.js.zlib 區塊以 three 內附之 `fflate` 逐區塊解壓(`decodeVtpArray.mjs`),逐區塊核對解得之長度與區塊結尾之 Adler-32 校驗值(解壓函數不核對後者,由 `calcAdler32` 自算),多、少、毀損皆以固定訊息拒絕,不得把第三方之訊息交給使用端.vtk.js 只用於多邊形之三角化(只交已檢查之點與面).附加資料各段之起訖以全部 `appended` 元素之位移劃分,不因該元素未使用而略過;該對照於建立解碼器時排序算一次(`starts`、`nexts`),不得於每個陣列重新走訪全部位移.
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
- 背景計算之失敗處置:不能建立、拋錯、逾時、無回應者,以**已下載之內容**於主執行緒計算,不得重新下載;連續 2 次失敗後該圖台不再嘗試,停用後才完成之先前成功者不使其恢復;每個圖台至多發一次 `warn`(`{ code: 'worker-fallback' }`),不帶第三方之訊息,且只記下而於該次載入完成時才與其他提示一併發出(`sendFallback`;失敗者先於 `error`),使監聽者拋錯時載入已做完(R12).記下者以該次載入之 `signal` 為鍵(`fallbacks`),不用圖台共用之旗標:被中止之載入不發,亦不算已發,其後第一次改用主執行緒之載入仍發出一次.檔案內容本身有錯(計算以 `Error` 拋出固定訊息)不是執行緒之失敗:不重算,以原訊息回報.送往執行緒者為副本,原內容於其後仍須可用.測試與變異:逾時後不終止、失敗後重新下載、逐檔告知、時限不隨檔案大小增加、結束後不清除計時器、同時載入之個數不受限,於 `unit-worker-load` 各使對應案轉紅(2026-12-28).
- 更新設定:元件之 `refreshCore` 以 `optTemp`(最近一次套用者)比對差異,同步套用之段落結束即更新 `optTemp`(載入模型者其 `items` 除外,載入完成而未中止才更新).於整次更新(含下載)結束才更新者,下載期間改為中間值又改回之設定會殘留中間值.

## R21 背景執行緒之產物與原始檔同步

- 原始檔為 `src/js/workerLoad.mjs`(解析、剔除、合併頂點)與 `src/js/workerLod.mjs`(簡化),產物為同名之 `.wk.umd.js`,只由 `node toolg/gDistRollupWorkerFuncs.mjs` 產生,不手改;產製失敗須以非 0 結束.兩者分開:簡化程式庫於匯入當下即啟動 WebAssembly,合為一個則不允許者連載入也不能用.
- 改動原始檔或其匯入者(`calcStl`、`calcVtp`、`calcMesh`、`parseStl`、`parseVtpText`、`readVtpPieces`、`decodeVtpArray`、`weldArrays`),或升級 three、vtk.js、w-package-tools 後,須重新產製並一併提交.
- 產物不列入 eslint 之檢查範圍(`npx eslint --ignore-pattern "*.wk.umd.js"`).
- 測試:`unit-worker-build` 於暫存處重新產製後與版控內者逐字比對;並以植入之原始檔改動確認比對會轉紅,植入語法錯誤者離開碼須非 0.產物缺少函數者由 `unit-worker-load` 之兩條路比對轉紅.

## R22 主執行緒之匯入界線

- 主執行緒之模組不得匯入 `meshopt_simplifier`、`workerLoad.mjs`、`workerLod.mjs`:簡化程式庫於匯入當下即啟動 WebAssembly,頁面之安全性原則不允許者即有未處理之拒絕.產物只以動態匯入載入,用到時才取.
- 盤點:`git grep --untracked -nE "meshopt_simplifier|workerLoad|workerLod" -- "src/js/*.mjs"`,`meshopt_simplifier` 只列 `workerLod.mjs`;兩個產物之匯入只在 `createLoadCalc.mjs` 與 `atLod.mjs`.

## R23 下載失敗之錯誤內之網址

- 對外錯誤之訊息所載之網址一律經 `src/js/maskUrl.mjs`:只留來源與路徑,不含查詢參數、片段與帳密;沒有這三者之網址原樣,相對網址維持相對,不為 http(s) 者只留協定,無法解析者為 `(invalid-url)`.樣式與秘密清單一律取自 wsemi,不自寫.
- 不附回應物件:其 `url` 為完整網址.
- `fetch` 本身拋出之錯誤(網址無法解析、網址帶帳密、連線失敗)其訊息或 `cause` 可能帶出完整網址:網址含上述三者之一時,由 `loadArrayBuffer` 改拋新的 `TypeError`,訊息經 `maskUrlText`(查詢值與密碼(只有帳號者為其帳號)單獨出現者亦遮蔽),不帶 `cause`;網址不含者原樣拋出.中止者一律以 `signal` 之 `reason` 拋出,不改其內容.
- 主機與路徑須仍可辨認.
- 盤點:`git grep --untracked -nE "new (Type)?Error\(.*url" -- "src/js/*.mjs"` 之網址皆經 `maskUrl`.
