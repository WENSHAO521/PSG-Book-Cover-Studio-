# 正文模板 3.0 · DOM 契約

各款 `design/interior/<id>/template.css` 只能以下列 class 為目標。這些標記由引擎產生（`engine.ts`、`render.ts`、`compose.ts`、`masters/index.ts`），設計樣張、正文排版預覽與列印輸出共用同一份。新增元件時先改引擎、再補這份清單與 `tests/design-contract.test.ts` 的前綴表。

所有選擇器以 `.psg-v3.tpl-<id>` 開頭，例如 `.psg-v3.tpl-psg-wenheng .ip-h2`。

## 書（`.ip-book` 上）

| class | 意義 |
|---|---|
| `psg-v3` `tpl-<id>` | 3.0 新版與母版 ID |
| `v3-master-opening` | 章首用母版構圖（章首另頁、裝飾層） |
| `chapter-inline` | 章首接排（不另頁） |
| `cols-1` `cols-2` | 欄數 |
| `folio-<位置>` `rh-<書眉>` | 頁碼位置、書眉形式（使用者設定） |
| `part-<樣式>` `part-auto` | 編首頁樣式 |
| `script-tc` `script-sc` | 繁簡 |
| `is-justify` `is-indent` `is-autospace` `has-column-rule` `is-vertical` | 對齊、首行縮排、中西間距、欄間線、直排 |

CSS 變數（`bookVars()`）：`--pw --ph`（開本）、`--mt --mb --mi --mo`（天頭、地腳、訂口、切口）、`--fs --lh`（字級、行距倍數）、`--f-body --f-head --f-kai --f-sans --f-mono`（字體角色）、`--accent --accent2 --ink`（母版色）、`--c-label --c-title --c-weight --c-track --h2 --h3`（標題字級）、`--c-top --c-out --c-in --c-align`（章首位置）、`--col-gap`、`--art-opacity`。

## 頁

| class | 意義 |
|---|---|
| `ip-page` + `is-recto` / `is-verso` | 單頁、奇偶頁 |
| `kind-title` `kind-colophon` `kind-toc` `kind-toc-first` `kind-opening` `kind-body` `kind-blank` `kind-index` `kind-index-first` | 頁型 |
| `ip-rh` > `ip-rh-t` | 書眉 |
| `ip-folio` > `span` | 頁碼 |
| `ip-body` > `ip-span`（跨欄區）+ `ip-cols` > `ip-frame`（欄）+ `ip-notes` | 版心 |
| `ip-special` | 書名頁、版權頁等整頁內容 |

## 書名頁（扉頁）

`ip-title`（`ip-title-preliminary ip-title-half / -series / -volume` 為半扉頁、叢書頁、分冊頁）> `ip-t-main`（`ip-t-l1` `ip-t-l2`）、`ip-t-sub`、`ip-t-vol`、`ip-t-authors` > `ip-t-role`、`ip-t-pub`。

版權頁 `cp-*` 由 `src/styles/colophon.css` 統一管理，各款不改。

## 目錄

`ip-chead.kind-toc` > `ip-ctitle`（目錄標題）；條目 `ip-toc.l1 / .l2 / .l3`，`is-part`（編）、`in-part`、`is-part-intro`、`is-chapter-bold`；內含 `ip-toc-n`（編號）、`ip-toc-t`（標題）、`ip-toc-d`（引線）、`ip-toc-p`（頁碼）。總目錄：`kind-settoc`、`ip-toc-vol`。

## 編首頁、章首頁

`ip-chead` + `kind-part`（編）/ `kind-body`（章）/ `kind-front`（序、前言）/ `kind-back`（參考文獻、後記、附錄），特殊角色 `matter-foreword` `matter-preface` `matter-introduction` `matter-conclusion` `matter-dedication` `matter-afterword` `matter-bibliography`。

內含 `ip-cnum` > `ip-cnum-t`（「第一章」）+ `ip-cnum-n`（「01」），`ip-ctitle`（章名），`ip-corn`（裝飾點位，空元素），`ip-rights-credit`。

母版章首裝飾層：`psg-deco` > `psg-bg` `psg-art` `psg-band` `psg-band-no` `psg-num` `psg-strip` `psg-circle` `psg-disc` `psg-split` `psg-foot` `psg-type-mark` `psg-vtext`，以及構圖 `k-*`。3.0 底層預設把舊插畫全部隱藏（`v3-base.css`）；要沿用本款原有插畫的母版，在 template.css 寫 `.psg-v3.tpl-<id> .ip-page .psg-deco > .psg-art { display: block; }`，再依插畫位置安排章首文字（人文典藏各款即如此）。有插畫的章首頁可用 `.kind-opening:has(> .psg-deco)` 區分。

## 正文

| class | 元件 |
|---|---|
| `ip-p` | 段落（`ip-p.ip-cont` 為跨頁續段） |
| `ip-h.ip-h2 / ip-h3 / ip-h4` > `ip-hn`（節號）+ `ip-ht`（節題） | 節、小節標題 |
| `ip-epigraph` | 章首題辭 |
| `ip-quote` `ip-lq` | 引文、長引文 |
| `ip-center` `ip-right` | 置中（詩文）、靠右（署名、落款） |
| `ip-li` `ip-nl` | 清單項目 |
| `ip-box` + `ip-box-<種類>`（definition、theorem、case…；`ip-box-plan-text` 規劃原文、`ip-box-thesis` 論點句，規劃原文內段落另有 `is-src-line` 出處行、`is-src-gap` 刪節號、`is-src-note` 說明）、`is-box-first` `is-box-last` `ip-box-continued` > `ip-box-l`（名稱）`ip-box-t`（標題） | 學術方框 |
| `ip-tbl` `ip-tcap` `ip-tnote` `ip-cm` | 表格、表題、表注 |
| `ip-fig` `ip-split` `ip-spread-figure` | 圖、跨頁圖 |
| `ip-math` `ip-mathd` `ip-eqn` `katex*` | 公式 |
| `ip-code` | 程式碼 |
| `ip-fnref` `ip-note` `ip-notes` `ip-note-continuation` | 注號、注釋 |
| `ip-aside` `ip-case-anchor` `ip-module-*` `ip-parallel-*` `ip-facing-*` `ip-plate*` `ip-structured` `ip-research-diagram` | 旁註、側欄、網格、對照、圖版、結構表、研究圖 |
| `ip-pa`（括號內文字）`ip-up` `ip-tcy` `ip-wari`（夾注）`ip-url` `ip-ix`（索引標記）`ip-mk` `ip-num` | 行內元素 |

## 書末

參考文獻：`ip-chead.matter-bibliography`，條目為懸掛縮排的 `ip-p`。後記：`ip-chead.matter-afterword`。索引頁：`kind-index` 下的 `ip-ixg`（字頭）`ip-ixe`（條目）`ip-ixs`（子條目）`ip-ixt` `ip-ixp`（頁碼）`ip-ix-also`。

## 三種排法（橫排單欄、橫排雙欄、直排）

每一款都要在橫排單欄、橫排雙欄、直排（單欄或上下兩段）下成立。設計樣張頁可用 `?dir=h|v&cols=1|2` 切換。

- **一律寫邏輯方向屬性**：`border-inline-start`、`padding-block-end`、`inline-size`、`text-align: start` 等。
  橫排時與 left／bottom／width 完全等價；直排時版心內的元素會自動轉向（左線變上線、下線變左線）。
- 用頁面尺寸（`--ph`、`--pw`）換算的整頁構圖留白，以及本身用 `writing-mode` 改成直排的元素，照物理方向寫。
- `v3-base.css` 在直排時統一處理：章首與正文同頁，頁面層裝飾（`::before`／`::after`、底色）在有正文的章首頁收起；
  章名從版心頂端起排；章號、章名回到文字流；書名頁從版心右上起排。個別款式需要時再以 `.psg-v3.tpl-<id>.is-vertical` 補寫。
