/**
 * 常用書籍成品尺寸（寬×高，毫米）。在「開本與裝幀」一鍵帶入寬高，之後只需核對書脊。
 * 依地區分組；英美尺寸由英寸換算後取到 0.1 mm。
 * 注意：中國與 ISO 的 B5 是 176×250，日本 JIS B5 是 182×257，兩者不同。
 */
export interface TrimSize {
  id: string;
  label: string;
  W: number;
  H: number;
  /** 補充說明（用途或別名） */
  note?: string;
  /** PSG 專屬規格的英文名稱。 */
  labelEn?: string;
}

export interface TrimGroup {
  id: string;
  label: string;
  sizes: TrimSize[];
}

const inch = (v: number) => Math.round(v * 254) / 10;

/** PSG 出版開本規範 V1.0：企業自訂成品尺寸，不是地區法定開本。 */
export const PSG_TRIM_GROUP: TrimGroup = {
  id: 'psg', label: 'PSG · 全景出版規格',
  sizes: [
    { id: 'psg-01', label: 'PSG-01 · 袖珍本', labelEn: 'Pocket', W: 105, H: 148 },
    { id: 'psg-02', label: 'PSG-02 · 輕便文庫本', labelEn: 'Compact', W: 120, H: 180 },
    { id: 'psg-03', label: 'PSG-03 · 文學本', labelEn: 'Literary', W: 130, H: 190 },
    { id: 'psg-04', label: 'PSG-04 · 標準出版型', labelEn: 'Standard', W: 148, H: 210 },
    { id: 'psg-05', label: 'PSG-05 · 學術專著型', labelEn: 'Academic', W: 150, H: 230 },
    { id: 'psg-06', label: 'PSG-06 · 典藏文獻型', labelEn: 'Heritage', W: 170, H: 240 },
    { id: 'psg-07', label: 'PSG-07 · 大型學術型', labelEn: 'Large Academic', W: 176, H: 250 },
    { id: 'psg-08', label: 'PSG-08 · 大型出版型', labelEn: 'Large Format', W: 210, H: 297 },
  ],
};

export const TRIM_GROUPS: TrimGroup[] = [
  PSG_TRIM_GROUP,
  {
    id: 'cn', label: '中國大陸（GB／ISO）',
    sizes: [
      { id: 'b5', label: 'B5', W: 176, H: 250, note: '本站封面設計基準' },
      { id: '16k', label: '16 開', W: 170, H: 240 },
      { id: 'd16k', label: '大 16 開', W: 185, H: 260 },
      { id: 'z16k', label: '正 16 開', W: 185, H: 230 },
      { id: 'a4', label: 'A4', W: 210, H: 297 },
      { id: 'a5', label: 'A5', W: 148, H: 210 },
      { id: 'd32k', label: '大 32 開', W: 140, H: 203 },
      { id: '32k', label: '32 開', W: 130, H: 184 },
    ],
  },
  {
    id: 'tw', label: '台灣、香港',
    sizes: [
      { id: 'tw18k', label: '18 開', W: 170, H: 230 },
      { id: 'tw16k', label: '菊 16 開', W: 150, H: 210 },
      { id: 'tw25k', label: '25 開', W: 148, H: 210 },
      { id: 'tw32k', label: '32 開', W: 130, H: 190 },
    ],
  },
  {
    id: 'jp', label: '日本（JIS）',
    sizes: [
      { id: 'jisb5', label: 'B5 判', W: 182, H: 257 },
      { id: 'jpa5', label: 'A5 判', W: 148, H: 210 },
      { id: 'shiroku', label: '四六判', W: 127, H: 188 },
      { id: 'jisb6', label: 'B6 判', W: 128, H: 182 },
      { id: 'shinsho', label: '新書判', W: 103, H: 182 },
      { id: 'bunko', label: '文庫判', W: 105, H: 148 },
    ],
  },
  {
    id: 'kr', label: '韓國',
    sizes: [
      { id: 'krsinguk', label: '신국판', W: 152, H: 225, note: '單行本最常用' },
      { id: 'krguk', label: '국판', W: 148, H: 210 },
      { id: 'krcrown', label: '크라운판', W: 176, H: 248 },
      { id: 'kr46', label: '4×6판', W: 128, H: 188 },
      { id: 'kr46b', label: '4×6배판', W: 188, H: 257, note: '教材、圖文書' },
    ],
  },
  {
    id: 'us', label: '美國（英寸）',
    sizes: [
      { id: 'us6x9', label: '6×9 in', W: inch(6), H: inch(9), note: '學術專著、商業書最常用' },
      { id: 'us614', label: '6.14×9.21 in', W: inch(6.14), H: inch(9.21), note: 'Royal' },
      { id: 'us55', label: '5.5×8.5 in', W: inch(5.5), H: inch(8.5), note: 'Digest' },
      { id: 'us7x10', label: '7×10 in', W: inch(7), H: inch(10), note: '教科書' },
      { id: 'us85', label: '8.5×11 in', W: inch(8.5), H: inch(11), note: 'Letter' },
    ],
  },
  {
    id: 'uk', label: '英國與國際學術出版',
    sizes: [
      { id: 'ukroyal', label: 'Royal', W: 156, H: 234, note: 'Cambridge、Oxford、Routledge 專著' },
      { id: 'ukdemy', label: 'Demy', W: 138, H: 216 },
      { id: 'ukb', label: 'B-format', W: 129, H: 198, note: '平裝小說' },
      { id: 'uka', label: 'A-format', W: 110, H: 178, note: '口袋本' },
      { id: 'springer', label: '155×235', W: 155, H: 235, note: 'Springer、Palgrave 專著' },
      { id: 'crownq', label: 'Crown Quarto', W: 189, H: 246 },
    ],
  },
];

/** 開本按鈕列的常用尺寸（其他從下拉選單選）。 */
export const QUICK_TRIMS = ['psg-04', 'psg-05', 'psg-06', 'b5', '16k', 'd16k', 'a5', 'd32k', 'us6x9'];

export const ALL_TRIMS: TrimSize[] = TRIM_GROUPS.flatMap((g) => g.sizes);

export const trimById = (id: string) => ALL_TRIMS.find((t) => t.id === id);

/** 明確選取的開本 ID 必須與成品寬高一致；不由名稱反推或修改尺寸。 */
export function validatedTrimId(id: unknown, W: number, H: number): string | undefined {
  const t = typeof id === 'string' ? trimById(id) : undefined;
  return t && t.W === W && t.H === H ? t.id : undefined;
}

/** 舊書稿沒有 ID 時沿用原來地區順序，不將既有相同尺寸自動改成 PSG 規格。 */
const LEGACY_TRIMS = TRIM_GROUPS.filter((g) => g.id !== 'psg').flatMap((g) => g.sizes);

export function matchTrim(W: number, H: number, id?: string): TrimSize | undefined {
  const explicit = validatedTrimId(id, W, H);
  if (explicit) return trimById(explicit);
  return LEGACY_TRIMS.find((t) => Math.abs(t.W - W) < 0.05 && Math.abs(t.H - H) < 0.05);
}
