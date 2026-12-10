/**
 * PSG Publishing Typeface Library — 全景印務出版字體庫（統一登錄表）。
 *
 * 全站用到的每一個字族都在這裡登錄一次：封面書名字體（cover/engine/titleFonts.ts）、正文字體（interior/fontFaces.ts）、
 * 多語言補字字族（core/worldFonts.ts）都以這份清單為準，tests/fontLibrary.test.ts 檢查三者與 fonts.css 一致，
 * 不會有同一字族重複宣告或重複載入。
 *
 * 載入方式分兩種：
 * - eager：既有字族，寫在 src/styles/fonts.css，首屏後非同步載入一次（維持舊書稿與母版的量測結果不變）；
 * - lazy：第一批新增字體，字型樣式表不放進 fonts.css，只有書稿真的選用、或字體瀏覽器預覽到它時才載入（core/fontLoader.ts），
 *   所以首頁、封面工作區與正文排版不會因為字體庫變大而多宣告任何 @font-face。
 *
 * 授權：每款都記錄商用、網頁部署、再分發、子集化與 PDF 內嵌五項。只收可隨網站散布的開源授權；
 * 商業字體不收（使用者可自行匯入，只存在自己瀏覽器的 IndexedDB，不會上傳或散布）。
 */

import { REGISTRY_FONTS } from './fontRegistry.generated';
import { isOnlineFontId } from './onlineFontIdentity';
import { parseOnlineFontPin, type OnlineFontPin } from './onlineFontReference';

export type FontCategory = 'classic' | 'modern' | 'heritage' | 'kai' | 'calli' | 'world' | 'custom';
export const FONT_CATEGORIES: { id: FontCategory; name: string; hint: string }[] = [
  { id: 'classic', name: '經典學術', hint: '宋體、明朝、Garamond 等書籍正文襯線' },
  { id: 'modern', name: '現代學術', hint: '黑體、無襯線與現代閱讀襯線' },
  { id: 'heritage', name: '人文典藏', hint: '古典刻本、展示襯線與裝飾字' },
  { id: 'kai', name: '楷書手寫', hint: '楷體、手寫與筆記風' },
  { id: 'calli', name: '書法藝術', hint: '行書、草書、毛筆大字' },
  { id: 'world', name: '國際多語言', hint: '阿拉伯、希伯來、南亞、東南亞等文字' },
  { id: 'custom', name: '自訂字體', hint: '自己匯入、只存在本機瀏覽器' },
];

/** 字體涵蓋的文字（篩選用；比書籍語言更細）。 */
export type FontScript = 'hant' | 'hans' | 'ja' | 'ko' | 'latin' | 'arabic' | 'hebrew' | 'indic' | 'sea' | 'deva' | 'beng' | 'taml' | 'mlym' | 'khmr' | 'mymr' | 'tibt' | 'other';
export const FONT_SCRIPTS: { id: FontScript; name: string }[] = [
  { id: 'hant', name: '繁體中文' },
  { id: 'hans', name: '簡體中文' },
  { id: 'ja', name: '日文' },
  { id: 'ko', name: '韓文' },
  { id: 'latin', name: '西文' },
  { id: 'arabic', name: '阿拉伯文' },
  { id: 'hebrew', name: '希伯來文' },
  { id: 'indic', name: '南亞文字' },
  { id: 'sea', name: '東南亞文字' },
  { id: 'deva', name: '天城文' },
  { id: 'beng', name: '孟加拉文' },
  { id: 'taml', name: '泰米爾文' },
  { id: 'mlym', name: '馬拉雅拉姆文' },
  { id: 'khmr', name: '高棉文' },
  { id: 'mymr', name: '緬甸文' },
  { id: 'tibt', name: '藏文' },
  { id: 'other', name: '其他文字' },
];

/** 可以獨立選字的版面元素。 */
export type FontUse = 'title' | 'subtitle' | 'author' | 'role' | 'author2' | 'role2' | 'spine' | 'flap' | 'titlePage' | 'body' | 'colophon';
export const FONT_USES: { id: FontUse; name: string; side: 'cover' | 'interior' }[] = [
  { id: 'title', name: '主書名', side: 'cover' },
  { id: 'subtitle', name: '副書名', side: 'cover' },
  { id: 'author', name: '主作者姓名', side: 'cover' },
  { id: 'role', name: '作者角色', side: 'cover' },
  { id: 'author2', name: '次要貢獻者姓名', side: 'cover' },
  { id: 'role2', name: '次要角色', side: 'cover' },
  { id: 'spine', name: '書脊', side: 'cover' },
  { id: 'flap', name: '勒口', side: 'cover' },
  { id: 'titlePage', name: '扉頁', side: 'interior' },
  { id: 'body', name: '正文', side: 'interior' },
  { id: 'colophon', name: '版權頁', side: 'interior' },
];
const ALL_USES: FontUse[] = FONT_USES.map((u) => u.id);
/** 展示字（毛筆、裝飾字）：小字讀不清楚，只給書名、書脊與扉頁 */
const DISPLAY: FontUse[] = ['title', 'spine', 'titlePage'];
/** 標題級：書名到作者、書脊、扉頁，不給正文、勒口與版權頁的小字 */
const HEADING: FontUse[] = ['title', 'subtitle', 'author', 'role', 'author2', 'role2', 'spine', 'titlePage'];

export interface FontLicense {
  id: 'OFL-1.1' | 'IPA-1.0' | 'custom';
  name: string;
  url: string;
  /** 可用於商業出版品 */
  commercial: boolean;
  /** 可作為網頁字型部署（瀏覽器下載） */
  web: boolean;
  /** 可隨網站或檔案再分發 */
  redistribute: boolean;
  /** 可子集化（切片）；有條件時見 note */
  subset: boolean;
  /** 可內嵌於 PDF */
  pdfEmbed: boolean;
  /** 子集化後必須改用的名稱（OFL 保留字型名稱、IPA 第 3 條） */
  renamed?: string;
  note?: string;
}

const OFL: FontLicense = { id: 'OFL-1.1', name: 'SIL Open Font License 1.1', url: 'https://openfontlicense.org', commercial: true, web: true, redistribute: true, subset: true, pdfEmbed: true };
const OFL_RFN = (renamed: string, rfn: string): FontLicense => ({ ...OFL, renamed, note: `原字型有保留字型名稱（${rfn}），切片屬改作版，依 OFL 第 3 條改名為 ${renamed}` });
const IPA: FontLicense = {
  id: 'IPA-1.0', name: 'IPA Font License v1.0', url: 'https://opensource.org/license/ipa', commercial: true, web: true, redistribute: true, subset: true, pdfEmbed: true,
  renamed: 'QJ Chuanming',
  note: '切片屬「派生程式」：依第 3 條第 1 項改名（不得含原名）、以同一授權散布、並提供原檔與換回原版的方法（src/fonts/chuanming/README.md）。PDF 內嵌依第 2 條第 5 項不另負義務。',
};

export interface FontAxis {
  tag: string;
  name: string;
  min: number;
  max: number;
  default: number;
}

export interface LibraryFont {
  /** 永久 ID（書稿存這個） */
  id: string;
  /** CSS 字族名稱 */
  family: string;
  /** 面板名稱 */
  label: string;
  /** 字型原名 */
  native?: string;
  category: FontCategory;
  scripts: FontScript[];
  uses: FontUse[];
  /** 字型實際有的字重（可變字體列出常用的幾檔，實際可在 axes 範圍內任選） */
  weights: number[];
  /** 可變字體的軸（wght 由字重控制，其他軸如 opsz 用 font-variation-settings） */
  axes?: FontAxis[];
  italic?: boolean;
  /** 缺字時退回的字族：serif → 書籍語言的宋體，sans → 黑體 */
  base: 'serif' | 'sans';
  dir?: 'rtl';
  /** 只當補字字族用（排在中文字族之後），不在選單裡當主字族 */
  fallbackOnly?: boolean;
  /** eager：寫在 fonts.css；lazy：用到才載入 */
  load: 'eager' | 'lazy';
  /** Fontsource 套件名（測試核對 fonts.css 用） */
  pkg?: string;
  source: { name: string; url: string; version?: string };
  license: FontLicense;
  note?: string;
}

const GF = (name: string) => ({ name: 'Google Fonts／Fontsource', url: `https://fonts.google.com/specimen/${name.replace(/ /g, '+')}` });
const w = (...ws: number[]) => ws;
const ZH: FontScript[] = ['hant', 'hans'];

/** 既有字族（fonts.css）＋第一批新增字族。順序即字體瀏覽器的預設排序。 */
export const FONT_LIBRARY: LibraryFont[] = [
  /* ---------- 經典學術 ---------- */
  { id: 'noto-serif-tc', family: 'Noto Serif TC', label: '思源宋體（繁）', native: 'Noto Serif TC', category: 'classic', scripts: ['hant', 'hans', 'latin'], uses: ALL_USES, weights: w(300, 400, 500, 600, 700, 900), base: 'serif', load: 'eager', pkg: 'noto-serif-tc', source: GF('Noto Serif TC'), license: OFL },
  { id: 'noto-serif-sc', family: 'Noto Serif SC', label: '思源宋体（简）', native: 'Noto Serif SC', category: 'classic', scripts: ['hans', 'hant', 'latin'], uses: ALL_USES, weights: w(400, 500, 700, 900), base: 'serif', load: 'eager', pkg: 'noto-serif-sc', source: GF('Noto Serif SC'), license: OFL },
  { id: 'chiron-sung-hk', family: 'Chiron Sung HK Variable', label: '昭源宋體', native: 'Chiron Sung HK', category: 'classic', scripts: ['hant', 'latin'], uses: ALL_USES, weights: w(200, 300, 400, 500, 600, 700, 800, 900), axes: [{ tag: 'wght', name: '字重', min: 200, max: 900, default: 400 }], base: 'serif', load: 'lazy', pkg: 'chiron-sung-hk-webfont-truetype', source: { name: 'Chiron Fonts（tamcy）', url: 'https://github.com/chiron-fonts/chiron-sung-hk', version: '1.024' }, license: OFL, note: '以思源宋體為基礎、依香港常用字字形標準調整的可變宋體' },
  { id: 'iming', family: 'QJ Chuanming', label: '傳承明體', native: '一點明體 I.Ming 8.10 派生', category: 'classic', scripts: ['hant', 'hans', 'ja', 'latin'], uses: ALL_USES, weights: w(400), base: 'serif', load: 'lazy', source: { name: 'I.Font Project（ichitenfont）', url: 'https://github.com/ichitenfont/I.Ming', version: '8.10' }, license: IPA, note: '傳承字形明體，收字六萬；單一字重' },
  { id: 'cactus', family: 'Cactus Classical Serif', label: '仙人掌明體', native: 'Cactus Classical Serif', category: 'classic', scripts: ['hant', 'hans'], uses: ALL_USES, weights: w(400), base: 'serif', load: 'eager', pkg: 'cactus-classical-serif', source: GF('Cactus Classical Serif'), license: OFL, note: '古典刻本明體' },
  { id: 'noto-serif-jp', family: 'Noto Serif JP', label: '源ノ明朝', native: 'Noto Serif JP', category: 'classic', scripts: ['ja', 'latin'], uses: ALL_USES, weights: w(400, 700), base: 'serif', load: 'eager', pkg: 'noto-serif-jp', source: GF('Noto Serif JP'), license: OFL },
  { id: 'zen-old-mincho', family: 'Zen Old Mincho', label: '禪舊明朝', native: 'Zen Old Mincho', category: 'classic', scripts: ['ja', 'latin'], uses: ALL_USES, weights: w(400, 700, 900), base: 'serif', load: 'eager', pkg: 'zen-old-mincho', source: GF('Zen Old Mincho'), license: OFL },
  { id: 'shippori', family: 'Shippori Mincho B1', label: 'しっぽり明朝', native: 'Shippori Mincho B1', category: 'classic', scripts: ['ja', 'latin'], uses: ALL_USES, weights: w(400, 700), base: 'serif', load: 'eager', pkg: 'shippori-mincho-b1', source: GF('Shippori Mincho B1'), license: OFL },
  { id: 'noto-serif-kr', family: 'Noto Serif KR', label: '본명조', native: 'Noto Serif KR', category: 'classic', scripts: ['ko', 'latin'], uses: ALL_USES, weights: w(400, 700), base: 'serif', load: 'eager', pkg: 'noto-serif-kr', source: GF('Noto Serif KR'), license: OFL },
  { id: 'nanum-myeongjo', family: 'Nanum Myeongjo', label: '나눔명조', native: 'Nanum Myeongjo', category: 'classic', scripts: ['ko'], uses: ALL_USES, weights: w(400, 700, 800), base: 'serif', load: 'eager', pkg: 'nanum-myeongjo', source: GF('Nanum Myeongjo'), license: OFL },
  { id: 'noto-serif', family: 'Noto Serif', label: 'Noto Serif', category: 'classic', scripts: ['latin'], uses: ALL_USES, weights: w(400, 600, 700), italic: true, base: 'serif', load: 'eager', pkg: 'noto-serif', source: GF('Noto Serif'), license: OFL },
  { id: 'eb-garamond', family: 'EB Garamond', label: 'EB Garamond', category: 'classic', scripts: ['latin'], uses: ALL_USES, weights: w(400, 700), italic: true, base: 'serif', load: 'eager', pkg: 'eb-garamond', source: GF('EB Garamond'), license: OFL },
  { id: 'source-serif-4', family: 'Source Serif 4', label: 'Source Serif 4', category: 'classic', scripts: ['latin'], uses: ALL_USES, weights: w(400, 700), italic: true, base: 'serif', load: 'eager', pkg: 'source-serif-4', source: GF('Source Serif 4'), license: OFL },
  { id: 'crimson-pro', family: 'Crimson Pro Variable', label: 'Crimson Pro', category: 'classic', scripts: ['latin'], uses: ALL_USES, weights: w(200, 300, 400, 500, 600, 700, 800, 900), axes: [{ tag: 'wght', name: '字重', min: 200, max: 900, default: 400 }], italic: true, base: 'serif', load: 'lazy', pkg: '@fontsource-variable/crimson-pro', source: GF('Crimson Pro'), license: OFL, note: '舊式書籍襯線，適合人文學術正文' },
  { id: 'libre-baskerville', family: 'Libre Baskerville', label: 'Baskerville', native: 'Libre Baskerville', category: 'classic', scripts: ['latin'], uses: HEADING, weights: w(400, 700), base: 'serif', load: 'eager', pkg: 'libre-baskerville', source: GF('Libre Baskerville'), license: OFL },

  /* ---------- 現代學術 ---------- */
  { id: 'noto-sans-tc', family: 'Noto Sans TC', label: '思源黑體（繁）', native: 'Noto Sans TC', category: 'modern', scripts: ['hant', 'hans', 'latin'], uses: ALL_USES, weights: w(300, 400, 500, 600, 700, 900), base: 'sans', load: 'eager', pkg: 'noto-sans-tc', source: GF('Noto Sans TC'), license: OFL },
  { id: 'noto-sans-sc', family: 'Noto Sans SC', label: '思源黑体（简）', native: 'Noto Sans SC', category: 'modern', scripts: ['hans', 'hant', 'latin'], uses: ALL_USES, weights: w(300, 400, 500, 600, 700, 900), base: 'sans', load: 'eager', pkg: 'noto-sans-sc', source: GF('Noto Sans SC'), license: OFL },
  { id: 'noto-sans-hk', family: 'Noto Sans HK', label: '思源黑體（港）', native: 'Noto Sans HK', category: 'modern', scripts: ['hant', 'latin'], uses: ALL_USES, weights: w(400, 700), base: 'sans', load: 'eager', pkg: 'noto-sans-hk', source: GF('Noto Sans HK'), license: OFL },
  { id: 'chiron-hei-hk', family: 'Chiron Hei HK Variable', label: '昭源黑體', native: 'Chiron Hei HK', category: 'modern', scripts: ['hant', 'latin'], uses: ALL_USES, weights: w(200, 300, 400, 500, 600, 700, 800, 900), axes: [{ tag: 'wght', name: '字重', min: 200, max: 900, default: 400 }], base: 'sans', load: 'lazy', pkg: 'chiron-hei-hk-webfont-truetype', source: { name: 'Chiron Fonts（tamcy）', url: 'https://github.com/chiron-fonts/chiron-hei-hk', version: '2.609' }, license: OFL, note: '以思源黑體為基礎、依香港字形標準調整的可變黑體' },
  { id: 'noto-sans-jp', family: 'Noto Sans JP', label: '源ノ角ゴシック', native: 'Noto Sans JP', category: 'modern', scripts: ['ja', 'latin'], uses: ALL_USES, weights: w(400, 700), base: 'sans', load: 'eager', pkg: 'noto-sans-jp', source: GF('Noto Sans JP'), license: OFL },
  { id: 'noto-sans-kr', family: 'Noto Sans KR', label: '본고딕', native: 'Noto Sans KR', category: 'modern', scripts: ['ko', 'latin'], uses: ALL_USES, weights: w(400, 700), base: 'sans', load: 'eager', pkg: 'noto-sans-kr', source: GF('Noto Sans KR'), license: OFL },
  { id: 'plex-sans-kr', family: 'IBM Plex Sans KR', label: 'IBM Plex Sans KR', category: 'modern', scripts: ['ko', 'latin'], uses: ALL_USES, weights: w(300, 400, 500, 600, 700), base: 'sans', load: 'lazy', pkg: '@fontsource/ibm-plex-sans-kr', source: GF('IBM Plex Sans KR'), license: OFL, note: 'IBM Plex 韓文版，理性的現代無襯線' },
  { id: 'noto-sans', family: 'Noto Sans', label: 'Noto Sans', category: 'modern', scripts: ['latin'], uses: ALL_USES, weights: w(400, 700), base: 'sans', load: 'eager', pkg: 'noto-sans', source: GF('Noto Sans'), license: OFL },
  { id: 'source-sans-3', family: 'Source Sans 3', label: 'Source Sans 3', category: 'modern', scripts: ['latin'], uses: ALL_USES, weights: w(400, 700), base: 'sans', load: 'eager', pkg: 'source-sans-3', source: GF('Source Sans 3'), license: OFL },
  { id: 'literata', family: 'Literata Variable', label: 'Literata', category: 'modern', scripts: ['latin'], uses: ALL_USES, weights: w(200, 300, 400, 500, 600, 700, 800, 900), axes: [{ tag: 'wght', name: '字重', min: 200, max: 900, default: 400 }, { tag: 'opsz', name: '光學尺寸', min: 7, max: 72, default: 14 }], italic: true, base: 'serif', load: 'lazy', pkg: '@fontsource-variable/literata', source: GF('Literata'), license: OFL, note: '為長篇閱讀設計的現代書籍襯線，含光學尺寸軸' },
  { id: 'huninn', family: 'Huninn', label: '粉圓', native: 'Huninn', category: 'modern', scripts: ['hant'], uses: HEADING, weights: w(400), base: 'sans', load: 'eager', pkg: 'huninn', source: GF('Huninn'), license: OFL },
  { id: 'qingke', family: 'ZCOOL QingKe HuangYou', label: '慶科黃油', native: 'ZCOOL QingKe HuangYou', category: 'modern', scripts: ['hans'], uses: DISPLAY, weights: w(400), base: 'sans', load: 'eager', pkg: 'zcool-qingke-huangyou', source: GF('ZCOOL QingKe HuangYou'), license: OFL },
  { id: 'black-han-sans', family: 'Black Han Sans', label: '검은고딕', native: 'Black Han Sans', category: 'modern', scripts: ['ko'], uses: DISPLAY, weights: w(400), base: 'sans', load: 'eager', pkg: 'black-han-sans', source: GF('Black Han Sans'), license: OFL },
  { id: 'ibm-plex-mono', family: 'IBM Plex Mono', label: 'IBM Plex Mono', category: 'modern', scripts: ['latin'], uses: ['flap', 'colophon'], weights: w(400, 500), base: 'sans', load: 'eager', pkg: 'ibm-plex-mono', source: GF('IBM Plex Mono'), license: OFL, note: '等寬（程式碼、編號）' },
  { id: 'chivo-mono', family: 'Chivo Mono', label: 'Chivo Mono', category: 'modern', scripts: ['latin'], uses: ['flap', 'colophon'], weights: w(400, 500, 800), base: 'sans', load: 'eager', pkg: 'chivo-mono', source: GF('Chivo Mono'), license: OFL },

  /* ---------- 人文典藏 ---------- */
  { id: 'chocolate', family: 'Chocolate Classical Sans', label: '朱古力黑體', native: 'Chocolate Classical Sans', category: 'heritage', scripts: ['hant'], uses: HEADING, weights: w(400), base: 'sans', load: 'eager', pkg: 'chocolate-classical-sans', source: GF('Chocolate Classical Sans'), license: OFL, note: '帶古籍筆意的黑體' },
  { id: 'xiaowei', family: 'ZCOOL XiaoWei', label: '站酷小薇', native: 'ZCOOL XiaoWei', category: 'heritage', scripts: ['hans'], uses: HEADING, weights: w(400), base: 'serif', load: 'eager', pkg: 'zcool-xiaowei', source: GF('ZCOOL XiaoWei'), license: OFL },
  { id: 'kaisei', family: 'Kaisei Decol', label: '解星裝飾', native: 'Kaisei Decol', category: 'heritage', scripts: ['ja'], uses: HEADING, weights: w(400, 700), base: 'serif', load: 'eager', pkg: 'kaisei-decol', source: GF('Kaisei Decol'), license: OFL },
  { id: 'gowun', family: 'Gowun Batang', label: '고운바탕', native: 'Gowun Batang', category: 'heritage', scripts: ['ko'], uses: ALL_USES, weights: w(400, 700), base: 'serif', load: 'eager', pkg: 'gowun-batang', source: GF('Gowun Batang'), license: OFL },
  { id: 'cormorant', family: 'Cormorant Garamond', label: 'Cormorant', native: 'Cormorant Garamond', category: 'heritage', scripts: ['latin'], uses: HEADING, weights: w(400, 700), base: 'serif', load: 'eager', pkg: 'cormorant-garamond', source: GF('Cormorant Garamond'), license: OFL },
  { id: 'playfair', family: 'Playfair Display', label: 'Playfair', native: 'Playfair Display', category: 'heritage', scripts: ['latin'], uses: HEADING, weights: w(400, 700, 900), base: 'serif', load: 'eager', pkg: 'playfair-display', source: GF('Playfair Display'), license: OFL },
  { id: 'cinzel', family: 'Cinzel', label: 'Cinzel', category: 'heritage', scripts: ['latin'], uses: DISPLAY, weights: w(400, 700, 900), base: 'serif', load: 'eager', pkg: 'cinzel', source: GF('Cinzel'), license: OFL },
  { id: 'dmserif', family: 'DM Serif Display', label: 'DM Serif', native: 'DM Serif Display', category: 'heritage', scripts: ['latin'], uses: DISPLAY, weights: w(400), base: 'serif', load: 'eager', pkg: 'dm-serif-display', source: GF('DM Serif Display'), license: OFL },

  /* ---------- 楷書手寫 ---------- */
  { id: 'wenkai', family: 'LXGW WenKai TC', label: '霞鶩文楷', native: 'LXGW WenKai TC', category: 'kai', scripts: ['hant', 'hans', 'latin'], uses: ALL_USES, weights: w(400, 700), base: 'serif', load: 'eager', pkg: 'lxgw-wenkai-tc', source: GF('LXGW WenKai TC'), license: OFL },
  { id: 'iansui', family: 'Iansui', label: '芫荽', native: 'Iansui', category: 'kai', scripts: ['hant'], uses: HEADING, weights: w(400), base: 'serif', load: 'eager', pkg: 'iansui', source: GF('Iansui'), license: OFL },
  { id: 'marker', family: 'LXGW Marker Gothic', label: '漫黑', native: '霞鶩漫黑', category: 'kai', scripts: ZH, uses: HEADING, weights: w(400), base: 'sans', load: 'eager', pkg: 'lxgw-marker-gothic', source: GF('LXGW Marker Gothic'), license: OFL },
  { id: 'yujisyuku', family: 'Yuji Syuku', label: '佑字肅', native: 'Yuji Syuku', category: 'kai', scripts: ['ja'], uses: HEADING, weights: w(400), base: 'serif', load: 'eager', pkg: 'yuji-syuku', source: GF('Yuji Syuku'), license: OFL },

  /* ---------- 書法藝術 ---------- */
  { id: 'masa', family: 'QJ Xingshu', label: '行書', native: '正風毛筆（改作 QJ Xingshu）', category: 'calli', scripts: ['hant'], uses: DISPLAY, weights: w(400), base: 'serif', load: 'eager', source: { name: 'max32002/masafont v2.1', url: 'https://github.com/max32002/masafont' }, license: OFL_RFN('QJ Xingshu', 'KouzanBrushFontGyousyo') },
  { id: 'bakudai', family: 'QJ Maobi', label: '毛筆', native: '莫大毛筆（改作 QJ Maobi）', category: 'calli', scripts: ['hant'], uses: DISPLAY, weights: w(400), base: 'serif', load: 'eager', source: { name: 'max32002/bakudaifont v1.49', url: 'https://github.com/max32002/bakudaifont' }, license: OFL_RFN('QJ Maobi', 'Bakudai') },
  { id: 'mashanzheng', family: 'Ma Shan Zheng', label: '馬善政楷', native: 'Ma Shan Zheng', category: 'calli', scripts: ['hans'], uses: DISPLAY, weights: w(400), base: 'serif', load: 'eager', pkg: 'ma-shan-zheng', source: GF('Ma Shan Zheng'), license: OFL },
  { id: 'longcang', family: 'Long Cang', label: '龍藏', native: 'Long Cang', category: 'calli', scripts: ['hans'], uses: DISPLAY, weights: w(400), base: 'serif', load: 'eager', pkg: 'long-cang', source: GF('Long Cang'), license: OFL, note: '僅簡體字形' },
  { id: 'zhimang', family: 'Zhi Mang Xing', label: '志莽行書', native: 'Zhi Mang Xing', category: 'calli', scripts: ['hans'], uses: DISPLAY, weights: w(400), base: 'serif', load: 'eager', pkg: 'zhi-mang-xing', source: GF('Zhi Mang Xing'), license: OFL, note: '僅簡體字形' },
  { id: 'liujian', family: 'Liu Jian Mao Cao', label: '劉建毛草', native: 'Liu Jian Mao Cao', category: 'calli', scripts: ['hans'], uses: DISPLAY, weights: w(400), base: 'serif', load: 'eager', pkg: 'liu-jian-mao-cao', source: GF('Liu Jian Mao Cao'), license: OFL, note: '僅簡體字形' },
  { id: 'nanumbrush', family: 'Nanum Brush Script', label: '나눔붓', native: 'Nanum Brush Script', category: 'calli', scripts: ['ko'], uses: DISPLAY, weights: w(400), base: 'serif', load: 'eager', pkg: 'nanum-brush-script', source: GF('Nanum Brush Script'), license: OFL },

  /* ---------- 國際多語言 ---------- */
  { id: 'amiri', family: 'Amiri', label: 'Amiri', native: 'أميري', category: 'world', scripts: ['arabic', 'latin'], uses: ALL_USES, weights: w(400, 700), italic: true, base: 'serif', dir: 'rtl', load: 'lazy', pkg: '@fontsource/amiri', source: GF('Amiri'), license: OFL, note: '古典納斯赫體阿拉伯文書籍字體（右到左）' },
  ...worldEntries(),
  ...REGISTRY_FONTS,
];

/** 多語言字族：既有本站字體資源中適合獨立排印者可選用；符號及其他未開放字族保留補字用途。 */
function worldEntries(): LibraryFont[] {
  const list: [string, FontScript, FontUse[] | null, number[]][] = [
    ['Noto Naskh Arabic', 'arabic', ALL_USES, [400, 700]],
    ['Noto Sans Arabic', 'arabic', ALL_USES, [400, 700]],
    ['Noto Serif Hebrew', 'hebrew', ALL_USES, [400, 700]],
    ['Noto Sans Hebrew', 'hebrew', ALL_USES, [400, 700]],
    ['Noto Sans Syriac', 'other', null, [400, 700]],
    ['Noto Serif Devanagari', 'deva', ALL_USES, [400, 700]],
    ['Noto Sans Devanagari', 'deva', ALL_USES, [400, 700]],
    ['Noto Sans Bengali', 'beng', ALL_USES, [400, 700]],
    ['Noto Sans Gurmukhi', 'indic', null, [400, 700]],
    ['Noto Sans Gujarati', 'indic', null, [400, 700]],
    ['Noto Sans Tamil', 'taml', ALL_USES, [400, 700]],
    ['Noto Sans Telugu', 'indic', null, [400, 700]],
    ['Noto Sans Kannada', 'indic', null, [400, 700]],
    ['Noto Sans Malayalam', 'mlym', ALL_USES, [400, 700]],
    ['Noto Sans Sinhala', 'indic', null, [400, 700]],
    ['Noto Serif Thai', 'sea', ALL_USES, [400, 700]],
    ['Noto Sans Thai', 'sea', ALL_USES, [400, 700]],
    ['Noto Sans Lao', 'sea', null, [400, 700]],
    ['Noto Sans Khmer', 'khmr', ALL_USES, [400, 700]],
    ['Noto Sans Myanmar', 'mymr', ALL_USES, [400, 700]],
    ['Noto Serif Tibetan', 'tibt', ALL_USES, [400, 700]],
    ['Noto Sans Mongolian', 'other', null, [400]],
    ['Noto Sans Yi', 'other', null, [400]],
    ['Noto Sans Georgian', 'other', null, [400, 700]],
    ['Noto Sans Armenian', 'other', null, [400, 700]],
    ['Noto Sans Ethiopic', 'other', null, [400, 700]],
    ['Noto Sans Math', 'other', null, [400]],
    ['Noto Sans Symbols 2', 'other', null, [400]],
  ];
  const groups: Partial<Record<FontScript,FontScript>> = { deva:'indic', beng:'indic', taml:'indic', mlym:'indic', khmr:'sea', mymr:'sea', tibt:'other' };
  return list.map(([family, script, uses, weights]) => ({
    id: family.toLowerCase().replace(/ /g, '-'), family, label: family, category: 'world' as const, scripts: groups[script] ? [script,groups[script]!] : [script],
    uses: uses ?? [], fallbackOnly: !uses, weights, base: family.includes('Serif') || family.includes('Naskh') ? 'serif' as const : 'sans' as const,
    dir: script === 'arabic' || script === 'hebrew' ? 'rtl' as const : undefined,
    load: 'eager' as const, pkg: family.toLowerCase().replace(/ /g, '-'), source: GF(family), license: OFL,
  }));
}

const BY_ID = new Map(FONT_LIBRARY.map((f) => [f.id, f]));
const BY_FAMILY = new Map(FONT_LIBRARY.map((f) => [f.family, f]));
export const libraryFont = (id: string | undefined): LibraryFont | undefined => (id ? BY_ID.get(id) : undefined);
export const libraryFontByFamily = (family: string): LibraryFont | undefined => BY_FAMILY.get(family);
export const isLibraryFontId = (v: unknown): v is string => typeof v === 'string' && BY_ID.has(v);

/* ---------------- 自訂字體 ID ---------------- */

/** 自訂字體 ID：custom: 加檔案雜湊前 16 碼（同一個檔案只存一次）。 */
export const CUSTOM_PREFIX = 'custom:';
export const isCustomFontId = (v: unknown): v is string => typeof v === 'string' && /^custom:[0-9a-f]{8,40}$/.test(v);
/** 自訂字體在 CSS 裡的字族名稱（不用使用者給的名稱，避免撞名或含特殊字元）。 */
export const customFamily = (id: string) => `PSG Custom ${id.slice(CUSTOM_PREFIX.length)}`;
/** 書稿可存的字體 ID：字體庫或自訂字體。 */
export const isFontId = (v: unknown): v is string => isLibraryFontId(v) || isCustomFontId(v);

/** 字體 ID → CSS 字族名稱。 */
export function familyOf(id: string): string | undefined {
  if (isCustomFontId(id)) return customFamily(id);
  return BY_ID.get(id)?.family;
}

/* ---------------- 字重與可變軸 ---------------- */

/** 實際有的字重中最接近 w 的一個（可變字體在軸範圍內取整百），避免瀏覽器假加粗。 */
export function snapToWeights(w0: number, weights: number[], axis?: FontAxis): number {
  if (axis) return Math.min(axis.max, Math.max(axis.min, Math.round(w0 / 100) * 100));
  if (!weights.length) return w0;
  return weights.reduce((a, b) => (Math.abs(b - w0) < Math.abs(a - w0) ? b : a));
}

/** wght 以外的可變軸寫成 font-variation-settings（wght 由 font-weight 控制，不重複寫）。 */
export function variationSettings(axes: Record<string, number> | undefined, def?: FontAxis[]): string | undefined {
  if (!axes) return undefined;
  const parts = Object.entries(axes)
    .filter(([tag, v]) => tag !== 'wght' && /^[a-zA-Z0-9]{4}$/.test(tag) && Number.isFinite(v))
    .map(([tag, v]) => {
      const a = def?.find((x) => x.tag === tag);
      const val = a ? Math.min(a.max, Math.max(a.min, v)) : v;
      return `"${tag}" ${Math.round(val * 100) / 100}`;
    });
  return parts.length ? parts.join(', ') : undefined;
}

/* ---------------- 篩選 ---------------- */

export interface FontQuery {
  text?: string;
  category?: FontCategory | 'all' | 'favorites';
  script?: FontScript | 'all';
  use?: FontUse | 'all';
  favorites?: ReadonlySet<string>;
}

/** 字體瀏覽器的搜尋與篩選（字體庫部分；自訂字體由呼叫端併入）。 */
export function searchLibrary(q: FontQuery, list: LibraryFont[] = FONT_LIBRARY): LibraryFont[] {
  const t = q.text?.trim().toLowerCase();
  return list.filter((f) => {
    if (f.fallbackOnly) return false;
    if (q.category === 'favorites') { if (!q.favorites?.has(f.id)) return false; }
    else if (q.category && q.category !== 'all' && f.category !== q.category) return false;
    if (q.script && q.script !== 'all' && !f.scripts.includes(q.script)) return false;
    if (q.use && q.use !== 'all' && !f.uses.includes(q.use)) return false;
    if (t && ![f.label, f.native ?? '', f.family, f.note ?? '', f.id].some((s) => s.toLowerCase().includes(t))) return false;
    return true;
  });
}

/** 授權五項是否都允許（網頁部署、再分發、子集化、PDF 內嵌、商用）。 */
export const licenseOk = (l: FontLicense) => l.commercial && l.web && l.redistribute && l.subset && l.pdfEmbed;

/* ---------------- 元素字體設定 ---------------- */

/** 一個元素的字體：字體庫 ID 或自訂字體 ID（custom:…），可另指定實際字重與可變軸。 */
export interface SlotFont {
  font: string;
  /** Exact content identity for versioned online references. */
  onlinePin?: OnlineFontPin;
  weight?: number;
  /** 可變軸（wght 以外，例如 opsz）的值 */
  axes?: Record<string, number>;
}

/** 讀檔：只收字體庫或自訂字體 ID；字重 100–1000、可變軸為四字元標記。 */
export function parseSlotFont(raw: unknown): SlotFont | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  if (!isFontId(r.font) && !isOnlineFontId(r.font)) return undefined;
  const s: SlotFont = { font: r.font };
  if(isOnlineFontId(s.font)){
    const pin=parseOnlineFontPin(r.onlinePin);
    if(pin)s.onlinePin=pin;
    // Preserve unresolved IDs; never silently erase the requested font.
  }
  if (typeof r.weight === 'number' && Number.isFinite(r.weight)) s.weight = Math.round(Math.min(1000, Math.max(100, r.weight)));
  if (r.axes && typeof r.axes === 'object') {
    const axes: Record<string, number> = {};
    for (const [tag, v] of Object.entries(r.axes as Record<string, unknown>)) if (/^[a-zA-Z0-9]{4}$/.test(tag) && typeof v === 'number' && Number.isFinite(v)) axes[tag] = v;
    if (Object.keys(axes).length) s.axes = axes;
  }
  return s;
}

/** 正文可獨立選字的頁面（正文本身走 fontFaces 的字體角色）。 */
export type InteriorSlot = 'titlePage' | 'colophon';
export type InteriorFontSlots = Partial<Record<InteriorSlot, SlotFont>>;
export function parseInteriorSlots(raw: unknown): InteriorFontSlots | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: InteriorFontSlots = {};
  for (const k of ['titlePage', 'colophon'] as const) {
    const s = parseSlotFont((raw as Record<string, unknown>)[k]);
    if (s) out[k] = s;
  }
  return Object.keys(out).length ? out : undefined;
}
