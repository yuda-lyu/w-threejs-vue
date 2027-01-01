# 規則帳本:選單、重繪、座標顯示與簡化模型

本檔為 `rulebook.md` 之分冊(2026-12-30 起,只搬移),總說明與索引見該檔.內文之「本檔」「上節」「下表」等為拆分前之說法,所引之條號與節依索引找到所在之檔.

## R11 選單與圖例之疊放及顯示開關

- 疊放:圖台(`ref="panel"`)以 `isolation: isolate` 自成堆疊層,標註(`CSS2DRenderer` 依深度給 `z-index`)不得越出圖台;選單與圖例不以加大 `z-index` 對抗.圖台內不放須蓋過選單之元素.
- 顯示開關:`opt.useSetting`、`opt.useLegend` 與剖面面板之 `useSlice`、`slicePanelPosition`、`slicePanelWidth`、`sliceGroupsFold` 為起始值與變更指令.`updateMenus` 只在該鍵本身之值與最近一次套用者(`optSwitch`)不同時寫入,其他選單鍵改變時保留使用者手動切換之現況;刪鍵視為改變,回到該鍵之預設.各鍵各自獨立.
- 列之鍵:圖例各列以模型本身之識別為 `:key`(`meshKeys`,取自 `plot3d.mjs` 之 `getMeshKeys`,與 `getMeshsInfor()` 同序),不以索引;使未確認之顏色、開啟中之選色器、停留狀態隨模型移除.`getMeshKeys` 為內部函數,不掛於 `getInst()`.選單各項為固定寫出者,沒有 `v-for`.盤點:`git grep -nE ":key=|v-for=" -- src/components/WThreejsVue.vue` 各 1 處.
- 圖例:最寬 200 px,名稱單行省略而完整文字於 `title`;選色器為扁平版面.剖面面板開啟而可用寬度不足 300 px 時,圖例以 `visibility: hidden` 隱藏,不改 `useLegend`,關閉面板即恢復.
- 盤點:`git grep -nE "vo\.(useSetting|useLegend|\[k\]) = |vo\[k\] = " -- src/components` 之寫入站點為 `updateMenus`(逐鍵比對)與 `ckItem`(使用者切換);剖面面板者另由 `showSlicePanel`、`onPanelChange` 寫入,皆經 `emitSlicePanel` 告知而不寫回 `opt`.
- 測試與變異:恢復無條件覆寫 → [態-1] 轉紅;移除 `isolation` → [畫-1] 轉紅(取樣點為標註與選單或圖例重疊處之中心;分區計數,圖例至少 33 個、選單至少 10 個.改前只有圖例會被蓋住,只取選單者測不出).

## R12 重繪出口

- 內部一律呼叫 `render()`:只登記要求並排一個微任務,同一段同步程式不論呼叫幾次只畫一次.`plot3d.mjs` 內直接呼叫 `renderer.render`、`rendererLabels.render` 者只有 `draw()` 一處(移動中是否改畫簡化模型亦只在此決定,R20);新增之設定函數、事件處理不得自行畫,也不得以旗標參數要求「不畫」.標註層於同一次 `draw()` 以同一場景與相機繪製;繪製拋錯者經 `logDiag` 提示而不外拋(R24).
- 對外之 `ev.render` 為 `renderSync()`:先執行批次中被延後之輔助網格與座標軸重建,再立即畫;呼叫返回時畫布已是現況,且不使批次提早結束.
- 批次更新(`beginBatchUpdate`／`endBatchUpdate`)期間不自動畫,結束時才提出要求.元件之批次只包同步套用設定之段落,不得把 `await` 下載包在內(否則下載期間視角改變不會重繪).
- 首次載入完成正規化(`fitMeshs()`)前不畫(`fitted`),`init` 發出時畫面已是正規化後之模型.
- 銷毀後不再畫:`draw()` 查 `disposed`,元件於銷毀時取消尚未執行之 `dbcRefresh`.
- 座標軸只經 `rebuildAxis()` 重建(先釋放現有者,已正規化且有範圍時才建立),不得直接呼叫 `createAxis`:加入模型、更換模型、`resetView`、設定變更皆同,場景恆只有一份座標軸.盤點:`git grep -nE "\bcreateAxis\(|rebuildAxis\(\)" -- src/js/plot3d.mjs` 之 `createAxis(` 只在 `rebuildAxis` 內 1 處,`rebuildAxis()` 之呼叫為 `refreshAxisCore`、`fitMeshs`、`resetView` 3 處.
- 座標軸重建時,`disposeAxis` 釋放後就地清空 `axisLines`、`axisLabels`(`axisKpRela` 指向此二陣列,不可換新陣列);不清空者每次重建都再釋放一次先前全部之物件,且不得回收.
- WebGL 內容遺失發 `warn`(`code: 'context-lost'`),復原後提出重繪要求.兩個畫布監聽於 `renderer.dispose()` 之前移除(釋放時 `forceContextLoss()` 會觸發遺失事件).
- 動畫(`animate`):先以 `requestAnimationFrame` 排定下一格再更新,使一格之錯誤不使畫面自此停住;銷毀時以 `cancelAnimationFrame` 取消已排定者,於更新途中被監聽者銷毀時該格即返回.每格執行之處(`animate`、`draw`)之錯誤經 `genLogError` 提示,錯誤訊息與前一次相同者不再提示(R24).
- 監聽者拋錯:事件一律經 `createGuard.mjs` 之 `emit` 發送,使用端給予之函數(`onMeshs`)經 `call` 執行.發送之後尚有必要步驟(重算、重繪、釋放、其後之事件)之公開方法,以 `guard` 包住整段:監聽者拋出之錯誤先收集,全部步驟做完後拋出第一個;步驟本身之錯誤照常停在該處.監聽者內再呼叫之方法不屬於外層之段落,其錯誤照常交給該監聽者.
- 監聽者彼此隔離:使用端可掛監聽之事件物件,其發送只經 `createGuard.mjs` 之 `send`(以 wsemi `evEmit` 逐一呼叫),一個監聽者拋錯者其餘照常收到,全部呼叫後才拋出第一個錯誤;監聽者回傳之 Promise 被拒絕者維持為未處理之拒絕.不得對圖台之事件物件直接 `.emit()`.
- 會被監聽者再次引起之事件(現為 `change-slices`)改用 `createGuard.mjs` 之 `createEmitQueue`:派發中之新告知排入佇列,依序送完才由最外層返回,故其監聽者之錯誤一律由最外層拋出第一個.逐一呼叫監聽者,一個拋錯不影響其餘;圖台釋放後佇列不再送;同一次最外層呼叫逾 100 筆者清空佇列並拋錯,以此錯誤為先.新增此類事件者亦用它,不另寫旗標.
- 上項之例外為沒有呼叫端可接錯誤者,改為提示而不外拋(R24):下載途中之 `prog`、動畫每格內之 `change-view-angle`.初始化完成時之各事件以 `error` 告知第一個錯誤;微任務重繪時之 `warn` 於畫完後拋出,由瀏覽器報為未捕捉之錯誤.
- 銷毀(`dispose`)可重複呼叫而只執行一次;於任何事件之監聽者內銷毀者,其後之步驟須查 `disposed`,不得再建立物件、排動畫或補發提示.
- 釋放後之公開方法:`plot3d` 對外之全部方法於 `//save` 段之末以一處包裝,`released` 為真者不執行原函數、不拋錯,回傳值取自 `resultsReleased`(未列者為 `undefined`;清單列於 README〈Events and disposal〉).各方法內不得另寫已銷毀之判斷以外之處置;新增方法只須掛於 `ev`,有取值者於該表加一列.`dispose` 之監聽者執行期間尚未釋放,方法照常可用.測試以迴圈逐一呼叫 `ev` 之全部自有函數,新增者自動納入.
- 元件之 `dispose` 事件:每個曾發出 `init` 之圖台於釋放時恰發一次,元件銷毀(`$destroy`、`v-if` 移除)、使用端自行 `dispose()`、再次 `init()` 皆同;以 `ev.once` 接收,只比對圖台之識別,不得以元件是否已銷毀擋下.
- 改尺寸只經 `applyCameraAspect()`:透視相機改 `aspect`;正交相機由上緣重算左右邊界(`getOrthoRight`:上緣 × 寬 ÷ `setViewOffset` 之全高),與建立時同一函數,縱向範圍不變,橫向與縱向同尺度;`OrthographicCamera.setViewOffset` 不調整寬高比,以圖台之高計者畫面縱向長 8%.上移之比例只由 `viewYShiftRatio` 一個常數給,全高只由 `getFullHeight` 計算;`zoom` 與視角不變,與以該尺寸新建者之投影相同.
- 首次正規化之前(`fitted` 為假)呼叫之公開方法不得使用 `csr`:沒有可重設者不動作,`resetView` 之 `onlyVisible` 留待首次正規化時採用.
- 盤點:`git grep --untracked -nE "ev\.emit\(|evEmit\(" -- "src/js/*.mjs" src/components` 只列 `createGuard.mjs` 之 `evEmit(` 1 處與 `addStl.mjs`、`addVtp.mjs` 之 `ev.emit(` 各 1 處(後二者之 `ev` 為該次載入自製之 `{ emit }`,不是圖台,沒有使用端之監聽者).新增事件或新增發送事件之公開方法時,於 `unit-plot3d-listener` 之 `ops` 表加一列.
- 盤點:`git grep -nE "renderer(Labels)?\.render\(" -- src/js` 只列 `draw()` 內之 2 處;`git grep -nE "requestAnimationFrame\(|cancelAnimationFrame\(" -- src/js` 各 1 處.
- 測試與變異:更新後才排程、銷毀不取消、不去除重複之錯誤,各使「動畫」之案轉紅;移除合併、批次期間仍自動畫、`render()` 改走微任務、不先執行延後之重建、銷毀後仍畫、未正規化亦畫、復原後不重畫、銷毀未移除監聽、元件之批次含下載、不清空 `axisLines` 或 `axisLabels`,各使對應案轉紅.`unit-plot3d-listener` 以「事件與操作 × 監聽者拋錯、於其中銷毀、於其中再呼叫公開方法」為表,各與監聽者不作任何事者相比.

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

## R20 重繪出口與簡化模型之界線

- 簡化模型(`atLod.mjs`)只在 `plot3d.mjs` 之 `draw()` 內、於移動中之自動重繪時代替完整模型,畫完該次即換回:`mesh.geometry` 在 `draw()` 以外恆為完整模型.對外之 `render()`、WebGL 內容復原後之重畫、點選、範圍、剖面之計算、事件內容一律為完整模型.切面不簡化.
- 移動判定只有 `createMoveState.mjs` 一處,只讀控制器之 `controlstart`、`control`、`controlend` 事件、`update()` 之回傳值與 `currentAction`,不自行計算滑鼠鍵與觸控:
  - 開始:`controlstart` 或 `control`(滾輪只發後者).
  - 結束:未按住,且該格 `update()` 回 `false`;該格以完整模型畫一次.按住不動仍為移動中,期間因設定改變而重繪者仍用簡化模型.
  - 不得以控制器之 `active` 或兩次重繪之間隔判定.起始、程式設定視角、`resetView`、改尺寸不算移動.
  - 重建控制器時歸為靜止並重掛監聽;視窗失去焦點、指標被系統取消者視為放開,失去焦點時另以控制器之 `cancel()` 放掉所留之指標(不放掉者,其後改按他鍵並放開時不發 `controlend`,狀態停在按住);自動旋轉期間為移動中.
- 移動中標註不重排前後次序(`rendererLabels.sortObjects`),停止後之該次恢復.停止後之畫面與停用簡化者逐像素相同.
- 平移動作(`currentAction` 含 `OFFSET`、`TOUCH_OFFSET`、`TOUCH_DOLLY_OFFSET`)按住期間 `draggingSmoothTime` 為 0.02,放開、取消、失去焦點、重建控制器後皆為 0.125;其他動作一律 0.125.平移結束之當下(放開、取消、失去焦點,或按住中改為不含平移之動作)以 `stopPan` 令平移量立即等於其目標,其後不再滑行;旋轉與縮放尚在緩和者不受影響.新增含平移之動作綁定時一併加入該集合.
- 精簡繪圖(`useLiteRender`)只於建立繪圖器時決定,只影響邊緣平滑與簡化模型之預設;是否為軟體繪圖由 `isSoftwareGl.mjs` 判定,同一頁只判定一次,不能建立 WebGL 者不沿用其結果.
- `getRenderStats().lod` 指該次有顯示中之模型以簡化模型畫出,模型皆隱藏者為 `false`.簡化於完整模型畫出之後才開始,算完之前移動者畫完整模型;不能簡化(無執行緒、不允許 WebAssembly、任一軸之任一端改變逾範圍盒對角線之 1%、所餘過少)者移動中畫完整模型,不發警告.
- 簡化之計算於每個 `await` 之後、建立幾何之前同步查該次是否已中止或已被換掉,成立者不建幾何;`flush` 排定重新分配之計時器於停用與銷毀時清除.
- 釋放:模型移除或取代、停用、銷毀時立即釋放其簡化模型並終止計算中之執行緒.簡化模型為另一份幾何,不與完整模型共用緩衝;不得以更換完整模型之索引代替(釋放時只移除當下掛著之緩衝).
- 常數於 `plot3dOpts.mjs` 之 `confLod`、`confMove`、`confWorker`,數值之依據見 `sgud/exp/experience.md`〈背景執行緒載入與精簡繪圖(th1542h)〉.
- 盤點:`git grep --untracked -nE "lods\.draw\(|sortObjects|draggingSmoothTime" -- "src/js/*.mjs"` 之 `lods.draw(` 與 `sortObjects` 各 1 處(`draw()`),`draggingSmoothTime` 1 處(`createMoveState.mjs`).
- 瀏覽器測試以軟體繪圖執行,不指定即自動精簡:驗完整繪圖者(R07、R08、`e2e-slice*`)須明確給 `useLiteRender: false`.
- 測試與變異:停止後不換回完整模型、改以 `active` 判定、不聽 `control`、重建控制器後不歸為靜止、自動旋轉不算移動、不處理失去焦點、`render()` 依移動狀態畫、`useMoveLod` 為 `false` 仍產生、更換模型不釋放、標註次序不恢復、精簡仍開邊緣平滑、平移不改平滑時間,於 `unit-lod` 與 `e2e-lite` 各使對應案轉紅;加入模型後未更新沿用之簡化模型、重建控制器後仍算按住、中止後之拒絕未接、同時簡化之個數不受限,於 `unit-lod` 各使對應案轉紅(2026-12-28).

## R24 所接住之錯誤之提示出口

- 出口:元件與圖台所接住、沒有呼叫端可交出之錯誤,一律經 `src/js/logDiag.mjs` 之 `logDiag(opt, msg, err, isEmitted)`(本體為 wsemi `getDiag`);圖台內以 `logError(msg, err)`,每格執行之處以 `genLogError(log, msg)`(同一錯誤連續重複只提示一次),兩者皆接到 `logDiag`.剖面管理(`atSlices.mjs`)由 `plot3d` 交入 `logError`,不自行輸出.
- 內容:預設只輸出固定文字與 `{ errType, errCode }`;`opt.logDetail` 恰為 `true` 者改輸出錯誤內容;有 `opt.funLog` 者只交給它 `(msg, info, err)`,不寫主控台.帳密與憑證由 `getDiag` 遮蔽,本套件不自寫.三者皆於每次輸出時讀取現值,不於建立時取用一次;不受 `opt.debug` 控制.
- `error` 事件已交出者 `isEmitted` 給 `true`,提示不附內容,只指出去看該事件.
- 提示文字為固定文字,可含設定鍵或選單項之名稱,不含設定值、模型名稱與錯誤訊息.
- `src/components` 與 `src/js` 內不得出現 `console`(示範頁 `src/App*.vue`、`src/main.js` 不在此限;已註解者不算).守門:`unit-log-diag` 以語法分析掃描兩資料夾全部 `.vue`、`.mjs`、`.js`(執行緒產物 `*.wk.umd.js` 除外:其 `console` 出自一併打包之 `getDiag`,原始檔在掃描之內),並釘住下表之文字與次序;盲點為字串拼接與以跳脫字元寫成之識別字.
- 站點全集(2027-01-01;改前皆為直接印出整個錯誤或物件):

| 檔 | 時機 | 提示文字(前綴 `w-threejs-vue: `,另註者除外) | 處置 |
|---|---|---|---|
| `WThreejsVue.vue` | 初始化失敗 | `failed to initialize, see the error event` | 不附內容(已發 `error`) |
| 同上 | 套用某設定鍵時拋錯 | `failed to apply opt.<鍵>` | 依 `logDetail`、`funLog` |
| 同上 | 未知之設定鍵 | `尚未建置 <鍵> 之 set 函數`(無前綴) | 沒有錯誤,只有文字 |
| 同上 | 更換模型時拋錯 | `failed to replace the models, see the error event` | 不附內容(`setMeshs` 拋錯前必先發 `error`) |
| 同上 | 套用一批變更時拋錯 | `failed to apply the changes of opt` | 依 `logDetail`、`funLog` |
| 同上 | 更新流程拋錯 | `failed to update` | 同上 |
| 同上 | `dispose` 之監聽者拋錯 | `a listener of dispose failed` | 同上 |
| 同上 | 選單項之識別不存在 | `invalid id[<識別>]`(無前綴) | 沒有錯誤,只有文字;不再印出該項與對照表 |
| `plot3d.mjs` | 繪製拋錯 | `failed to draw` | 依 `logDetail`、`funLog`;重複者只一次 |
| 同上 | `prog` 之監聽者拋錯 | `a listener of prog failed` | 同上 |
| 同上 | 每格更新拋錯 | `failed to update a frame` | 同上 |
| 同上 | 座標軸之物件既非線亦非標註 | `an axis object has neither a line nor a label` | 沒有錯誤,只有文字 |
| 同上 | 模型或標註之顯隱、模型之顏色、標註之文字與樣式設定失敗 | `failed to show or hide a model`、`failed to show or hide a label`、`failed to change the color of a model`、`failed to change the text of a label`、`failed to change the style of a label` | 依 `logDetail`、`funLog` |
| 同上 | 釋放 WebGL 失敗 | `failed to release the WebGL context` | 同上 |
| `atSlices.mjs` | 某模型切割拋錯、某剖面更新拋錯 | `failed to cut a model`、`failed to update a slice` | 經 `plot3d` 之 `logError` |

  原於建立座標軸時印出物件之除錯輸出 2 處已移除.
