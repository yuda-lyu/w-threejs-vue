# 規則帳本:剖面

本檔為 `rulebook.md` 之分冊(2026-12-30 起,只搬移),總說明與索引見該檔.內文之「本檔」「上節」「下表」等為拆分前之說法,所引之條號與節依索引找到所在之檔.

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
- 上下層(`orderSections`):被包住者在上,其餘依模型順序而後者在上.「包住」以填滿之區域判定:A 之外環取樣點全在 B 之填滿區內,且 B 沒有孔洞落在 A 之填滿區內;穿過、蓋住孔洞或位於孔洞內者不算.輸入須為各塊之全部環(外環與內環),只給外環者判不出孔洞.孔洞之邊緣內縮 2 倍容許值取樣,故兩孔洞相差在容許值之 3 倍以內者視為相同.取樣點至多 500 個,小於取樣間距之突出處可能不被察覺;不與 A 之範圍重疊之孔洞(含只相觸者)須先排除再取樣,否則會分走取樣點.判定一點是否在環內者只查 `indexRing` 依高度分組後之同組之邊,不逐一走訪全部邊;各環之分組、範圍與取樣點於各模型算一次,不於每一對重算.
- 切面顏色取模型現行顏色且不受光照,不透明度只取剖面者;同一片之各模型依 `orderSections` 之上下層由上至下寫入,重疊處以 stencil 只留最先畫者,故半透明時不加深.每個物件用不同之 stencil 值,用盡時清除.`WebGLRenderer` 須給 `stencil: true`.
- 共面:深度由前至後為線、模型表面、切面.有顯示中之剖面時模型材質之 `polygonOffset` 倍率為 2(同一像素內至多相距 √2 像素,斜向坡度至多再差 √2 倍),切面再加線之半寬乘 √2;沒有顯示中之剖面時復原.線不推移;切除平面朝保留側內縮(去除與切面共面之模型表面),套用於其他剖面者朝外放寬.
- 切除以材質之 `clippingPlanes`,每次更新套用於現行全部模型;點選以 `isClipped` 略過被切除之命中點.`renderer.localClippingEnabled` 隨有無切除平面設定,沒有時為 `false`.
- 耗時(2026-12-30,同一台機器):100 個切面全部相疊之模型,單次重算由 6.0～9.4 秒降至 0.35～0.66 秒(每個模型 60～120 分段).仍為兩兩判定,模型數之平方成長;逐筆新增 1,000 個剖面合計 1.5 秒,不需處理.
- 盤點:①`git grep -nE "from 'w-gis" -- src` 只列 `sliceMesh.mjs` 2 處;②`git grep -nE "\.clippingPlanes" -- src/js` 只列 `atSlices.mjs` 2 處(剖面之材質、模型之材質).

## R16 剖面之更新時機與釋放

- 任何改動只標記待更新並經 `render()` 提出重繪(R12),由 `draw()` 於繪製前呼叫 `prepare()` 一次更新;不得於操作當下計算切面或自行繪製.
- 每片以平面(局部軸與位置)為鍵沿用,只計算平面有變者;改顯示、樣式、`clip`、`name`、模型之顯隱與顏色、`resetView` 皆不重算交線.模型增刪更換後全部重算.
- 模型清單改變之入口與所呼叫者:起始載入、`addMesh`、`addMeshs`、`setMeshs`(皆經 `pushMeshs` 登記範圍盒、經 `fitMeshs` 呼叫 `refit`);`cleanMeshs` 與空清單 → `refit`;`setMeshVisible`、`setMeshColor`、`resetView` → `touch`;銷毀與再次 `init` → `dispose`;WebGL 內容復原 → 只重畫.新增會改變模型清單、模型外觀或正規化參數之入口時,須呼叫三者之一並加案.
- 模型沿法向之投影範圍依現行各剖面(含不顯示者)之法向保留,只改外觀時不得再掃描頂點;不再使用之法向於每次 `prepare` 末尾移除(`keepExtents`).
- 新片算完即登記於 `view.pieces`,全部完成後才釋放不再使用者,任一步拋錯時全部物件仍可由該剖面釋放.單一剖面更新拋錯者,印出錯誤、移除其場景物件而略過,不參與切除;其餘剖面、模型與該次重繪照常.
- 移除剖面、平面改變、更換模型、銷毀時,其幾何、材質、標註 DOM 即釋放;銷毀後各方法不拋錯、不動作.
- 盤點:`git grep -nE "slices\.(refit|touch|addMesh|prepare|dispose|isClipped)\(" -- src/js/plot3d.mjs` 為 `prepare` 1、`addMesh` 1、`refit` 3、`touch` 3、`dispose` 1、`isClipped` 1 處.

## R19 剖面面板

- 檔案:元件在 `src/components/slice/`(`SlicePanel` 為唯一之狀態持有者,以 `provide` 交給其下各元件);純計算在 `src/js/slicePanelCalc.mjs`;文字表在 `sliceTexts.mjs`,主題色在 `sliceThemes.mjs`.元件內不得另寫步進、刻度、範圍、排序之算式,亦不得寫死文字或顏色(陰影除外).`WThreejsVue.vue` 只負責選單項、停駐、寬度與事件轉發.
- 改動剖面只經 `atSlices.mjs` 之清單:面板以 `getSlicePanel(ev)` 取得內部通道(以 `WeakMap` 存放,不掛於 `getInst()` 之物件),其新增、修改、移除即公開方法之同一函數;公開方法無法表達者(一次改多個而只告知一次、改順序、拆開、拖曳過程之 `done: false`、含未定鍵之還原)亦經同一個 `operate` 告知.面板不另存一份清單,只持有最近一次讀得之副本.
- 同步:清單、樣式、文字、範圍、警告有變即經 `watch` 通知,面板於下一個微任務讀取一次.拖曳中者以拖曳所得為準,改名中者之草稿保留,其餘照程式所改者更新.警告屬於已算出之切面:更換模型時全部清除,隱藏期間位置改變者於下次繪製時清除,皆至重新顯示時才再判.有焦點之列被移除時,焦點移至下一列、上一列或群組之新增鈕,不落在 `body`.
- 復原只有一步,以清單之版本(`rev`)判斷期間有無他改:操作前後之版次恰差 1 才提供復原,告知途中由使用端另行改動者(差 2 以上)不提供,否則復原會抹掉該次改動;還原者含未定之位置與未明確給過之樣式,其後仍隨模型與 `sliceStyle` 改變.
- 步進為 10 之冪:`10^(floor(log10(x、y 範圍之較大者)) - 3)`.拖曳所得取至步進之倍數,回到按下處即為原值;鍵盤以現值加減步進,再消去浮點尾差.顯示值即實際值,不另取整.
- 刻度與標記共用同一條軸(`.w-threejs-slice-axis`,左右界相同)與同一個 `getTrackRange`;不得各自以像素推算.
- 版面:列高、欄寬、分界寬度(560)、最小寬度(300)、預設寬度(420)為固定值;左側兩角之起點為選單與圖例之右緣加間距.上下位置與最大高度只由 `calcPanelHeight` 計算(選單與圖例之上緣、選單之高度亦同):只有停駐上緣者隨 `menuYShift` 移動並讓出該高度,停駐下緣者不受其影響;`menuYShift` 為負或超出圖台者夾於圖台內,任何情形皆不超出圖台上下緣(圖台低於 76 px 者除外).清單內容之寬度直接給面板寬度(停駐左側者減去把手之寬),不取捲動面板之內容寬(其量得原生捲軸寬度之前會暫時較寬).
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
