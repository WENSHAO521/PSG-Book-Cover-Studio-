# PSG 書封工作室

學術圖書展開封面的編輯工具：在畫布上點選任何一行文字即可編輯，即時印前檢查，輸出印刷版、校樣版與電子版 PDF。

封面版式沿用原版《中国发展战略与政策实践》展開印張（`docs/original-template.html`），其餘程式全部重寫。

## 使用

```bash
npm install
npm run dev      # 開發伺服器
npm run build    # 輸出 dist/index.html（單一檔案，可離線直接開啟）
npm test         # 單元與模板測試
```

- **書庫**：書稿存在瀏覽器的 IndexedDB。可新建空白書稿、從範例新建、匯入 `.psg.json`、複製與刪除（刪除後 8 秒內可復原）。
- **編輯**：左側分頁為封面、書脊、封底、勒口、開本、樣式。點畫布上的文字會跳到對應欄位。支援復原與重做（Ctrl+Z／Ctrl+Shift+Z），自動儲存。
- **印前檢查**：ISBN 格式與校驗位、書名與作者、出血、書脊與頁數是否相符、文字溢出、字型是否載入。點檢查項目可跳到要修改的欄位。
- **輸出**：
  - 列印為 PDF：在列印視窗選「另存為 PDF」，頁面尺寸已由檔案指定。
  - 下載獨立 HTML：只含一張印張，可交給印廠或用 Chromium 無介面列印。
  - 下載專案檔：`.psg.json`，換電腦或備份時使用。
  - 印刷版與校樣版在印前檢查有錯誤時不能輸出；電子版不受限制。

## 尺寸

預設 170 × 240 mm，前後勒口各 80 mm，書脊 28 mm，出血 3 mm。

| 版本 | 頁面尺寸 |
| --- | --- |
| 印刷版（含出血） | 534 × 246 mm |
| 校樣版（含出血、裁切線、折線、安全區） | 554 × 266 mm |
| 電子版（淨尺寸） | 528 × 240 mm |

條碼為 EAN-13，左 11、右 7 模組靜區。ISBN 只檢查數字結構與校驗位，是否已獲配請自行核對；條碼實物仍須由印廠掃描驗證。輸出為 RGB 向量 PDF，CMYK 與 PDF/X-4 請在 Acrobat Pro 轉換。

## 程式結構

```
src/core       純邏輯：尺寸幾何、ISBN 與 EAN-13、印前檢查、專案檔、IndexedDB
src/template   封面模板：Jacket（設計畫布）、Sheet（物理尺寸印張）、獨立 HTML
src/ui         工作台介面：書庫、編輯面板、畫布、印前檢查、輸出
src/styles     介面設計 token 與樣式
tests          Vitest 測試
```

模板以 593 px = 240 mm 的設計比例排版，輸出時整體放大到物理毫米，所以螢幕與 PDF 版面一致。

## 部署

`npm run build` 後，用 Wrangler 執行 `wrangler deploy`，以 Cloudflare Workers Static Assets 發布 `dist/`。設定檔預設停用 workers.dev 與預覽網址，請以 Cloudflare Access 保護自訂網域。
