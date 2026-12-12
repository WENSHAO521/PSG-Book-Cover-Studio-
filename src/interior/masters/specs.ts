/**
 * 正文模板的排印規格（毫米、點）：樣張庫與組版引擎共用的唯一來源。
 * 2026-12-03 起為「全球 10 大出版國」十款。
 */

export type FontRole = 'serif' | 'serif-light' | 'sans' | 'kai';

export interface MasterSpec {
  id: string;
  /** 成品尺寸 寬×高 mm */
  trim: [number, number];
  /** 天頭、地腳、訂口、切口 mm（奇偶頁鏡像） */
  m: { t: number; b: number; i: number; o: number };
  body: { font: FontRole; size: number; lead: number };
  head: FontRole;
  /** 欄：1 單欄；2 雙欄；side 正文＋切口旁註欄；aside 主欄＋案例側欄 */
  cols: 1 | 2 | 'side' | 'aside';
  /** 旁註／側欄寬 mm（cols 為 side / aside 時） */
  sideW?: number;
  gutter?: number;
  color: '黑白' | '雙色' | '彩色';
  accent: string;
  accent2?: string;
  ink: string;
  folio: 'bottom-outer' | 'bottom-center' | 'top-outer';
  rh: 'rule' | 'quiet' | 'grid' | 'none';
  toc: 'leaders' | 'grid' | 'quiet' | 'chart';
  book: string;
  chapter: { label: string; num: string; title: string; titleLines?: string[]; en?: string; abstract?: string; epigraph?: string };
  sections: [string, string, string];
  /** 設計決策紀錄：概念圖無法辨識之處依出版規則補充 */
  decisions: string[];
  /** 研究參照（排印原理，不複製） */
  refs: string[];
  /** 常規母版用的章首構圖參數（特色母版各自寫在 main.ts） */
  layout?: Layout;
  /** 側欄方塊標題（cols 為 aside 時） */
  asideTitle?: string;
  /** 專業圖文對頁左頁：chart 統計圖；art 插畫圖版（指定 ARTS 編號） */
  figure?: { kind: 'chart' } | { kind: 'art'; art: string; caption: string; h: number };
  /** 額外的 CSS class，用於標題、書眉等細部 */
  tone?: string;
  /** 頁下注（每頁重新編號）時的注號：圈碼 ①②（預設），或英式符號 * † ‡ § */
  noteMarks?: 'circled' | 'symbols';
}

export type LayoutKind = 'bottom-art' | 'band' | 'giant' | 'object' | 'split' | 'dark' | 'corner' | 'circle' | 'disc' | 'english' | 'top-art' | 'torii';
export interface Layout {
  kind: LayoutKind;
  /** 插畫編號（ARTS） */
  art?: string;
  /** 插畫高（mm），或色帶寬 */
  size?: number;
  /** 色帶內容：純色或插畫 */
  band?: 'solid' | 'art';
  /** 色帶內反白直書文字 */
  bandText?: string;
  /** 大數字樣式 */
  numFont?: 'serif' | 'sans' | 'light';
  /** 深色章首頁（滿版底色，文字反白） */
  dark?: boolean;
}

const D = (spec: MasterSpec) => spec;

export const SPECS: Record<string, MasterSpec> = {
  'psg-cn-gb': D({
    id: 'psg-cn-gb', trim: [148, 210], m: { t: 20, b: 19, i: 19, o: 16 },
    body: { font: 'serif', size: 10, lead: 17.5 }, head: 'sans', cols: 1, color: '雙色',
    accent: '#9e1b1b', ink: '#1e1b18', folio: 'bottom-center', rh: 'rule', toc: 'leaders',
    book: '「十五五」規劃綱要學習輔導讀本', chapter: { label: '第一章', num: '一', title: '「十五五」時期的歷史方位與發展環境' },
    sections: ['第一節　深刻認識戰略機遇與風險挑戰', '一、國際環境', '（一）'],
    layout: { kind: 'giant', size: 0 },
    decisions: [
      '大 32 開（148×210），版心偏寬，每行約 32 字，適合政策讀本與輔導讀物。',
      '書眉文武雙線（上粗下細），編章標題居中黑體，編號紅色；頁碼居中「— 17 —」。',
      '規劃原文專欄：淺米底、上下紅色雙線，專欄名在左上；重點強調用紅色左豎線淺底。',
      '頁下注：版心 1/3 寬的分隔線、圈碼①②每頁重新編號（GB/T 7714 慣例）。',
    ],
    refs: ['人民出版社、中共中央黨校出版社的政策讀本版式', 'GB/T 7714 參考文獻著錄規則'],
  }),
  'psg-tw-wenku': D({
    id: 'psg-tw-wenku', trim: [148, 210], m: { t: 20, b: 20, i: 18, o: 11 },
    body: { font: 'serif', size: 9.5, lead: 18 }, head: 'kai', cols: 'side', sideW: 28, gutter: 5, color: '雙色',
    accent: '#9e2a2b', ink: '#26211d', folio: 'bottom-outer', rh: 'quiet', toc: 'quiet',
    book: '近代思想的轉折', chapter: { label: '第一章', num: '一', title: '思想的連續與斷裂' },
    sections: ['第一節　問題的提出', '一、方法', '（一）'],
    layout: { kind: 'giant', size: 0 },
    decisions: [
      '25 開人文書：正文欄靠訂口，切口留 28 mm 旁註欄，注釋〔註 1〕排在引用處同一高度，免去翻到頁底。',
      '章名、序跋標題用楷體；右上角一枚朱砂直書書籤標，寫本頁所屬（目錄、序、第一章）。',
      '暖米色紙感、行距 1.9 倍，疏朗耐讀。',
    ],
    refs: ['聯經、允晨人文書的楷體標題與朱色點題', 'Tufte 式旁註版面'],
  }),
  'psg-jp-bunko': D({
    id: 'psg-jp-bunko', trim: [148, 210], m: { t: 20, b: 18, i: 18, o: 16 },
    body: { font: 'serif', size: 10, lead: 19 }, head: 'sans', cols: 1, color: '雙色',
    accent: '#23439b', ink: '#1c1917', folio: 'bottom-outer', rh: 'rule', toc: 'leaders',
    book: '東亞的書籍文化', chapter: { label: '第一章', num: '一', title: '縱書的傳統' },
    sections: ['第一節　版面的由來', '一、行與字', '（一）'],
    layout: { kind: 'giant', size: 0 },
    decisions: [
      '預設由右至左直排、右翻；章題在版心上方，藍色細線界欄；章號反白小方塊。',
      '注號＊1、章末或頁下注；改橫排時為「白書」樣式，注 1) 頁下注。',
      '阿拉伯數字、頁碼一律縱中橫。',
    ],
    refs: ['岩波新書、中公新書的縱組版面', 'JIS X 4051 日文排版規則'],
  }),
  'psg-kr-essay': D({
    id: 'psg-kr-essay', trim: [152, 225], m: { t: 22, b: 24, i: 20, o: 18 },
    body: { font: 'serif', size: 10, lead: 18 }, head: 'sans', cols: 1, color: '雙色',
    accent: '#334155', ink: '#18181b', folio: 'bottom-outer', rh: 'quiet', toc: 'grid',
    book: '城市的呼吸', chapter: { label: '第一章', num: '01', title: '安靜的街道' },
    sections: ['第一節　觀察', '一、步行', '（一）'],
    layout: { kind: 'top-art', art: 'K04-essay-window', size: 0 },
    decisions: [
      '新國版（152×225）。章首頁上方約 45% 留白，章號與章名沉到下方，是韓國現代人文書的標誌構圖；留白處可放自己的圖。',
      '方框與目錄用莫蘭迪冷灰色塊、不加框線；標題黑體、正文明朝。',
      '注號 1) 2)，頁下以短線分隔。',
    ],
    refs: ['문학동네、민음사人文書的沉底章首', '韓國學術論文 각주 規範'],
  }),
  'psg-uk-penguin': D({
    id: 'psg-uk-penguin', trim: [156, 234], m: { t: 22, b: 30, i: 19, o: 25 },
    body: { font: 'serif', size: 10.5, lead: 17.5 }, head: 'serif', cols: 1, color: '雙色',
    accent: '#7c2d12', ink: '#1f1d1a', folio: 'bottom-center', rh: 'quiet', toc: 'quiet', noteMarks: 'symbols',
    book: '古典的回聲', chapter: { label: '第一章', num: 'I', title: '傳統與現代' },
    sections: ['第一節　問題', '一、文本', '（一）'],
    layout: { kind: 'giant', size: 0 },
    decisions: [
      'Royal Octavo（156×234），全書嚴格中軸對稱：書眉、章題、節題、頁碼都居中。',
      '書眉疏排小號，章號以字距拉開；首段首字下沉；節與節之間以 ❧ 花飾分隔。',
      '頁下注用 * † ‡ § 符號（每頁重新起算），分隔線通欄極細。',
    ],
    refs: ['英國人文經典書系的中軸版面', 'Jan Tschichold 為英國平裝書制定的排印規則'],
  }),
  'psg-us-chicago': D({
    id: 'psg-us-chicago', trim: [152, 229], m: { t: 18, b: 20, i: 17, o: 11 },
    body: { font: 'serif', size: 10, lead: 16.5 }, head: 'sans', cols: 'side', sideW: 38, gutter: 5, color: '雙色',
    accent: '#1e3a8a', ink: '#111827', folio: 'bottom-outer', rh: 'rule', toc: 'leaders',
    book: '政策分析導論', chapter: { label: '第一章', num: '1', title: '問題界定與證據' },
    sections: ['第一節　政策問題', '一、指標', '（一）'],
    layout: { kind: 'giant', size: 0 },
    decisions: [
      '6×9 英寸。主欄約七成、切口側欄約三成，注釋自動排成旁註（Sidenotes），與引用處同高。',
      '章題、節題黑體，上方 3pt 粗黑頂線；政策要點框深藍左粗線淺藍底。',
      '書眉與頁碼小號黑體、字距拉開。',
    ],
    refs: ['美國智庫政策報告的側注版面', 'The Chicago Manual of Style 注釋規則'],
  }),
  'psg-de-bauhaus': D({
    id: 'psg-de-bauhaus', trim: [148, 210], m: { t: 19.5, b: 39, i: 13, o: 26 },
    body: { font: 'sans', size: 9.5, lead: 16.5 }, head: 'sans', cols: 1, color: '雙色',
    accent: '#c81e1e', ink: '#141413', folio: 'bottom-outer', rh: 'rule', toc: 'grid',
    book: '形式與功能', chapter: { label: '第一章', num: '1', title: '比例的秩序' },
    sections: ['第一節　網格', '一、版心', '（一）'],
    layout: { kind: 'giant', size: 0 },
    decisions: [
      'DIN A5。訂口:天頭:切口:地腳＝2:3:4:6（13:19.5:26:39 mm），版心偏向訂口與天頭。',
      '黑體正文、左齊右不齊；編號與頁碼用等寬比例的大號阿拉伯數字，紅色豎條標示重點。',
      '目錄以 01 02 大號編號起頭，不用引線。',
    ],
    refs: ['Jan Tschichold《新版式》的非對稱版面', '包浩斯印刷工坊的紅黑雙色'],
  }),
  'psg-fr-gallimard': D({
    id: 'psg-fr-gallimard', trim: [140, 205], m: { t: 20, b: 27, i: 16, o: 22 },
    body: { font: 'serif-light', size: 10, lead: 17.5 }, head: 'serif', cols: 1, color: '雙色',
    accent: '#9f2b23', ink: '#24211e', folio: 'bottom-center', rh: 'quiet', toc: 'quiet',
    book: '文字的秩序', chapter: { label: '第一章', num: '一', title: '書寫與記憶' },
    sections: ['第一節　問題的提出', '一、文本', '（一）'],
    layout: { kind: 'giant', size: 0 },
    decisions: [
      '140×205 文學開本。全書不用任何框、底色與粗線，只靠字級、字距、斜體與留白建立層次。',
      '書眉斜體居中；章號小字紅色疏排，章名細宋居中；強調句用法式引號 « » 包住、斜體。',
      '頁下注分隔線只有欄寬 1/4、極細；頁碼斜體居中。',
    ],
    refs: ['法國文學叢書的純字排版面', 'Imprimerie nationale《Lexique des règles typographiques》'],
  }),
  'psg-ch-swiss': D({
    id: 'psg-ch-swiss', trim: [170, 240], m: { t: 16, b: 18, i: 16, o: 12 },
    body: { font: 'sans', size: 9.5, lead: 15.5 }, head: 'sans', cols: 'side', sideW: 40, gutter: 6, color: '雙色',
    accent: '#e11d48', ink: '#18181b', folio: 'bottom-outer', rh: 'grid', toc: 'grid',
    book: '網格系統', chapter: { label: '第一章', num: '01', title: '模組與座標' },
    sections: ['第一節　八欄', '一、模組', '（一）'],
    layout: { kind: 'giant', size: 0 },
    decisions: [
      '170×240 八欄網格：正文六欄，切口兩欄放注釋 [01]、圖說與座標，有注時自動排成旁註。',
      '章首巨大紅色編號 01，章名粗黑體靠左；節題上一條粗黑線。',
      '重點框深炭灰反白；書眉、頁碼小號等寬感黑體。',
    ],
    refs: ['Josef Müller-Brockmann《平面設計中的網格系統》', 'Lars Müller Publishers 的網格書'],
  }),
  'psg-se-nordic': D({
    id: 'psg-se-nordic', trim: [165, 220], m: { t: 24, b: 26, i: 20, o: 20 },
    body: { font: 'serif', size: 10, lead: 18.5 }, head: 'sans', cols: 1, color: '雙色',
    accent: '#1f513b', ink: '#1e2923', folio: 'bottom-outer', rh: 'quiet', toc: 'grid',
    book: '森林與人', chapter: { label: '第一章', num: '01', title: '光與季節' },
    sections: ['第一節　北方', '一、森林', '（一）'],
    layout: { kind: 'giant', size: 0 },
    decisions: [
      '165×220 方正開本，四邊寬留白，版面像空氣一樣輕。',
      '鼠尾草綠圓角色塊放方框與目錄條目；章號、編號用膠囊形標籤。',
      '頁下注不用分隔線，只以留白和 01 02 膠囊編號區隔。',
    ],
    refs: ['北歐設計書的大留白與柔和色塊', 'Norstedts、Gyldendal 的現代人文書'],
  }),
  'psg-cn-songya': D({
    id: 'psg-cn-songya', trim: [170, 240], m: { t: 22, b: 24, i: 20, o: 18 },
    body: { font: 'serif', size: 10, lead: 18.5 }, head: 'serif', cols: 1, color: '彩色',
    accent: '#5f8f5a', accent2: '#cfe5e0', ink: '#26251f', folio: 'bottom-outer', rh: 'quiet', toc: 'quiet',
    book: '晴窗讀畫', chapter: { label: '第一章', num: '一', title: '窗前的一幅小景' },
    sections: ['第一節　看畫的距離', '一、留白', '（一）'],
    layout: { kind: 'band', band: 'solid', size: 52, bandText: '第一章' },
    decisions: [
      '16 開（170×240）圖文書，正文宋體 10 pt、行距 1.85，四邊留白寬，給名畫插圖留位置。',
      '章首頁：切口一側一條滿高的綠色色帶，章號白字直書在色帶上；章名細宋靠在色帶旁，帶下方可放自己的圖。',
      '扉頁整頁薄荷青，書名細宋大字直排深玉綠；目錄、方框用淡青底、不加框線；節號與注號綠色。',
    ],
    refs: ['2026-12-10 使用者上傳的圖文書內頁版式（只取扉頁、目錄、章首頁的構圖與配色）', '宋畫圖錄的留白與綠青設色'],
  }),
  // 邊距、字級由 gujiFit(朱絲單邊, 170×240) 算出：行距＝界行寬 12 mm（縮放 0.98），版心在切口一側
  'psg-cn-guji': D({
    id: 'psg-cn-guji', trim: [170, 240], m: { t: 18.82, b: 14.02, i: 15.45, o: 36.74 },
    body: { font: 'serif', size: 23.52, lead: 33.4 }, head: 'serif', cols: 1, color: '雙色',
    accent: '#b3322b', ink: '#1d1b18', folio: 'bottom-outer', rh: 'quiet', toc: 'quiet',
    book: '山居雜記', chapter: { label: '卷一', num: '一', title: '山居雜記卷之一' },
    sections: ['春', '一', '（一）'],
    layout: { kind: 'giant', size: 0 },
    decisions: [
      '直排大字本：行距等於界行寬，字身約佔行寬七成；每頁一個半葉版框，文字一行一欄落在欄線之間。',
      '版框、欄線、單雙邊、半葉行數、界行寬、版框高、中縫寬、象鼻高與粗、魚尾方向與數量、黑白魚尾、版框顏色都可調；四款預設取自使用者的版式參數表。',
      '版心放在切口一側（現代裝訂每頁一個完整版心）；書名直書在上魚尾下，葉碼在下方。整葉版框另可匯出，給線裝書用。',
      '卷題與正文同字級另起一行；注釋排在卷末。',
    ],
    refs: ['2026-12-11 使用者上傳的四張古籍版式參數表（只取數值）', '宋元刻本的版框、界行與版心形制'],
  }),
  'psg-cn-yian': D({
    id: 'psg-cn-yian', trim: [185, 260], m: { t: 26, b: 26, i: 22, o: 18 },
    body: { font: 'serif', size: 10, lead: 18 }, head: 'kai', cols: 1, color: '雙色',
    accent: '#9a5b2e', accent2: '#f4ece1', ink: '#23201c', folio: 'bottom-outer', rh: 'quiet', toc: 'leaders',
    book: '杏林醫案選', chapter: { label: '', num: '', title: '從肝論治失眠案', abstract: '某某醫院中醫科　某某' },
    sections: ['一、病例資料', '（一）', '1.'],
    layout: { kind: 'giant', size: 0 },
    decisions: [
      '16 開（185×260）醫案集：每篇醫案章題與正文同頁，題目楷書大字，上方一抹原創的淡墨山水。',
      '作者與單位一行小字放在題目下；節題「一、二、三」赭色，前面一個小墨點。',
      '處方用藥：圓角細框，藥名與劑量排成四欄；按語、體會用淺赭底。',
      '書眉不畫線，頁碼放在書腳外側並帶書名。',
    ],
    refs: ['2026-12-11 使用者上傳的中醫案例集內頁（只取構圖與配色，插圖與題字都另做）', '中醫醫案的「病例資料—診治經過—按語」體例'],
  }),
};
