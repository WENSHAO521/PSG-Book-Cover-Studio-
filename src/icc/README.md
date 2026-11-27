# 內建 ICC 設定檔（僅限內部使用）

這些是 ECI（European Color Initiative）的 CMYK 設定檔，來源 eci.org。設定檔本身的授權寫著：
可以使用、嵌入（PDF）與交換，但未經 ECI 書面同意不得散布、販售或修改。

所以只能放在**私有**儲存庫，部署在 Cloudflare Access 保護、只有自己人能開的網站。
儲存庫或網站要公開、或給外部的人使用之前，必須先刪除這個資料夾的 .icc（程式會自動改回只能自行匯入）。

| 檔案 | 印刷條件 |
| --- | --- |
| PSOcoated_v3.icc | FOGRA51，銅版紙 |
| PSOuncoated_v3_FOGRA52.icc | FOGRA52，非塗佈紙 |
| PSO_Coated_v3_Matte_laminate.icc／Glossy_laminate.icc | 銅版紙上霧膜／亮膜（2020 補充） |
| eciCMYK_v2.icc | FOGRA53，交換用色域 |
| ISOcoated_v2_eci.icc／ISOcoated_v2_300_eci.icc | FOGRA39（舊標準） |
| PSO_Uncoated_ISO12647_eci.icc | FOGRA47（舊標準） |
