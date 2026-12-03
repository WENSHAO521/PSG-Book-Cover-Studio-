# PSG Cover Masters（全景封面母版）

> **2026-12-03 現況**：現行 20 款＝01 文衡＋A–E 19 款版式母版（見 [catalog.md](catalog.md)）。下面描述 50 款與舊模板的文件是 2026-11 的歷史紀錄；舊 02–50 與 19 款舊模板都已刪除，舊書稿讀檔自動換新。

全面重構封面模板體系：1 款保留並升級的「文衡」（原 `classic`）＋ 49 款重新研究、重新構圖的新母版，共 50 款同級正式母版。原有第 02–20 款模板退出選擇器，只保留舊書稿的讀取與渲染。

分階段進行（Cover-01 至 Cover-10），每階段一個 PR，美術設計與引擎接入分開驗收，未經確認不合併、不部署。

| 文件 | 內容 | 狀態 |
|---|---|---|
| [audit.md](audit.md) | Cover-01 官方版本審查：現有功能、技術債務、相容性風險、文衡保留方案 | 完成 |
| [baseline/](baseline/) | 文衡（classic）外觀基準圖，供引擎重構時比對 | 完成 |
| [references/](references/) | Cover-02 真實出版案例研究（50 筆，附來源） | 完成 |
| [catalog.md](catalog.md)、[design-specification.md](design-specification.md) | 50 款母版目錄（`pcm-` ID）與設計規格 | 完成 |
| [samples.md](samples.md) | Cover-03 HTML 美術樣張庫（`/cover-masters/`）：50 款母版、10 種檢視、館藏圖像登記 | 美術審閱通過（2026-12-01） |
| [data-model.md](data-model.md) | Cover-04 母版資料模型：型別、註冊表、版本、素材登記、舊 ID 映射 | 完成 |
| [engine.md](engine.md) | Cover-05 渲染引擎：幾何、字級適配、安全區、書稿文字；文衡改由引擎渲染 | 完成，待審閱 |
| [style-center.md](style-center.md) | Cover-07 封面樣式中心：分類、篩選、搜尋、收藏、四種預覽、黑白、比較 | 完成，待審閱 |
| [pro-editor.md](pro-editor.md) | Cover-08 專業編輯：畫布點選拖曳、圖層、元素面板、圖像層開關、自訂母版 | 完成，待審閱 |
| [finishes-preflight.md](finishes-preflight.md) | Cover-09 新母版工藝版、印前檢查（近黑小字、重疊、工藝）、正文配對建議、CMYK 用語修正 | 完成，待審閱 |
| [editor.md](editor.md) | Cover-06 正式接入：49 款新母版進入編輯器、選擇器、樣式面板、輸出；文衡小開本自動調整 | 完成，待審閱 |
| [compatibility.md](compatibility.md)、[print-requirements.md](print-requirements.md) | Cover-10 相容性與印刷要求、輸出限制 | 完成，待審閱 |
| [element-matrix.md](element-matrix.md) | 02–50 出版元素完整移植：49 款 × 全部出版元素覆蓋矩陣、元素 ID 規則、驗收方式 | 完成，待審閱 |
| [acceptance.md](acceptance.md) | Cover-10 驗收紀錄：測試結果、渲染比對、尚未完成的項目 | 完成，待審閱 |
