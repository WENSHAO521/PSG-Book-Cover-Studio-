<div align="center">

# 全景印務 PSG Book Cover Studio

**學術圖書的封面設計、正文排版與印前交付工作台**

在瀏覽器中完成一本書從出版資訊、封面、正文到交印 PDF 的全部流程。<br>
書稿只存在使用者自己的瀏覽器，不經過任何伺服器。

`v1.1.0` · React 18 · TypeScript · Vite · Cloudflare Workers

</div>

---

## 目錄

- [概覽](#概覽)
- [主要功能](#主要功能)
- [母版體系](#母版體系)
- [快速開始](#快速開始)
- [開發與品質保證](#開發與品質保證)
- [專案結構](#專案結構)
- [輸出規格](#輸出規格)
- [部署](#部署)
- [文件索引](#文件索引)
- [第三方元件與素材](#第三方元件與素材)
- [版權與授權](#版權與授權)

## 概覽

全景印務是為學術出版設計的一站式製作工具，對象是編輯、美編與出版統籌。它把一般分散在排版軟體、設計軟體與印前檢查工具之間的工作，集中到同一份書稿裡：

| 工作區 | 用途 |
| --- | --- |
| 出版資訊 | 版權頁、CIP 資料、全套書號與定價、分冊規格 |
| 稿件管理 | 匯入 Markdown、Word 與圖片，分章、查找與替換 |
| 封面設計 | 50 款封面母版、展開印張、書脊、勒口、精裝與特殊工藝 |
| 正文排版 | 48 款正文母版，橫排與直排，注釋、文獻、索引、目錄 |
| 品質檢查 | 封面印前檢查、正文版面與校對檢查，點選即跳到問題位置 |
| 出版交付 | 印刷版、校樣版、電子版 PDF，CMYK 交印 PDF，EPUB 3，印製規格單 |

設計原則：

- **本機優先**：書稿存在瀏覽器 IndexedDB，以專案檔（`.qjyw.json`）搬移與備份，不上傳、不經過伺服器。
- **所見即所印**：預覽與輸出使用同一套 HTML 與 CSS，螢幕分頁與 PDF 分頁一致。
- **出版規範內建**：EAN-13 條碼、ISBN 校驗、出血與安全區、避頭尾、孤行控制、每章右頁起排等規則由程式處理，而不是靠人工記憶。
- **字型自主**：所有字型隨網站部署，不依賴 Google Fonts 或系統字型，在任何網路環境都能顯示與輸出。

## 主要功能

### 封面設計

- **畫布直接編輯**：點選畫布上任何一行文字即跳到對應欄位；可復原、重做，自動儲存。
- **50 款封面母版**：分八個系列，以統一的渲染引擎處理幾何、字級適配與安全區。樣式中心支援分類、篩選、搜尋、收藏、四種預覽、黑白預覽與並列比較。
- **專業編輯**：在畫布上點選、拖曳個別文字，圖層列表、逐元素調整位移、字級、字體與顏色；可把調整另存成自訂母版。
- **分冊與套書**：每冊獨立的冊次、ISBN、定價與開本；套書書脊連圖依各冊書脊寬度切分，並排成完整畫面。
- **精裝**：灰板厚、飄口、書槽、包邊、方脊／圓脊，分別輸出護封與書殼印張。
- **特殊工藝**：燙金、燙銀、局部 UV、擊凸、壓凹，每種工藝各出一張 100% K 版，另可輸出刀模版。
- **其他**：封面圖片與底紋、封底 QR Code、出版社標誌深淺自動切換、版本快照（每本最多 30 份，可比較差異）。

### 正文排版

- **稿件匯入**：Markdown、Word（.docx，保留標題、粗斜體、清單、表格、圖片與注釋）、圖片（可多選、選整個資料夾或拖入）。多個一級標題自動切章，並判斷書前、正文與書後。
- **48 款正文母版**：每款從扉頁、目錄、序、編首、章首、正文、注釋、圖表、參考文獻到後記整本設計，各有獨立性格；每款都支援橫排單欄、橫排雙欄、直排單欄、直排雙欄四種排法。
- **自動排版**：章首、書眉、頁碼、頁下注或章末尾注、圖表自動編號、三線表跨頁「續表」、避頭尾、孤行控制、長網址任意斷行、每章右頁起排。
- **直排**：由上而下、由右而左，右翻；直角引號、數字直立合字、直排三線表，書眉直書於切口。
- **參考文獻**：匯入 BibTeX、RIS、CSL-JSON 或 DOI；內建 GB/T 7714—2015／2025、APA 7、Chicago、MLA 9、AMA 11、Harvard、Vancouver、IEEE，亦可匯入自訂 CSL。
- **索引**：手動標記或依詞表自動標記，支援別名、子條目、參見；依筆畫（CNS11643 筆順資料）或漢語拼音分組排序。
- **標點與中英混排**：自動統一全半形標點、引號配對、刪節號與破折號，中英文間距與西文字體替換，不改動原稿。
- **書前與頁碼**：扉頁、版權頁、目錄、套書總目錄；書前羅馬數字，正文頁碼可從 1 起、自訂或接續上一冊；排完頁數與字數可寫回開本與版權頁。
- **交叉引用**：`{#名稱}` 定義、`[@名稱]` 引用，自動排成「圖 2-1」「表 3-2」「第一節」。

### 版權頁

封面與正文共用同一份版權頁資料，依書稿自動產生 CIP 資料與版權頁，可在獨立頁面（`#/colophon/<書稿>`）編輯、複製文字或單獨列印成 PDF。

### 品質檢查

- **封面印前檢查**：ISBN 格式與校驗位、書名與作者、出血、書脊與頁數是否相符、文字溢出、字型載入、圖片解析度（300 ppi）、近黑小字、元素重疊、工藝範圍。
- **正文檢查**：缺圖、低解析度圖、未使用的圖、超出版心、連續空白頁；校對繁簡混用、異體字、不成對的括號與引號、誤疊字。
- **封面與正文配對建議**：依封面母版推薦相襯的正文母版。

### 出版交付

- **印刷版／校樣版／電子版 PDF**：印前檢查有錯誤時，印刷版與校樣版不能輸出；電子版不受限制。
- **交印 PDF 後處理**：在本機為列印出的 PDF 寫入 TrimBox、BleedBox、文件資訊與章節書籤。
- **CMYK 交印 PDF**：在本機點陣化（300／400／600 dpi），以 Little CMS 轉 CMYK，寫成 PDF/X-1a:2001 結構並內嵌輸出意圖；可匯入印廠提供的 ICC 設定檔，報告最大總墨量。
- **EPUB 3**：可重排，含目錄、封面與注釋連結，帶各正文母版的主色與字體，直排書右翻。
- **其他**：預覽圖（封面、展開圖、套書書架圖）、印製規格單、書目 CSV 與 ONIX 3.0、全書庫備份（`.qjyw-library.json`）。

> 本工具沒有做獨立的 PDF/X 合規驗證，是否合格以 Acrobat 預檢或印廠檢查為準。ISBN 只檢查數字結構與校驗位，條碼實物仍須由印廠掃描驗證。

## 母版體系

| 類別 | 數量 | 系列 | ID 前綴 | 文件 |
| --- | --- | --- | --- | --- |
| 封面母版 | 50 | 品牌經典、經典學術、政策治理、歷史文明、哲學宗教、國際學術、科技現代、人文藝文 | `pcm-` | [docs/cover-masters](docs/cover-masters/README.md) |
| 正文母版 | 48 | 經典學術、現代理性、人文典藏、國際學術、東亞精排、專業應用、特色出版 | `psg-` | [docs/interior-design](docs/interior-design/README.md) |

- 舊版封面模板與舊版正文模板已退役；舊書稿開啟時依對照表自動換成新母版，不需人工處理。
- 每款正文母版的外觀只由 `design/interior/psg-<id>/` 一個資料夾決定（`template.css` 與 `meta.json`），設計樣張就是實際輸出。
- 開發伺服器上可瀏覽三個樣張庫：`/cover-masters/`（封面）、`/masters/`（正文母版總覽）、`/design/interior/`（正文設計樣張）。

## 快速開始

開發與構建需求：Node.js 22.22.2 以上的 22.x、24.15.0 以上的 24.x，或 26 以上（依 Vitest、jsdom 與 Wrangler 的工具鏈要求；CI 以 Node.js 22.x 驗證）。建議使用已更新的 Node.js 22 LTS；此要求不影響瀏覽器端使用。

```bash
npm install
npm run dev        # 開發伺服器 http://localhost:5173
npm run build      # 型別檢查並輸出 dist/
npm run preview    # 預覽建置結果
```

## 開發與品質保證

| 指令 | 內容 |
| --- | --- |
| `npm run typecheck` | TypeScript 型別檢查 |
| `npm run lint` | ESLint |
| `npm test` | Vitest 單元、模板與資料測試 |
| `npm run e2e` | Playwright 端對端測試（版面、交付、效能） |
| `npm run qc:interior` | 48 款正文母版 × 4 種排法的版面品質檢查（溢出、跑版、空白頁、頁面錯誤） |

GitHub Actions（`.github/workflows/ci.yml`）**不再自動執行**，只保留手動觸發（Actions 頁籤 → Run workflow）。合併前請在本地跑完以下檢查，全部通過即可合併：

```bash
npm ci
npm run typecheck
npm run lint
npm test
npm run build
npx playwright install chromium   # 第一次需要
npm run e2e
```

網站由 Cloudflare 在 `main` 更新後自動部署，不經過 GitHub Actions。修改任何正文母版的 `template.css` 或共用 CSS 後，請執行一次 `qc:interior`。

貢獻規範：

- 新增字族或字重時，同步更新 `src/styles/fonts.css` 與 `tests/fonts.test.ts`；只使用開源字型。
- 正文母版樣式一律以 `.psg-v3.tpl-<id>` 開頭，只使用 [DOM 契約](docs/interior-design/dom-contract.md) 定義的 class，並使用邏輯屬性以支援直排。
- 新增館藏圖像時，須在 `provenance.json` 登記來源、館藏編號與授權依據。

## 專案結構

```
src/core        純邏輯：尺寸幾何、ISBN 與 EAN-13、印前檢查、版權頁、專案檔、書庫儲存、PDF 方框與 PDF/X
src/cover       封面母版引擎、註冊表與館藏圖像
src/template    封面畫布（Jacket）、物理尺寸印張（Sheet）、工藝、搜尋與配對
src/interior    正文排版：Markdown 解析、分頁引擎、組頁、索引、引文、EPUB、正文母版
src/ui          工作台介面：書庫、六個工作區、樣式中心、輸出與交付
src/styles      介面設計 token、樣式與字型
src/icc         內建 CMYK 設定檔（僅限內部使用，見下文）
design/interior 48 款正文母版的設計樣張與樣式
masters         正文母版樣張庫（第二個 Vite 入口）
cover-masters   封面母版樣張庫（第三個 Vite 入口）
scripts         筆順資料產生、正文品質檢查、館藏圖像取得工具
tests           Vitest 測試
e2e             Playwright 測試
docs            架構、設計規格、出版規則與驗收紀錄
```

封面以 593 px = 240 mm 的設計比例排版，輸出時整體放大到物理毫米，所以螢幕與 PDF 版面一致。

## 輸出規格

預設開本 170 × 240 mm，前後勒口各 80 mm，書脊 28 mm，出血 3 mm。

| 版本 | 頁面尺寸 | 內容 |
| --- | --- | --- |
| 印刷版 | 534 × 246 mm | 含出血 |
| 校樣版 | 554 × 266 mm | 含出血、裁切線、折線、安全區 |
| 電子版 | 528 × 240 mm | 淨尺寸 |

條碼為 EAN-13，左 11、右 7 模組靜區。「列印為 PDF」輸出 RGB 向量 PDF；要直接交 CMYK 請用「CMYK 交印 PDF」。正文仍為 RGB 瀏覽器 PDF，需要 CMYK 時請在 Acrobat Pro 轉換。

## 部署

```bash
npm run deploy     # 建置後執行 wrangler deploy
```

網站部署在 Cloudflare Workers Static Assets。`wrangler.jsonc` 預設停用 workers.dev 與預覽網址，正式網域以 Cloudflare Access 保護，只供內部人員使用。

書稿只存在各自的瀏覽器：換網域、換瀏覽器或清除網站資料前，請先在「出版交付」下載專案檔或全書庫備份。

## 文件索引

| 文件 | 內容 |
| --- | --- |
| [docs/architecture/workspaces.md](docs/architecture/workspaces.md) | 六個工作區與舊功能位置對照 |
| [docs/architecture/compatibility.md](docs/architecture/compatibility.md) | 專案檔與舊版相容 |
| [docs/cover-masters/](docs/cover-masters/README.md) | 封面母版：目錄、設計規格、引擎、樣式中心、專業編輯、印刷要求、驗收 |
| [docs/interior-design/](docs/interior-design/README.md) | 正文模板 3.0：設計流程、DOM 契約、EPUB、品質檢查 |
| [docs/masters/](docs/masters/README.md) | 正文母版研究、網格、編輯元件、美術素材取得流程 |
| [docs/publishing-rules.md](docs/publishing-rules.md) | 程式依循的出版規則 |

## 第三方元件與素材

本專案引用的第三方元件與素材，各自保留其原有授權，不因本專案的授權而改變：

| 項目 | 用途 | 授權 |
| --- | --- | --- |
| Noto、思源、霞鶩文楷、龍藏體、志莽行書、劉建毛草、仙人掌明體、IBM Plex Mono、Chivo Mono、EB Garamond、Source Serif 4、Source Sans 3（經 Fontsource） | 介面、封面與正文字型 | SIL Open Font License 1.1 |
| 封面書名特色字體（經 Fontsource）：芫荽、朱古力黑體、霞鶩漫黑、粉圓、站酷小薇、馬善政、站酷慶科黃油、Zen Old Mincho、Shippori Mincho B1、Kaisei Decol、Yuji Syuku、Nanum Myeongjo、Gowun Batang、Nanum Brush Script、Black Han Sans、Cormorant Garamond、Playfair Display、Libre Baskerville、Cinzel、DM Serif Display | 封面書名（目錄見 `src/cover/engine/titleFonts.ts`） | SIL Open Font License 1.1 |
| 正風毛筆、莫大毛筆（max32002；切片改名為 QJ Xingshu、QJ Maobi，`src/fonts/brush/`） | 封面書名繁體毛筆字 | SIL Open Font License 1.1（改作版），見 `src/fonts/brush/README.md` |
| 出版字體庫第一批（經 Fontsource，用到才載入，`src/fonts/library/`）：昭源宋體 Chiron Sung HK、昭源黑體 Chiron Hei HK、Literata、Crimson Pro、IBM Plex Sans KR、Amiri | 封面各元素、正文、扉頁與版權頁（登錄表 `src/core/fontLibrary.ts`） | SIL Open Font License 1.1 |
| 一點明體 I.Ming 8.10（I.Font Project；切片改名為 QJ Chuanming 傳承明體，`src/fonts/chuanming/`） | 繁體傳承字形明體 | IPA Font License v1.0（派生程式），見 `src/fonts/chuanming/README.md` |
| brotli.js（只在匯入 WOFF2 自訂字體時載入） | 讀取 WOFF2 字型資訊 | MIT |
| The Metropolitan Museum of Art Open Access 館藏圖像（`src/cover/masters/art/`） | 封面母版圖像 | CC0 1.0，來源逐件登記於 `provenance.json` |
| CNS11643 中文標準交換碼全字庫 | 索引筆畫排序 | 政府資料開放授權條款第 1 版 |
| CSL 樣式與語系檔（`src/interior/csl/`） | 引文格式 | CC BY-SA 3.0 |
| citeproc-js | 引文處理 | CPAL 1.0／AGPL 1.0 |
| Citation.js | 書目匯入 | MIT |
| Little CMS（lcms-wasm） | CMYK 色彩轉換 | MIT |
| pdf-lib、KaTeX、mammoth、JSZip 等 npm 套件 | PDF、公式、Word 匯入、EPUB 封裝 | 見各套件 `LICENSE` |
| ECI 色彩設定檔（`src/icc/`） | CMYK 交印 PDF | ECI 授權：可使用、嵌入 PDF，**不得另行散布** |

> **公開前必做**：ECI 設定檔只允許放在私有儲存庫、供內部網站使用。儲存庫或網站公開之前，必須先刪除 `src/icc/` 中的 `.icc` 檔案（程式會自動改為只能自行匯入設定檔）。詳見 [src/icc/README.md](src/icc/README.md)。

## 版權與授權

Copyright © 2026 全景印務。保留所有權利，依下列授權條款開放者除外。

本專案原始碼以 [GNU Affero General Public License v3.0](LICENSE)（AGPL-3.0）授權，並依該授權第 7 條附加署名條款，詳見 [NOTICE](NOTICE)：

- 可以自由使用、研究、修改與再散布本專案。
- 再散布或修改時，必須保留原有的版權聲明與 [NOTICE](NOTICE) 中的署名，並清楚標示修改之處。
- 以修改後的版本對外提供網路服務時，必須向使用者提供對應的完整原始碼，並採用相同授權。
- 「全景印務」名稱與標誌不在授權範圍內，未經書面同意，不得用於衍生作品或其宣傳。

本專案的著作權歸全景印務所有。商業授權或其他授權安排，請聯繫全景印務。
