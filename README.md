# 全景印務

學術圖書展開封面的編輯工具：在畫布上點選任何一行文字即可編輯，即時印前檢查，輸出印刷版、校樣版與電子版 PDF。

封面版式沿用原版《中国发展战略与政策实践》展開印張（`docs/original-template.html`），其餘程式全部重寫。

## 使用

這是部署在 Cloudflare Workers Static Assets 的網站。書稿存在使用者自己的瀏覽器（IndexedDB），不經過伺服器。

```bash
npm install
npm run dev      # 開發伺服器
npm run build    # 輸出 dist/
npm test         # 單元與模板測試
```

- **書庫**：書稿存在目前這個瀏覽器裡，換電腦時用專案檔搬移。可新建空白書稿、從範例新建、匯入專案檔（`.qjyw.json`，舊的 `.psg.json` 也能匯入）、複製與刪除（刪除後 8 秒內可復原）。
- **編輯**：左側分頁為封面、書脊、封底、勒口、分冊、開本、樣式、版權頁。點畫布上的文字會跳到對應欄位。支援復原與重做（Ctrl+Z／Ctrl+Shift+Z），自動儲存。
- **印前檢查**：ISBN 格式與校驗位、書名與作者、出血、書脊與頁數是否相符、文字溢出、字型是否載入。點檢查項目可跳到要修改的欄位。
- **輸出**：
  - 列印為 PDF：在列印視窗選「另存為 PDF」，頁面尺寸已由檔案指定。
  - 下載專案檔：`.qjyw.json`（全景印務縮寫），換電腦或備份時使用。
  - 印刷版與校樣版在印前檢查有錯誤時不能輸出；電子版不受限制。
  - 預覽圖：封面、展開圖、套書書架圖，JPG 或 PNG，給網站與社群使用。
- **封面圖片與底紋**：封面可放照片（滿版、上半、下半或跨封面封底），9 種底紋；印刷模式會檢查圖片解析度（300 ppi 以上）。
- **套書書脊連圖**：一張長圖依各冊書脊寬度切開，書架上並排拼成完整畫面；也有漸層、山巒、海浪三種內建畫面。
- **版權頁**：依書稿自動產生 CIP 資料與版權頁，可複製文字或單獨列印成 PDF。
- **其他**：封底 QR Code、版本快照（每本書最多 30 份）、出版社標誌在深色封面自動換成淺色版、封底 Books 品牌標誌。

## 字型

所有字型都隨網站一起部署（Fontsource 的 woff2 切片，見 `src/styles/fonts.css`），從本站載入，不依賴 Google Fonts，在連不上 Google 的網路環境也能正常顯示與輸出。瀏覽器依 unicode-range 只下載畫面上用到的字。新增字族或字重時，請同步更新 `fonts.css` 與 `tests/fonts.test.ts`。

全部字型都是開源字型，採 SIL Open Font License 1.1，可免費商用、嵌入 PDF 與隨網站散布：

- 中文：思源黑體／思源宋體（Noto Sans/Serif SC、TC）、霞鶩文楷、龍藏體、志莽行書、劉建毛草
- 其他語言：Noto Sans/Serif JP、KR，Noto Sans、Noto Serif（拉丁、希臘、西里爾），Noto Sans Arabic、Noto Naskh Arabic（含維吾爾文），Noto Sans/Serif Thai，Noto Serif Tibetan，Noto Sans Mongolian
- 數字與等寬：IBM Plex Mono、Chivo Mono

介面與封面都不使用系統字型；封面「中文字形」可切換簡體或繁體字形優先。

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
src/core       純邏輯：尺寸幾何、ISBN 與 EAN-13、印前檢查、專案檔、瀏覽器書庫（IndexedDB）
src/template   封面模板：Jacket（設計畫布）、Sheet（物理尺寸印張）
src/ui         工作台介面：書庫、編輯面板、畫布、印前檢查、輸出
src/styles     介面設計 token 與樣式
tests          Vitest 測試
```

模板以 593 px = 240 mm 的設計比例排版，輸出時整體放大到物理毫米，所以螢幕與 PDF 版面一致。

## 部署

`npm run deploy`（建置後執行 `wrangler deploy`）。設定檔預設停用 workers.dev 與預覽網址，請以 Cloudflare Access 保護自訂網域。

書稿只存在各自的瀏覽器：換網域、換瀏覽器或清除網站資料前，請先在「輸出」下載專案檔。
