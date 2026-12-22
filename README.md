<div align="center">
  <img src="public/favicon.svg" width="76" alt="全景印務">
  <h1>全景印務 · PSG Book Cover Studio</h1>
  <p><strong>面向專業出版的開源整書製作工作台</strong></p>
  <p><em>Open-source book production &amp; digital publishing workspace</em></p>
  <p><a href="LICENSE">AGPL-3.0</a> &nbsp;·&nbsp; Local-first &nbsp;·&nbsp; Web-based</p>
  <p>從一份書稿，到一本完整的書。</p>
  <p><a href="#01--產品定位">產品定位</a> · <a href="#02--出版工作流">出版工作流</a> · <a href="#03--出版設計體系">設計體系</a> · <a href="#04--資源與色彩">資源與色彩</a> · <a href="#05--出版交付">出版交付</a></p>
</div>

<hr>

## 01 / 產品定位

<p>全景印務是 Panorama Scholarly Group Limited（PSG）旗下的開源圖書製作系統，將出版資訊管理、稿件編輯、封面設計、正文排印、品質檢查及多格式交付整合於同一工作台。它以完整圖書而非單張封面或單一文件為設計對象，讓書目、書稿、圖像、字體與版式在出版過程中保持關聯。</p>

<p>面向出版社、學術研究機構、編輯與美術設計人員，以及獨立出版者，適用於學術專著、研究報告、人文著作、文獻整理、經典再版及多卷冊圖書。</p>

<table width="100%">
  <tr>
    <td align="center" width="25%"><h2>34</h2><strong>封面母版</strong><br><sub>Cover masters</sub></td>
    <td align="center" width="25%"><h2>11</h2><strong>正文母版</strong><br><sub>Editorial masters</sub></td>
    <td align="center" width="25%"><h2>74</h2><strong>局部樣式</strong><br><sub>Style presets</sub></td>
    <td align="center" width="25%"><h2>6</h2><strong>工作區</strong><br><sub>Workspaces</sub></td>
  </tr>
</table>
<p align="center"><sub>現行註冊資源統計；不包含退役母版、舊版相容映射或使用者自訂樣式。</sub></p>

<h3>設計理念</h3>
<dl>
  <dt><strong>整書一致性 · Book-level consistency</strong></dt>
  <dd>封面、正文、版權頁、分冊資料及書目輸出共用出版模型，避免重複填寫與資訊分歧。</dd>
  <dt><strong>母版驅動 · Editorial design system</strong></dt>
  <dd>以可組合的出版母版與排印規則建立一致的視覺體系，同時保留細部調整能力。</dd>
  <dt><strong>本機優先 · Local-first</strong></dt>
  <dd>書稿預設由瀏覽器本機儲存與處理；使用者掌握書稿、備份和資源。線上字體及書目查詢等功能按需連線。</dd>
</dl>

## 02 / 出版工作流
<p>從編輯策劃到成品交付，以書庫及六個工作區組織整個出版過程。</p>

<p align="center"><img src="docs/project-introduction/workflow.png" alt="整書製作流程：書庫、出版資訊、稿件管理、封面設計、正文排版、品質檢查、出版交付。" width="100%"></p>
<p><sub>書庫統籌專案、分冊、版本及資源；六個工作區可隨時往返。</sub></p>

<h3>編輯與出版管理</h3>
<p>管理書名、作者、出版社、版次、ISBN、分媒介定價、分冊、版權頁及授權資訊。支援 Markdown、DOCX 和圖像匯入，組織書前、正文及書後結構，提供章節管理、稿件編輯、查找替換及書稿備份。書號與 CIP 須依實際核發資料填寫。</p>

<h3>品質管理</h3>
<p>在出版交付前檢查書目完整性、文字與版面溢出、圖片品質、字體資源、出血、安全區及條碼結構；對尚未執行的檢查保留明確狀態，避免將未驗證內容視為通過。</p>

## 03 / 出版設計體系

<h3>封面設計 · Cover design</h3>
<p>以實際開本及裝幀規格為基礎構建完整封面印張，支援封面、封底、書脊、勒口、精裝及特殊工藝分版。母版負責版式、圖文關係與配色，使用者可調整文字、圖層、圖片及尺寸。</p>

<p align="center"><img src="docs/project-introduction/cover.png" alt="帶勒口封面印張構造：後勒口、封底、書脊、封面、前勒口及出血區。" width="100%"></p>
<p><sub>封面印張構造為非按比例示意，實際尺寸依開本、裝幀及出血設定。</sub></p>

<table width="100%">
  <thead><tr><th align="left">設計系列</th><th align="right">母版</th><th align="left">代表性設計語言</th></tr></thead>
  <tbody>
    <tr><td>品牌經典</td><td align="right">1</td><td>文衡 · 出版品牌基礎盤</td></tr>
    <tr><td>A · 純字排與留白</td><td align="right">4</td><td>朱框、素箋、夜讀、墨痕</td></tr>
    <tr><td>B · 書系色碼</td><td align="right">3</td><td>文庫、經典、通識</td></tr>
    <tr><td>C · 東方古典</td><td align="right">4</td><td>題簽、畫意、赭書、簡牘</td></tr>
    <tr><td>D · 圖像主導</td><td align="right">3</td><td>窗景、長天、器物</td></tr>
    <tr><td>E · 現代平面與幾何</td><td align="right">5</td><td>色階、字標、圖版、期號、小景</td></tr>
    <tr><td>F · 書名造型</td><td align="right">8</td><td>題跋、錯落、印字、圓月、中軸、冊頁、月門、卷軸</td></tr>
  </tbody>
</table>
<p><a href="docs/cover-masters/README.md">封面設計規格</a> · <a href="src/cover/layout/catalog.ts">現行版式目錄</a></p>

<h3>正文排印 · Editorial typesetting</h3>
<p>以整書為單位管理扉頁、總目錄與分冊目錄、編章首、正文、注釋、參考文獻及索引。支援橫排、直排、單欄和雙欄等適用設定，以及自動分頁、避頭尾、孤行控制、跨頁表格與頁碼管理。</p>

<p align="center"><img src="docs/project-introduction/editorial.png" alt="正文母版：東亞學術四款、歐美人文三款、現代網格三款，共十套整書母版及七十四款局部樣式。" width="100%"></p>
<p><sub>東亞學術：國標政經、人文書卷、和式縱書、韓式留白；歐美人文：英倫古典、美式智庫、法式純排；現代網格：德式比例、瑞士網格、北歐留白。</sub></p>
<p>學術排印支援數學公式、頁下注、章末尾注、交叉引用、索引及 CSL 引文樣式，並支援 BibTeX、RIS、CSL-JSON 與 DOI 書目資料匯入。</p>
<p><a href="docs/interior-design/README.md">正文設計規格</a> · <a href="src/interior/masters/catalog.ts">正文母版目錄</a> · <a href="src/interior/styles/registry.ts">局部樣式註冊表</a></p>

## 04 / 資源與色彩

<table width="100%">
  <tr>
    <td valign="top" width="50%"><h3>PSG Font Studio 2.1</h3><sub>字體工作台</sub><p>字體分類、搜尋、試看比較、語言及用途推薦、快捷選擇與自訂字體。</p></td>
    <td valign="top" width="50%"><h3>PSG Font Registry 4.0</h3><sub>字體資源管理</sub><p>Fontsource 資源發現、固定版本、授權與完整性核查、本機保存及書稿引用。</p></td>
  </tr>
  <tr>
    <td valign="top"><h3>PSG Open Color Profiles 1.0</h3><sub>開放色彩資源</sub><p>以 Little CMS / WASM 執行 ICC 色彩轉換。14 種國際印刷條件列入目錄，9 份 CC0 ICC 可用於正式 CMYK 輸出，其餘 5 份尚未准入。</p></td>
    <td valign="top"><h3>PSG Cloud Sync 2.0</h3><sub>本機優先的資料保存</sub><p>本機資料夾同步、專案備份、歷史版本、衝突處理、回收站及復原。可配合桌面雲端同步資料夾使用，並非託管雲端書庫。</p></td>
  </tr>
</table>

<h3>國際色彩管理</h3>
<p align="center"><img src="docs/project-introduction/color.png" alt="國際色彩管理：十四種印刷條件，九份准入正式輸出，兩份待參考數據，三份墨量超限隔離。" width="100%"></p>
<p><sub>九份 ICC 可用於正式 CMYK 輸出；另支援合法匯入印廠指定 ICC。</sub></p>
<p>字體及 ICC 資源以固定版本、來源與完整性證據管理；正式輸出須遵循適用的字形、嵌入及印刷條件限制。使用者匯入資源的授權須自行確認。</p>
<p><a href="docs/architecture/font-registry.md">字體資源架構</a> · <a href="src/icc/README.md">開放 ICC 資源與驗收證據</a> · <a href="docs/architecture/compatibility.md">資料相容性</a></p>

## 05 / 出版交付
<p>同一份出版專案可產生面向不同媒介及出版業務的交付成果。</p>

<p align="center"><img src="docs/project-introduction/delivery.png" alt="多媒介出版交付：紙本 PDF、CMYK、工藝分版與規格單；電子 PDF、EPUB 3 可重排電子書；ONIX、CSV、封面及備份。" width="100%"></p>
<p><sub>紙本：印刷版／校樣 PDF、點陣 CMYK、工藝分版、印製規格單。數位：電子 PDF、可重排 EPUB 3 及正式套件預覽。業務：ONIX 3.0、CSV、封面預覽圖及專案／書庫備份。</sub></p>

<blockquote>
  <p><strong>專業輸出與責任邊界</strong></p>
  <p>點陣 CMYK PDF 具備 OutputIntent、TrimBox、BleedBox 及 PDF/X-1a:2001 結構，未經獨立 PDF/X 合規預檢；一般正文瀏覽器 PDF 仍為 RGB。內建 ICC 經數位擬合、墨量檢查與印廠實物打樣驗證，可用於正式 CMYK 輸出；印廠另有指定時請匯入其 ICC。可重排 EPUB 依閱讀器呈現，不保證與紙本逐頁一致，上架前仍需實機驗收；需逐頁保留紙本版面時請使用電子版 PDF。自動檢查不取代編輯審定、資源授權、書號核發或實物印刷驗收。</p>
</blockquote>

## 06 / 技術與開源
<p>全景印務採用瀏覽器端組版和本機優先的資料架構，將出版模型、排印引擎、資源註冊、輸出與品質驗證分層管理。</p>
<table width="100%">
  <tr><th align="left">應用及介面</th><td>React · TypeScript · Vite</td></tr>
  <tr><th align="left">本機資料與狀態</th><td>IndexedDB · Zustand · Immer</td></tr>
  <tr><th align="left">排印及書目</th><td>HTML / CSS · KaTeX · CSL · Citation.js</td></tr>
  <tr><th align="left">文件及色彩引擎</th><td>pdf-lib · Little CMS / WASM · JSZip</td></tr>
  <tr><th align="left">品質工程</th><td>Vitest · Playwright · ESLint · 資源完整性驗證</td></tr>
</table>
<p>開源原始碼及技術文件面向出版技術研究、版式設計、可及性改善與資源合規等領域的交流。歡迎透過 <a href="https://github.com/WENSHAO521/PSG-Book-Cover-Studio-/issues">Issues</a> 提交問題及建議，或透過 <a href="https://github.com/WENSHAO521/PSG-Book-Cover-Studio-/pulls">Pull Requests</a> 參與改進。</p>

<h3>版本與發行</h3>
<p>目前正式版本 <strong>2.0.0</strong>（<a href="CHANGELOG.md">CHANGELOG</a>）。正式網站由 Cloudflare Workers 從 <code>main</code> 構建部署；每個部署版本都附帶法律與授權中心 <code>/legal/</code>，列出該次構建實際打包的第三方組件、字體、ICC、CSL 與圖像授權，並提供該版本完整對應源碼下載。</p>
<table width="100%">
  <thead><tr><th align="left">PSG 自主組件</th><th align="left">版本</th><th align="left">授權</th><th align="left">取代</th></tr></thead>
  <tbody>
    <tr><td><code>@psg/date-parser</code></td><td>1.0.0</td><td>AGPL-3.0-only</td><td><code>@citation-js/date</code></td></tr>
    <tr><td><code>@psg/name-parser</code></td><td>1.0.0</td><td>AGPL-3.0-only</td><td><code>@citation-js/name</code></td></tr>
    <tr><td><code>@psg/brotli-wasm</code></td><td>1.0.0</td><td>上游 MIT OR Apache-2.0（PSG 自行構建，不主張上游著作權）</td><td><code>brotli-dec-wasm</code> npm 執行檔</td></tr>
    <tr><td><code>@psg/lcms-wasm</code></td><td>1.0.0</td><td>上游 MIT（PSG 自行構建，不主張上游著作權）</td><td><code>lcms-wasm</code> npm 執行檔</td></tr>
  </tbody>
</table>
<p>四個組件的源碼、固定構建配方與驗收摘要見 <a href="packages/README.md">packages/</a>；封裝檔在 <code>vendor/</code>，<code>npm ci</code> 不需另外下載。本機驗收：<code>npm run typecheck</code>、<code>npm run lint</code>、<code>npm test</code>、<code>npm run build</code>、<code>npm run audit:resources</code>（建置後跑；新增或更換圖片、字體、封裝檔、ICC 時要先在 <code>config/resource-license-inventory.json</code> 登記來源與授權）、<code>npm run e2e</code>。排版品質另有封面母版自適應驗收矩陣 <code>npm run e2e:adaptive</code>（規範見 <a href="docs/adaptive/README.md">docs/adaptive/</a>）。</p>

<h3>延伸閱讀</h3>
<p><a href="docs/project-introduction/figures.html">出版圖版 HTML/CSS 源碼</a>（結構示意，非應用程式截圖）。</p>
<table width="100%">
  <tr><td valign="top" width="50%"><strong>產品與架構</strong><br><a href="docs/architecture/workspaces.md">出版工作區</a><br><a href="docs/architecture/font-registry.md">字體管理</a></td><td valign="top" width="50%"><strong>出版技術</strong><br><a href="docs/publishing-rules.md">出版規則</a><br><a href="docs/interior-design/README.md">正文排印</a><br><a href="src/icc/README.md">ICC 色彩管理</a><br><a href="packages/README.md">PSG 自主組件與構建配方</a></td></tr>
</table>

<h2>第三方元件與素材</h2>
<p>第三方軟體、字體、資料與圖像依其各自授權使用，原始授權及署名須保留，不因本專案授權或倉庫可見性而改變。</p>
<details>
  <summary><strong>第三方資源及授權清單</strong></summary>
  <table>
    <thead><tr><th align="left">資源</th><th align="left">授權或來源</th></tr></thead>
    <tbody>
      <tr><td>Fontsource 字體（Noto／思源、霞鶩文楷、IBM Plex、Literata、Crimson Pro、Amiri、EB Garamond、Source 系列等）</td><td>SIL Open Font License 1.1；以各字族授權文件為準</td></tr>
      <tr><td>昭源黑體、昭源宋體（原作者官方網頁字體）</td><td>SIL OFL 1.1；<a href="docs/third-party-notices/chiron-hei-hk-official-OFL-review.md">黑體</a>／<a href="docs/third-party-notices/chiron-sung-hk-official-OFL-review.md">宋體</a>原始授權</td></tr>
      <tr><td>QJ Xingshu、QJ Maobi</td><td>SIL OFL 1.1 派生字體；<a href="src/fonts/brush/README.md">來源與聲明</a></td></tr>
      <tr><td>QJ Chuanming（I.Ming 派生）</td><td>IPA Font License v1.0；<a href="src/fonts/chuanming/README.md">來源與聲明</a></td></tr>
      <tr><td>The Metropolitan Museum of Art Open Access 館藏圖像</td><td>CC0 1.0；<a href="src/cover/masters/art/provenance.json">逐件來源</a></td></tr>
      <tr><td>CNS11643 中文標準交換碼全字庫</td><td>政府資料開放授權條款第 1 版</td></tr>
      <tr><td>CSL 樣式及語系檔</td><td>CC BY-SA 3.0</td></tr>
      <tr><td>citeproc-js 2.4.63</td><td>原始授權為 CPAL 1.0+ 或 AGPL 3.0+ 擇一；本專案選擇 AGPL v3（<a href="docs/licensing-decisions.md">授權選擇紀錄</a>）</td></tr>
      <tr><td>Citation.js（core、plugin-bibtex／csl／doi／ris）</td><td>MIT</td></tr>
      <tr><td>Brotli 解碼器（brotli-dec-wasm 2.3.2 及其 Rust crates，經 PSG 自行構建為 @psg/brotli-wasm）</td><td>MIT OR Apache-2.0、BSD-3-Clause 等；原始聲明隨套件保留</td></tr>
      <tr><td>Little CMS 與 lcms-wasm 1.0.5（經 PSG 自行構建為 @psg/lcms-wasm）</td><td>MIT；原始授權隨套件保留</td></tr>
      <tr><td>其他 npm 依賴</td><td>各套件 LICENSE 及授權聲明</td></tr>
      <tr><td>PSG Open Color Profiles 2.0（本專案自建 ICC）</td><td>CC0 1.0；量測數據取自 Fogra（原樣署名）；尚未經實際印刷驗證；<a href="src/icc/README.md">詳細說明</a></td></tr>
    </tbody>
  </table>
</details>
<p>舊版 ECI 內建資源已從現行源碼樹移除；其歷史資源另有授權盤點記錄。各第三方素材的獨立授權仍然有效，使用者須依法取得使用及嵌入權利。</p>

<h2>版權與授權</h2>
<p>Copyright © 2026 Panorama Scholarly Group Limited.</p>
<p>本專案原始碼依 <a href="LICENSE">GNU Affero General Public License v3.0</a>（AGPL-3.0-only）及 <a href="NOTICE">NOTICE</a> 所載第 7 條附加條款授權。使用、修改、再散布及提供網路服務時，須遵循適用的原始碼提供、署名及修改標示義務。開源授權不授予「全景印務」名稱及標誌的商標使用權；第三方資源依各自授權。其他授權安排請聯繫 <a href="https://panorama-sg.com/">Panorama Scholarly Group Limited</a>。</p>

<hr>
<div align="center">
  <img src="public/favicon.svg" width="32" alt="全景印務">
  <p><strong>全景印務</strong><br><sub>PSG Book Cover Studio · Open-source publishing technology</sub></p>
</div>
