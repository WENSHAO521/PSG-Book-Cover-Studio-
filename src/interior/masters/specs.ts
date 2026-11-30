/**
 * 48 款母版的排印規格（毫米、點）：樣張庫與組版引擎共用的唯一來源。
 * 第一批 11 款寫在這裡，其餘 37 款在 specs2.ts。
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

import { SPECS2 } from './specs2';

export const SPECS: Record<string, MasterSpec> = {
  'psg-wenheng': {
    id: 'psg-wenheng', trim: [170, 240], m: { t: 23, b: 22, i: 23, o: 19 },
    body: { font: 'serif', size: 10.5, lead: 19.11 }, head: 'serif', cols: 1, color: '雙色',
    accent: '#963d34', ink: '#252a28', folio: 'bottom-outer', rh: 'rule', toc: 'leaders',
    book: '制度與地方社會', chapter: { label: '第一章', num: '一', title: '制度文本的形成', titleLines: ['制度文本的', '形成'], abstract: '本章考察制度文本從起草、討論到修訂的過程，說明條文如何在地方情境中被解釋與調適。' },
    sections: ['第一節　起草與討論', '一、問題的提出', '（一）文本與行動'],
    decisions: [
      '概念圖章首在左頁、正文在右頁：沿用為「章首對頁」構圖；章首頁不印書眉與頁碼（暗碼），符合專著慣例。',
      '章名改為宋體 700、22 pt 兩行；章號用朱色 11 pt 疏排，朱色只用在章號、短線與印章三處，正文全黑以便單色印刷。',
      'Universal HTML 正文版心：天頭 23、地腳 22、訂口 23、切口 19 mm；實際字數與行數由稿件及字體量測決定。',
      'Universal R2：衡線、雙面菱格、朱色幾何印記，純 CSS，無固定文字。',
    ],
    refs: ['中國「最美的書」歷屆學術類獲獎書的朱墨雙色章首與宋體章名', '大學出版社專著的對稱版心與章首暗碼慣例'],
  },
  'psg-jingwei': {
    id: 'psg-jingwei', trim: [170, 240], m: { t: 20, b: 23, i: 18, o: 14 },
    body: { font: 'serif', size: 10, lead: 17 }, head: 'sans', cols: 'side', sideW: 30, gutter: 5, color: '雙色',
    accent: '#c43b2c', accent2: '#2f3a45', ink: '#18191b', folio: 'top-outer', rh: 'grid', toc: 'grid',
    book: '制度與地方社會', chapter: { label: '第一章', num: '01', title: '制度文本的形成', en: 'Chapter One', abstract: '制度如何在地方情境中被解釋與調適：一個「文本—行動—結構」的分析框架。' },
    sections: ['1.1　起草與討論', '1.1.1　問題的提出', '文本與行動'],
    decisions: [
      '概念圖左上特大「01」、粗黑章名、下緣深灰色帶：色帶改為承載真實的章內目錄（ChapterMiniToc），不放裝飾假字。',
      '12 欄模組網格：正文佔 8 欄（約 30 字），切口 3 欄為旁註欄（MarginalNote），腳註改排旁註，閱讀時不必跳到頁底。',
      '標題用思源黑體 700，正文宋體；朱色只用在章號與節號，去色後靠「大數字＋旁註欄」仍可辨識。',
      '書眉與頁碼同列在頁頂，對齊網格第一欄與切口欄。',
    ],
    refs: ['瑞士國際主義排印的模組網格（Müller-Brockmann 網格系統的原理）', 'Open Book Publishers、UCL Press 開放取用專著的旁註與章內目錄做法'],
  },
  'psg-qingxu': {
    id: 'psg-qingxu', trim: [148, 210], m: { t: 24, b: 27, i: 20, o: 20 },
    body: { font: 'serif-light', size: 10, lead: 19 }, head: 'serif', cols: 1, color: '雙色',
    accent: '#a8343a', ink: '#252423', folio: 'bottom-center', rh: 'quiet', toc: 'quiet',
    book: '山水之間', chapter: { label: '第一章', num: '一', title: '觀物與自省', epigraph: '心遠地自偏。\n——樣張示意題辭' },
    sections: ['一　物與我', '觀看的方式', ''],
    decisions: [
      '概念圖梅枝自左上斜出、章名沉到版心中部：章名定在成品高 52% 處（下沉約 82 mm）。',
      '窄開本 148×210，正文思源宋體 300（細）、10 pt／19 pt，行距 1.9，比學術版疏朗。',
      '書眉置中、無線、疏排 0.3 em；頁碼置中，形成安靜的閱讀節奏。',
      '梅枝為 PSG 程序插畫 A17（多折枝幹、新條、五瓣花）；去插畫後靠下沉章名與大留白仍可辨識。',
    ],
    refs: ['日本武藏野美術大學書籍設計案例中的人文書下沉章首與疏排書眉', '字無字等華文設計工作室的散文、人文書排印節奏'],
  },
  'psg-ink-landscape': {
    id: 'psg-ink-landscape', trim: [165, 235], m: { t: 24, b: 27, i: 22, o: 21 },
    body: { font: 'serif', size: 10.5, lead: 20 }, head: 'kai', cols: 1, color: '雙色',
    accent: '#a3262a', ink: '#1e1e1e', folio: 'bottom-center', rh: 'quiet', toc: 'quiet',
    book: '山中問答', chapter: { label: '第一章', num: '一', title: '緒論', epigraph: '山不在高，雲生其間；\n水不在深，月在其中。\n——樣張示意題辭' },
    sections: ['一　山水作為方法', '觀看與體會', ''],
    decisions: [
      '概念圖大幅水墨山水佔左頁上三分之二：插畫區 0–62% 滿版出血，章名在下方留白中央。',
      '章名用霞鶩文楷，正文用思源宋體；朱色僅一枚小印。',
      '圖文交替：每章安排一幅水墨跨頁（ImageSpread），跨頁中縫避開主體。',
    ],
    refs: ['中國「最美的書」文學與藝術類的水墨跨頁與留白節奏', '傳統畫冊的題跋排印（楷體小字、豎排落款）'],
  },
  'psg-huizhou': {
    id: 'psg-huizhou', trim: [170, 240], m: { t: 22, b: 25, i: 20, o: 12 },
    body: { font: 'serif', size: 10, lead: 18 }, head: 'serif', cols: 'side', sideW: 28, gutter: 5, color: '雙色',
    accent: '#8c6a43', accent2: '#1f2328', ink: '#1f2328', folio: 'bottom-outer', rh: 'rule', toc: 'leaders',
    book: '粉牆黛瓦：徽州村落與地方社會', chapter: { label: '第一章', num: '一', title: '村落空間與宗族秩序', abstract: '以村落平面、祠堂與民居的空間關係，說明宗族組織如何塑造地方秩序。' },
    sections: ['第一節　水口與村落格局', '一、選址的考量', '（一）水系'],
    decisions: [
      '概念圖為四組階梯馬頭牆斜向排列：改以「五疊式馬頭牆正立面測繪線圖」呈現，帶尺寸線與比例尺，屬建築測繪圖語彙，是正當的向量圖。',
      '線圖為 PSG 原創示意，數值為樣張示意，不代表任何實測建築。',
      '切口留 28 mm 旁註欄（外側旁註），正文 30 字，接近傳統版心比例。',
      '墨、灰白、淡赭三色；淡赭只用在線圖輔助線與節號。',
    ],
    refs: ['建築著作的測繪圖版排法（圖版編號、比例尺、圖名）', '地方史著作的外側旁註體例'],
  },
  'psg-dunhuang': {
    id: 'psg-dunhuang', trim: [185, 260], m: { t: 24, b: 27, i: 22, o: 22 },
    body: { font: 'serif', size: 10, lead: 18 }, head: 'serif', cols: 1, color: '彩色',
    accent: '#a4472f', accent2: '#2e5b78', ink: '#221a16', folio: 'bottom-outer', rh: 'rule', toc: 'chart',
    book: '絲路藝術考', chapter: { label: '第一章', num: '一', title: '藻井的形制與流變', abstract: '從斗四套疊到團花藻井，考察窟頂裝飾的形制演變及其圖像來源。' },
    sections: ['第一節　斗四套疊', '一、形制的定義', '（一）名稱'],
    decisions: [
      '概念圖左頁為滿版壁畫風格插畫：章首改用深赭分隔頁＋向量藻井紋樣（幾何紋樣宜用向量），滿版壁畫插畫移到圖版頁。',
      '壁畫風格插畫必須是 PSG 原創插畫，圖說標明「原創插畫，非文物照片」，絕不冒充考古圖像。',
      '深色與淺色分隔頁交替；深色頁正式印刷需四色疊印，黑白版改為淺底線框。',
    ],
    refs: ['MetPublications 藝術圖錄的圖版頁、作品資料欄與圖說層級', '文物圖錄的藏品資料著錄格式（編號、年代、材質、尺寸）'],
  },
  'psg-maritime': {
    id: 'psg-maritime', trim: [185, 260], m: { t: 22, b: 25, i: 20, o: 18 },
    body: { font: 'serif', size: 9.5, lead: 16.5 }, head: 'serif', cols: 2, gutter: 6, color: '雙色',
    accent: '#b5483a', accent2: '#1d3557', ink: '#16202e', folio: 'bottom-outer', rh: 'rule', toc: 'leaders',
    book: '海路與港市', chapter: { label: '第一章', num: '一', title: '季風、航線與港口網絡', abstract: '以航海圖、港口志與海關記錄，重建近代東亞海域的航線網絡。' },
    sections: ['第一節　季風與航期', '一、航期的計算', ''],
    decisions: [
      '概念圖為大浪插畫：浪改為雕版式透視浪線（A44）放在圖版頁；章首改用向量「羅盤玫瑰＋恆向線網＋經緯網」，這是古典海圖的正當向量語彙。',
      '章名放在海圖常見的「圖題框」（cartouche）中，雙線框。',
      '正文雙欄，9.5 pt，欄距 6 mm；圖可跨欄。',
    ],
    refs: ['古典波特蘭海圖（portolan chart）的恆向線網與羅盤玫瑰構成', '海洋史著作的地圖圖例與圖文雙欄'],
  },
  'psg-cosmic': {
    id: 'psg-cosmic', trim: [185, 260], m: { t: 22, b: 25, i: 22, o: 20 },
    body: { font: 'serif', size: 10, lead: 17.5 }, head: 'sans', cols: 1, color: '彩色',
    accent: '#3d6fb6', accent2: '#0b1a33', ink: '#141821', folio: 'bottom-outer', rh: 'grid', toc: 'grid',
    book: '星辰與算法', chapter: { label: 'CHAPTER', num: '01', title: '觀測、模型與預測', abstract: '從天體觀測到機器學習：科學模型如何在資料與理論之間建立可檢驗的預測。' },
    sections: ['1.1　觀測的精度', '誤差的來源', ''],
    decisions: [
      '概念圖深藍滿版星空、星座連線、紫色星雲山脊：星點、坐標網與軌道用向量（天球圖本就是向量語彙）；星雲為程序插畫 A45（分形噪聲星雲＋紫色稜線），放在圖版頁。',
      '星組連線為原創示意，不代表真實星座。',
      '深色章首頁與白底正文交替；正文白底黑字，公式與圖解用深藍。',
    ],
    refs: ['OpenStax 天文學、物理教材的公式與圖解排法', '科普圖書的深色圖版頁與白底正文交替節奏'],
  },
  'psg-urban': {
    id: 'psg-urban', trim: [200, 260], m: { t: 20, b: 23, i: 20, o: 14 },
    body: { font: 'serif', size: 9.5, lead: 16 }, head: 'sans', cols: 'aside', sideW: 50, gutter: 6, color: '雙色',
    accent: '#d2552b', accent2: '#4f565d', ink: '#1a1c1e', folio: 'bottom-outer', rh: 'grid', toc: 'grid',
    book: '城市與社會', chapter: { label: '第一章', num: '01', title: '高密度城市的公共空間', abstract: '比較四座高密度城市的公共空間供給，討論規劃制度與日常使用之間的落差。' },
    sections: ['1.1　密度與可達性', '空間供給的衡量', ''],
    decisions: [
      '概念圖為灰色城市天際線：程序插畫 A46 以三層建築、樓層線與晨霧表現空氣透視。',
      '不對稱雙欄：主欄約 33 字＋右側 50 mm 案例側欄（ResearchBox），側欄用黑體 8 pt。',
      '訊號橙只用在章號、節號與資料重點。',
    ],
    refs: ['城市研究與建築著作的不對稱雙欄、跨欄圖片', '智庫報告的案例側欄與資料重點'],
  },
  'psg-creative-arts': {
    id: 'psg-creative-arts', trim: [210, 270], m: { t: 18, b: 22, i: 20, o: 16 },
    body: { font: 'sans', size: 9.5, lead: 16 }, head: 'sans', cols: 'aside', sideW: 56, gutter: 8, color: '彩色',
    accent: '#e0783a', accent2: '#5d4b8c', ink: '#1c1c1c', folio: 'bottom-outer', rh: 'grid', toc: 'grid',
    book: '形式與色彩', chapter: { label: '第一章', num: '1', title: '色彩的關係', abstract: '色彩從不單獨存在：本章討論並置、疊合與比例如何改變我們對顏色的感知。' },
    sections: ['1.1　並置', '比例與面積', ''],
    decisions: [
      '概念圖為橙、紫、灰大圓弧疊合：幾何抽象構成本身就是向量藝術語彙，章首以原創構成（色面疊印 multiply）呈現；圖版頁另有第二幅構成 A47。',
      '自由文字網格：正文窄欄＋大幅圖像欄；作品資料用獨立圖錄頁（作者、年代、媒材、尺寸、收藏）。',
      '全黑體，章名 900 字重特大。',
    ],
    refs: ['Stiftung Buchkunst、D&AD 書籍設計獲獎藝術書的自由網格與大幅跨頁', '展覽圖錄的作品資料著錄'],
  },
  'psg-natural-sciences': {
    id: 'psg-natural-sciences', trim: [190, 250], m: { t: 22, b: 25, i: 20, o: 18 },
    body: { font: 'serif', size: 10, lead: 17.5 }, head: 'serif', cols: 1, color: '雙色',
    accent: '#3f6b4e', accent2: '#8aa58a', ink: '#1b241e', folio: 'bottom-outer', rh: 'rule', toc: 'leaders',
    book: '葉的形態學', chapter: { label: '第一章', num: '一', title: '葉脈與葉形', en: 'Folia et Venae', abstract: '從葉序、葉形到脈序，建立描述與分類葉片形態的基本術語。' },
    sections: ['第一節　脈序的類型', '一、羽狀脈', ''],
    decisions: [
      '概念圖左頁滿版綠葉特寫：程序插畫 A48 以真實葉脈結構（中肋、羽狀側脈、網狀細脈）生成葉片特寫。',
      '標本頁採模組化圖譜：圖版＋標本標籤（學名、採集地、日期、編號）＋比例尺。',
      '學名一律斜體，依命名法規排印。',
    ],
    refs: ['植物誌與博物圖譜的圖版、標本標籤與分類索引體例', '自然科普圖書的模組化圖文'],
  },
  ...SPECS2,
};
