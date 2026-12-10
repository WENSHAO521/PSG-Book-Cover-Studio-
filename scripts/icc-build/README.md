# PSG Open Color Profiles 2.0 — 構建與驗證

全部 CMYK 描述檔由本專案以 ArgyllCMS 自建，CC0 1.0 釋出。量測輸入只用 Fogra 公開特徵化數據
（`color-data/fogra/`，原樣、署名）；北美與日本是 PSG 自有印刷條件：以 Fogra 數據為底，
校正到公開發表的紙白、實地色、疊印色與 50% 網點擴大目標值。名稱一律是 PSG 自己的。

| 檔案 | 用途 |
| --- | --- |
| `recipes.json` | 配方矩陣：每份描述檔的數據、紙種、TAC 上限、生成 `-l`、最大 K `-L`、黑版 `-kp`、目標值 |
| `sources.json` | 數據來源、SHA-256、條款原文；公開目標值出處 |
| `toolchain.json` | ArgyllCMS 版本與 4 個執行檔的 SHA-256（不符即停止） |
| `build.py` | 構建＋驗證，輸出 .icc、`manifest.json`、`verification-report.json` |
| `colormath.py` / `iccbin.py` | CGATS、CIEDE2000、網點擴大、ICC 二進制（標準庫實作） |
| `test_icc_build.py` | 單元測試（不需 ArgyllCMS；`npm run icc:verify`） |

## 重建

```sh
sudo apt-get update && sudo apt-get install -y argyll   # Ubuntu 24.04：3.1.0+repack-1build4
npm run icc:build            # 約 25 分鐘（3 個平行工作），輸出到 .icc-build/out/
cp .icc-build/out/*.icc .icc-build/out/manifest.json .icc-build/out/verification-report.json src/icc/open-v2/
npm run icc:verify && npx vitest run tests/icc-open-v2.test.ts
```

`PSG_ICC_DRAFT=1` 改用低品質快速模式，只供除錯，manifest 會標 `draft: true`，測試會拒收。

## 流程

1. 核對工具與 sRGB 映射檔（Argyll 內附、公有領域）指紋。
2. **直建（EU）**：Fogra TXT → `txt2ti3` → `colprof -qh -bh -cmt -dpp -kp … -L … -l … -S sRGB.icm`。
3. **自有條件（NA、JP）**：用同紙種的歐洲描述檔當印刷模型；依目標 50% 網點擴大重寫四色色調曲線
   （JP 用單通道 Murray–Davies 近似密度法，NA 用 XYZ 色度法，與目標值來源的定義一致），
   再把紙白、四色實地與紅綠藍疊印的 Lab 差值依 Demichel 網點面積分配到 1,617 個色塊，
   得到 PSG 自有特徵化數據，再走第 2 步。該數據由 Fogra 數據衍生，不單獨發布；配方可完整重算，manifest 記其 SHA-256。
4. **Micro**：把經典歐洲銅版描述檔重新取樣成 ICC v4 小型表（A2B0 7⁴ 16 位、B2A0 10³ 8 位），小於 20 KB。
5. 移除 Argyll 內嵌的原始數據標籤（`targ`、`DevD`、`CIED`），固定標頭日期與建立者，v4 重算 Profile ID。
6. **驗證**（任一不過即 FAIL，不會打包）：
   - 色差：描述檔 A2B（絕對色度）對其特徵化數據 1,617 色塊的 CIEDE2000，平均必須 < 1.0，另記 P95、最大值。
   - 墨量：B2A 對 33³ Lab 網格，感知／相對／飽和三種意圖逐點反查，最大 TAC ≤ 上限 + 0.5%、最大 K ≤ `-L` + 0.5%。
   - 自有條件另記描述檔在 8 個目標點的 ΔE00（`aimCheck`）。
   - Micro 用 `iccbin.Lut` 直接計算（Argyll 不讀 v4 查找表）。

「verified」只代表數位擬合與墨量檢查通過，不是實物印刷或 PDF/X 認證；ΔE 是對生成所用數據本身的擬合，不是獨立留出樣本。
