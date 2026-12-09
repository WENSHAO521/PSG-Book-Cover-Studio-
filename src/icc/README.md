# PSG Open Color Profiles 1.0 — 候選資源

以固定上游提交的 Amethyst CMYK ICC Profiles 取代受限 ECI 內建資源。四個 ICC 二進制檔原樣保留，授權 CC0-1.0（見 LICENSE-CC0-1.0.txt）；各檔內嵌 cprt 亦標示 CC0。不可把候選稱為 ECI 的相同分色結果。上游明示尚未經實際印刷驗證，正式量產前須完成獨立色彩驗證及印廠打樣。

- 上游：https://github.com/pmjdebruijn/amethyst-cmyk-icc-profiles/tree/5a36861414d0b634d6f7a1d34ffa4dd2a895a92e
- 特性數據來源：Fogra，https://fogra.org/en/downloads/work-tools/characterisation-data ，原始資料未隨本倉庫重新分發。
- 生成流程：上游原樣保存的 upstream-generation.sh（ArgyllCMS >= 3.1.0；腳本記錄數據來源、GCR 及 TAC 參數）。不在使用者瀏覽器執行。精確工具版本與獨立重建仍待驗證。
- 固定檔案大小、SHA-256、Git blob、來源及授權見 registry.ts。

| 印刷條件 | TAC | Max K | 候選資源 |
| --- | --- | --- | --- |
| FOGRA51 | 300% | 96% | PSOcoated_v3_300_mth.icc |
| FOGRA52 | 300% | 96% | PSOuncoated_v3_300_mth.icc |
| FOGRA39 | 300% | 98% | ISOcoated_v2_300_mth.icc |
| FOGRA47 | 300% | 98% | PSOuncoated_ISO12647_300_mth.icc |

舊版 ECI 內建 ID 不自動映射到新 ICC。若印廠指定 ECI、FOGRA53 或覆膜專用設定檔，使用者仍可自行合法取得並匯入原檔；自訂 ICC 及其備份授權流程保留。

刪除當前樹不等於刪除 Git 歷史、既有部署、快取或已發行產物。公開發布前應另行審查並處理這些位置的 ECI 舊檔；不要未經授權重寫 Git 歷史。
