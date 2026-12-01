# Cover-04 母版資料模型

程式位置：`src/template/masters/`。這一層只登記資料，不含繪製程式，也不改變任何現有封面的外觀；正式編輯器的選擇器在 Cover-06 才改用它。

## 型別（`types.ts`）

`CoverMaster`：

| 欄位 | 說明 |
|---|---|
| `id` | 新母版 `pcm-` 前綴；19 款舊模板保留原 ID |
| `no` | 01–50；舊模板為 `null` |
| `name` | 中英文名 |
| `series` | 七個書系＋`brand`（文衡）＋`legacy`（舊模板） |
| `version` | 語意化版本。外觀或版面結構變動時升版 |
| `status` | `active` 正式可選；`preview` 只在樣張庫；`retired` 退出選擇器但照常渲染 |
| `renderer` | `engine` 用母版引擎（文衡與新母版）；`jacket` 用現有 Jacket 與 `jacket.css`（退役舊模板） |
| `templateId` | 書稿 `style.template` 實際存的 ID（文衡 `classic`、舊模板原 ID） |
| `swatch` | 代表色（紙、墨、強調、輔助） |
| `refs` | 參考案例編號（[references/cases.md](references/cases.md)） |
| `assets` | 引用的素材 ID |

`CoverAsset`：素材 ID、種類（`artwork`／`dataset`）、SPDX 授權、授權依據、來源頁、倉庫內檔案、預覽檔 SHA-256、是否達 300 ppi、是否已人工審閱。

## 目前登記狀態

| 範圍 | 數量 | status | renderer | version |
|---|---|---|---|---|
| 01 文衡 `pcm-wenheng` | 1 | active | engine（`templateId: classic`，Cover-05 起） | 1.1.0 |
| 02–50 新母版 | 49 | active（Cover-06 起） | engine（書稿存 `pcm-` ID） | 1.0.0；43 前沿 1.0.1（Cover-09 主色改中性黑） |
| 舊模板 `rule` … `window` | 19 | retired | jacket（原 ID） | 1.0.0 |

素材 23 件：21 件大都會藝術博物館 CC0 館藏圖（完整來源仍在 `src/cover/masters/art/provenance.json`），2 份資料集（亮星表 BSD-3-Clause、Natural Earth 陸地點陣 ISC）。館藏圖一律 `reviewed: false`，正式印刷前須改用原圖並人工核對；未達 300 ppi 的放置位置見 [samples.md](samples.md)。

## 舊 ID 映射（`compat.ts`）

- 書稿檔案不改寫：文衡仍存 `classic`，舊模板仍存原 ID，所以 `jacket.css` 的作用域與外觀完全不變。
- `masterForTemplate(id)`：`classic` → 文衡；舊模板 ID → 同名 retired 母版。
- `resolveStoredTemplate(raw)`（`parseProject` 讀檔時使用）：
  - 現有模板 ID（含 19 款 retired）原樣保留；
  - `pcm-wenheng` 換回 `classic`；
  - active 的引擎母版（02–50）原樣保留 `pcm-` ID（Cover-06 起）；
  - preview 母版與不認得的值退回文衡，並回傳 `known: false`。
- 退役模板留在 `TEMPLATES`，不會被靜默換成文衡（審查報告 §5.1 的風險）。

## 測試

`tests/cover-master-registry.test.ts`：編號與 ID、版本格式、02–50 與樣張庫逐項一致、文衡為唯一可選、素材雙向引用與雜湊、舊 ID 映射、20 種舊模板存檔再開啟後模板與配色不變。
