# 正文模板 3.0 · HTML 設計流程

目標：48 款正文母版**整本**各有特色（書名頁、目錄、序、編首、章首、正文、注釋、圖表、參考文獻、後記），每款只由一個資料夾決定外觀，設計樣張就是實際輸出。

## 資料夾

```
design/interior/
  index.html              總覽：48 款、按系列、標示已重做的款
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
# 單款：http://localhost:5173/design/interior/psg-wenheng/
```

改 `template.css` 存檔後，樣張自動用新樣式重新分頁。工具列可切灰階、關插畫、直排、單頁、縮放。`npm run build` 也會把設計樣張打包到 `dist/design/interior/`。

## 新舊切換

`status: "legacy"` 的款仍走舊的六層樣式（`interior.css` 的舊模板底層、`masters.css`、`bodyProfiles.ts`、`editorialDesigns.ts`、`universalR2.css`、`wenheng42.css`）。改成 `"v3"` 後，`bookClass()` 只輸出排印機制 class（`psg-v3 tpl-<id> cols-* folio-* rh-* is-*`…），`bookVars()` 不再帶舊的正文節奏與目錄變數，外觀完全由 `template.css` 決定。`interior.css` 不帶 `.tpl-` 的共用規則仍是底層，`template.css` 以更高的特異度覆寫。

48 款全部改成 v3 之後（D7），刪除舊的六層。

## 分批

| 批次 | 內容 |
|---|---|
| D0 | 本流程、DOM 契約、設計樣張、切換機制；外觀不變。改前樣張存於專案檔案 `interior-redesign/baseline/` |
| D1 | 經典學術 8 款 |
| D2 | 現代理性 8 款 |
| D3 | 人文典藏 8 款 |
| D4 | 國際學術 8 款 |
| D5 | 東亞精排＋專業應用 8 款 |
| D6 | 特色出版 8 款 |
| D7 | EPUB、品質檢查、刪除舊樣式層 |
