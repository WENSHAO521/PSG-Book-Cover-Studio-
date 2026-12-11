# 印刷要求與輸出限制（Cover-10 驗收）

## 版面

| 項目 | 規則 |
| --- | --- |
| 出血 | 預設 3 mm；少於 3 mm 時印前檢查提醒 |
| 安全區 | 裁切線、折線 3 mm；書脊兩側 1.5 mm；精裝書殼靠書槽一側另加書槽寬 |
| 安全區檢查 | 量測每段文字、條碼與標誌實際印出的範圍；專業編輯移動過的元素照新位置量測 |
| 書脊 | 少於 12 mm 時提醒；書名放不下會標示「書名過長」 |
| 精裝 | 書殼（包邊、書槽、飄口）與護封分開輸出 |

## 色彩與黑色

- 一般 PDF 由瀏覽器以 RGB 向量輸出。
- 點陣 CMYK 交印 PDF：本機點陣化後以 ICC 設定檔轉 CMYK，寫成 PDF/X-1a:2001 結構（OutputIntent、TrimBox、BleedBox）。**文字也會點陣化，沒有向量 CMYK；本工具沒有做獨立的 PDF/X 合規驗證**，交印前請用 Acrobat 預檢或印廠的預檢流程確認。
- 結構自查：每次產生點陣 CMYK PDF 後，本工具會讀回檔案檢查 PDF/X-1a:2001 中軟體能判斷的規則（PDF 1.3、無物件串流、無加密、檔案 ID、GTS_PDFXVersion／Conformance、Title 與時間、Trapped、唯一的 GTS_PDFX 輸出意圖與內嵌 CMYK 印刷 ICC、每頁 TrimBox ⊂ BleedBox ⊂ MediaBox、只用 CMYK／灰階／專色、無透明、字型內嵌、無 JPX／JBIG2、無一般註解與表單、無 JavaScript 與 Launch），結果寫在輸出訊息裡（`src/core/pdfxCheck.ts`）。這是自查，**不是第三方 PDF/X 預檢**，不檢查色彩數值是否符合印刷條件、影像解析度或印廠自訂規範。
- 中性灰（含純黑）只用黑版；近黑但帶色偏的 9 pt 以下小字在印前檢查提醒。
- 輸出後回報最大總墨量。

## 特殊工藝

- 燙金、燙銀、局部 UV、擊凸、壓凹各出一張同尺寸的版（加工處 100% 黑），另有刀模版；也可輸出專色分版 PDF（Separation 專色、疊印、TrimBox／BleedBox）。詳見 [finish-engine.md](finish-engine.md)。
- 所有現行母版逐元素加工：框線、色塊、紋樣、圖框與圖像有效輪廓可以分開加工，不再整層上版。
- 分版遮罩是 1-bit 高解析點陣（600／1200 dpi），刀模是向量線；沒有做第三方 PDF/X 預檢。
- 工藝預檢的最小字級、線寬、距裁切線等門檻是可調建議值（預設燙金、燙銀小字 6 pt、線條 0.2 mm），請依印廠要求調整；擊凸、壓凹避開書脊與折線。
- 專色名稱、色調、疊印與工序可在「特殊工藝 › 印製設定」調整，仍請依印廠要求確認。

## 圖像

- 新母版的館藏圖像為大都會藝術博物館 CC0 作品，來源登記在 `src/cover/masters/art/provenance.json`。
- 全部標為 `visuallyReviewed: false`；部分放置位置未達 300 ppi（逐件有效解析度見 provenance.json 的 `uses`）。正式印刷前須換用原圖並人工核對。

## 尚未完成、不得視為已驗證

- PDF/X 合規：只有本工具的結構自查，未經第三方預檢（Acrobat Preflight、callas pdfToolbox、Enfocus PitStop 或印廠 RIP）。這些都是商業軟體或印廠設備，本專案無法在 CI 執行；免費的 veraPDF 只驗 PDF/A，不驗 PDF/X。
- 館藏圖像的印刷解析度與色彩：未逐張人工審閱。
- 實物打樣：未做。「成品樣張」是螢幕上的立體示意，不是打樣。
