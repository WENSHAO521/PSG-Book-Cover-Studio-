# PSG Open Color Profiles

## 2.0（現行）：PSG 自建描述檔

`open-v2/` 內 9 份 CMYK 描述檔由本專案以 ArgyllCMS 自建，CC0 1.0 釋出（見 `open-v2/LICENSE-CC0-1.0.txt`），
新書預設使用。構建配方、來源、驗證流程見 [scripts/icc-build/README.md](../../scripts/icc-build/README.md)；
逐檔 SHA-256 與輸入指紋在 `open-v2/manifest.json`，色差與墨量結果在 `open-v2/verification-report.json`。
量測輸入只用 Fogra 公開數據（`color-data/fogra/`，原樣、署名）；北美、日本為 PSG 自有條件，對齊公開目標值。
不使用 ISO 15339-2 數據檔、Japan Color 套件或 JCS2011 數據，也不使用任何協會的名稱作產品名。

| 描述檔 | 介面名稱 | 地區 | 紙種 | TAC 上限 | 依據 |
| --- | --- | --- | --- | ---: | --- |
| psg-eu-coated-2026 | PSG 歐洲銅版紙 2026 | 歐洲、中國、國際 | 銅版（含 OBA） | 300% | FOGRA51 直建 |
| psg-eu-coated-classic-2026 | PSG 歐洲銅版紙（經典）2026 | 歐洲、中國、國際 | 銅版 | 300% | FOGRA39 直建 |
| psg-eu-uncoated-2026 | PSG 歐洲膠版紙 2026 | 歐洲、中國、國際 | 膠版（非塗布） | 270% | FOGRA52 直建 |
| psg-na-coated-2026 | PSG 北美銅版紙 2026 | 北美 | 高級銅版 | 300% | FOGRA51 為底，ISO/PAS 15339-2 表 1–3 目標值 |
| psg-na-publication-2026 | PSG 北美輕塗紙 2026 | 北美 | 輕塗／雜誌 | 280% | FOGRA39 為底，同上 |
| psg-na-uncoated-2026 | PSG 北美膠版紙 2026 | 北美 | 書刊膠版 | 260% | FOGRA52 為底，同上 |
| psg-jp-coated-2026 | PSG 日本銅版紙 2026 | 日本 | 銅版 | 300% | FOGRA39 為底，Japan Color 2005 公開說明表 3.3.3 紙種 1 |
| psg-jp-uncoated-2026 | PSG 日本膠版紙 2026 | 日本 | 非塗布書刊紙 | 260% | FOGRA52 為底，同表紙種 4 |
| psg-micro-cmyk-2026 | PSG 輕量 CMYK 2026 | 國際 | 電子書／螢幕 | 300% | FOGRA39，< 20 KB |

中國：GB/T 17934.2-2021 等同採用 ISO 12647-2:2013，推薦表直接對應歐洲三份。按地區與紙種推薦的邏輯在 `recommend.ts`，
介面在封面 CMYK 輸出與交付頁。已選用 1.x Amethyst 檔的書照舊使用原檔，不靜默改變分色；1.x 檔案與證據保留在本目錄與 `candidates/`。
PDF OutputIntent：直接以 Fogra 數據構建者寫入 FOGRA39／51／52（Fogra 允許以此代碼標示參考數據）；PSG 自有條件以描述檔名稱作 Custom 條件。

全部只經數位驗證（擬合平均 ΔE00 < 1.0、三種意圖總墨量不超限），尚未經實物印刷或 PDF/X 預檢；正式量產請以印廠打樣為準。

## 1.x（舊版，保留給已選用的書）


## 現行資源與發布範圍

本版使用固定上游提交的 Amethyst CMYK ICC Profiles，替代原 ECI 內建資源。所有 14 份 ICC 二進制保持上游原樣，資源授權以其 CC0-1.0 聲明及內嵌 cprt 為依據（見 LICENSE-CC0-1.0.txt），其中 **9 份僅供試印，另 5 份隔離、不打包至網站**。原始印刷特性資料不隨本倉庫重新分發。上游明示實際印刷驗證尚未完成，不得宣稱與 ECI 分色結果等價或已取得 PDF/X 認證。

| 印刷條件 | TAC | Max K | 現行狀態 |
| --- | ---: | ---: | --- |
| FOGRA51 | 300% | 96% | 試印候選 |
| FOGRA52 | 300% | 96% | 試印候選 |
| FOGRA39 | 300% | 98% | 試印候選 |
| FOGRA47 | 300% | 98% | 試印候選 |
| FOGRA27 | 300% | 100% | 歷史條件，試印候選 |
| FOGRA28 | 300% | 100% | 歷史條件，試印候選 |
| FOGRA29 | 300% | 100% | 歷史條件，試印候選 |
| CRPC6 | 320% | 100% | 試印候選 |
| JCS2011 | 350% | 80% | 試印候選 |
| TR003 | 300% | 100% | 待參考數據擬合 |
| TR006 | 310% | 100% | 待參考數據擬合 |
| CRPC1 | 240% | 100% | 墨量超限，隔離 |
| CRPC3 | 260% | 100% | 墨量超限，隔離 |
| CRPC5 | 260% | 100% | 墨量超限，隔離 |

TAC、Max K 是生成參數，而非整個色彩空間的實測保證。純 K 後處理可能達 K100；正式量產須由印廠確認。原 ECI ID 不自動遷移，不會以不同分色條件靜默替代；若印廠指定 ECI、FOGRA53 或覆膜專用設定檔，仍可自行合法取得並匯入原檔。

- 上游固定版本：https://github.com/pmjdebruijn/amethyst-cmyk-icc-profiles/tree/5a36861414d0b634d6f7a1d34ffa4dd2a895a92e
- 特性數據來源見各驗收記錄及 https://registry.color.org/cmyk-registry/；上游生成腳本原樣保存為 upstream-generation.sh。
- 固定指紋及資源身份：registry.ts、international-candidates.json；新增五份的准入證據：trial-admission.ts；實際打包入口：src/ui/icc.ts。
- 最新全量回歸證據：evidence/print-parity-48376397243.json（#156 整合基線 83556e5，1,264 項單元測試及 11 項瀏覽器測試全部通過）。
- 刪除當前源碼樹不等於清除 Git 歷史、既有部署、快取或已發行產物。公開發布前須另行審查 ECI 舊檔可存取性；不可未經授權重寫 Git 歷史。

## 歷史開發及驗收記錄

下列階段保留當時的驗收狀態與限制，並非現行資源清單；資源現行狀態以本頁首表及程式碼准入判定為準。

## 第二階段：數位分色驗收

先執行 `npm ci`、`npm run typecheck`、`npm test`、`npm run build` 及 `npx playwright install chromium`。在 POSIX shell 中執行：

```sh
PSG_CMYK_PROOF=1 PSG_CMYK_REPORT="$PWD/icc-engine-proof.json" npx playwright test e2e/cmyk-engine-proof.spec.ts
PSG_CMYK_QUALITY=1 PSG_CMYK_QUALITY_REPORT="$PWD/icc-quality-report.json" npx playwright test e2e/icc-color-quality.spec.ts
```

品質診斷使用實際應用程式的 Little CMS WASM 轉換路徑，對每一候選的兩種意圖執行 17×17×17 sRGB 色塊與 256 階灰階（每次 5,169 色塊，合計 41,352 次分色樣本）。報告含 ICC 指紋、TAC、Max K、超限計數、CIEDE2000 平均／P95／最大值，以及灰階的 CMYK、黑墨佔總墨量比例和預測 Lab。黑墨比例只是 GCR 診斷指標，不是 GCR 生成參數或純 K 保證。墨量檢查允許 8-bit 量化的半 LSB/通道，超限即測試失敗；有限抽樣不能證明整個 LUT 的上限。

色差比較為原始 sRGB Lab D50 與 ICC 預測 CMYK Lab D50，皆採相對色度且不再加 BPC；分色採應用程式原有意圖及 BPC。色域外樣本及黑點差異會造成合理色差，故不設虛構的通用 ΔE00 合格線。此報告不是 Fogra 特性數據獨立比對、實物量測、ISO 合約打樣或 PDF/X 預檢。不得據此解除 experimental 狀態。報告本地保存，不上傳 ICC 或 PDF 試樣。實測結果須另行記錄。

## 第三階段：輸出後處理與墨量檢查

報告 schemaVersion 2 同時記錄 ICC 原始分色（metrics）與預設純黑版後處理（neutralKMetrics）。純黑版是應用程式的額外規則，可能使黑墨達 K100，不能當作 ICC 原始 LUT 超限；原始 Max K 仍獨立判定，後處理 TAC 亦須檢查。保留使用者選擇與工藝版既有規則，不自動削減黑墨。交印 UI 顯示最嚴格的使用者／ICC 生成 TAC 檢查上限及實際最大黑墨量；超限是提示而非墨量裁切，未取得印廠確認前不視為合格。每個原始分色樣本另有一份後處理診斷，並不代表新增獨立分色樣本。

## 第四階段：特性數據擬合檢查

首輪數位實測摘要固定於 evidence/digital-proof-48361941699.json（來源為 Actions 日誌，不包含原始 ICC 或測量數據）。四份 ICC 原始 TAC/Max K 均無超限；純黑版後處理可達 K100，仍需印廠確認。此結果不解除 experimental。

新增 Fogra A2B 擬合診斷：使用 ICC Registry 提供的 FOGRA51、FOGRA52、FOGRA39L、FOGRA47L 各 1617 個原始 CMYK/Lab 色塊，採 16-bit CMYK 輸入、絕對色度 Lab D50、不加 BPC，記錄參考檔 SHA-256、均值、P95、最大 ΔE00 與最差色塊編號。這些也是上游生成 ICC 的特性數據，故只代表擬合一致性，不是獨立留出樣本或實物印刷驗證。無虛構合格門檻。原始特性數據不提交、不重新分發。

使用者可從 https://registry.color.org/cmyk-registry/ 取得四份原始 TXT 檔並置於本機資料夾，執行：

```sh
PSG_FOGRA_PROOF=1 PSG_FOGRA_DATA_DIR=/path/to/chardata PSG_FOGRA_REPORT="$PWD/fogra-fit.json" npx playwright test e2e/icc-characterisation.spec.ts --project=desktop
```

## 國際印刷條件資源盤點（尚未啟用）

international-candidates.json 記錄同一固定上游修訂的另外十個不同印刷條件，每個條件只選一個 TAC 版本；加上現有四種，合計十四種。清單來自上游生成腳本和 Git tree，Git blob/大小已核對；尚未取得逐檔 SHA-256、檢查 ICC 內嵌授權、實際引入二進制或執行 WASM 驗收，故狀態 inventory-only，不參與匯出選單或預設配置。名稱保留上游描述，尤其 CRPC1 的 newspaper 標示不代表其官方印刷標準名稱。TAC/Max K 僅為生成參數。後續需核對官方條件、參考數據授權、PDF OutputConditionIdentifier、每個 ICC 的完整性與實測品質。第十五種條件尚需另覓具明確可重新分發授權的來源，FOGRA53 等暫保留自行匯入。

第二輪驗證 #48363081495 因 e2e/icc-characterisation.spec.ts 未使用的 L 變數觸發 TS6133，已修正；該次未執行參考數據轉換，不計入實測。四份 Fogra 官方 TXT 的欄位及 1617 色塊宣告已核對（FOGRA51/52 使用 FILE_DESCRIPTOR，39L/47L 使用 DESCRIPTOR）。

## 第六階段：國際候選二進制隔離驗收

四份 Fogra 擬合實測已保存於 evidence/fogra-fit-48363669577.json，共 6,468 色塊；只屬生成數據擬合，不解除 experimental。新增十份候選原樣置於 candidates/，大小、prtr/CMYK/acsp 檔頭、cprt CC0 聲明及 Git blob 已與固定上游版本核對。此目錄不匹配現有內建 ICC 非遞迴 glob，不進入正式匯出選單。逐檔 SHA-256 由獨立測試計算並記錄，未固定前不得進入啟用 registry。官方條件識別碼參考 https://registry.color.org/cmyk-registry/ ，TR003/TR006 使用 ICC 登錄名稱，CRPC 使用 CGATS21-2 前綴，不依模糊名稱匹配。仍需另行審查特性數據來源權利及實際印刷驗證。

```sh
PSG_ICC_CANDIDATES=1 PSG_ICC_CANDIDATES_REPORT="$PWD/icc-international-proof.json" npx playwright test e2e/icc-international-candidates.spec.ts --project=desktop
```

十份候選各兩種意圖、5,169 色塊，共 103,380 原始分色樣本，另計純 K 後處理；原始墨量超限及後處理 TAC 超限仍使測試失敗。不得把隔離候選測試通過等同於正式輸出准入。

## 第七階段：國際候選實測分類（尚未啟用）

Actions #48365041643 完成十份 ICC 的檔案完整性、103,380 次分色樣本及後處理診斷；typecheck、單元測試及構建成功，但整體工作流程因墨量超限而失敗。摘要固定於 evidence/international-proof-48365041643.json，十份 SHA-256 已固定。FOGRA27、FOGRA28、FOGRA29、TR006、CRPC6、TR003、JCS2011 通過本輪抽樣門檻（digital-pass）；CRPC1、CRPC3、CRPC5 未通過（digital-fail）。不得放寬原生成 TAC 或裁切墨量以使測試通過。兩種意圖皆須通過，且指紋與證據完全一致；admission.ts 提供拒絕缺失或不一致證據的檢查。所有十份仍隔離，尚未加入正式選單；七份可進入下一輪特性數據擬合及輸出驗證。三份需評估同條件較低 TAC 的候選或重新生成，使用新的指紋與獨立證據。原始參考數據授權及實際印刷驗證仍待確認。

## 第八階段：國際特性數據及超限整改

五份直接 TXT 來源（FOGRA27L/28L/29L、ISO15339-CRPC6、JapanColor2011Coated_k1）新增嚴格擬合測試，共 7,689 色塊；逐檔核對 SHA-256、兩種意圖的既有數位准入證據與參考描述／色塊數。TR003/TR006 的來源為上游列出的 APTech ZIP，尚需檢查壓縮包內文件及描述，不列入本輪直接 TXT 測試。FOGRA27 已被 FOGRA39 推薦替代，舊條件只作歷史相容候選。

三份失敗 ICC 在固定上游版本中沒有更低 TAC 變體。regeneration-plan.json 記錄待評估的生成參數（230/250/250），不更改 240/260/260 驗收上限，不裁切墨量，不生成或重新分發尚未確認資料授權的 ICC。此為工程試驗參數，並非印廠推薦值。

```sh
PSG_INTERNATIONAL_FIT=1 PSG_INTERNATIONAL_DATA_DIR=/path/to/reference PSG_INTERNATIONAL_FIT_REPORT="$PWD/international-fit.json" npx playwright test e2e/icc-international-fit.spec.ts --project=desktop
```
參考檔以條件代碼命名，例如 FOGRA27.txt、CRPC6.txt；來源見測試。尚無本輪實測結果。

## 第九階段：參考資料來源鑑別

#48366306171：四個單元測試文件共九項通過，五份 TXT 下載成功，但 A2B 擬合因描述欄位與預設不符而中止。保留原嚴格解析，增加條件名稱及實際描述／色塊數診斷。此前 7,689 為預估，不是實測色塊數。

scripts/inspect-icc-reference.py 可對本機 TXT 或 APTech ZIP 進行只讀盤點，輸出 SHA-256、資料描述、欄位、宣告／實際色塊數；不輸出原始測量數值，不解壓到檔案系統，限制 ZIP 容量及成員數。先從正式來源取得資料，人工核對條件及再分發權限，才將精確描述／數量固定到擬合測試。TR003/TR006 須以 ZIP 成員指紋和實際 CMYK/Lab 欄位確認，不猜測內部檔名。

## 第十階段：固定官方參考資料指紋

#48367249973 成功取得八份直接 TXT 的實際 metadata（12,540 色塊），但兩份 APTech ZIP 未下載，工作流程整體仍為 failure。原始日誌的 metadata 存於 evidence/reference-inventory-48367249973.json。FOGRA27/28/29 的內部 DESCRIPTOR 不帶 L；修正五份擬合測試並固定全部五份原始檔 SHA-256，保留嚴格資料欄位、色塊數及描述檢查。另三份 ISO CRPC 來源指紋已取得，供未來再生成權利審核；不因公開下載而推定再分發授權。TR003/TR006 可透過 ANSI 2016 標準頁的 Free Download 入口人工取得，仍需確認原始測量檔與上游生成資料的版本一致；不使用未核對第三方鏡像。https://webstore.ansi.org/standards/npes/cgatsswoptr0032016 ; https://webstore.ansi.org/standards/npes/cgatsgracoltr0062016

## 第十一階段：PSG Color Profile Builder（本機試驗）

scripts/build-icc-profile.py 預設僅規劃命令，不下載、不生成、不發布。以固定的 ISO 參考檔指紋、原低 TAC 方案及使用者提供的 sRGB mapping profile 建立可追溯命令。實際執行需要使用者自行完成權利審核並提供與 condition、referenceSha256、mappingSha256 相符的 JSON 授權記錄（localEvaluationAuthorized: true 及 basis），以及倉庫外尚未存在的輸出目錄。此記錄是人工權利審核的聲明，不代表程式能核實權利。ArgyllCMS 工具需自行安裝（>=3.1.0），記錄執行檔 SHA-256 和版本；不自動安裝或分發。生成結果標記 generated-local-unvalidated，releaseAllowed=false，不能直接進入 registry。原始資料與生成日誌只保存在本機，不上傳。保留原有驗收上限；再生成結果必須另行接受色差、墨量及印刷驗證。

```sh
python3 scripts/build-icc-profile.py CRPC1 --reference /path/CRPC1.txt --srgb /path/sRGB.icm
python3 scripts/test-build-icc-profile.py
```

本階段只提交工具及測試，不表示已取得 ISO 資料的衍生資源發布權，也不表示已執行 ArgyllCMS 生成。

第二批 A2B 擬合 #48367810338 已成功完成，完整五份參考指紋與 7,689 色塊結果存於 evidence/international-fit-48367810338.json。累計九份 ICC、14,157 色塊完成原始生成資料擬合，不代表實物驗收。TR003/TR006 仍缺參考資料；其餘三份超限 ICC 未生成替代檔。

## 第十二階段：PSG Color Management Center

CMYK 匯出新增可展開、只讀的色彩資源中心，顯示 14 種條件及來源、指紋、TAC/Max K、實測證據、地區／狀態篩選。擬合證據與 ICC 指紋匹配；候選數位狀態由准入驗證重新判斷。既有四份試印選項及自行匯入流程維持不變，十份隔離資源不增加輸出選單、下載或啟用入口。使用既有設計 token，支援暗色及窄版，未實際印刷認證。新 UI 須經獨立構建及瀏覽器驗收。

## 第十三階段：國際候選 PDF 輸出路徑

新增 output-profile.ts：只有具既有數位分色及匹配擬合證據的九份開放 ICC 可通過此診斷準備函數，逐檔校驗 CMYK printer header 與 SHA-256，使用明確的 ICC 登錄條件識別碼，避免以近似名稱推斷。既有四份試印輸出走同一函數；其餘五份只在隔離瀏覽器測試中走該函數，仍不加入正式選單。自行匯入的既有行為暫不修改。測試兩種意圖、純 K、內嵌 ICC、PDF OutputIntent、裁切／出血框、DeviceCMYK 影像解壓逐位元組一致及篡改拒絕；只保存摘要，不上傳 ICC 或 PDF 試樣。不是完整頁面視覺一致性或獨立 PDF/X 預檢。

## 第十四階段：實際輸出視窗 UI 驗證

新增專用瀏覽器測試，從交付中心開啟真實封面輸出對話框，檢查資源分類、地區／狀態篩選、驗收證據、指紋換行、未准入資源隔離及試印確認重設。亮／暗色各驗證 1440、390、320 px，擷取對話框截圖供人工審查。尚未開放五份新增試印資源，必須等待 PDF 結構驗收證據。

#48369949478：typecheck、10 項單元測試、構建、原四份 ICC PDF proof 均通過；新增五份測試因 Node ESM JSON import attribute 錯誤未執行。改用 Node 端 readFileSync 解析隔離候選清單，瀏覽器端仍使用 prepareOpenOutputProfile 的完整證據及指紋驗證。UI 測試亦移除同一 Node 端 JSON 靜態依賴。尚未完成新增五份 PDF 證據，不准入。

## 第十五階段：保存國際 PDF 證據及 UI 防護

#48370711817 的 output job 成功，五份候選各兩種意圖，共十份診斷 PDF；固定摘要於 evidence/international-output-48370711817.json。UI job 兩種主題均在選項定位時失敗，尚不能確定根因是標籤定位或本機資料載入。新增明確的 aria-label、穩定的內建 ID 斷言，內建 ICC 立即呈現而不依賴 IndexedDB／同步資料載入成功，失敗時提供錯誤提示。未改動現行四份試印准入；等待實際 UI 重測。

## 第十六階段：九份 ICC 試印准入

#48371799228 亮／暗色兩項 UI 測試成功（1440、390、320 px），附件 16318421813，SHA-256 3db7f4f541e550fee41d553b5a2e668335d5ad8587ebd69e8d73067a9bcbd0ea。新增五份候選的試印准入由 trial-admission.ts 依數位、擬合及兩種 PDF 意圖的匹配指紋證據判定，明確限制可打包的五個 ICC 路徑。原四份及新增五份合計九份均 experimental；CRPC1/3/5、TR003/006 不進入選單或打包。保留原候選文件位置及所有驗收記錄。新增設定檔採實際內建 loader 再驗證，而不是測試攔截器注入。此階段待整合驗收，不代表印廠認證。

## 第十七階段：完整封面印張回歸

#48372616065 的 build、UI jobs 已成功（十項單元測試、九份正式打包 ICC 指紋、隔離五份不打包、兩項亮暗色 UI 測試）。新增 518.6 × 246 mm 合成繁體範例完整印張，300 dpi，使用真實 Sheet 與 renderToCanvas，分別以 FOGRA51/JCS2011 轉換，核對 PDF 物理尺寸、裁切／出血、影像像素尺寸、來源與轉換影像指紋。不是原使用者書稿、不是正常向量 PDF 的視覺對照，也不是實物印刷認證；尚待測試。僅上傳 JSON 摘要。

九份 ICC 整合 #48372616065 三組工作全部成功，五份新增 ICC 經真正的內建資源 loader 生成十份診斷 PDF，證據固定於 evidence/nine-trial-48372616065.json。六種 UI 截圖已生成但尚未人工逐張審閱；完整封面印張測試仍待結果。

## 第十八階段：完整印張證據及主分支同步

#48373431124 完整印張通過，518.6 × 246 mm、300 dpi、6125 × 2906 像素；FOGRA51 最大 TAC 279%，JCS2011 310%，兩者超限比例 0。詳見 evidence/full-sheet-48373431124.json。這不是原書稿向量 PDF 的視覺對照或印廠認證。

主分支同步至 d16267831e39973ea8151140f15e387bf1ff6b70（含 #137、#155、#158、#159）。保留 main 的 EPUB、字體與 UI 變更，僅對 deliver.css 和 CmykExport.tsx 兩個重疊檔案合併：保留 main 容器排版規則與 select-compact/title，同時保留 ICC 試印及無障礙設定；其餘檔案逐項比對 Git tree。合併只發生在功能分支，主分支未修改。同步後須重新跑全量測試。

## 第十九階段：合併前驗收（九份試印候選）

#48375101205 基於 f100a767a5cdcc401172be289a092c9ca7d0530d（main d16267831e39973ea8151140f15e387bf1ff6b70）完成三組獨立驗證：135 個單元測試文件／1,256 項測試全部通過、Python 3 項通過、TypeScript/Vite 成功、九份正式打包 ICC SHA-256 一致且五份隔離資源未打包、5 項 ICC 瀏覽器測試通過。ESLint 0 errors / 2 warnings，警告所在 cover-masters/App.tsx 與 src/ui/Interior.tsx 和該 main 完全一致，未在本 PR 擴大修改範圍。詳見 evidence/merged-base-48375101205.json。

本版發行範圍：9 份內建試印候選、14 種資源目錄、5 份隔離候選、自行匯入印廠指定 ICC、具本機權利審核限制的生成工具。不得宣稱 14 份皆可交印或與 ECI 等價。未完成：原始書稿正常/CMYK PDF 的逐頁視覺比較、人工逐張 UI 截圖審查、實際印刷驗收、獨立 PDF/X 合規預檢、TR003/TR006 資料獲取、CRPC1/3/5 再生成及第十五種條件。舊 ECI 資源的歷史及既有部署可存取性仍需單獨審核。保留草稿 PR，未合併 main。

## 第二十階段：同步 #156 印刷一致性修復

main 新增 b2385eb5c95408ab0ebe5b5aaaa4e0659d2e41d1（#156）。已同步全部 14 個變更文件，CmykExport 唯一重疊處保留 physicalSizeMm:g.page 與原 ICC 指紋／試印控制；其餘 Git tree 逐項核對。#156 合成印張 Poppler 對照測試原依賴已退役 ECI ID，改為實際准入 FOGRA51 並通過 prepareOpenOutputProfile，保留原有 300/400/600/300 dpi 與冷暖快取檢查閾值；完整 ICC 印張測試採精確物理尺寸。#48375101205 的全綠結果只適用於前一基線，新基線須重測；不宣稱原始書稿已驗收。

## 第二十二階段：#156 與 #157 最終整合驗收

#48376397243 四組工作全部成功：135 個測試文件、1,264 項單元測試、Python 3 項、TypeScript/Vite、正式打包九份 ICC 及排除五份隔離 ICC、ESLint 0 錯誤／2 項警告、ICC 瀏覽器 5 項及印刷一致性 6 項。驗收基線為 83556e5（main b2385eb）；其後僅文件整理。原生 PDF、RGB 及 CMYK 合成封面使用 Poppler 的原有前景覆蓋門檻及 300/400/600/300 dpi 冷暖測試，所有斷言通過；不等同精確像素一致性或原書稿驗收。證據存於 evidence/print-parity-48376397243.json，記錄實際 job 日誌結果及附件 SHA-256；附件個別指標及六張 UI 截圖的審閱結果見第二十三階段。九份仍為 experimental，原 ECI 歷史／部署權利審查、獨立 PDF/X 預檢、實物印刷及未准入資源工作未完成。PR 保持草稿，未修改 main 或正式 CI。

## 第二十三階段：合併審查附件核對

實際下載兩份 ZIP 並核對其 SHA-256；讀取 parity-report.json 與 full-sheet.json，逐張檢視六張亮暗色 UI 截圖。可見 ICC 資料及 SHA-256 正常換行，320px 狀態選單折行；截圖只涵蓋已捲動的輸出視窗。冷／暖 300 dpi 五區全部指標完全一致。原生與 CMYK 灰階前景 IoU（300/400/600 dpi）分別為：後勒口 0.4125/0.4263/0.4642、封底 0.6704/0.6828/0.7191、書脊 0.7739/0.7928/0.8193、封面 0.7890/0.8066/0.8153、前勒口 0.5454/0.5573/0.5781。前景覆蓋門檻通過不代表精確像素或文字位置一致；抗鋸齒、取樣、閾值及版面差異均可影響 IoU，勒口仍需後續專項驗收。#156 整合後完整印張兩份 ICC 墨量實測 279%/310%，無超限。未取得原始書稿或合成 PDF 圖像以人工視覺對照，不解除試印限制。完整摘要見 evidence/print-parity-48376397243.json。

## 第二十四階段：ECI 發布範圍盤點（唯讀）

倉庫目前為 public。以 main `b2385eb5c95408ab0ebe5b5aaaa4e0659d2e41d1`、功能分支 `e85259ec6c35992dfc869bf83bb7413caa113c4e` 及共同祖先 `4075f86d2da9c5175ddbb692eba6068c32fca2f7` 的完整 Git tree 核對：main 與祖先均包含同一八份 ECI blob，共 15,288,502 bytes；功能分支 14 份 ICC 中不包含任何該批舊 blob。GitHub Releases API 返回 0 筆；不代表無標籤、其他分支、Actions 產物或外部部署。固定已知舊 blob 指紋及盤點範圍於 evidence/retired-eci-inventory.json。

### 發布與歷史處置順序

1. 先核對每份舊 ICC 的適用授權及供應方要求，並確認是否允許既有發布；不因「免費下載」推定再分發權，也不因本清單推定已違法。
2. 經所有者批准後發布新構建，確認正式站點僅載入九份准入 ICC；保留合法的使用者自行匯入途徑。檢查 Cloudflare 現有及舊版資源、部署、回滾版本及快取，按實際平台權限處置。
3. 若確需清除歷史，另行獲取所有者授權，先備份、盤點 refs/tags/PR refs/Actions 產物與 forks，再制定 Git 歷史清理方案及協作遷移；不得直接強制推送或刪除分支。轉私密也不能撤回既有外部複本。
4. 保留本次唯讀盤點與印刷試印限制。main 當前仍有舊 ICC；本 PR 合併可移除其當前樹，但歷史與實際部署須另行確認。現階段不執行合併、部署或私密化。

## 第二十五階段：官方 ECI 套件身份核對

#48380243946 成功取得五份官方 ZIP、八份歷史 ICC 的 Git blob 及 SHA-256 全部與官方檔案一致，逐檔內嵌 cprt 及隨附文件指紋見 evidence/retired-eci-license-48380243946.json。四份 2015/2020 PSO v3 資源明確限制未經 ECI 書面許可的再分發、出售及修改；2008 PSO Uncoated ISO12647 明示可分享但限制出售及修改；兩份 ISO Coated v2 及 eciCMYK v2 的 cprt 只有版權聲明，完整授權仍待查核。尚未閱讀隨附文件內容或確認所有者是否持有另外的書面許可，不作法律侵權判定。保留公開部署與歷史資源審核；不重新分發舊 ICC，不修改 main、部署或公開權限。

## 第二十七階段：官方附隨文件文字定位審核

#48381650729 成功重驗五個官方 ZIP 指紋及 11 份 PDF（31 頁、無空白提取頁）。四個關鍵詞命中均出自 2009 英／德文說明，涉及免費下載，未識別新的再分發授權。其餘 PDF 無本次關鍵詞命中；eciCMYK v2 ZIP 無 PDF 說明。此為文字定位結果，沒有逐頁視覺檢查、完整法律審查或另外書面許可核對；不能據此推定無限制。保留四份 PSO v3 的內嵌限制、另三份未確定條款及一份明示分享的分類。另依 ECI 官方工作色彩空間說明，eciCMYK 為 FOGRA53，eciCMYK v2 為 FOGRA59，不能混稱。摘要及附件指紋見 evidence/retired-eci-documents-48381650729.json。建議停止本 PR 功能擴張，保留九份試印資源及五份隔離資源；正式發布、舊部署清理、歷史處置、權限變更由所有者獨立決定。不重新分發原 PDF、ZIP 或 ICC，不修改 main、部署與正式 CI。
