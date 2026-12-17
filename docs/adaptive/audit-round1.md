# 第一輪：全局審計與整改清單（2026-12-17，基準 main f686c87）

本文件是全景自適應排版引擎第一輪的審計結果、本輪已完成的修改，以及第二至第六輪依實際程式碼排定的整改清單。
PR #215（直排贈書頁構圖精修，`fix/presentation-signature-refinement`）在審計時仍開啟、只改 `interior.css` 與 `e2e/presentation-page.spec.ts`；本輪不動這兩個檔案，贈書頁整改在第三輪接續 #215。

## 一、審計發現

### A. 重複實作（本輪已處理的打 ✓）

| # | 位置 | 問題 | 處理 |
|---|---|---|---|
| A1 | `src/cover/masters/kit.tsx` `Fit` | 自寫二分縮字（含單行優先的第二份迴圈） | ✓ 改用 `largestFitting` |
| A2 | `src/cover/masters/kit.tsx` `Flow` | 第三份二分縮字（精度 0.2） | ✓ 改用 `largestFitting` |
| A3 | `src/template/classicFit.ts` `fitBack` | 第四份二分（文衡封底縮放） | ✓ 改用 `largestFitting`、`overflows` |
| A4 | `src/core/colophonPage.ts` `fitDescending` | 版權頁逐步候選值 | ✓ 改為引擎 `descendingSteps`（原名保留相容） |
| A5 | `src/cover/engine/safety.ts` `extent` | 字形外框量測只有封面能用 | ✓ 移到引擎 `inkRect`，新增字身框 `emRect` |
| A6 | `safety.ts`、`preflight.ts` | 直排／橫排溢出判斷各寫一次 | ✓ 改用 `overflows(el, 'inline')` |
| A7 | `spineLayout.ts`、`render.tsx`、`kit.tsx` 等 8 處 | 各自定義 `25.4 / 72` | ✓ 封面三處改用 `src/adaptive/units.ts`；`finish/*`、`wenhengPanels.tsx` 第二輪 |
| A8 | `src/cover/engine/geometry.ts` `designScale` | 開本係數自寫 | ✓ 改為 `trimScale(開本, 170×240, 0.8, 1.2)` |
| A9 | `src/cover/layout/render.tsx` `TextStack` | 每次溢出乘 0.93 再重新渲染（最多約 9 輪）的線性縮放 | 第二輪：改成一次量測的 `largestFitting` |
| A10 | `src/template/classicFit.ts` `fitLines`、`wrapLine` | 文衡單行縮字用比例估算＋0.97 迴圈、折行用 0.025 步進 | 第二輪 |
| A11 | `kit.tsx`、`classicFit.ts`、`colophonPage.ts`、`usePreflight.ts`、`fontLoader.ts` | 5 處各自監聽 `document.fonts` `loadingdone` | 第二輪：統一成一個字型版本號 |
| A12 | `src/interior/engine.ts` | 正文另有 `.ip-measure` 量測與短行修正（`ip-fit-t/l`） | 第四輪接入 `collision`、`quality` |

### B. 品質驗收過去只看「有沒有溢出」

既有 `checkSafety` 只檢查超出安全區與縮到最小仍放不下；`checkOverlap` 只檢查專業編輯移動過的元素。
本輪新增 `checkComposition`：每一面量全部文字群組的成品毫米座標，檢查碰撞、字級下限、縮字比例，並記錄跨度、重心、留白、群組間距。

### C. 封面母版驗收矩陣基準（58 款 × 14 組，共 595 項）

在 `e2e/fixtures/adaptive-baseline.json`，依規則：

| 規則 | 數量 | 主要內容 |
|---|---|---|
| `min-pt` | 250 | 封面社名在窄開本（130×190、128×182、105×148、100×210）被出版社組合整組等比縮到 4.5 pt 以下（233 項）；拼音、副書名在極窄或袖珍開本 |
| `safety-overflow` | 63 | 袖珍 105×148：56 款封底內容提要縮到最小仍放不下；完整壓力或長書名時 pcm-h-bishan、pcm-j-shike、tazi、zhuanyin 封面副書名放不下 |
| `scale-floor` | 263 | 長書名時書名縮到設計字級 38%–57%（a-yedu、b-wenku、e-xiaojing、g-tuanshan、g-xuege）；拼音（i-chicheng、i-mingwen、i-shuangbi）、副書名（j-liebo）；小開本封底內容提要與關鍵詞縮到 60% 以下（201 項，審查後補量段落流） |
| `collision` | 17 | 文衡、i-mingwen 封面作者壓到社名；j-shike 副書名壓到書名；j-liebo 書名第二行壓到冊次；袖珍開本 a-zhukuang、文衡封底關鍵詞與書系標誌、條碼相碰 |
| `outside` | 2 | 袖珍開本文衡封面署名超出安全區 |

已用樣張核對：文衡 32 開完整壓力（作者與社名重疊）、j-shike 32 開（副書名壓在書名上）確實是排版缺陷，不是量測誤報。

## 二、本輪新增

- `src/adaptive/`：units、geometry、typography、search、collision、quality、measure（見 [README](./README.md)）。
- `checkComposition`（`src/cover/engine/safety.ts`）與樣張庫 `data-quality`、任意開本 `t=寬x高`。
- `Fit`、`Flow` 輸出 `data-fit-max`（設計字級），品質驗收算縮字比例。
- `e2e/adaptive-matrix.spec.ts` 驗收矩陣與基準清單；`tests/adaptive-engine.test.ts` 14 項單元測試。
- Codex 審查後修正：碰撞不再以幾何包含當成巢狀（巢狀改由 group 表示）；段落流的段落讀外層設計字級；字級計入出版物內的 transform（文衡列印倍率、書脊署名縮放），扣掉預覽縮放；群組間距先合併同組範圍再量。基準因此由 391 增為 595 項（新增的都是原本漏量的真實問題）。
- 行為不變：縮字搜尋結果與原實作相同（同上下限、同精度、同樣停在採用值），既有封面、書脊、列印一致性 e2e 全數通過。

## 三、後續各輪整改清單

### 第二輪：封面母版與書脊（目標：基準清單的封面項目清零）

1. 出版社組合（`Press`）：社名設最小字級（建議中文 ≥ 5 pt），放不下時先改排列（標誌在上、社名兩行）再縮，不再整組等比縮到 4 pt；一處修改套用全部母版。
2. 封面文字區（`TextStack`）：改為 `largestFitting` 一次求出 k，並先壓縮塊間距（`squeezeGap`）再縮書名；書名縮字下限 60%，到下限改用多行或換版式變體，不再縮到 38%。
3. 碰撞：文字區與社名區互相讓位（以量測到的實際範圍取代固定 y），j-shike、j-liebo、i-mingwen、文衡逐一驗證。
4. 袖珍、極窄開本的封底：內容提要依版心高度選擇字級與行數，放不下時分欄或提示精簡，不裁切。
5. 書脊：既有書脊實驗室（`/cover-masters/#/spines`）併入矩陣報告；多作者、署名方式、極窄書脊沿用 `spineLayout.ts`。
6. A9–A11 重複實作清理。

### 第三輪：書前頁與版權頁

- 贈書頁：接續 #215，把 CSS 裡固定的間距上限改成依版心計算；長贈言分欄用 `balanceRuns`，敬語、落款、日期不成短殘欄；手寫區宣告為 `reserved`，品質驗收檢查不被侵入；完全留白頁回報 `empty`（合法）。
- 半扉、正扉、叢書扉、分冊扉、獻詞、出版說明、序與導讀：建立頁型矩陣（開本 × 直橫排 × 長書名、多作者），接入 `auditComposition`。
- 版權頁：`fitColophon` 的量測改用引擎 `overflows`／`collectItems`，矩陣加入多語、長網址、CIP、多價格、多識別碼。

### 第四輪：正文母版與書後頁

- 以 `scripts/interior-audit.mjs` 既有的孤行、寡行、禁則、短行檢查為基礎，結果改用引擎 `Finding` 格式，納入同一份矩陣報告。
- 全部正文母版（以 main 實際登記為準）× 開本 × 直橫排 × 多欄；腳註、表格跨頁、圖說、古籍版框專項。

### 第五輪：全局 UI 響應式

- 以既有 `ui-text-overflow`、`select-overflow`、`responsive`、`ui-global-sweep` e2e 為基礎，修到 `src/styles/components.css` 等共用層；選擇器欄數依選項數、雙選項不佔三欄、下拉箭頭、按鈕尺寸、焦點與捲動位置。

### 第六輪：出版輸出一致性

- 同一份矩陣在預覽、原生列印、CMYK、PDF/X-1a、固定版式 EPUB 量測，比較各面 `metrics` 與文字位置差（`styleDrift` 與座標差），字型缺失明確警告。
