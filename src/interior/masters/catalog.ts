/**
 * PSG Editorial Masters：48 款母版總目錄（第一階段，美術樣張庫用）。
 *
 * - `id` 一律加 `psg-` 前綴。2026-11-27 起 48 款母版取代原有 40 款正文模板。
 * - `legacy` 列出對應的舊模板：舊書稿開啟時換成第一個列出該舊 ID 的母版並套用新預設值；
 *   第一個橫排舊 ID 也是正文細部（表格、方框）沿用的排印底層，直排書用第一個 v- 舊 ID。
 * - `stage` 標記這款在第一階段的進度：sample = 已做完整樣張待美術審閱；planned = 待審閱通過後製作。
 */

export type SeriesId = 'classic' | 'modern' | 'humanities' | 'international' | 'eastasia' | 'applied' | 'signature';

export const SERIES: { id: SeriesId; no: string; name: string; en: string }[] = [
  { id: 'classic', no: '一', name: '經典學術', en: 'Classic Scholarship' },
  { id: 'modern', no: '二', name: '現代理性', en: 'Modern Rational' },
  { id: 'humanities', no: '三', name: '人文典藏', en: 'Humanities Collection' },
  { id: 'international', no: '四', name: '國際學術', en: 'International Scholarship' },
  { id: 'eastasia', no: '五', name: '東亞精排', en: 'East Asian Typography' },
  { id: 'applied', no: '六', name: '專業應用', en: 'Professional & Applied' },
  { id: 'signature', no: '特', name: '特色出版', en: 'Signature Editions' },
];

export interface CatalogEntry {
  no: number;
  id: string;
  name: string;
  sub: string;
  en: string;
  series: SeriesId;
  /** 概念圖要點（逐款讀圖所得，見 docs/masters/concept-mapping.md） */
  concept: string;
  /** 對應的舊模板 ID（遷移與排印底層） */
  legacy: string[];
  stage: 'sample' | 'planned';
}

const E = (no: number, id: string, name: string, sub: string, en: string, series: SeriesId, concept: string, legacy: string[], stage: CatalogEntry['stage'] = 'planned'): CatalogEntry => ({ no, id: `psg-${id}`, name, sub, en, series, concept, legacy, stage });

export const CATALOG: CatalogEntry[] = [
  E(1, 'wenheng', '文衡', '典雅雲山', 'Wenheng · Classic Mountains', 'classic', '左頁章首：朱色小章號、宋體重字兩行章名，下三分之一朱墨雙色淡山；右頁正文起排，書眉細線', ['classic'], 'sample'),
  E(2, 'yunzhang', '雲章', '中式典範', 'Yunzhang · Chinese Canon', 'classic', '訂口一側深青直條，條內反白直書；下方淺色圓形紋樣；章名宋體', ['guji', 'v-classic', 'v-guji', 'v-commentary']),
  E(3, 'shuyuan', '書院', '傳統文獻', 'Shuyuan · Academy Texts', 'classic', '米白底、章名下圓形框內文人庭院小景；考據式密排', ['annotated', 'critical']),
  E(4, 'jinshi', '金石', '簡潔篆意', 'Jinshi · Stone & Bronze', 'classic', '訂口側灰黑拓片紋理細條，其餘克制；文字網格嚴謹', ['compact']),
  E(5, 'jingshi', '經世', '政策研究', 'Jingshi · Policy Studies', 'classic', '朱紅特大「01」章號，訂口朱紅細條；理性構圖', ['report', 'legal']),
  E(6, 'gezhi', '格致', '理論學術', 'Gezhi · Theory', 'classic', '淡藍山水在左下，訂口淡藍細條，章名深藍', ['german']),
  E(7, 'boya-research', '博雅', '綜合研究', 'Boya · General Research', 'classic', '素雅淡墨山與傳統紋樣在下緣，均衡版心', ['classic']),
  E(8, 'xueyuan', '學苑', '大學出版社', 'Xueyuan · University Press', 'classic', '訂口深藍寬條、下方古典學術建築深藍線描', ['thesis']),
  E(9, 'jingwei', '經緯', '現代網格', 'Jingwei · Modern Grid', 'modern', '左上特大「01」、粗黑章名靠左、下緣深灰色帶承載小字資訊；不對稱', ['modern', 'swiss'], 'sample'),
  E(10, 'lixing', '理性', '極簡學術', 'Lixing · Minimal', 'modern', '純文字，單一大「1」，訂口極細深色線，大留白', ['mono', 'german']),
  E(11, 'shuju', '數據', '研究報告', 'Shuju · Data Report', 'modern', '訂口深藍直向色帶、章名深藍、資料密集', ['journal', 'swiss']),
  E(12, 'guancha', '觀察', '智庫研究', 'Guancha · Think Tank', 'modern', '暖灰與金棕，訂口金棕條，下方淡圓弧', ['thinktank']),
  E(13, 'lunzheng', '論證', '分析型', 'Lunzheng · Analytical', 'modern', '左半頁深藍滿版分隔塊，章號反白；分析型', ['governance']),
  E(14, 'celue', '策略', '政策設計', 'Celue · Policy Design', 'modern', '幾何網格與藍色斜向塊在下緣，制度框架', ['governance', 'report']),
  E(15, 'pinggu', '評估', '指標體系', 'Pinggu · Indicators', 'modern', '左側朱紅細點陣漸散，章號朱紅', ['economics']),
  E(16, 'moxing', '模型', '實證研究', 'Moxing · Empirical Models', 'modern', '線框立方體（幾何模型）置於章名上方，章名細黑', ['economics', 'science']),
  E(17, 'qingxu', '清序', '東方人文', 'Qingxu · Eastern Humanities', 'humanities', '左上朱色梅枝斜出，章名沉到版心中部，大量留白', ['literary', 'airy'], 'sample'),
  E(18, 'modian', '墨典', '書香風雅', 'Modian · Ink Classics', 'humanities', '雙線古籍版框、版心魚尾與朱印，宋體正文及楷體目錄', ['ink']),
  E(19, 'yaji', '雅集', '文人書風', 'Yaji · Literati', 'humanities', '左側墨竹兩三枝，章名在竹旁', ['literary', 'poetry']),
  E(20, 'cangshu', '藏書', '典籍新編', 'Cangshu · Rare Books', 'humanities', '訂口深朱紅寬條帶傳統紋樣，典藏感', ['scroll', 'annals']),
  E(21, 'fengwu', '風物', '文化地理', 'Fengwu · Cultural Geography', 'humanities', '下半頁山川圖版（水墨寫實），章名在上', ['annals']),
  E(22, 'boya-humanities', '博雅', '通識人文', 'Boya · Liberal Arts', 'humanities', '左上淡紫花枝，章名下移', ['nordic']),
  E(23, 'shiyi', '詩意', '文學研究', 'Shiyi · Literary Studies', 'humanities', '訂口古典植物紋樣條（米色），章名居中', ['poetry', 'v-poetry']),
  E(24, 'shilun', '史論', '歷史敘事', 'Shilun · Historical Narrative', 'humanities', '下緣古建築（屋頂）水墨插畫，章號朱色', ['annals']),
  E(25, 'collegiate', 'Collegiate', '經典英式', 'Collegiate · Classic English', 'international', '「Chapter 1」紅色斜體、黑色小章名；純文字', ['western', 'british']),
  E(26, 'english-humanities', '英式人文', 'English Humanities', 'English Humanities', 'international', '深藍「Chapter 1」，章名兩行，下緣藍色淡山', ['british']),
  E(27, 'english-theory', '英式理論', 'English Theory', 'English Theory', 'international', '大號紅色數字「1」，克制文字構圖', ['german', 'british']),
  E(28, 'modern-academic', 'Modern Academic', '現代國際風', 'Modern Academic', 'international', '藍色幾何弧帶與直向細條，不對稱', ['american', 'interdisciplinary']),
  E(29, 'comparative', 'Comparative', '比較研究', 'Comparative Studies', 'international', '藍色「Chapter 1」、副題斜體；比較矩陣', ['american']),
  E(30, 'global-studies', 'Global Studies', '全球研究', 'Global Studies', 'international', '點陣世界地圖佔上半頁', ['interdisciplinary']),
  E(31, 'interdisciplinary', 'Interdisciplinary', '跨學科融合', 'Interdisciplinary', 'international', '流線（等高線式）網格佔下半頁', ['interdisciplinary']),
  E(32, 'international', 'International', '國際綜合', 'International', 'international', '線描地球儀與淡山，國際論文集', ['journal']),
  E(33, 'hexu', '和序', '日式學術', 'Waxu · Japanese Scholarly', 'eastasia', '朱色細直線＋下方朱色鳥居式建築小景；橫直兩用', ['japanese', 'v-academic', 'v-literary']),
  E(34, 'dongya', '東亞', '漢和融合', 'Dongya · Sino-Japanese', 'eastasia', '左上梅枝（朱），漢和對讀', ['japanese']),
  E(35, 'fengya', '風雅', '日式簡約', 'Fuga · Japanese Minimal', 'eastasia', '淡金色大圓（日輪）在章名上方，窄開本', ['nordic']),
  E(36, 'chosonhak', '朝鮮學', '韓式學術', 'Korean Studies', 'eastasia', '下緣韓式傳統建築屋頂', ['classic']),
  E(37, 'yanxiu', '研修', '培訓教材', 'Yanxiu · Training', 'applied', '訂口綠色色帶，章名下有括號副題；知識模組', ['textbook']),
  E(38, 'keji', '科技', '科技人文', 'Keji · Science & Society', 'applied', '左頁深藍滿版、下緣波狀流線光點', ['tech', 'science', 'medical']),
  E(39, 'shengtai', '生態', '綠色發展', 'Shengtai · Ecology', 'applied', '左上綠葉水彩，綠色政策', ['kids']),
  E(40, 'zonghe', '綜合', '應用創新', 'Zonghe · Applied Innovation', 'applied', '下緣淡紫幾何山形', ['magazine']),
  E(41, 'ink-landscape', '水墨意境', 'Ink Landscape', 'Ink Landscape', 'signature', '左頁上三分之二大幅水墨山水，章名「第一章 緒論」楷意居中偏下', ['ink'], 'sample'),
  E(42, 'huizhou', '徽派書韻', 'Huizhou Heritage', 'Huizhou Heritage', 'signature', '四組階梯馬頭牆自左上斜向右下，白牆黛瓦', ['annals'], 'sample'),
  E(43, 'dunhuang', '敦煌典藏', 'Dunhuang Collection', 'Dunhuang Collection', 'signature', '左頁滿版壁畫風格插畫（赭紅石青），無文字', ['annals'], 'sample'),
  E(44, 'maritime', '海洋文明', 'Maritime Civilization', 'Maritime Civilization', 'signature', '左頁大浪插畫（靛藍），浪花捲起', ['report'], 'sample'),
  E(45, 'cosmic', '星空科技', 'Cosmic Science', 'Cosmic Science', 'signature', '左頁深藍滿版星空，星座連線，下緣紫色星雲山脊，章名反白', ['science'], 'sample'),
  E(46, 'urban', '城市與社會', 'Urban Society', 'Urban Society', 'signature', '左頁下三分之二灰色城市天際線（高樓群）', ['governance'], 'sample'),
  E(47, 'creative-arts', '藝術文創', 'Creative Arts', 'Creative Arts', 'signature', '左頁滿版抽象色塊：橙、紫、灰的大圓弧疊合', ['magazine', 'mono'], 'sample'),
  E(48, 'natural-sciences', '自然科學', 'Natural Sciences', 'Natural Sciences', 'signature', '左頁滿版綠色葉片特寫，葉脈清晰', ['kids', 'science'], 'sample'),
];
