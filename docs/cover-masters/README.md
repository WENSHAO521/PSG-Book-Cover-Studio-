# PSG Cover Masters（全景封面母版）

現行 34 款：01 文衡＋A–G 33 款版式母版（版式目錄見 `src/cover/layout/catalog.ts`）。舊 02–50 與 19 款舊模板都已刪除，舊書稿讀檔時依 `src/template/masters/registry.ts` 的 `UPGRADE`／`LEGACY_UPGRADE` 自動換成新款。

2026-11 的 Cover-01 至 Cover-10 開發紀錄（50 款設計規格、樣張庫、資料模型、專業編輯、元素矩陣、驗收）描述的是已退役的 02–50，已於 2026-12-10 移除；需要時可從 Git 歷史查閱。

| 文件 | 內容 |
|---|---|
| [catalog.md](catalog.md) | 母版目錄（`pcm-` ID）與舊 ID 對應 |
| [baseline/](baseline/) | 文衡（classic）外觀基準圖，供引擎重構時比對 |
| [references/](references/) | 真實出版案例研究（50 筆，附來源） |
| [engine.md](engine.md) | 渲染引擎：幾何、字級適配、安全區、書稿文字 |
| [style-center.md](style-center.md) | 封面樣式中心：分類、篩選、搜尋、收藏、預覽、比較 |
| [finish-engine.md](finish-engine.md) | 特殊工藝引擎：材質模擬、逐元素加工、母版推薦工藝、成品樣張、專色分版、工藝預檢 |
| [finishes-preflight.md](finishes-preflight.md) | 印前檢查、正文配對建議（工藝部分已由 finish-engine.md 取代） |
| [compatibility.md](compatibility.md)、[print-requirements.md](print-requirements.md) | 相容性與印刷要求、輸出限制 |
