<div align="center">
  <img src="public/favicon.svg" alt="全景印務標誌" width="84">
  <h1>全景印務</h1>
  <h3>PSG Book Cover Studio</h3>
  <p><strong>專業圖書製作與數位出版工作台</strong></p>
  <p>Professional Book Production &amp; Digital Publishing Workspace</p>
  <p><code>v1.1.0</code> &nbsp;·&nbsp; <code>Local-first</code> &nbsp;·&nbsp; <code>Web-based</code></p>
  <p>從書稿管理、編輯排印到印前檢查與出版交付。</p>
  <p>
    <a href="#出版工作流程">出版工作流程</a> &nbsp;·&nbsp;
    <a href="#母版與排印體系">母版體系</a> &nbsp;·&nbsp;
    <a href="#出版交付">出版交付</a> &nbsp;·&nbsp;
    <a href="#開發與部署">開發與部署</a>
  </p>
</div>

<hr>

<table width="100%">
  <tr>
    <td align="center" width="25%"><h2>28</h2><strong>封面母版</strong><br><sub>Cover Masters</sub></td>
    <td align="center" width="25%"><h2>10</h2><strong>正文母版</strong><br><sub>Editorial Masters</sub></td>
    <td align="center" width="25%"><h2>74</h2><strong>局部排印樣式</strong><br><sub>Style Presets</sub></td>
    <td align="center" width="25%"><h2>6</h2><strong>出版工作區</strong><br><sub>Workspaces</sub></td>
  </tr>
</table>

<p align="center"><sub>內建資源數量以現行母版及樣式註冊表為準；不包含退役母版、相容映射或使用者自訂資源。</sub></p>

<h2>產品概述</h2>
<p>全景印務是全景出版面向編輯、美術設計、排印及出版管理人員的整合式圖書製作系統。以出版資料與書稿為核心，統籌封面、正文、字體、印刷規格及多格式交付，適用於學術專著、研究報告、文獻整理、經典著作與其他專業圖書。</p>
<p>系統採用本機優先（local-first）架構。書稿預設保存在使用者的瀏覽器，不由全景印務應用伺服器處理；可由使用者自行匯出、備份或選擇同步資料夾。線上字體及書目查詢等功能依需要連線。</p>

<h2>出版工作流程</h2>
<table width="100%">
  <tr>
    <td width="50%" valign="top">
      <p><sub>01 / METADATA</sub></p>
      <h3>出版資訊</h3>
      <p>統一管理書名、作者、出版者、版次、ISBN、定價、分冊、版權與授權資料，供封面及正文共用。</p>
    </td>
    <td width="50%" valign="top">
      <p><sub>02 / MANUSCRIPT</sub></p>
      <h3>稿件管理</h3>
      <p>匯入 Markdown、DOCX 與圖片；辨識章節，組織書前、正文及書後內容，並支援編輯與查找替換。</p>
    </td>
  </tr>
  <tr>
    <td valign="top">
      <p><sub>03 / COVER DESIGN</sub></p>
      <h3>封面設計</h3>
      <p>依開本、書脊、勒口及出血建立印張，支援套書、精裝、圖層、文字排印與特殊工藝分版。</p>
    </td>
    <td valign="top">
      <p><sub>04 / TYPESETTING</sub></p>
      <h3>正文排印</h3>
      <p>母版驅動的整書組版，管理扉頁、目錄、章首、頁碼、注釋、圖表、參考文獻及索引。</p>
    </td>
  </tr>
  <tr>
    <td valign="top">
      <p><sub>05 / PREFLIGHT</sub></p>
      <h3>品質檢查</h3>
      <p>核查出版資料、版面溢出、圖片品質、字體、出血、安全區、書號及條碼結構。</p>
    </td>
    <td valign="top">
      <p><sub>06 / DELIVERY</sub></p>
      <h3>出版交付</h3>
      <p>依出版媒介產生 PDF、EPUB 3、封面圖像、印製規格單、書目資料與專案備份。</p>
    </td>
  </tr>
</table>

<h2>母版與排印體系</h2>
<p>封面、整書正文與局部樣式分別管理。母版定義出版設計及排印規則，局部樣式提供可組合的編章、目錄、標題及圖表表現；不將局部樣式重複計入整書母版數量。</p>

<h3>封面母版 · Cover Masters</h3>
<table width="100%">
  <thead><tr><th align="left">設計系列</th><th align="right">款數</th><th align="left">設計特徵</th></tr></thead>
  <tbody>
    <tr><td>品牌經典</td><td align="right">1</td><td>文衡</td></tr>
    <tr><td>A · 純字排・大留白</td><td align="right">4</td><td>字體、比例與留白</td></tr>
    <tr><td>B · 書系色碼</td><td align="right">3</td><td>系列化識別與色彩</td></tr>
    <tr><td>C · 東方古典意趣</td><td align="right">4</td><td>題簽、畫意與傳統構成</td></tr>
    <tr><td>D · 圖像主導</td><td align="right">3</td><td>圖像、視窗與滿版構成</td></tr>
    <tr><td>E · 現代平面・幾何</td><td align="right">5</td><td>色階、幾何與平面構圖</td></tr>
    <tr><td>F · 書名造型</td><td align="right">8</td><td>書名排字與圖文造型</td></tr>
    <tr><th align="left">合計</th><th align="right">28</th><td>支援搜尋、收藏、比較與自訂調整</td></tr>
  </tbody>
</table>
<p><a href="src/cover/masters/registry.ts">現行註冊表</a> · <a href="src/cover/layout/catalog.ts">版式目錄</a> · <a href="docs/cover-masters/README.md">技術規格</a></p>

<h3>正文母版 · Editorial Masters</h3>
<table width="100%">
  <thead><tr><th align="left">東亞學術</th><th align="left">歐美人文</th><th align="left">現代網格</th></tr></thead>
  <tbody><tr>
    <td valign="top">國標政經<br>人文書卷<br>和式縱書<br>韓式留白</td>
    <td valign="top">英倫古典<br>美式智庫<br>法式純排</td>
    <td valign="top">德式比例<br>瑞士網格<br>北歐留白</td>
  </tr></tbody>
</table>
<p>支援依母版與排印設定調整橫排、直排、單欄及雙欄，並提供自動分頁、避頭尾、孤行控制、章節起排、跨頁表格、套書總目錄及頁碼控制。</p>
<p>學術內容支援數學公式、頁下注、章末尾注、交叉引用、索引及 CSL 引文樣式，並可匯入 BibTeX、RIS、CSL-JSON 與 DOI 書目資料。ISBN、CIP 與權利聲明依實際出版資料填寫，系統不核發書號或 CIP。</p>
<p><a href="src/interior/masters/catalog.ts">現行正文母版目錄</a> · <a href="docs/interior-design/README.md">排印規格</a></p>

<details>
  <summary><strong>局部排印樣式 · 74 款登錄資源</strong></summary>
  <table>
    <thead><tr><th>類別</th><th>款數</th><th>類別</th><th>款數</th></tr></thead>
    <tbody>
      <tr><td>編首頁</td><td>8</td><td>章首頁</td><td>12</td></tr>
      <tr><td>節標題</td><td>10</td><td>次級標題</td><td>6</td></tr>
      <tr><td>目錄</td><td>12</td><td>特殊頁面</td><td>6</td></tr>
      <tr><td>頁眉頁腳</td><td>8</td><td>段落樣式</td><td>4</td></tr>
      <tr><td>字元樣式</td><td>4</td><td>圖表與物件</td><td>4</td></tr>
    </tbody>
  </table>
  <p><a href="src/interior/styles/registry.ts">樣式註冊中心</a></p>
</details>

<h2>資源與資料管理</h2>
<table width="100%">
  <tr>
    <td valign="top" width="50%">
      <h3>PSG Font Studio 2.1</h3>
      <p><sub>TYPOGRAPHY WORKSPACE</sub></p>
      <p>統一字體工作台、分類搜尋、試看比較、語言及用途推薦、編輯器快捷選單與自訂字體。</p>
    </td>
    <td valign="top" width="50%">
      <h3>PSG Font Registry 4.0</h3>
      <p><sub>VERIFIED FONT RESOURCES</sub></p>
      <p>Fontsource 資源發現、固定版本、授權核查、完整性驗證、本機保存、書稿引用與精確恢復。</p>
    </td>
  </tr>
  <tr>
    <td colspan="2">
      <h3>PSG Cloud Sync 2.0</h3>
      <p><sub>LOCAL-FIRST STORAGE &amp; RECOVERY</sub></p>
      <p>本機資料夾同步、手動備份、歷史版本、衝突處理、回收站與復原。可使用 Google Drive、OneDrive 或 Dropbox 桌面程式同步的本機資料夾；不等同直接雲端 API 或全景印務託管的雲端書庫。</p>
    </td>
  </tr>
</table>
<p><strong>字體准入：</strong>固定線上字體的首次取得需要網路。已保存資源可於受支援入口恢復；尚未完成正式出版驗收的固定線上字體引用會阻擋相關正式輸出。字形覆蓋與使用、嵌入授權須逐案核查。</p>
<p><strong>資料安全：</strong>主要儲存機制為 IndexedDB，部分原生儲存與資料夾功能依賴瀏覽器支援及授權。變更裝置、瀏覽器、網域或清除網站資料前，應先完成可驗證的備份。</p>
<p><a href="docs/architecture/font-registry.md">字體資源架構</a> · <a href="docs/architecture/compatibility.md">資料相容性</a></p>

<h2>出版交付</h2>
<table width="100%">
  <thead><tr><th align="left">交付產品</th><th align="left">技術與用途</th></tr></thead>
  <tbody>
    <tr><td><strong>印刷版 PDF</strong></td><td>封面及正文列印，執行適用的版面與印前檢查。</td></tr>
    <tr><td><strong>校樣版 PDF</strong></td><td>校對與印前確認，可包含裁切、折線及安全區。</td></tr>
    <tr><td><strong>電子版 PDF</strong></td><td>數位閱讀，依輸出類型執行出版及字體限制。</td></tr>
    <tr><td><strong>CMYK 交印 PDF</strong></td><td>Little CMS / WASM 色彩轉換、9 份 CC0 試印候選 ICC、國際色彩資源中心、印廠指定 ICC 匯入、點陣化印張、OutputIntent、TrimBox 與 BleedBox；採 PDF/X-1a:2001 結構，未經獨立合規預檢。</td></tr>
    <tr><td><strong>EPUB 3</strong></td><td>可重排電子書，包含封面、目錄、章節及注釋連結。</td></tr>
    <tr><td><strong>書目及出版業務資料</strong></td><td>ONIX 3.0、CSV、封面預覽圖及印製規格單。</td></tr>
    <tr><td><strong>專案及書庫備份</strong></td><td><code>.qjyw.json</code> / <code>.qjyw-library.json</code></td></tr>
  </tbody>
</table>
<blockquote>
  <p><strong>交付責任與適用範圍</strong></p>
  <p>PDF/X 結構不等於第三方 PDF/X 合規認證；正文一般瀏覽器 PDF 仍為 RGB。正式印刷檔應依印廠指定規格驗收。EPUB 可依閱讀器重排，不保證與紙本逐頁一致。ISBN 結構校驗不代表書號已獲分配，條碼仍須實物驗證。自動檢查不取代編輯審定、版權核查及印廠最終驗收。</p>
</blockquote>

<hr>

<h2>技術架構</h2>
<table width="100%">
  <tr><th align="left">應用介面</th><td>React 18 · TypeScript · Vite</td></tr>
  <tr><th align="left">資料與狀態</th><td>Zustand · Immer · IndexedDB</td></tr>
  <tr><th align="left">排印與渲染</th><td>HTML / CSS · 封面幾何 · 正文分頁 · CSL</td></tr>
  <tr><th align="left">出版引擎</th><td>pdf-lib · Little CMS / WASM · KaTeX · JSZip</td></tr>
  <tr><th align="left">品質工程</th><td>Vitest · Playwright · ESLint · 依賴及資源驗證</td></tr>
  <tr><th align="left">部署平台</th><td>Cloudflare Workers Static Assets</td></tr>
</table>

<details>
  <summary><strong>原始碼目錄</strong></summary>
  <pre><code>src/
  core/           共用出版模型、幾何、資源與儲存
  cover/          封面母版、註冊及渲染
  template/       封面畫布、印張及工藝
  interior/       正文排印、分頁、索引及 EPUB
  ui/             工作區、資源管理及交付
  styles/         設計系統及字體樣式
  icc/            CC0 開放 ICC 候選設定檔
design/interior/  正文母版設計
cover-masters/    封面樣張庫
masters/          正文樣張庫
vendor/           固定版本套件與溯源紀錄
scripts/          驗證及品質工具
tests/            單元及整合測試
e2e/              瀏覽器端到端測試
docs/             架構與出版技術文件</code></pre>
</details>

<h2>開發與部署</h2>
<h3>開發環境</h3>
<p>Node.js 須符合 <code>package.json</code> 的引擎要求：<code>^22.22.2 || ^24.15.0 || &gt;=26.0.0</code>。建議使用與驗收環境一致的 Node.js 22.x 支援版本。</p>
<pre><code>npm ci
npm run dev</code></pre>
<p>本機開發伺服器預設為 <code>http://localhost:5173</code>。</p>

<h3>品質驗收</h3>
<pre><code>npm run typecheck
npm run lint
npm test
npm run build
npx playwright install --with-deps chromium
npm run e2e
npm audit
npm audit --omit=dev</code></pre>
<p>修改正文母版或共用排印樣式後，另執行 <code>npm run qc:interior</code>。整合驗收包含字體資源、備份恢復、CMYK 轉換、電子 PDF、完整瀏覽器回歸及依賴安全掃描；結果以相應提交的實際驗收證據為準。</p>

<h3>正式發布</h3>
<table width="100%">
  <tr>
    <td align="center"><strong>01</strong><br>開發分支</td>
    <td align="center">→</td>
    <td align="center"><strong>02</strong><br>按需測試與審查</td>
    <td align="center">→</td>
    <td align="center"><strong>03</strong><br>合併 main</td>
    <td align="center">→</td>
    <td align="center"><strong>04</strong><br>Cloudflare 部署</td>
  </tr>
</table>
<p><strong>正式分支 main 不自動觸發 GitHub Actions CI。</strong> 開發驗收按需要手動執行或在指定開發分支啟用；正式發布只走既有 Cloudflare 建置與部署流程，不另設 GitHub Actions 自動部署。</p>
<pre><code>npm run build
npm run preview
# 經授權且完成發布驗收後，可手動執行：
npm run deploy</code></pre>
<p>建置產物位於 <code>dist/</code>。正式部署須確認網域、存取控制、資源授權及備份；私密 GitHub 倉庫不自動限制網站或其靜態資源。建置成功不等於已正式部署。</p>
<p><a href=".github/workflows/ci.yml">驗收工作流程</a> · <a href="wrangler.jsonc">Cloudflare 配置</a></p>

<h2>技術文件</h2>
<table width="100%">
  <tr>
    <td valign="top" width="50%">
      <h3>產品與架構</h3>
      <p><a href="docs/architecture/workspaces.md">工作區架構</a><br>
      <a href="docs/architecture/compatibility.md">資料相容性</a><br>
      <a href="docs/architecture/design-system-2-1.md">介面設計系統</a><br>
      <a href="docs/architecture/font-registry.md">Font Registry</a></p>
    </td>
    <td valign="top" width="50%">
      <h3>出版與資源</h3>
      <p><a href="docs/publishing-rules.md">出版規則</a><br>
      <a href="docs/interior-design/dom-contract.md">正文 DOM 契約</a><br>
      <a href="vendor/README.md">Little CMS 溯源</a><br>
      <a href="src/icc/README.md">ICC 來源與驗證狀態</a></p>
    </td>
  </tr>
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
<p><strong>資源發布限制：</strong>本版內建 CC0 Amethyst 候選 ICC；舊版 ECI 資源已從當前源碼樹移除，仍須核對 Git 歷史、既有部署與靜態資源的實際可存取範圍。自訂字體、圖像與書稿之使用及嵌入權利須依適用授權確認。</p>

<h2>版權與授權</h2>
<p>Copyright © 2026 全景印務. All rights reserved except as granted under the applicable license.</p>
<p>本專案原始碼依 <a href="LICENSE">GNU Affero General Public License v3.0</a>（AGPL-3.0）及 <a href="NOTICE">NOTICE</a> 所載第 7 條附加條款授權。使用、修改、再散布及提供網路服務時，應履行適用的原始碼提供、署名及修改標示義務。</p>
<p>「全景印務」名稱及標誌不因原始碼授權而獲得商標使用許可；第三方資源不包含於本專案的原始碼授權中。私密化僅改變存取範圍，不自動改變授權條款。商業授權及其他權利安排請聯繫全景印務。</p>

<hr>

<div align="center">
  <img src="public/favicon.svg" width="30" alt="全景印務">
  <p><strong>PSG Book Cover Studio</strong><br><sub>全景印務 · 專業圖書製作與數位出版</sub></p>
</div>
