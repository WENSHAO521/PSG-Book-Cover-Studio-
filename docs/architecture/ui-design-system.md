# 介面設計系統（PSG Global UI Refinement 1.0）

本文件是全景印務編輯介面的樣式規範。出版物（封面、內文、版權頁、成品樣張）的排版樣式不在範圍內，見「與出版物隔離」。

## 品牌與調性

「莫奈睡蓮」三色：霧白亞麻 `--monet-linen` #F4F5F0 做底（約七成），睡蓮葉青 `--monet-leaf` #4A746E 做主按鈕、選取與焦點（約兩成），薰衣草 `--monet-lavender` #B898C8 只點在目前位置與少數重點（不到一成）。顏色留給書與紙，介面不加大塊色面。

專業出版軟體的感覺來自克制：

- 內容與畫布優先，面板與工具列讓位。
- 不疊卡片：一個區塊用一層分隔就夠，不用框中框。
- 選取狀態用淺底加細框或左側標記，不用大面積實心色塊。
- 陰影只給浮起的東西（對話框、彈出選單、拖曳中的項目），不給靜止的面板與卡片。
- 一個區塊只用一種分隔方式：間距、細線或底色擇一。

## 分層

| 層 | 檔案 | 放什麼 | 不放什麼 |
|---|---|---|---|
| 設計變數 | `src/styles/tokens.css` | 顏色、字級、間距、圓角、控制項尺寸、動效時間；亮色、深色兩組 | 選擇器規則 |
| 基礎 | `src/styles/base.css` | 元素預設（h1–h3、p、img）、`[hidden]`、減少動態 | 介面元件外觀 |
| 共用元件 | `src/styles/components.css`、`font-picker.css` | 按鈕、輸入框、下拉、勾選、分段鈕、膠囊、分頁籤、群組與摺疊、提示、對話框、色彩控制 | 只在某一頁成立的微調 |
| 外框版面 | `src/styles/shell.css`、`parts.css` | 頂列、側欄、面板、拖曳分隔、畫布區、響應式斷點 | 元件外觀 |
| 頁面版面 | `src/styles/pages/*.css`、`contributors.css` | 該頁的格線、欄寬、局部排列 | 改寫元件的顏色、字級、圓角、狀態 |

載入順序由 `src/main.tsx` 與 `src/styles/ui.css` 決定：設計變數 → 基礎 → 出版物樣式 → 共用元件 → 外框 → 各頁。後面的檔案只能在前面的基礎上做局部排列；需要不同外觀時，在共用元件加修飾類（例如 `.btn-primary`、`.select-sm`），不要在頁面檔改寫。

`components.css` 裡標著「情境調整（某頁）」的規則是歷史遺留的頁面微調，正逐步移回各頁檔（本輪已搬回 48 條，剩 53 條）。只有用實際畫面 DOM 驗證過「搬到頁面檔後沒有元素換了勝出的宣告」的規則才搬。守門測試限制數量只降不升。

## 設計變數

### 字級

| 變數 | 值 | 用途 |
|---|---|---|
| `--ui-text-3xs` | 10px | 只給等寬數字標記（步驟編號、分頁計數） |
| `--ui-text-2xs` | 11px | 計數、極短標註、縮圖說明 |
| `--ui-text-xs` | 12px | 說明文字、欄位提示、表格次要欄 |
| `--ui-text-sm` | 13px | 緊湊控制項、清單項目、欄位標籤 |
| `--ui-text-md` | 14px | 介面預設文字、按鈕、輸入框 |
| `--ui-text-lg` | 15px | 面板區段標題（`--ui-section-title`） |
| `--text-lg`、`--text-xl` | 1.2rem、1.44rem | 頁面標題（`--ui-page-title`） |

介面文字不寫 9–15px 的字面值（含小數），一律用變數。中文字不低於 11px。尺規刻度與條碼數字模擬紙上印刷，列為例外。字重只用 400 與 500。數字、尺寸與縮放用 `--font-outlier`（IBM Plex Mono）並開 `tabular-nums`。

### 圓角

| 變數 | 值 | 用途 |
|---|---|---|
| `--radius-2xs` | 2px | 細標記、進度條、色票內角 |
| `--radius-xs` | 4px | 縮圖、小標籤、`kbd` |
| `--radius-sm` | 6px | 緊湊按鈕、清單內的小控制項 |
| `--radius-md` = `--ui-control-radius` | 8px | 按鈕、輸入框、下拉、清單列 |
| `--radius-lg` = `--ui-popover-radius` | 12px | 彈出選單、資訊區塊 |
| `--radius-card` | 14px | 書稿卡片、樣板卡片 |
| `--radius-xl` = `--ui-dialog-radius` | 16px | 對話框 |
| `--radius-pill` | 999px | 膠囊、計數徽章 |

介面圓角只用上表變數；字面值只允許膠囊形 999px。容器用 `--radius-lg`，清單列與控制項用 `--radius-md`，縮圖與小標籤用 `--radius-xs`。

### 間距

`--space-3xs` 2px、`--space-2xs` 4px、`--space-xs` 8px、`--space-sm` 12px、`--space-md` 16px、`--space-lg` 24px、`--space-xl` 40px。面板內欄位之間用 `--space-sm`，區段之間用 `--space-lg`，控制項內左右留白 10–14px。

### 控制項尺寸

| 變數 | 值 |
|---|---|
| `--ui-control-height` | 36px（預設按鈕、輸入框、下拉） |
| `--ui-control-height-sm` | 30px（工具列與緊湊列） |
| `--ui-option-height` | 34px（下拉選項） |
| `--ui-touch-target` | 44px（觸控的最小點擊範圍） |
| `--ui-hit-min` | 桌面 0；觸控 44px |
| `--ui-icon-size`、`--ui-icon-size-lg` | 16px、20px |
| `--ui-focus-width` | 2px |

觸控裝置（`pointer: coarse`）由 `tokens.css` 把 `--ui-control-height`、`--ui-control-height-sm` 一起放大到 44px，用這兩個變數的元件自動跟著放大；高度不是標準值的元件寫 `min-height: max(原高度, var(--ui-hit-min))`。頁面不再各自寫一份觸控尺寸。拖曳分隔線維持細線，鍵盤方向鍵是等效的全尺寸操作。

### 頂列高度

`--bar` 是頂列一列的高度（56px）。`--bar-top` 是工作區頂列實際佔的高度：961–1200px 時六個工作區步驟放不進一列，改排第二列，`--bar-top` 變成 `--bar` 加 44px；其他寬度等於 `--bar`。工作區格線的第一列一律寫 `var(--bar-top)`。

## 互動狀態

同一語意的元件共用同一組狀態：

| 狀態 | 表現 |
|---|---|
| 一般 | `--ui-surface` 底、`--ui-control-border` 細框 |
| 滑過 | `--ui-hover` 底或 `--ui-control-border-hover` 框，不改字色以外的尺寸 |
| 按下 | `--ui-active` 底 |
| 選取（`aria-checked`、`aria-pressed`、`aria-selected`、`aria-current`） | `--ui-selected` 淺底、`--ui-on-selected` 字、`--ui-selected-border` 框；導覽的目前位置用 2px 薰衣草標記 |
| 焦點（鍵盤） | `:focus-visible` 2px `--ui-focus` 外框，滑鼠點擊不顯示 |
| 停用 | 降低不透明度並改為 `not-allowed` 游標，不再有滑過效果 |
| 錯誤 | `--ui-error` 字與框，說明文字放在欄位下方 |

狀態用 ARIA 屬性表示，不另加 `.is-active` 之類的類名；這樣鍵盤與輔助技術讀到的狀態和畫面一致。

## 長文字與窄面板

- 按鈕與膠囊可以換行，不截斷；導覽與字型觸發器保持一行並以省略號截斷，完整文字放在 `title` 或無障礙名稱。
- 下拉框關閉時保留箭頭空間，只截斷目前值。
- 數字欄位的單位與輸入框同一列，面板變窄時成對換到下一列，不讓單位被擠出。
- 面板寬度 280–640px 之間，任何寬度都不出現橫向捲軸。
- 工具列在欄寬不夠時整組換到下一列，不把按鈕擠成一字一行；稿件寫作欄用容器查詢 `psg-manuscript-work` 判斷。
- 上下堆疊的面板各自限高捲動，長清單不能把相鄰的預覽壓成零高度。

## 主題

淺色主題的 `--color-muted` 在所有底色（白、面板、工作區、紙色二、畫布）上對比都達 4.5：1。


`tokens.css` 有兩組相同的深色變數：一組跟隨系統（`prefers-color-scheme: dark` 且未手動選亮色），一組給手動選深色（`[data-theme="dark"]`）。兩組必須完全一致，守門測試會比對。主題偏好存在本機，改版不影響既有設定。

## 與出版物隔離

封面、內文、版權頁與成品樣張的樣式表（`src/template/`、`src/cover/masters/`、`src/interior/`、`src/styles/colophon.css`）不引用 `--ui-*` 與 `--radius-*` 變數。介面改版、切換深色主題都不會改動 PDF、EPUB、CMYK 與分色輸出。瀏覽器測試 `e2e/ui-publication-isolation.spec.ts` 逐一比對封面、內文頁與版權頁所有元素的計算樣式，改版前後必須完全相同。

## 驗收工具

| 測試 | 檢查 |
|---|---|
| `tests/ui-style-architecture.test.ts` | 字級與圓角不寫字面值、`!important` 列管、重複選擇器與頁面情境規則只降不升、深色變數一致、出版物不引用介面變數 |
| `e2e/ui-components.spec.ts` | 每個共用元件的一般、滑過、按下、鍵盤焦點狀態，與 main 比對計算樣式並存樣張 |
| `e2e/ui-global-sweep.spec.ts` | 書庫、法務中心、全部 21 個工作區面板與主要對話框，在 1440、1024、390 寬與日夜主題下量測橫向溢出、文字被裁切、控制項重疊、點擊範圍與對比，面板拖到最窄與最寬再量一次，並與 main 比對計算樣式 |
| `e2e/ui-publication-isolation.spec.ts` | 出版物計算樣式與 main 完全相同 |
