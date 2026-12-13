# 出版驗收（publication acceptance）

正式發布前的三項驗收，用 CI 的 `publication-acceptance` 工作執行。它只在 `test/publication-acceptance*` 分支或手動觸發時跑，不影響 main 與 Cloudflare 部署。

| 項目 | 檢查 | 檔案 |
| --- | --- | --- |
| 原生 PDF 與 CMYK 一致 | 每一款可選封面 × 左翻／右翻，從同一本合成書輸出瀏覽器原生 PDF 與 CMYK 點陣 PDF（PSG 歐洲銅版紙描述檔，黑與中性灰只用黑版）。頁面尺寸、總墨量 ≤ 300%；以 Poppler 點陣化後逐面板用互相關找最佳對位，位移須 ≤ 0.25 mm。另記錄各正文母版的正文黑字顏色與分色後的 CMYK 值。 | `e2e/publication-acceptance-cover.spec.ts` |
| 長篇書稿回歸 | `e2e/fixtures/longManuscript.ts`：24 章合成書稿（多級標題、注釋、表格、插圖、引文、清單、中英夾排），每段有編號。每款正文母版排完全書，檢查沒有溢出或出界、段落不缺不重不亂序、沒有頁面錯誤。 | `e2e/publication-acceptance-interior.spec.ts` |
| 預覽與正式輸出一致 | 同一本長篇書稿：預覽在「符合寬度」與再縮小 30% 兩種縮放下，逐頁比對列印版面的文字與每個文字區塊每行的字數；原色、全黑白、彩色黑白混合三種原生 PDF 的頁數、尺寸，以及每頁 PDF 文字與列印版面相符；全黑白 PDF 每頁都是中性灰，混合 PDF 中轉黑白的頁也是。 | 同上，PDF 由 `scripts/publication-acceptance.py` 核對 |

`scripts/publication-acceptance.py` 把結果寫到 `summary.json` 與 CI 摘要，並在記錄裡印出 `[accept-shot]` 縮圖（base64 JPEG）。

限制：

- 書稿是合成的，不是作者的真實書稿；真實書稿的特殊結構（例如大量公式、超寬表格、罕用字）仍需用實際檔案另跑。
- 位移只量版面位置；重疊率會受色調、反鋸齒與圖片重採樣影響，不是色彩準確度的證明。
- 這些都是工程檢查，不等於印廠預檢或 PDF/X 合規驗證。

### 封面細節的雙向比對

兩個方向都以局部亮度差大於 14 階的像素為分母。由於 ICC 分色和點陣化會改變底紋對比，另一側在 0.68 mm 容差內有大於 7 階的邊緣即視為匹配。兩方向取較高的未匹配比例，超過 3% 不合格。每個面板的 `strictMismatch` 同時保留雙側均使用 14 階的原始結果。較弱的鄰近紋理可能掩蓋局部缺筆，兩項差異大時應查閱對照圖。位移與總墨量仍獨立驗收。
