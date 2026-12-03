# PSG Editorial Masters：48 款母版清單與相容映射

> **2026-12-02 已退役。** 這 48 款（含文衡）已刪除，正文模板改為學術書參考板 A–E 六款：素簡 `psg-sujian`（預設）、Plain `psg-plain`、叢書 `psg-congshu`、古雅 `psg-guya`、圖版 `psg-tuban`、旁注 `psg-pangzhu`。2026-12-03 起再換成十國版式（國標政經 `psg-cn-gb` 為預設，見 `docs/interior-design/README.md`）。舊書稿開啟時依 `src/interior/masters/catalog.ts` 的 `RETIRED_MASTERS` 自動換成新模板。本頁只留作歷史紀錄。


由 `masters/catalog.ts` 整理。新 ID 一律加 `psg-` 前綴，與現有 40 款正文模板 ID 不衝突；舊 ID 全部保留、既有書稿不自動升級。「相容入口」為最接近的舊模板，只作遷移建議。

國際系列 26、27 原名含 Oxford／Cambridge-inspired；為避免暗示與出版社有關，英文名改為 English Humanities／English Theory，中文名不變。

| # | 新 ID | 名稱 | 系列 | 概念圖要點（逐款讀圖） | 相容入口（舊 ID，保留） | 第一階段 |
|---|---|---|---|---|---|---|
| 1 | `psg-wenheng` | 文衡 4.2 · 朱墨文衡 | 經典學術 | 純文字編章扉頁、自訂插畫、完整編章號、宋體正文、朱線鏡像頁碼；唯一現行版本 | `classic` | ✅ 第一批樣張 |
| 2 | `psg-yunzhang` | 雲章 · 中式典範 | 經典學術 | 訂口一側深青直條，條內反白直書；下方淺色圓形紋樣；章名宋體 | `guji`、`v-classic`、`v-guji`、`v-commentary` | ✅ 第二批樣張 |
| 3 | `psg-shuyuan` | 書院 · 傳統文獻 | 經典學術 | 米白底、章名下圓形框內文人庭院小景；考據式密排 | `annotated`、`critical` | ✅ 第二批樣張 |
| 4 | `psg-jinshi` | 金石 · 簡潔篆意 | 經典學術 | 訂口側灰黑拓片紋理細條，其餘克制；文字網格嚴謹 | `compact` | ✅ 第二批樣張 |
| 5 | `psg-jingshi` | 經世 · 政策研究 | 經典學術 | 朱紅特大「01」章號，訂口朱紅細條；理性構圖 | `report`、`legal` | ✅ 第二批樣張 |
| 6 | `psg-gezhi` | 格致 · 理論學術 | 經典學術 | 淡藍山水在左下，訂口淡藍細條，章名深藍 | `german` | ✅ 第二批樣張 |
| 7 | `psg-boya-research` | 博雅 · 綜合研究 | 經典學術 | 素雅淡墨山與傳統紋樣在下緣，均衡版心 | `classic` | ✅ 第二批樣張 |
| 8 | `psg-xueyuan` | 學苑 · 大學出版社 | 經典學術 | 訂口深藍寬條、下方古典學術建築深藍線描 | `thesis` | ✅ 第二批樣張 |
| 9 | `psg-jingwei` | 經緯 · 現代網格 | 現代理性 | 左上特大「01」、粗黑章名靠左、下緣深灰色帶承載小字資訊；不對稱 | `modern`、`swiss` | ✅ 第一批樣張 |
| 10 | `psg-lixing` | 理性 · 極簡學術 | 現代理性 | 純文字，單一大「1」，訂口極細深色線，大留白 | `mono`、`german` | ✅ 第二批樣張 |
| 11 | `psg-shuju` | 數據 · 研究報告 | 現代理性 | 訂口深藍直向色帶、章名深藍、資料密集 | `journal`、`swiss` | ✅ 第二批樣張 |
| 12 | `psg-guancha` | 觀察 · 智庫研究 | 現代理性 | 暖灰與金棕，訂口金棕條，下方淡圓弧 | `thinktank` | ✅ 第二批樣張 |
| 13 | `psg-lunzheng` | 論證 · 分析型 | 現代理性 | 左半頁深藍滿版分隔塊，章號反白；分析型 | `governance` | ✅ 第二批樣張 |
| 14 | `psg-celue` | 策略 · 政策設計 | 現代理性 | 幾何網格與藍色斜向塊在下緣，制度框架 | `governance`、`report` | ✅ 第二批樣張 |
| 15 | `psg-pinggu` | 評估 · 指標體系 | 現代理性 | 左側朱紅細點陣漸散，章號朱紅 | `economics` | ✅ 第二批樣張 |
| 16 | `psg-moxing` | 模型 · 實證研究 | 現代理性 | 線框立方體（幾何模型）置於章名上方，章名細黑 | `economics`、`science` | ✅ 第二批樣張 |
| 17 | `psg-qingxu` | 清序 · 東方人文 | 人文典藏 | 左上朱色梅枝斜出，章名沉到版心中部，大量留白 | `literary`、`airy` | ✅ 第一批樣張 |
| 18 | `psg-modian` | 墨典 · 書香風雅 | 人文典藏 | 下緣淡墨遠山，章名居中偏上 | `ink` | ✅ 第二批樣張 |
| 19 | `psg-yaji` | 雅集 · 文人書風 | 人文典藏 | 左側墨竹兩三枝，章名在竹旁 | `literary`、`poetry` | ✅ 第二批樣張 |
| 20 | `psg-cangshu` | 藏書 · 典籍新編 | 人文典藏 | 訂口深朱紅寬條帶傳統紋樣，典藏感 | `scroll`、`annals` | ✅ 第二批樣張 |
| 21 | `psg-fengwu` | 風物 · 文化地理 | 人文典藏 | 下半頁山川圖版（水墨寫實），章名在上 | `annals` | ✅ 第二批樣張 |
| 22 | `psg-boya-humanities` | 博雅 · 通識人文 | 人文典藏 | 左上淡紫花枝，章名下移 | `nordic` | ✅ 第二批樣張 |
| 23 | `psg-shiyi` | 詩意 · 文學研究 | 人文典藏 | 訂口古典植物紋樣條（米色），章名居中 | `poetry`、`v-poetry` | ✅ 第二批樣張 |
| 24 | `psg-shilun` | 史論 · 歷史敘事 | 人文典藏 | 下緣古建築（屋頂）水墨插畫，章號朱色 | `annals` | ✅ 第二批樣張 |
| 25 | `psg-collegiate` | Collegiate · 經典英式 | 國際學術 | 「Chapter 1」紅色斜體、黑色小章名；純文字 | `western`、`british` | ✅ 第二批樣張 |
| 26 | `psg-english-humanities` | 英式人文 · English Humanities | 國際學術 | 深藍「Chapter 1」，章名兩行，下緣藍色淡山 | `british` | ✅ 第二批樣張 |
| 27 | `psg-english-theory` | 英式理論 · English Theory | 國際學術 | 大號紅色數字「1」，克制文字構圖 | `german`、`british` | ✅ 第二批樣張 |
| 28 | `psg-modern-academic` | Modern Academic · 現代國際風 | 國際學術 | 藍色幾何弧帶與直向細條，不對稱 | `american`、`interdisciplinary` | ✅ 第二批樣張 |
| 29 | `psg-comparative` | Comparative · 比較研究 | 國際學術 | 藍色「Chapter 1」、副題斜體；比較矩陣 | `american` | ✅ 第二批樣張 |
| 30 | `psg-global-studies` | Global Studies · 全球研究 | 國際學術 | 點陣世界地圖佔上半頁 | `interdisciplinary` | ✅ 第二批樣張 |
| 31 | `psg-interdisciplinary` | Interdisciplinary · 跨學科融合 | 國際學術 | 流線（等高線式）網格佔下半頁 | `interdisciplinary` | ✅ 第二批樣張 |
| 32 | `psg-international` | International · 國際綜合 | 國際學術 | 線描地球儀與淡山，國際論文集 | `journal` | ✅ 第二批樣張 |
| 33 | `psg-hexu` | 和序 · 日式學術 | 東亞精排 | 朱色細直線＋下方朱色鳥居式建築小景；橫直兩用 | `japanese`、`v-academic`、`v-literary` | ✅ 第二批樣張 |
| 34 | `psg-dongya` | 東亞 · 漢和融合 | 東亞精排 | 左上梅枝（朱），漢和對讀 | `japanese` | ✅ 第二批樣張 |
| 35 | `psg-fengya` | 風雅 · 日式簡約 | 東亞精排 | 淡金色大圓（日輪）在章名上方，窄開本 | `nordic` | ✅ 第二批樣張 |
| 36 | `psg-chosonhak` | 朝鮮學 · 韓式學術 | 東亞精排 | 下緣韓式傳統建築屋頂 | `classic` | ✅ 第二批樣張 |
| 37 | `psg-yanxiu` | 研修 · 培訓教材 | 專業應用 | 訂口綠色色帶，章名下有括號副題；知識模組 | `textbook` | ✅ 第二批樣張 |
| 38 | `psg-keji` | 科技 · 科技人文 | 專業應用 | 左頁深藍滿版、下緣波狀流線光點 | `tech`、`science`、`medical` | ✅ 第二批樣張 |
| 39 | `psg-shengtai` | 生態 · 綠色發展 | 專業應用 | 左上綠葉水彩，綠色政策 | `kids` | ✅ 第二批樣張 |
| 40 | `psg-zonghe` | 綜合 · 應用創新 | 專業應用 | 下緣淡紫幾何山形 | `magazine` | ✅ 第二批樣張 |
| 41 | `psg-ink-landscape` | 水墨意境 · Ink Landscape | 特色出版 | 左頁上三分之二大幅水墨山水，章名「第一章 緒論」楷意居中偏下 | `ink` | ✅ 第一批樣張 |
| 42 | `psg-huizhou` | 徽派書韻 · Huizhou Heritage | 特色出版 | 四組階梯馬頭牆自左上斜向右下，白牆黛瓦 | `annals` | ✅ 第一批樣張 |
| 43 | `psg-dunhuang` | 敦煌典藏 · Dunhuang Collection | 特色出版 | 左頁滿版壁畫風格插畫（赭紅石青），無文字 | `annals` | ✅ 第一批樣張 |
| 44 | `psg-maritime` | 海洋文明 · Maritime Civilization | 特色出版 | 左頁大浪插畫（靛藍），浪花捲起 | `report` | ✅ 第一批樣張 |
| 45 | `psg-cosmic` | 星空科技 · Cosmic Science | 特色出版 | 左頁深藍滿版星空，星座連線，下緣紫色星雲山脊，章名反白 | `science` | ✅ 第一批樣張 |
| 46 | `psg-urban` | 城市與社會 · Urban Society | 特色出版 | 左頁下三分之二灰色城市天際線（高樓群） | `governance` | ✅ 第一批樣張 |
| 47 | `psg-creative-arts` | 藝術文創 · Creative Arts | 特色出版 | 左頁滿版抽象色塊：橙、紫、灰的大圓弧疊合 | `magazine`、`mono` | ✅ 第一批樣張 |
| 48 | `psg-natural-sciences` | 自然科學 · Natural Sciences | 特色出版 | 左頁滿版綠色葉片特寫，葉脈清晰 | `kids`、`science` | ✅ 第一批樣張 |

## 舊 40 款模板的去向

舊模板一款都不刪：它們仍是既有書稿的渲染版本，也是新母版的相容入口；新 48 款不重複計入它們。舊 40 款全部至少對應一款新母版。

現有六款直排模板（`v-classic`、`v-guji`、`v-literary`、`v-poetry`、`v-academic`、`v-commentary`）的直排、古籍版框、詩詞、雙行夾注能力在第二階段原樣保留，並作為雲章、和序、詩意等母版的直排頁型。

