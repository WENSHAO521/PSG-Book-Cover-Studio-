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

<h2>01 / 產品定位</h2>

<p>全景印務是全景出版的開源圖書製作系統，將出版資訊管理、稿件編輯、封面設計、正文排印、品質檢查及多格式交付整合於同一工作台。它以完整圖書而非單張封面或單一文件為設計對象，讓書目、書稿、圖像、字體與版式在出版過程中保持關聯。</p>

<p>面向出版社、學術研究機構、編輯與美術設計人員，以及獨立出版者，適用於學術專著、研究報告、人文著作、文獻整理、經典再版及多卷冊圖書。</p>

<table width="100%">
  <tr>
    <td align="center" width="25%"><h2>28</h2><strong>封面母版</strong><br><sub>Cover masters</sub></td>
    <td align="center" width="25%"><h2>10</h2><strong>正文母版</strong><br><sub>Editorial masters</sub></td>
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

<h2>02 / 出版工作流</h2>
<p>從編輯策劃到成品交付，以書庫及六個工作區組織整個出版過程。</p>

<table width="100%">
  <tr><td colspan="5" align="center"><strong>書庫 / LIBRARY</strong><br><sub>專案、分冊、版本與資源</sub></td></tr>
  <tr><td colspan="5" align="center">↓</td></tr>
  <tr>
    <td align="center" width="30%"><h3>01</h3><strong>出版資訊</strong><br><sub>Metadata</sub></td>
    <td align="center" width="5%">→</td>
    <td align="center" width="30%"><h3>02</h3><strong>稿件管理</strong><br><sub>Manuscript</sub></td>
    <td align="center" width="5%">→</td>
    <td align="center" width="30%"><h3>03</h3><strong>封面設計</strong><br><sub>Cover design</sub></td>
  </tr>
  <tr><td colspan="5" align="right">↓</td></tr>
  <tr>
    <td align="center"><h3>06</h3><strong>出版交付</strong><br><sub>Delivery</sub></td>
    <td align="center">←</td>
    <td align="center"><h3>05</h3><strong>品質檢查</strong><br><sub>Preflight</sub></td>
    <td align="center">←</td>
    <td align="center"><h3>04</h3><strong>正文排版</strong><br><sub>Typesetting</sub></td>
  </tr>
  <tr><td colspan="5" align="center">↓</td></tr>
  <tr><td colspan="5" align="center"><strong>紙本圖書 · 電子書 · 出版業務資料</strong></td></tr>
</table>
<p align="center"><sub>圖 01　整書製作流程示意｜工作區可隨時往返，並非強制線性操作。</sub></p>

<h3>編輯與出版管理</h3>
<p>管理書名、作者、出版社、版次、ISBN、分媒介定價、分冊、版權頁及授權資訊。支援 Markdown、DOCX 和圖像匯入，組織書前、正文及書後結構，提供章節管理、稿件編輯、查找替換及書稿備份。書號與 CIP 須依實際核發資料填寫。</p>

<h3>品質管理</h3>
<p>在出版交付前檢查書目完整性、文字與版面溢出、圖片品質、字體資源、出血、安全區及條碼結構；對尚未執行的檢查保留明確狀態，避免將未驗證內容視為通過。</p>

<h2>03 / 出版設計體系</h2>

<h3>封面設計 · Cover design</h3>
<p>以實際開本及裝幀規格為基礎構建完整封面印張，支援封面、封底、書脊、勒口、精裝及特殊工藝分版。母版負責版式、圖文關係與配色，使用者可調整文字、圖層、圖片及尺寸。</p>

<table width="100%">
  <tr><td colspan="5" align="center"><sub>外圍出血區 · BLEED AREA</sub></td></tr>
  <tr>
    <td align="center" width="15%"><br><sub>BACK FLAP</sub><br><strong>後勒口</strong><br>作者／著作<br>資訊<br><br></td>
    <td align="center" width="30%"><br><sub>BACK COVER</sub><br><strong>封底</strong><br>內容提要<br>ISBN · 條碼<br><br></td>
    <td align="center" width="10%"><br><sub>SPINE</sub><br>書<br>脊<br><br></td>
    <td align="center" width="30%"><br><sub>FRONT COVER</sub><br><strong>封面</strong><br>書名 · 作者<br>出版品牌<br><br></td>
    <td align="center" width="15%"><br><sub>FRONT FLAP</sub><br><strong>前勒口</strong><br>作者／著作<br>資訊<br><br></td>
  </tr>
  <tr><td colspan="5" align="center"><sub>裁切 · 折線 · 安全區 · 書脊尺寸</sub></td></tr>
</table>
<p align="center"><sub>圖 02　帶勒口封面印張的結構示意｜非按比例，非實際書封成品。</sub></p>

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

<table width="100%">
  <tr>
    <td valign="top" width="34%"><h4>東亞學術</h4><sub>EAST ASIAN ACADEMIC</sub><hr>國標政經<br>人文書卷<br>和式縱書<br>韓式留白</td>
    <td valign="top" width="33%"><h4>歐美人文</h4><sub>WESTERN HUMANITIES</sub><hr>英倫古典<br>美式智庫<br>法式純排</td>
    <td valign="top" width="33%"><h4>現代網格</h4><sub>MODERN GRID</sub><hr>德式比例<br>瑞士網格<br>北歐留白</td>
  </tr>
  <tr><td colspan="3" align="center">10 套整書母版 + 74 款可組合局部樣式</td></tr>
</table>
<p align="center"><sub>圖 03　正文母版系列｜各套設計獨立建立版心、標題層次及閱讀節奏。</sub></p>
<p>學術排印支援數學公式、頁下注、章末尾注、交叉引用、索引及 CSL 引文樣式，並支援 BibTeX、RIS、CSL-JSON 與 DOI 書目資料匯入。</p>
<p><a href="docs/interior-design/README.md">正文設計規格</a> · <a href="src/interior/masters/catalog.ts">正文母版目錄</a> · <a href="src/interior/styles/registry.ts">局部樣式註冊表</a></p>

<h2>04 / 資源與色彩</h2>

<table width="100%">
  <tr>
    <td valign="top" width="50%"><h3>PSG Font Studio 2.1</h3><sub>字體工作台</sub><p>字體分類、搜尋、試看比較、語言及用途推薦、快捷選擇與自訂字體。</p></td>
    <td valign="top" width="50%"><h3>PSG Font Registry 4.0</h3><sub>字體資源管理</sub><p>Fontsource 資源發現、固定版本、授權與完整性核查、本機保存及書稿引用。</p></td>
  </tr>
  <tr>
    <td valign="top"><h3>PSG Open Color Profiles 1.0</h3><sub>開放色彩資源</sub><p>以 Little CMS / WASM 執行 ICC 色彩轉換。14 種國際印刷條件列入目錄，9 份 CC0 ICC 可選擇試印，其餘 5 份尚未准入。</p></td>
    <td valign="top"><h3>PSG Cloud Sync 2.0</h3><sub>本機優先的資料保存</sub><p>本機資料夾同步、專案備份、歷史版本、衝突處理、回收站及復原。可配合桌面雲端同步資料夾使用，並非託管雲端書庫。</p></td>
  </tr>
</table>

<h3>國際色彩管理</h3>
<table width="100%">
  <tr><td align="center" colspan="3"><strong>ICC 色彩資源庫</strong><br><sub>14 種不同印刷條件 · 固定來源與 SHA-256</sub></td></tr>
  <tr><td colspan="3" align="center">↓　資源核查及分色驗收　↓</td></tr>
  <tr><td align="center" width="34%"><h2>9</h2><strong>准入試印</strong><br><sub>Digital &amp; fit evidence</sub></td><td align="center" width="33%"><h2>2</h2><strong>待參考數據</strong><br><sub>Reference pending</sub></td><td align="center" width="33%"><h2>3</h2><strong>墨量超限隔離</strong><br><sub>Ink-limit failure</sub></td></tr>
  <tr><td colspan="3" align="center">另支援使用者自行合法取得並匯入印廠指定的 ICC。</td></tr>
</table>
<p align="center"><sub>圖 04　ICC 資源准入結構｜試印不等同正式量產認證。</sub></p>
<p>字體及 ICC 資源以固定版本、來源與完整性證據管理；正式輸出須遵循適用的字形、嵌入及印刷條件限制。使用者匯入資源的授權須自行確認。</p>
<p><a href="docs/architecture/font-registry.md">字體資源架構</a> · <a href="src/icc/README.md">開放 ICC 資源與驗收證據</a> · <a href="docs/architecture/compatibility.md">資料相容性</a></p>

<h2>05 / 出版交付</h2>
<p>同一份出版專案可產生面向不同媒介及出版業務的交付成果。</p>

<table width="100%">
  <tr><td colspan="3" align="center"><strong>統一出版專案</strong><br><sub>書稿 · 書目 · 版式 · 資源 · 品質檢查</sub></td></tr>
  <tr><td align="center">↓</td><td align="center">↓</td><td align="center">↓</td></tr>
  <tr>
    <td valign="top" width="34%"><h3>紙本出版</h3><sub>PRINT</sub><hr>印刷版 PDF<br>校樣版 PDF<br>點陣 CMYK PDF<br>工藝分版與印製規格單</td>
    <td valign="top" width="33%"><h3>數位出版</h3><sub>DIGITAL</sub><hr>電子版 PDF<br>EPUB 3 可重排電子書<br>正式 EPUB 套件預覽<br>固定版式試驗預覽</td>
    <td valign="top" width="33%"><h3>出版業務</h3><sub>METADATA</sub><hr>ONIX 3.0<br>CSV 書目資料<br>封面預覽圖<br>專案及書庫備份</td>
  </tr>
</table>
<p align="center"><sub>圖 05　多媒介出版交付體系｜固定版式 EPUB 正式下載尚未開放。</sub></p>

<blockquote>
  <p><strong>專業輸出與責任邊界</strong></p>
  <p>點陣 CMYK PDF 具備 OutputIntent、TrimBox、BleedBox 及 PDF/X-1a:2001 結構，未經獨立 PDF/X 合規預檢；一般正文瀏覽器 PDF 仍為 RGB。內建 ICC 僅供試印，正式量產須由印廠驗收。可重排 EPUB 依閱讀器呈現，不保證與紙本逐頁一致；固定版式目前為試驗預覽。自動檢查不取代編輯審定、資源授權、書號核發或實物印刷驗收。</p>
</blockquote>

<h2>06 / 技術與開源</h2>
<p>全景印務採用瀏覽器端組版和本機優先的資料架構，將出版模型、排印引擎、資源註冊、輸出與品質驗證分層管理。</p>
<table width="100%">
  <tr><th align="left">應用及介面</th><td>React · TypeScript · Vite</td></tr>
  <tr><th align="left">本機資料與狀態</th><td>IndexedDB · Zustand · Immer</td></tr>
  <tr><th align="left">排印及書目</th><td>HTML / CSS · KaTeX · CSL · Citation.js</td></tr>
  <tr><th align="left">文件及色彩引擎</th><td>pdf-lib · Little CMS / WASM · JSZip</td></tr>
  <tr><th align="left">品質工程</th><td>Vitest · Playwright · ESLint · 資源完整性驗證</td></tr>
</table>
<p>開源原始碼及技術文件面向出版技術研究、版式設計、可及性改善與資源合規等領域的交流。歡迎透過 <a href="https://github.com/WENSHAO521/PSG-Book-Cover-Studio-/issues">Issues</a> 提交問題及建議，或透過 <a href="https://github.com/WENSHAO521/PSG-Book-Cover-Studio-/pulls">Pull Requests</a> 參與改進。</p>

<h3>延伸閱讀</h3>
<table width="100%">
  <tr><td valign="top" width="50%"><strong>產品與架構</strong><br><a href="docs/architecture/workspaces.md">出版工作區</a><br><a href="docs/architecture/design-system-2-1.md">介面設計系統</a><br><a href="docs/architecture/font-registry.md">字體管理</a></td><td valign="top" width="50%"><strong>出版技術</strong><br><a href="docs/publishing-rules.md">出版規則</a><br><a href="docs/interior-design/README.md">正文排印</a><br><a href="src/icc/README.md">ICC 色彩管理</a><br><a href="vendor/README.md">第三方色彩引擎溯源</a></td></tr>
</table>

<h2>第三方元件與素材</h2>
<p>第三方軟體、字體、資料與圖像依其各自授權使用，原始授權及署名須保留，不因本專案授權或倉庫可見性而改變。</p>
<details>
  <summary><strong>第三方資源及授權清單</strong></summary>
  <table>
    <thead><tr><th align="left">資源</th><th align="left">授權或來源</th></tr></thead>
    <tbody>
      <tr><td>Fontsource 字體（Noto／思源、昭源、霞鶩文楷、IBM Plex、Literata、Crimson Pro、Amiri、EB Garamond、Source 系列等）</td><td>SIL Open Font License 1.1；以各字族授權文件為準</td></tr>
      <tr><td>QJ Xingshu、QJ Maobi</td><td>SIL OFL 1.1 派生字體；<a href="src/fonts/brush/README.md">來源與聲明</a></td></tr>
      <tr><td>QJ Chuanming（I.Ming 派生）</td><td>IPA Font License v1.0；<a href="src/fonts/chuanming/README.md">來源與聲明</a></td></tr>
      <tr><td>The Metropolitan Museum of Art Open Access 館藏圖像</td><td>CC0 1.0；<a href="src/cover/masters/art/provenance.json">逐件來源</a></td></tr>
      <tr><td>CNS11643 中文標準交換碼全字庫</td><td>政府資料開放授權條款第 1 版</td></tr>
      <tr><td>CSL 樣式及語系檔</td><td>CC BY-SA 3.0</td></tr>
      <tr><td>citeproc-js</td><td>CPAL 1.0 / AGPL 1.0</td></tr>
      <tr><td>Citation.js、brotli.js</td><td>MIT</td></tr>
      <tr><td>lcms-wasm 1.0.5</td><td>MIT；保留上游執行檔與授權；<a href="vendor/README.md">溯源紀錄</a></td></tr>
      <tr><td>其他 npm 依賴</td><td>各套件 LICENSE 及授權聲明</td></tr>
      <tr><td>Amethyst ICC 候選設定檔</td><td>CC0 1.0；尚未經實際印刷驗證；<a href="src/icc/README.md">詳細說明</a></td></tr>
    </tbody>
  </table>
</details>
<p>舊版 ECI 內建資源已從現行源碼樹移除；其歷史資源另有授權盤點記錄。各第三方素材的獨立授權仍然有效，使用者須依法取得使用及嵌入權利。</p>

<h2>版權與授權</h2>
<p>Copyright © 2026 全景印務. All rights reserved except as granted under the applicable license.</p>
<p>本專案原始碼依 <a href="LICENSE">GNU Affero General Public License v3.0</a>（AGPL-3.0-only）及 <a href="NOTICE">NOTICE</a> 所載第 7 條附加條款授權。使用、修改、再散布及提供網路服務時，須遵循適用的原始碼提供、署名及修改標示義務。開源授權不授予「全景印務」名稱及標誌的商標使用權；第三方資源依各自授權。其他授權安排請聯繫全景印務。</p>

<hr>
<div align="center">
  <img src="public/favicon.svg" width="32" alt="全景印務">
  <p><strong>全景印務</strong><br><sub>PSG Book Cover Studio · Open-source publishing technology</sub></p>
</div>
