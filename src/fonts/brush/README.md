# 封面書法字體（SIL Open Font License 1.1）

繁體中文毛筆字體，供封面書名使用。

原檔放在 `source/`（未修改，不會打包上站）。上站的是 `scripts/split-brush-fonts.py` 切出來的小檔：
依 unicode-range 分片（ASCII 與標點、Big5 常用字每 400 字一片、其餘每 1,500 字一片），瀏覽器只下載書名用到的那幾片；
每片都小於 1 MB，避免部署時上傳大檔失敗。

兩款原字型都有保留字型名稱（Reserved Font Name），依 OFL 第 3 條，切片屬於改作版、不得沿用原名，
所以改名為 **QJ Xingshu**（正風毛筆改作）與 **QJ Maobi**（莫大毛筆改作），name 表保留原著作權與授權聲明並註明為改作版。
改作版同樣以 SIL OFL 1.1 授權。重新產生：`python3 scripts/split-brush-fonts.py`（需要 fonttools 與 brotli）。

| 原檔 | 字體 | 上站名稱 | 來源 | 授權 |
| --- | --- | --- | --- | --- |
| `source/MasaFont-Regular.woff2` | 正風毛筆（行書） | QJ Xingshu（`qj-xingshu/`） | https://github.com/max32002/masafont v2.1（cdn.jsdelivr.net/gh/max32002/masafont@2.1/webfont/） | SIL OFL 1.1，Copyright (c) 2020 Chun yu Yao，Reserved Font Name KouzanBrushFontGyousyo；基於青柳衡山「衡山毛筆フォント行書」 |
| `source/Bakudai-Regular.woff2` | 莫大毛筆 | QJ Maobi（`qj-maobi/`） | https://github.com/max32002/bakudaifont v1.49（cdn.jsdelivr.net/gh/max32002/bakudaifont@1.49/webfont/） | SIL OFL 1.1，Copyright (c) 2020 Chun yu Yao，Reserved Font Name Bakudai；基於青柳衡山「衡山毛筆フォント」 |

授權全文見 `OFL.txt`。
台灣教育部 4,808 常用字兩款皆已補齊；Big5 常用字 5,401 字覆蓋 5,380（正風）與 5,398（莫大）。
