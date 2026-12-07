import { LANGUAGES, type LanguageTag, type ScriptCode } from '../core/languages';

/**
 * 多語言排印層：依書籍語言的文字系統決定排印規則，與模板的藝術設計解耦。
 *
 * 模板（design/interior/<id>/template.css）只管版心、字級比例、標題構圖、線條與色彩；
 * 這裡決定的是「這種文字該怎麼排」：字族先後、文字方向、行距係數、斷字、縮排、標點整理、可否直排。
 * 規則以 class（script-fam-*、is-rtl、is-latin）與 CSS 變數（--lh）落到 .ip-book 上，
 * 預覽、量測與 PDF 共用同一份，十款模板不必為每種語言各複製一份。
 *
 * 誠實標示：status 為 experimental 的語言已接上字體、方向與斷行，但固定用語與細部慣例未經母語審校；
 * limits 列出瀏覽器或本引擎尚未支援的部分，介面與驗收報告直接引用，不宣稱支援。
 */
export type ScriptFamily = 'cjk' | 'western' | 'arabic' | 'hebrew' | 'indic' | 'sea' | 'tibetan';

export interface ScriptTypography {
  family: ScriptFamily;
  dir: 'ltr' | 'rtl';
  /** 可否直排（只有中日韓；傳統蒙古文的由左至右直排未支援） */
  vertical: boolean;
  /**
   * 行距係數：模板行距是為漢字設計的（約 1.7–1.8 倍），西文字母沒有方塊字的字面，
   * 同樣行距會顯得鬆散；天城文、緬甸文、藏文有上下加符，需要的行距比漢字還大。
   */
  leading: number;
  /** 行距下限（倍數）：使用者把行距調得很小時，有上下加符的文字仍不至於相撞 */
  minLeading: number;
  /** 瀏覽器可斷字（CSS hyphens: auto，依 lang 選字典） */
  hyphens: boolean;
  /** 字距可調（阿拉伯文連寫、印度系文字的連字會被字距拆開，只能調詞距） */
  tracking: boolean;
  /** 漢字標點整理、中西間距 */
  cjkPunct: boolean;
  status: 'full' | 'experimental';
  /** 已知的技術限制（顯示在介面與驗收報告） */
  limits: string[];
}

const FAMILY: Record<ScriptCode, ScriptFamily> = {
  Hans: 'cjk', Hant: 'cjk', Jpan: 'cjk', Kore: 'cjk',
  Latn: 'western', Cyrl: 'western', Grek: 'western',
  Arab: 'arabic', Hebr: 'hebrew',
  Deva: 'indic', Thai: 'sea', Mymr: 'sea', Khmr: 'sea', Tibt: 'tibetan',
};

const BASE: Record<ScriptFamily, Omit<ScriptTypography, 'family' | 'dir' | 'status' | 'limits'>> = {
  cjk: { vertical: true, leading: 1, minLeading: 1.3, hyphens: false, tracking: true, cjkPunct: true },
  western: { vertical: false, leading: 0.82, minLeading: 1.15, hyphens: true, tracking: true, cjkPunct: false },
  arabic: { vertical: false, leading: 1, minLeading: 1.6, hyphens: false, tracking: false, cjkPunct: false },
  hebrew: { vertical: false, leading: 0.9, minLeading: 1.35, hyphens: false, tracking: true, cjkPunct: false },
  indic: { vertical: false, leading: 1.04, minLeading: 1.6, hyphens: false, tracking: false, cjkPunct: false },
  sea: { vertical: false, leading: 1.06, minLeading: 1.6, hyphens: false, tracking: false, cjkPunct: false },
  tibetan: { vertical: false, leading: 1.12, minLeading: 1.8, hyphens: false, tracking: false, cjkPunct: false },
};

/** 各語言的已知限制（只列真的做不到或未驗證的，不寫成功能）。 */
const LIMITS: Partial<Record<LanguageTag, string[]>> = {
  ar: ['兩端對齊只拉寬詞距，不用延伸線（kashida）；瀏覽器排版引擎尚不支援 kashida 對齊。', '數字依原稿字元排印（不自動轉換阿拉伯－印度數字）。'],
  fa: ['兩端對齊只拉寬詞距，不用延伸線（kashida）。', '零寬不連字（ZWNJ）照原稿保留，不自動補。'],
  he: ['母音點（nikud）依字型排印，未針對經文排版調整行距。'],
  hi: ['不自動斷字（瀏覽器沒有天城文斷字字典），長詞只在詞間斷行。'],
  sa: ['不自動斷字；連寫長複合詞只能在作者標的空格或連字號處斷行。', '吠陀重音符號依字型支援排印，未逐一驗證。'],
  th: ['斷行依瀏覽器內建的泰文詞典；詞典沒有的專有名詞可能斷在不理想的位置。'],
  my: ['斷行依瀏覽器內建詞典；字型為無襯線體（開源緬甸文襯線字型尚無可商用版本）。'],
  km: ['斷行依瀏覽器內建詞典；字型為無襯線體。'],
  bo: ['在音節點（tsheg）後斷行，不做藏文傳統的行尾補齊（shad 對齊）。', '藏文直排（梵夾裝式）未支援。'],
  mn: ['此為西里爾字母蒙古文。傳統蒙古文（回鶻式，由左至右直排）未支援：本引擎的直排為由右至左。'],
  vi: ['聲調符號疊加時行距沿用西文係數，標題極大字級時請檢查上方間距。'],
  el: ['多調號古希臘文依字型支援排印，未逐一驗證。'],
};

export function scriptTypography(lang: LanguageTag): ScriptTypography {
  const info = LANGUAGES[lang];
  const family = FAMILY[info.script];
  return {
    family,
    dir: info.dir,
    ...BASE[family],
    status: info.support.interior === 'full' ? 'full' : 'experimental',
    limits: LIMITS[lang] ?? [],
  };
}

/** 實際行距倍數：模板（或使用者）的行距 × 文字系統係數，不低於該文字的下限。量測與 CSS 共用。 */
export function effectiveLeading(leading: number, lang: LanguageTag): number {
  const t = scriptTypography(lang);
  if (t.family === 'cjk') return leading;
  return +Math.max(t.minLeading, leading * t.leading).toFixed(3);
}

/** 這種文字的主要字族（放在西文字族之前；西文、中日韓書不加）。 */
export function scriptFonts(lang: LanguageTag, role: 'serif' | 'sans'): string[] {
  const t = scriptTypography(lang);
  if (t.family === 'cjk' || t.family === 'western') return [];
  return LANGUAGES[lang].fonts[role];
}
