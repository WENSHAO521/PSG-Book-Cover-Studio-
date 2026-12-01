# Cover-10 驗收紀錄（2026-12-01）

v1.1.0「PSG Cover Masters」Cover-01 至 Cover-10 的開發已全部完成，以下為合併前的驗收結果。**尚未合併 main、尚未部署正式網站**，兩者都等使用者確認。

## 自動測試

| 項目 | 結果 |
| --- | --- |
| 型別檢查 `tsc -b` | 通過 |
| ESLint | 通過 |
| 單元測試（Vitest） | 62 個檔案、486 項全部通過（已合併最新 main） |
| 正式建置 `vite build` | 通過（只有原有的分塊大小提示） |
| 端對端測試（Playwright，桌面＋手機） | 105 項：100 通過、4 略過、1 失敗 |

唯一失敗的是 `editorial-wide-table-flow.spec.ts`（正文寬表格跨雙欄頁），在 main 上同樣失敗，與封面母版無關，本系列沒有修改正文排版。

## 渲染比對

- 文衡：16 開與原版逐像素相同（Cover-05 起的 16 組基準圖，見 [baseline/](baseline/)）。
- 新母版：Cover-09 把圖層包進 `.cm-base`／`.cm-deco` 後，抽樣 12 款（雅正、弘文、山河、星圖、墨韻、通道、遠見、前沿、藏真、史鑑、霽月、玄思）展開面與前一版逐像素比對，11 款完全相同；43 前沿有 277 個像素不同，來自主色由 #14171c 改為中性黑 #171717（版本升為 1.0.1）。
- 49 款新母版 × 6 組條件（開本、精裝書殼／護封、無勒口平裝、書脊 12／48 mm、四種示範內容）都在安全區內（`cover-masters.spec.ts`）。
- 49 款新母版的預設配色都不觸發近黑小字提醒。

## 各階段

| 階段 | 內容 | 文件 |
| --- | --- | --- |
| Cover-01 | 官方版本審查 | [audit.md](audit.md) |
| Cover-02 | 50 筆真實出版案例、50 款設計規格 | [references/](references/)、[design-specification.md](design-specification.md) |
| Cover-03 | HTML 美術樣張庫（美術審閱通過） | [samples.md](samples.md) |
| Cover-04 | 母版資料模型與註冊表 | [data-model.md](data-model.md) |
| Cover-05 | 渲染引擎；文衡改由引擎渲染 | [engine.md](engine.md) |
| Cover-06 | 新母版接入編輯器與輸出；文衡小開本調整 | [editor.md](editor.md) |
| Cover-07 | 封面樣式中心 | [style-center.md](style-center.md) |
| Cover-08 | 專業編輯與自訂母版 | [pro-editor.md](pro-editor.md) |
| Cover-09 | 工藝版、印前檢查、正文配對、CMYK 用語 | [finishes-preflight.md](finishes-preflight.md) |
| Cover-10 | 相容性、印刷要求、驗收 | [compatibility.md](compatibility.md)、[print-requirements.md](print-requirements.md) |

## 尚未完成或未經驗證（不標為完成）

- PDF/X 合規：CMYK 輸出只是 PDF/X-1a 結構，未經獨立預檢；也不是向量 CMYK（文字點陣化）。
- 館藏圖像：21 件全部 `visuallyReviewed: false`，部分放置位置未達 300 ppi，正式印刷前須換原圖並人工核對。印前檢查會列出。弘文、雅集已換成高解析度作品，長卷改用博物館原圖（約 188 ppi），目前沒有母版低於 150 ppi；山河、金石、長卷、墨韻與雅集的一件拓片仍低於 300 ppi。
- 實物打樣與印廠試印：未做。
- 工藝版：新母版的框線、色塊與圖像層只能整層上版。
- 其他分冊的畫面量測：印前檢查的安全區、重疊與近黑小字只量測目前開啟的分冊。

## 版本

- 程式 `package.json`：1.1.0。
- 母版：文衡 1.1.0；02–50 為 1.0.0，43 前沿 1.0.1。
