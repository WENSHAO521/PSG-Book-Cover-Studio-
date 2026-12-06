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
   以 `python3 scripts/split-chuanming.py` 可從原檔重新產生同樣的切片（只做子集化與改名，沒有修改字形）。

原檔（25 MB）不放進版本庫；腳本執行時下載到 `source/`（已列入 .gitignore）。
收字 60,017 個碼位，切成 76 片：ASCII 與標點、Big5 常用字每 350 字一片、其餘每 900 字一片。
