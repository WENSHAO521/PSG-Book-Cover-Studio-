# PSG Open Color Profiles

## 2.0（現行）：PSG 自建描述檔

`open-v2/` 內 9 份 CMYK 描述檔由本專案以 ArgyllCMS 自建，CC0 1.0 釋出（見 `open-v2/LICENSE-CC0-1.0.txt`），
新書預設使用。構建配方、來源、驗證流程見 [scripts/icc-build/README.md](../../scripts/icc-build/README.md)；
逐檔 SHA-256 與輸入指紋在 `open-v2/manifest.json`，色差與墨量結果在 `open-v2/verification-report.json`。
量測輸入只用 Fogra 公開數據（`color-data/fogra/`，原樣、署名）；北美、日本為 PSG 自有條件，對齊公開目標值。
不使用 ISO 15339-2 數據檔、Japan Color 套件或 JCS2011 數據，也不使用任何協會的名稱作產品名。

| 描述檔 | 介面名稱 | 地區 | 紙種 | TAC 上限 | 依據 |
| --- | --- | --- | --- | ---: | --- |
| psg-eu-coated-2026 | PSG 歐洲銅版紙 2026 | 歐洲、中國、國際 | 銅版（含 OBA） | 300% | FOGRA51 直建 |
| psg-eu-coated-classic-2026 | PSG 歐洲銅版紙（經典）2026 | 歐洲、中國、國際 | 銅版 | 300% | FOGRA39 直建 |
| psg-eu-uncoated-2026 | PSG 歐洲膠版紙 2026 | 歐洲、中國、國際 | 膠版（非塗布） | 270% | FOGRA52 直建 |
| psg-na-coated-2026 | PSG 北美銅版紙 2026 | 北美 | 高級銅版 | 300% | FOGRA51 為底，ISO/PAS 15339-2 表 1–3 目標值 |
| psg-na-publication-2026 | PSG 北美輕塗紙 2026 | 北美 | 輕塗／雜誌 | 280% | FOGRA39 為底，同上 |
| psg-na-uncoated-2026 | PSG 北美膠版紙 2026 | 北美 | 書刊膠版 | 260% | FOGRA52 為底，同上 |
| psg-jp-coated-2026 | PSG 日本銅版紙 2026 | 日本 | 銅版 | 300% | FOGRA39 為底，Japan Color 2005 公開說明表 3.3.3 紙種 1 |
| psg-jp-uncoated-2026 | PSG 日本膠版紙 2026 | 日本 | 非塗布書刊紙 | 260% | FOGRA52 為底，同表紙種 4 |
| psg-micro-cmyk-2026 | PSG 輕量 CMYK 2026 | 國際 | 電子書／螢幕 | 300% | FOGRA39，< 20 KB |

中國：GB/T 17934.2-2021 等同採用 ISO 12647-2:2013，推薦表直接對應歐洲三份。按地區與紙種推薦的邏輯在 `recommend.ts`，
介面在封面 CMYK 輸出與交付頁。1.x Amethyst 候選檔與其證據已移除；先前選過舊檔的瀏覽器會提示重新選擇，不靜默改變分色條件。
PDF OutputIntent：直接以 Fogra 數據構建者寫入 FOGRA39／51／52（Fogra 允許以此代碼標示參考數據）；PSG 自有條件以描述檔名稱作 Custom 條件。

全部只經數位驗證（擬合平均 ΔE00 < 1.0、三種意圖總墨量不超限），並已經印廠實物打樣驗證（2026-12），可用於正式 CMYK 輸出。PDF/X 合規仍未經獨立預檢；印廠另有指定 ICC 時以印廠為準。

## 其他記錄

- `evidence/retired-eci-*.json`：ECI 舊檔移除與 Git 歷史稽核記錄（`scripts/audit-legacy-icc-history.py`）。
- `evidence/print-parity-*.json`：印刷版面一致性診斷（見 `docs/print-engine-layout-parity.md`）。
- `evidence/open-v2-lcms-wasm-2026-12-10.json`：2.0 描述檔在瀏覽器 Little CMS 的分色與墨量檢查摘要。
- `resource-manifest.json`：打包 ICC 的指紋清單；已移除的 ECI 與 Amethyst 檔列在 `retired`，若再出現會被資源稽核擋下。
