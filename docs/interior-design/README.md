# 正文模板 3.0 · HTML 設計流程

目標：現行 11 款正文模板**整本**各有特色（書名頁、目錄、序、編首、章首、正文、注釋、圖表、參考文獻、後記），每款只由一個資料夾決定外觀，設計樣張就是實際輸出。

## 資料夾

```
design/interior/
  index.html              總覽：現行 11 款、按系列
  _shared/runtime.ts      設計樣張程式：用正式引擎排標準樣稿
  _shared/sample.ts       標準樣稿（序、編、兩章、參考文獻、後記）
  psg-<id>/
    index.html            這款的設計樣張
    template.css          這款的全部外觀（status 為 v3 才生效）
    meta.json             { id, status: legacy | v3, character, layout }
```

- `meta.json` 的 `character`：特色定位，寫明這款像什麼書、為誰而做。
- `meta.json` 的 `layout`：覆寫引擎預設值（字級、行距、版心、欄數、字體角色等），只在 `v3` 生效。
- `template.css`：選擇器一律以 `.psg-v3.tpl-<id>` 開頭，只用 [DOM 契約](dom-contract.md) 的 class。`tests/design-contract.test.ts` 會檢查。

## 怎麼看、怎麼改

```bash
npm run dev
# 總覽：http://localhost:5173/design/interior/
# 單款：http://localhost:5173/design/interior/psg-cn-gb/
```

改 `template.css` 存檔後，樣張自動用新樣式重新分頁。工具列可切灰階、關插畫、直排、單頁、縮放。`npm run build` 也會把設計樣張打包到 `dist/design/interior/`。

## 現行正文母版（2026-12-12，11 款）

| 系列 | ID | 名稱 | 開本 | 特色 |
|---|---|---|---|---|
| A 東亞學術 | `psg-cn-gb` | 國標政經（預設） | 148×210 | 文武雙線書眉、紅色編號、規劃原文米底雙線框、圈碼頁下注 |
| | `psg-tw-wenku` | 人文書卷 | 148×210 | 朱砂直書章號、楷體標題、切口旁註〔註1〕 |
| | `psg-jp-bunko` | 和式縱書 | 148×210 | 預設直排、藍色細線、注號＊ |
| | `psg-kr-essay` | 韓式留白 | 152×225 | 章首上方留白可放圖、標題沉底、冷灰圓角色塊 |
| | `psg-cn-songya` | 宋韻圖文 | 170×240 | 薄荷青扉頁、深玉綠直排書名、切口綠色色帶 |
| B 歐美人文 | `psg-uk-penguin` | 英倫古典 | 156×234 | 全書中軸、❧ 花飾、首字下沉、* † ‡ 頁下注 |
| | `psg-us-chicago` | 美式智庫 | 152×229 | 粗頂線、寬側注欄、深藍要點框 |
| | `psg-fr-gallimard` | 法式純排 | 140×205 | 不用框與底色、斜體書眉、« » 強調句 |
| C 現代網格 | `psg-de-bauhaus` | 德式比例 | 148×210 | 2:3:4:6 版心、黑體左齊、紅色豎條 |
| | `psg-ch-swiss` | 瑞士網格 | 170×240 | 八欄網格、切口旁註 [01]、大號紅色編號 |
| | `psg-se-nordic` | 北歐留白 | 165×220 | 鼠尾草綠圓角色塊、膠囊編號 |

參考板 A–E 六款（`psg-sujian` 等）已刪除，舊書稿開啟時由 `RETIRED_MASTERS` 換成上表最接近的一款。

## 樣式層

11 款都是 `status: "v3"`。`bookClass()` 只輸出排印機制 class（`psg-v3 tpl-<id> cols-* folio-* rh-* is-*`…），`bookVars()` 只帶版心、字體與母版色，外觀完全由各款 `template.css` 決定。底層只剩：

- `interior.css`：不帶 `.tpl-` 的共用排印規則（版心、注釋、表格、方框、直排機制）。
- `masters.css`、`universalR2.css`：章首裝飾層與 A0x 插畫的形狀。
- `_shared/v3-base.css`：3.0 共用規則，含直排的基本修正。

舊的六層（舊模板底層 `.tpl-classic` 等、`bodyProfiles.ts`、`editorialDesigns.ts`、`wenheng42.css`，以及只掛在舊書上的 class）已在 D7 刪除。刪除前先量過：48 款 × 橫單／橫雙／直單／直雙＋實際書稿，每條規則是否命中任何元素，只刪「沒命中、且需要舊 class 才會生效」的規則。舊模板 ID 在讀檔時換成新母版（`resolveTemplateId`），所以不會再出現舊 class。

### 扉頁級聯契約

共用橫排扉頁的字級、字距、起排留白與最大行框是 fallback；用 `:where()` 降低共用規則的權重，讓各款母版的正式扉頁構圖生效。半扉頁、叢書頁、分冊頁仍用各自的語義 class 與明確的排印規則。不得將完整扉頁的專屬網格與裝飾套到全部 `kind-title` 頁面。

## 三種排法

每款都要能排橫排單欄、橫排雙欄、直排（單／雙欄）。樣張工具列的「排法」「欄數」可切換，網址也可帶 `?dir=v&cols=2`。CSS 一律用邏輯屬性，直排的寫法見 [DOM 契約](dom-contract.md)「三種排法」。

## EPUB

`meta.json` 的 `epub` 記錄這款在 EPUB 的主色、標題與內文字體、章名與節標題對齊、論點句底色與邊線、規劃原文左線。`src/interior/epub.ts` 把它轉成 CSS 接在通用 EPUB 樣式後面（`epubThemeCss`），一樣只用邏輯屬性，直排 EPUB 也通用。主色必須在白底上看得見（`tests/epub-theme.test.ts`）。

## 品質檢查

```bash
npx vite --port 5180 &
npm run qc:interior            # 自動發現現行母版：11 款 × 4 種排法
node scripts/interior-qc.mjs psg-cn-gb psg-cn-songya   # 只查幾款
```

每款每種排法查：溢出、文字跑出頁面、空白正文頁、扉頁文字碰撞與頁面錯誤。結果寫到 `interior-qc.json`，有問題時以非零碼結束。改任何 `template.css` 或共用 CSS 後都要跑一次。

## 分批

| 批次 | 內容 | 狀態 |
|---|---|---|
| D0 | 本流程、DOM 契約、設計樣張、切換機制；外觀不變。改前樣張存於專案檔案 `interior-redesign/baseline/` | 完成 `70a356e` |
| D1 | 經典學術 8 款 | 完成 `b7ff707` |
| D2 | 現代理性 8 款 | 完成 `53dbeb4` |
| D3 | 人文典藏 8 款 | 完成 `97f2225` |
| D4 | 國際學術 8 款 | 完成 `88a45ab` |
| D5 | 東亞精排＋專業應用 8 款 | 完成 `251ad28` |
| D6 | 特色出版 8 款 | 完成 `82a7329` |
| D6.5 | 48 款都支援橫排單欄、雙欄與直排；CSS 改成邏輯屬性 | 完成 `31e591c` |
| D7 | EPUB 帶各款特色、四種排法品質檢查、刪除舊樣式層 | 完成 |


### 正文精修驗收

精修分支的 `interior-qc` 工作先檢查現行全部 11 款母版的橫單、橫雙、直單、直雙共 44 組正式引擎樣張，再以實際工作臺「輸出正文 → 列印為 PDF」流程生成各款原生 PDF。PDF 檢查比較已掛載的預覽頁與輸出頁文字、實際頁數、成品物理尺寸與引擎溢出標記；保存每款 PDF、JSON 報告及代表頁截圖供人工視覺核對。這不是印廠預檢或灰階印刷合格證明。

本機可單獨執行：

```sh
PSG_INTERIOR_MASTER_PDF=1 npx playwright test e2e/interior-master-pdf.spec.ts --project=desktop --workers=2
```

請保留每款原有配色及排印語言。正式發布前須另行檢視 PDF 的圖文比例、文字清晰度、頁面裁切與真實長篇書稿的分頁。
