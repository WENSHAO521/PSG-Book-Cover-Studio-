<div align="center">

# 全景印務 · PSG Book Cover Studio

**專業圖書製作與數位出版工作台**

Professional Book Production & Digital Publishing Workspace

`v1.1.0` · Local-first · Web-based

</div>

## 產品概述

全景印務是全景出版面向編輯、美術設計、排印及出版管理人員的整合式圖書製作系統。以書稿與出版產品為核心，將出版資訊管理、封面設計、正文排印、字體資源、印前檢查及多格式交付納入同一工作環境，適用於學術專著、研究報告、文獻整理、經典著作及其他專業圖書。

系統採用本機優先（local-first）架構。書稿預設保存在使用者的瀏覽器，不由全景印務應用伺服器處理；使用者可自行匯出專案、備份書庫，或選擇受支援的本機同步資料夾。線上字體資源、書目查詢等服務依功能需要連線。

## 出版工作流程

| 工作區 | 核心能力 |
| :--- | :--- |
| 出版資訊 | 書名、作者、出版者、版次、書號、定價、分冊及版權與授權資訊；統一管理封面與正文所需的出版資料。 |
| 稿件管理 | Markdown、DOCX 與圖片匯入；章節辨識、書前／正文／書後組織、內容編輯及查找替換。 |
| 封面設計 | 母版選擇、封面與封底、書脊、勒口、套書、精裝結構、圖層與文字排印。 |
| 正文排版 | 母版驅動的整書排印、自動分頁、扉頁、目錄、章首、書眉、頁碼、注釋、圖表、參考文獻及索引。 |
| 品質檢查 | 出版資料、版面溢出、圖片品質、字體可用性、出血、安全區、書號及條碼結構等檢查。 |
| 出版交付 | PDF、EPUB 3、封面圖像、印製規格單、書目資料與專案備份。 |

出版資料、書稿結構、母版設定及資源引用共同構成專案的製作基礎。不同交付格式依其版面、媒介及出版條件執行適用檢查，不將螢幕預覽視為印廠或電子書平台的正式認證。

## 專業製作能力

### 封面與印張設計

- **28 款內建封面母版**：由品牌經典「文衡」及六大版式方向構成，涵蓋純字排、書系色碼、東方古典、圖像主導、現代幾何與書名造型，提供分類、搜尋、收藏、預覽與比較。
- **物理尺寸與印刷結構**：以開本、書脊、勒口、出血及安全區管理印張；支援精裝護封、書殼、套書書脊連圖及特殊工藝分版。
- **精細編輯**：畫布、圖層、文字、字體、色彩、圖像及位置調整；支援自訂母版與版本快照。

現行母版以[封面母版註冊表](src/cover/masters/registry.ts)及[版式目錄](src/cover/layout/catalog.ts)為準。詳細設計規格：[封面母版體系](docs/cover-masters/README.md)。

### 正文排印與學術出版

- **10 款內建正文母版**：分為東亞學術、歐美人文與現代網格三大系列，涵蓋整書的前置頁、章節、正文、圖表與文獻等設計；排列方向與欄數依母版及排印設定調整。
- **組版控制**：自動分頁、章節起排、避頭尾、孤行控制、圖表編號、跨頁表格、頁碼及套書總目錄。
- **學術內容**：頁下注、章末尾注、交叉引用、數學公式、索引及 CSL 引文樣式；支援 BibTeX、RIS、CSL-JSON 與 DOI 書目匯入。
- **多語言排印**：結合字族選擇、標點處理及中西文混排規則，依書稿與母版調整；字形覆蓋仍須逐案確認。
- **統一出版資訊**：封面、正文及獨立版權頁使用共用資料；ISBN、CIP 與權利聲明依實際出版資料填寫，系統不核發書號或 CIP。

現行母版以[正文母版目錄](src/interior/masters/catalog.ts)為準；編首頁、章首頁、節標題、目錄、頁眉頁腳等[局部排印樣式](src/interior/styles/registry.ts)另行管理，不計入整書母版數量。詳細設計規格：[正文母版體系](docs/interior-design/README.md) · [出版規則](docs/publishing-rules.md)。

### 字體資源管理

| 模組 | 功能 |
| :--- | :--- |
| PSG Font Studio 2.1 | 字族分類、搜尋、試看、比較、語言及用途推薦；提供共用字體工作台與編輯器快捷選單。 |
| PSG Font Registry 4.0 | 發現 Fontsource 線上資源、固定套件版本、授權及完整性核查、本機保存、書稿引用與精確恢復。 |
| 字體准入與輸出防護 | 檢查資源指紋、字重、樣式、字形及授權資訊；區分試看可用與正式出版可用。 |

內建字體按需載入，亦可匯入自訂字體。固定線上資源的首次取得需要網路；已保存資源可在受支援的入口恢復使用。**尚未完成正式出版驗收的固定線上字體引用會阻擋相關正式輸出**，不得以預覽成功或診斷樣張代替正式准入。

技術規格：[Font Registry 架構](docs/architecture/font-registry.md)。

## 出版產品與交付

| 交付形式 | 用途與技術特性 |
| :--- | :--- |
| 印刷版 PDF | 封面及正文列印輸出，依類型執行適用的版面與印前檢查。 |
| 校樣版 PDF | 校對與印前確認，可包含裁切、折線及安全區等輔助資訊。 |
| 電子版 PDF | 數位閱讀用輸出，使用適用的出版與字體限制。 |
| CMYK 交印 PDF | Little CMS／WebAssembly 色彩轉換；點陣化印張、嵌入 ICC 輸出意圖、TrimBox 與 BleedBox，採 PDF/X-1a:2001 結構。 |
| EPUB 3 | 可重排電子書，包含封面、目錄、章節及注釋連結；依閱讀器能力呈現排印設定。 |
| 出版業務資料 | 印製規格單、封面預覽圖、書目 CSV 與 ONIX 3.0。 |
| 專案與書庫 | 單書專案（`.qjyw.json`）及全書庫備份（`.qjyw-library.json`）。 |

**交付責任與適用範圍**

- PDF/X 結構不等於第三方 PDF/X 合規認證。正式印刷檔應按印廠指定的開本、紙張、ICC、總墨量及預檢標準驗收；正文的一般瀏覽器 PDF 輸出仍為 RGB。
- EPUB 版面可隨閱讀器重排，不能保證與紙本逐頁一致。
- ISBN 校驗不代表書號已獲分配，條碼印刷品質仍須實物驗證。
- 本工具的自動檢查不取代編輯審定、版權核查或印廠最終驗收。

## 資料管理與備份

PSG Cloud Sync 2.0 提供本機資料夾同步、手動備份、歷史版本、衝突處理、回收站與復原。可使用由 Google Drive、OneDrive 或 Dropbox 桌面程式同步的本機資料夾；這是使用者控制的資料夾同步，而非全景印務託管雲端書庫或直接雲端 API 服務。

主要儲存機制為瀏覽器 IndexedDB，部分原生儲存及資料夾功能依賴瀏覽器支援及授權。變更裝置、瀏覽器、網站網域或清除網站資料前，應先完成可驗證的備份。

## 技術架構

| 層級 | 技術與職責 |
| :--- | :--- |
| 應用介面 | React 18、TypeScript、Vite；共用設計系統與編輯工作區。 |
| 資料與狀態 | Zustand、Immer、IndexedDB；專案模型、本機資源與版本管理。 |
| 封面與正文 | HTML／CSS 母版、尺寸幾何、稿件解析、分頁及書目處理。 |
| 出版引擎 | pdf-lib、Little CMS（WASM）、KaTeX、CSL、JSZip；PDF、公式、文獻及 EPUB 封裝。 |
| 品質工程 | Vitest、Playwright、ESLint、TypeScript、依賴安全掃描及資源完整性驗證。 |
| 部署 | Cloudflare Workers Static Assets；以 Vite 建置靜態應用。 |

```text
src/
  core/           共用出版模型、幾何、資源、儲存與檢查
  cover/          封面母版、登錄與渲染
  template/       封面畫布、印張與工藝
  interior/       正文排印、分頁、索引及 EPUB
  ui/             工作區、資源管理與交付介面
  styles/         共用設計系統及字體樣式
  icc/            受授權限制的內部色彩設定檔
design/interior/  正文母版設計
cover-masters/    封面樣張庫
masters/          正文樣張庫
vendor/           固定版本第三方套件及溯源紀錄
scripts/          驗證、資源管理與品質工具
tests/            單元及整合測試
e2e/              瀏覽器端到端測試
docs/             架構及出版技術文件
```

## 開發與部署

### 開發環境

Node.js 版本須符合 `package.json` 的引擎要求：`^22.22.2 || ^24.15.0 || >=26.0.0`。建議使用與 CI 一致的 Node.js 22.x 支援版本。使用已提交的鎖定文件安裝依賴。

```bash
npm ci
npm run dev
```

開發伺服器預設為 `http://localhost:5173`。

### 品質驗收

```bash
npm run typecheck
npm run lint
npm test
npm run build
npx playwright install --with-deps chromium
npm run e2e
npm audit
npm audit --omit=dev
```

正文母版或共用排印樣式變更後，另執行 `npm run qc:interior`。正式分支 `main` 不自動觸發 GitHub Actions CI；開發驗收按需要手動執行，或在指定開發分支啟用。整合驗收涵蓋依賴掃描、字體資源、備份恢復、真實 CMYK 轉換、電子 PDF 及完整瀏覽器回歸，觸發條件以 [工作流程](.github/workflows/ci.yml) 為準。測試及安全掃描結果以對應提交的 CI 為準，不作永久零漏洞保證。

### 建置與發布

```bash
npm run build
npm run preview
# 經授權且完成發布驗收後：
npm run deploy
```

正式發布以合併至 `main` 後的 Cloudflare 建置與部署流程為準，不另行啟動 GitHub Actions 自動 CI 或部署。建置產物位於 `dist/`，Cloudflare 部署配置見 [wrangler.jsonc](wrangler.jsonc)。正式部署須驗證網域、存取控制、資源授權及資料備份；私密 GitHub 倉庫不會自動限制公開網站或其靜態資源。不得僅憑建置成功認定已部署。

## 技術文件

| 文件 | 內容 |
| :--- | :--- |
| [工作區架構](docs/architecture/workspaces.md) | 工作區分工與功能組織 |
| [相容性](docs/architecture/compatibility.md) | 專案資料與相容處理 |
| [介面設計系統](docs/architecture/design-system-2-1.md) | 共用介面規範 |
| [封面母版](docs/cover-masters/README.md) | 封面設計與印刷要求 |
| [正文母版](docs/interior-design/README.md) | 排印規格及品質檢查 |
| [正文 DOM 契約](docs/interior-design/dom-contract.md) | 母版樣式與結構規範 |
| [Font Registry](docs/architecture/font-registry.md) | 字體資源管理、完整性與准入 |
| [出版規則](docs/publishing-rules.md) | 出版與印前規則 |
| [Little CMS 溯源](vendor/README.md) | 固定套件、來源及色彩驗收 |
| [ICC 使用限制](src/icc/README.md) | 設定檔授權及部署要求 |

## 第三方元件與素材

第三方軟體、字體、資料與圖像依其各自授權使用，不因本專案的授權或倉庫可見性而改變。原始授權及署名須保留。

| 項目 | 授權或來源 |
| :--- | :--- |
| Fontsource 字體：Noto／思源、昭源、霞鶩文楷、IBM Plex、Literata、Crimson Pro、Amiri、EB Garamond、Source 系列及其他內建字族 | SIL Open Font License 1.1；以各字族授權文件及字體登錄為準 |
| QJ Xingshu、QJ Maobi | SIL OFL 1.1 派生字體；[來源與聲明](src/fonts/brush/README.md) |
| QJ Chuanming（源自 I.Ming） | IPA Font License v1.0；[來源與聲明](src/fonts/chuanming/README.md) |
| The Metropolitan Museum of Art Open Access 館藏圖像 | CC0 1.0；[逐件來源](src/cover/masters/art/provenance.json) |
| CNS11643 中文標準交換碼全字庫 | 政府資料開放授權條款第 1 版 |
| CSL 樣式與語系檔 | CC BY-SA 3.0 |
| citeproc-js | CPAL 1.0／AGPL 1.0 |
| Citation.js、brotli.js | MIT |
| lcms-wasm 1.0.5 | MIT；保留上游原始執行檔及授權，[溯源紀錄](vendor/README.md) |
| 其他 npm 依賴 | 各套件的 LICENSE 與授權聲明 |
| ECI ICC 設定檔 | 受 ECI 使用及再散布條款限制；[詳細說明](src/icc/README.md) |

**資源發布限制：** 未獲書面許可的 ECI ICC 檔案不得作公開再散布。對外發布前須移除受限設定檔或取得適用許可，並核對既有部署及靜態資源的實際可存取範圍。自訂字體、書稿與圖像的使用及嵌入權利，亦須由使用者依其適用授權確認。

## 版權與授權

Copyright © 2026 全景印務. All rights reserved except as granted under the applicable license.

本專案原始碼依 [GNU Affero General Public License v3.0](LICENSE)（AGPL-3.0）及 [NOTICE](NOTICE) 所載第 7 條附加條款授權。使用、修改、再散布及提供網路服務時，應履行適用的原始碼提供、署名及修改標示義務。

「全景印務」名稱與標誌不因原始碼授權而獲得商標使用許可；第三方資源亦不包含於本專案的原始碼授權中。倉庫私密化僅改變存取範圍，不自動改變授權條款。

商業授權及其他權利安排請聯繫全景印務。

---

<div align="center">

**PSG Book Cover Studio**  
全景印務 · 專業圖書製作與數位出版

</div>
