# 傳承明體 QJ Chuanming（一點明體 I.Ming 8.10 派生程式）

正文與封面可選的繁體傳承字形明體。原字型為「一點明體」（I.Ming）8.10 版，2024-04-20 發佈，
Copyright © 2003-2024 I.Font Project; Information-technology Promotion Agency, Japan (IPA), 2011-2018，
以 **IPA Font License v1.0** 授權（全文：`IPA_Font_License_Agreement_v1.0.md`）。

## 授權核查（2026-12-06）

| 項目 | 結論 | 依據 |
| --- | --- | --- |
| 商用 | 可以 | 第 2 條第 2、3 項：印刷物與數位內容，不論商用與否 |
| 網頁部署 | 可以（以派生程式形式） | 第 2 條第 7 項、第 3 條第 1 項 |
| 再分發 | 可以 | 原檔原樣：第 2 條第 6 項；派生程式：第 3 條第 1 項的條件 |
| 子集化 | 可以，但屬派生程式，必須改名 | 第 1 條第 3 項、第 3 條第 1 項第 (4) 款 |
| PDF 內嵌 | 可以，不另負義務 | 第 1 條第 5 項、第 2 條第 5 項 |

本站把原檔切成依 unicode-range 載入的小檔（每片小於 1 MB），屬於派生程式，因此依第 3 條第 1 項：

1. **改名**：字族、檔名與 name 表都不使用原名，改為 **QJ Chuanming**（傳承明體）；name 表第 0 項保留原著作權並註明為派生程式。
2. **同一授權**：派生程式同樣以 IPA Font License v1.0 授權。
3. **提供派生程式與換回原版的方法**：派生程式即本資料夾的 `qj-chuanming/*.woff2`；原檔網址
   https://github.com/ichitenfont/I.Ming/blob/master/8.10/I.Ming-8.10.ttf ，
   原切片腳本可重新產生派生版本，但不等同於將派生版本替換為原版。以下另提供直接替換方法。

原檔（25 MB）不放進版本庫；腳本執行時下載到 `source/`（已列入 .gitignore）。
收字 60,017 個碼位，切成 76 片：ASCII 與標點、Big5 常用字每 350 字一片、其餘每 900 字一片。


## 原版替換方法（本機開發副本，審查候選）

固定 I.Ming 8.10 來源：[上游原始文件](https://github.com/ichitenfont/I.Ming/blob/55fcbf7ffeee83046a94a087bfa88841358e09de/8.10/I.Ming-8.10.ttf)；25,887,784 bytes，Git blob `8bd6ad7fe243a36e4c1a5be0b154ec9b5d849e40`。同提交的 [IPA 授權原文](https://github.com/ichitenfont/I.Ming/blob/55fcbf7ffeee83046a94a087bfa88841358e09de/8.10/IPA_Font_License_Agreement_v1.0.md) 與本目錄授權文件 Git blob 一致。

在獨立本機開發副本操作（保留未修改副本）：

1. 自上游取得原版，不修改文件名或內容，放在 `src/fonts/chuanming/source/I.Ming-8.10.ttf`。保留上游 IPA 授權。不要把原版或產生的替換樣式提交至正式倉庫。
2. 於專案根目錄執行（選擇尚不存在的外部輸出路徑）：

   ```sh
   python3 scripts/prepare-chuanming-original-replacement.py src/fonts/chuanming/source/I.Ming-8.10.ttf /tmp/chuanming-original.css
   ```

3. 備份 `src/fonts/chuanming/chuanming.css` 至專案以外，再以生成的 CSS 替換該文件。既有 `iming` ID 和應用內 CSS 字族別名保持不變，但實際載入的是未修改的完整 I.Ming 8.10 TTF，不再使用原有 WOFF2 切片。這不是修改原字體 name 表。
4. 本機啟動開發伺服器，開啟使用傳承明體的書稿，在瀏覽器 Network 確認原版 TTF 成功載入、確認無派生切片請求。勿部署此本機替換版本。原版字體較大，正式產品仍保留切片。
5. 恢復時，將備份 CSS 放回原路徑、重新啟動本機伺服器，必要時移除本機原版 TTF。書稿 ID 不必改寫。

目前僅提供本機替換途徑，不聲稱已完成正式瀏覽器、PDF/EPUB 匯出或公開交付驗收。I.Ming 本身亦是上游派生字體；IPA 第 3 條第 1 項所稱首次發布的 Original Program 的完整上游鏈與替換義務仍需確認。本文件及工具須在正式交付時可供接收者取得；源碼庫中的文件不等同於已公開交付。


## 上游歷史與 Original Program 待確認事項（2026-12-10）

依 I.Font Project [8.10 版原始說明](https://github.com/ichitenfont/I.Ming/blob/55fcbf7ffeee83046a94a087bfa88841358e09de/8.10/readme.md)（Git blob `58270804617131a0fb3c27e05a85544489e00cec`），目前可確認的公開沿革為：

IPA 明朝系列 → IPAmj 明朝 → Halasjack「IPA明體補字」（2013 年底）→ I.Ming（2014 年起）→ I.Ming 8.10 → QJ Chuanming。

[官方 IPAmj 明朝發布頁](https://moji.or.jp/mojikiban/font/) 的發布紀錄將 002.02 列為 2013 年 11 月版本、002.01 列為 2012 年 6 月版本；002.02 是可能的歷史來源，但未能由「IPA明體補字」原始發行包證實精確來源。該頁提供的 006.01（2019 年 5 月）是另一版本，不得冒稱 2013 年版本或 IPA 第 3 條所定義的最初原版。

[官方 IPA v1.0 原文](https://moji.or.jp/ipafont/license/) 第 3 條第 1 項第 (2) 款要求提供換回首次以該授權發布之 Original Program 的方法。上述歷史鏈並不能證明每一環節的原始二進制身份；在取得原發布證據或授權方澄清前，維持未解決狀態，不宣稱法律義務已滿足。

[隔離驗收 48460281993](https://github.com/WENSHAO521/PSG-Book-Cover-Studio-/actions/runs/48460281993) 已通過直接上游 I.Ming 8.10 下載、原文比對、CSS 生成及四項負面測試。實際取得字體 SHA-256 為 `cba13b75b050d671b611d0063147262e421e14359ad4530948b070f56111f0f3`。未發布字體。此證據僅覆蓋直接上游替換途徑。

如需使用官方現行 IPAmj 版本作本機排印，可由官方網站獨立取得及安裝；這是另一字體選擇而非已證明的原版恢復。不同版本的字形、覆蓋、行高與分頁均可能不同。正式交付前仍需驗證接收者可取得派生字體、適用修改文件與替換說明，以及原版鏈的完整義務。
