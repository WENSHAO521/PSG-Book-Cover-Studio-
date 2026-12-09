# PSG Font Registry — 第一階段：上游准入預檢

## 定位

現有 Fontsource 套件、字體 ID、CSS 及出版引擎不變。此階段僅建立開源字體候選的可重現查核，並非已可選用的字體，也不在瀏覽器連接 GitHub、npm 或 Google Fonts。現有書稿不自動升級字體。

上游 [fontsource/font-files](https://github.com/fontsource/font-files/tree/8d43b4d24a9be5cb5e958cb21cc0345df7bb542f) 已固定 commit。四款候選的 metadata.json、package.json、LICENSE、published.json 及 CSS 宣告已查核；版本以各字體 npm package 版本為準，並非 Google 字體版本或 GitHub 倉庫版本。

## 執行

在專案目錄使用 Node.js 22：

```sh
node --test scripts/font-registry-preflight.test.mjs
node scripts/font-registry-preflight.mjs
```

只核對上游及 npm 登錄資訊、不下載完整套件時使用 `--metadata-only`。預檢輸出 JSON 至 stdout；錯誤時退出碼非零，不寫入 package.json、lockfile 或現有字體資源。完整模式串流下載 npm archive、核對 SHA-512，並限制資源大小。不執行套件腳本、不自動安裝或改動原稿。

## 准入後續（尚未執行）

1. 人工審查 JSON 報告和各字體授權；npm archive 完整性僅證明與 npm 宣告一致，不代替 GitHub 來源與已安裝文件逐項核對。
2. 在獨立開發分支執行 npm install --save-exact --ignore-scripts，生成真實 lockfile；核對安裝的 metadata、LICENSE、CSS 與固定上游資料。不得手寫 integrity。
3. 接入現有 fontLibrary.ts、fontLoader.ts 及 CSS 產生器，保留既有 ID；新字體採 lazy 並保留 Unicode 切片與授權原文。核對每一個 WOFF2 路徑、檔案大小及缺字；不得未驗證覆蓋就移除大型切片。
4. 執行 typecheck、lint、Vitest、build、Playwright；實際測試 PDF 字體載入、嵌入、搜尋性與 EPUB 局部字體資產及授權；未支持的 EPUB 入口不得宣稱可嵌入。
5. 通過後才出現在共同 Font Studio；不將未驗收候選加入快捷清單。將來的擴展字體託管需另做固定版本、同源資源及離線恢復設計。

四款為首批受控候選，不是全量 Google Fonts 鏡像。禁止直接以浮動 main 或即時 CDN 作為正式排印資源。

## 第二階段：實際安裝資源對照

`config/font-registry-assets.json` 鎖定同一上游 commit 的 LICENSE、metadata、指定 CSS 與全部 WOFF/WOFF2 資源的 Git blob SHA-1 及位元組長度。Git blob 身分核對不取代 npm SHA-512；兩者均需通過。新增 `scripts/font-registry-installed.mjs` 檢查隔離安裝的 package-lock、版本、授權、CSS、字檔大小、Git blob 指紋及檔頭，拒絕符號連結及非本地資產。尚未證明字形品質或實際出版輸出。

手動 workflow「Font Registry candidate verification」使用 Node 22，先跑離線測試，完整預檢四個 npm archive，再於 RUNNER_TEMP 獨立目錄安裝固定版本（不執行套件腳本）。驗證成功才上傳三份 JSON 報告，保留三天；不把字檔放入 artifact，不改專案 package.json／lockfile，不觸發部署。Workflow 尚未執行；若未合併的新增 workflow 無法在 Actions 選單選取，須先在預設分支存在相同 workflow 定義，或於有網路的開發環境手動執行相同指令。此階段不宣稱候選已啟用。

## 從尚未合併的分支驗證（第三階段）

既有 `Studio checks`（`.github/workflows/ci.yml`）已在 main 註冊。Actions → Studio checks → Run workflow，選擇 `feat/font-registry-preflight-20261209`。此分支版本的 workflow 將呼叫同一個隔離候選驗證流程，跳過一般 studio/e2e 工作；其他分支不變。不新增自動觸發、不修改網站部署、不修改專案依賴。亦可使用 `gh workflow run ci.yml --ref feat/font-registry-preflight-20261209`。成功後下載 `font-registry-verified-candidates` 報告；這是資產准入而非正式出版驗收。只有實際通過報告才能作為下一步安裝及鎖檔依據。若 Runner 額度不足，使用具備 npm 網路的本機執行同樣命令。

## 正式開發環境：接入第一批字體（第四階段）

不必等待 GitHub Actions 額度，也不需要新增 R2 或外部 CDN。使用有網路的本機開發環境，在此 PR 的乾淨工作樹執行：

```sh
node --test scripts/font-registry-{preflight,installed,integrate}.test.mjs
node scripts/font-registry-preflight.mjs > /tmp/psg-font-preflight.json
npm install --save-exact --ignore-scripts @fontsource-variable/noto-serif-hk@5.3.2 @fontsource/biz-udmincho@5.3.1 @fontsource/gowun-dodum@5.3.1 @fontsource-variable/stix-two-text@5.3.1
node scripts/font-registry-integrate.mjs /tmp/psg-font-preflight.json
npm run typecheck
npm run lint
npm test
npm run build
npm run e2e
```

整合命令先驗證真實根依賴及 lockfile、完整 archive 報告與本機每份資源，然後生成四款按需 CSS 和 `src/core/fontRegistry.generated.ts`。該模組在未安裝時維持空清單；啟用後直接進入既有 FONT_LIBRARY、FONT_LOADERS、局部出版字體與正文角色選擇邏輯；封面特殊字體的 legacy TypeFont 限制仍保留。不使用遠端字體 API，也不改舊字體 ID 或預設字體。STIX 另外生成與原有 QJ Latin 限定版一致的窄範圍別名。所有實際引用 WOFF2 必須小於等於 1 MB，超過則整批拒絕，保留原 CSS 每個 unicode-range，不刪除引用中的字形；未引用的整區後備檔不輸出到網站。原始套件及 LICENSE 留在 npm 依賴中。生成檔案、package.json、真實 lockfile 及驗收結果一同提交；如果任何步驟失敗，不提交部分安裝或部署。正式 PDF 及 EPUB 驗收仍是後續獨立步驟；不因字體可載入而宣稱所有 EPUB 字體入口皆支援嵌入。

## Font Registry 4.0：動態發現（第五階段）

保留前四階段的受控本機安裝路徑，新增獨立的線上資源目錄。使用 Fontsource 官方 `/v1/fonts` 與 `/v1/version/{id}`，僅在使用者開啟「線上開源字體」時讀取公開目錄（24 小時快取、手動更新、錯誤時保留舊快取），本地搜尋、文字分類、已登錄字族去重及分頁。僅查詢明確選取的字體版本；目錄的原始版本不等同 npm 版本。請求不包含書稿、搜尋字串或使用者識別，限制回應大小與請求時間，不執行遠端 CSS，不下載字檔。限制 ID 的既有入口不展示線上目錄，其他入口也不允許以未驗證的遠端 ID 套用或重設。下一階段才接入逐款授權、固定版本資源驗證、實際字樣與持久快取；PDF/EPUB 輸出需獨立驗收。目前只有目錄和版本發現，沒有正式字體下載或安裝。官方文件：https://fontsource.org/docs/api/fonts 、https://fontsource.org/docs/api/version 。

## 第六階段：固定版本線上試看

選取線上候選後，使用者主動點擊「取得試看及授權」才取得精確靜態 npm 版本的 package.json、LICENSE 與正常體字重 CSS（jsDelivr 官方 npm 路徑）。第一版僅接受 OFL-1.1 標記及具主要章節的授權原文，計算本次取得文件 SHA-256，並不等於獨立可信完整性驗證。CSS 僅作資料解析，不注入 DOM；拒絕任意 URL 或額外規則，依固定公開試看文字及宣告的 Unicode 範圍選擇至多八片 WOFF2、單檔 1MB／總量 4MB，限制請求時間。檔頭核查後交由瀏覽器 FontFace 載入及原生清理，使用臨時專用字族名稱，離開詳情或重試即移除。試看不傳書稿，不安裝、不持久化字檔，不寫入書稿。上游宣告範圍及 FontFace 成功不等於 cmap 真實字形或出版內嵌驗證，個別字元仍可能回退；待後續安全解析、可信雜湊校驗及持久快取。固定靜態版本試看與可變字體正式安裝分開。目前未執行實際網路／CORS 或瀏覽器測試。

## 第七階段：試看資源快取、實際字形與請求中止

修正 Codex P2：HTTP 非成功或 Content-Length 超限等早期拒絕時立即 abort，目錄與字檔請求皆適用。新增獨立 IndexedDB `psg-online-font-preview-v1`，按字族 ID、精確靜態版本及字重保存成功試看所需原始套件資料、授權、CSS 與 WOFF2；最多 12 組／24 MB，舊記錄依最後成功使用時間淘汰。讀取時檢查路徑、大小、SHA-256，重新走授權、CSS、字檔與字形核查；雜湊只檢測本地資料損壞，不代表與獨立可信來源一致。配額／儲存錯誤不影響本次試看。僅在使用者重新試看時讀取；不是正式安裝字體、不可寫入書稿。先由瀏覽器 FontFace 驗證，再以獨立 Worker、8 秒執行期限、8 MB 宣告解壓容量及指定 Brotli 輸出長度讀取 WOFF2 cmap/maxp/OS/2，逐個檢查本次非空白試看碼位是否對應有效非零字形；拒絕受限／不可子集／僅點陣標記。此界限不是針對所有惡意字體的絕對記憶體保證；不宣稱完整語言覆蓋、字形整形、獨立可信資源完整性或正式出版驗收。未實際執行測試，正式安裝、持久版本引用與 PDF/EPUB 仍在後續階段。

## 第八階段：固定版本完整套件待安裝區

在選定線上字族後，靜態／可變套件可由使用者主動取得；僅向 npm registry 請求精確版本 metadata 與官方 tarball，核對包名、版本、OFL-1.1 標記、精確 URL 及 SHA-512 SRI，再將原始壓縮套件存入獨立 IndexedDB `psg-online-font-packages-v1`。單套 48 MB，總量 128 MB／24 套，不自動淘汰或覆寫同版本完整性資訊，支援取消、顯示接收量及明確移除。儲存成功前不得顯示已保存；重用時核對 SHA-512。登錄站 SRI 是本次取得的權威登錄資料，不是獨立簽章或上游 Git commit 證明。這一階段不解包、不執行 npm 腳本、不安裝 FontFace、不修改書稿；套件授權原文、資源清單、完整字族准入及出版輸出仍需後續檢查。取消發生在已開始的原子保存交易後，已完整校驗的套件可能仍保存。實際 registry CORS、下載、IndexedDB、構建及瀏覽器尚未驗證。

## 第九階段：完整套件安全解包及資源清單

修正 Vite Worker ES module 輸出（Codex P1；Brotli 動態 import 不可使用預設 IIFE code splitting）。保存後的套件可主動在獨立 Worker 再校驗 SHA-512、限量 gzip 解壓（128 MB）、解析標準 ustar（最多 6000 成員、header checksum、正確結尾、package 根路徑、拒絕重複／穿越／連結／特殊成員與不支援的擴充格式）。無任何磁碟路徑寫入或腳本執行。從套件本身核查 metadata、package identity、OFL 原文，按靜態字重及正常／斜體或可變 wght CSS 建立完整引用清單，僅接受本套件 WOFF2、有效範圍及字檔檔頭、SHA-256，保留每個原始宣告順序；超限或遺失即拒絕。Worker 60 秒逾時可取消，僅回傳資源清單與授權，不持久化第二份字檔。此版本支援保守的標準 tar 和 wght CSS 子集，不承諾所有上游變體皆可解析。未逐檔解析 cmap/OS2/fvar，未完成正式登錄、套用及出版輸出。尚未實際構建或測試。

## 第十階段：逐檔准入及固定本機資源

既有完整套件可主動進行逐檔核查。獨立 Worker 再驗證完整 archive、資源清單和字檔 SHA-256，讀取每個 WOFF2 的 cmap/maxp/name/OS/2 與可變 fvar，核對實際靜態字重、斜體、無限制 fsType 與 wght 範圍。每份宣告最多抽查 128 個碼位，要求存在有效非零字形；不是全量 cmap 覆蓋或地區字形、整形驗證。180 秒逾時可取消。成功後原子更新既有 archive 記錄，保存 `online:s|v:字族ID:版本`、原始 SRI、清單 SHA-256、資源數與時間；不複製字檔、不自動淘汰，已固定套件不可經待安裝區移除或批次清理。同版本清單變動拒絕覆寫。此為正式資源固定基礎，尚未注入出版 CSS、開放字體選單、修改書稿或支援 PDF/EPUB。既有讀檔仍未接受 online ID，故不可提前套用。需要實際構建、瀏覽器與出版驗收。

## 第十一階段：固定版本本機字族還原與離線試看

將已固定套件透過原有解包 Worker 重新核對 SRI 及原始清單 SHA-256，僅轉移引用的 WOFF2 資源。建立可逆的版本 ID／安全 CSS 字族名，依原始宣告順序生成本機 Blob URL 的 @font-face，保留正常／斜體、字重範圍與 Unicode 範圍，拒絕遠端 URL。統一 runtime lease 負責共用載入、取消及釋放 Blob／CSS，會話容量 96 MB；已固定資源可從 Font Studio 獨立入口離線瀏覽與試看，使用目前試看文字但不發送網路。加入既有 ensureFont/ensureFamilies 的按需載入分派供後續出版使用。為避免未完成匯出保護而產生錯誤成品，此輪仍不擴大 isFontId 或 parseSlotFont，不把 online ID 接入正式套用、正文角色或匯出；這些需要與缺失資源及 PDF/EPUB 防錯同時完成，不能單獨放行。本輪沒有修改書稿資料。新增身分及 CSS 生成測試，尚未執行實際瀏覽器與構建。

## 第十二階段：固定版本字體的輸出資源接入

新增 EPUB 局部格式固定字體收集器：從本機已固定套件重新核對資源後取得 WOFF2，依文字碼位與宣告範圍選取切片，保留字重、斜體、宣告順序及獨立 OFL 原文，不將 Blob URL 或遠端 URL 寫入 EPUB，資源缺失、版本不符、無宣告範圍或不支援的線上後備組合時停止。封面 PNG／JPEG／印刷 Canvas／EPUB 封面擷取對線上字族增加強制載入與嵌入失敗檢查，本機 Blob 不加入全局 data URL 快取。此輪僅建立局部 EPUB 與封面資源基礎，沒有啟用書稿選用；宣告 Unicode 範圍不等同實際全部 cmap 或整形驗證，正文角色與 PDF 列印管線、書稿讀檔及缺失版本恢復尚未接入。測試已增加，尚未實際執行。

## 第十三階段：書稿固定引用與精確恢復核心

封面／扉頁／版權頁 SlotFont 可讀取合法 online ID 及可選 onlinePin（原始 npm SHA-512 SRI＋清單 SHA-256），與本機安裝狀態無關；缺少／不合法 pin 不會清除 ID，也不允許猜測恢復。恢復核心只接受同一版本及書稿 SRI，逐檔准入前核對預期清單指紋，保存後再次驗證固定記錄及還原資源。仍不擴大通用 isFontId 或選擇器准入。印前檢查及 formalOutputErrors 對保留線上 slot 引用明確阻擋，直到出版輸出驗收完成。新增解析與指紋測試；尚未執行構建及實際恢復測試。

共用 SlotFontField 增加明確固定版本標識及主動恢復入口，支援下載進度、取消、錯誤與重新核對。缺少指紋時不發送請求，不使用自訂字體的錯誤提示，也不改寫書稿。此輪只處理已存在的線上引用，不宣稱已開放套用或正式輸出。

## 第十四階段：統一正式輸出阻擋及實際字體載入

修正 3a3dc78 的三項 Codex P2。共用 onlineFontOutputErrors 在讀取書稿原始字體引用後、渲染前阻擋未驗收線上字體，不依賴版權頁是否存在。正文 PDF（含校樣與全套）及封面 PNG/JPEG、CMYK PDF、EPUB 封面預覽皆接入；保留正式 EPUB 既有合規檢查。暫採整份書稿級阻擋，可能限制未直接使用線上字體的單冊或封面輸出，待完整輸出支援後再縮小範圍。Snapshot 對實際可見文字的線上字族、字重、斜體主動呼叫 FontFaceSet.load，拒絕空集合、非 loaded 或 sanitizer 錯誤；不只檢查登錄或 fonts.ready。仍非全量 glyph 或整形證明。新增三組測試，尚未實際執行。未開放正式線上字體套用。
