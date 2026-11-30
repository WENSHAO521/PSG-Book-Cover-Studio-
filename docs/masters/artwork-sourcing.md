# R2 美術素材審查與交付流程

## 真實美術素材候選

本表是已核對博物館館藏頁標示為 Public Domain 的候選，不是已下載、已驗收、已打包或已啟用的圖像。The Met 將符合 Open Access 的作品圖像按 CC0 提供，仍須在取得原檔時檢查 API 的 isPublicDomain 與 primaryImage。

| 母版 | 館藏原作 | 館藏頁 |
|---|---|---|
| 水墨 | Zhang Xiong, Landscape | https://www.metmuseum.org/art/collection/search/49458 |
| 文衡 | Cheng Tinglu, Landscape | https://www.metmuseum.org/art/collection/search/36155 |
| 清序 | Zhang Xiong, Plum blossoms | https://www.metmuseum.org/art/collection/search/737796 |
| 雅集 | Chen Ran, Bamboo | https://www.metmuseum.org/art/collection/search/36164 |
| 東亞 | Wen Zhi, Plum Blossoms | https://www.metmuseum.org/art/collection/search/36001 |
| 自然科學 | Pierre Joseph Redouté, Erica Fulgida | https://www.metmuseum.org/art/collection/search/697702 |
| 墨典 | Wu Dacheng, Fragrant Mountains | https://www.metmuseum.org/art/collection/search/49472 |

授權依據：https://www.metmuseum.org/policies/terms-and-conditions

## 原檔取得與檢核

由維護者明確執行（Node 20+），不是應用程式啟動、建置或列印的網路依賴：

```sh
node scripts/prepare-editorial-artwork.mjs 49458 ./artwork-review
```

工具查詢官方 API、限制 HTTPS 來源、拒絕重新導向與過大原檔、檢查 JPEG 尺寸、產生 SHA-256 及來源／授權／館藏資料紀錄。不擅自覆蓋先前校樣。僅供審查，沒有自動將候選升格為正式素材。

1. 核對圖片實際內容與作者、館藏編號，檢查方向、印章、題跋是否會被不當裁切。
2. 以母版實際開本、實際圖框與裁切模式計算有效 PPI，藝術點陣圖最低 300 PPI，不以插值湊足。
3. 實際生成章首頁，比較多開本、長章名、灰階及彩色印刷校樣；由編輯確認，始可標記 visuallyReviewed。
4. 最終由發行分支打包已核准原檔或合格衍生檔及完整來源紀錄；不得熱連結外部圖片。
5. 候選未自動升格為正式圖案。核准流程須實際取得原檔及校樣確認，才可將相符的 met-ID.jpg 和 met-ID.json 加入 src/interior/masters/approved-artwork/。Vite 在生產建置時檢查原檔 SHA-256、實際 JPEG 尺寸及來源紀錄；正式章首載入本地打包檔，印前按實際開本、裁切模式及縮放檢查有效 PPI。

## 原創幾何及紋樣試作

共九款已接入 openingDecoHTML 的預設插畫路徑，保留自訂圖像、關閉圖案、原本的尺寸與位置控制。新增四款雲章、觀察、評估、藏書。這些圖案屬於裝飾構成，不宣稱是歷史原件或真實數據圖。正式採用前均須視覺審查；未確認 PDF 中矢量保留。

## 審查工作流程

維護者可對同倉庫 editorial 開發 PR 新增 `editorial-artwork-review` 標籤，觸發只讀工作流程取得七件官方原圖與待審查 JSON，保存短期 GitHub Actions artifacts。下載失敗會標示，部分成功檔仍留供審查。流程絕不自動核准、提交、部署或替換圖案。

新版 `/masters/` 入口直接使用正式組版引擎生成測試稿頁面，提供 48 款切換、推薦／統一開本、灰階、關閉插畫及原尺寸。現有手工樣張原始碼暫保留但不再作為官網入口。工作區及樣張皆載入相同正式章首資源；館藏原圖尚無已核准並打包的檔案。
