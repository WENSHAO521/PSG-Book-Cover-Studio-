import type { EditorialStylePreset, PropDef, StyleKind } from './types';
import { MASTER } from './types';

/**
 * 樣式註冊中心：所有內建子樣式的唯一清單。ID 一經發佈就不再改動；舊版設定經 legacy 對應到這裡。
 * 只登錄真的能排出來的樣式；後續階段的樣式在實作時才加入，不放佔位項目。
 */

export const KIND_LABEL: Record<StyleKind, string> = {
  part: '編首頁', chapter: '章首頁', section: '節標題', subhead: '次級標題', toc: '目錄', matter: '特殊頁面',
  running: '頁眉頁腳', numbering: '編號', paragraph: '段落樣式', character: '字元樣式', object: '圖表與物件',
};

/** 各類子樣式共有的屬性與系統預設值（最底層）。 */
export const KIND_PROPS: Partial<Record<StyleKind, Record<string, PropDef>>> = {
  part: {
    align: { type: 'enum', default: 'center', options: ['start', 'center', 'end'], label: '標題對齊' },
    top: { type: 'number', default: 33, min: 5, max: 80, unit: '%', label: '標題起始位置（版心高）' },
    rule: { type: 'bool', default: true, label: '分隔線' },
    folio: { type: 'bool', default: false, label: '印頁碼' },
  },
  chapter: {
    align: { type: 'enum', default: 'center', options: ['start', 'center', 'end'], label: '標題對齊' },
    top: { type: 'number', default: 28, min: 5, max: 85, unit: '%', label: '標題起始位置（頁高）' },
    rule: { type: 'bool', default: true, label: '分隔線' },
    image: { type: 'enum', default: 'top', options: ['top', 'bottom', 'side', 'background'], label: '圖片位置' },
  },
  toc: {
    leader: { type: 'enum', default: 'dots', options: ['dots', 'line', 'none'], label: '引導線' },
    folio: { type: 'enum', default: 'right', options: ['right', 'after', 'left'], label: '頁碼位置' },
    columns: { type: 'enum', default: '1', options: ['1', '2'], label: '欄數' },
    bilingual: { type: 'bool', default: false, label: '雙語目錄' },
  },
  numbering: {
    format: { type: 'enum', default: 'auto', options: ['auto', 'cn', 'cn-plain', 'cn-upper', 'arabic', 'pad2', 'pad3', 'roman', 'chapter', 'CHAPTER', 'bilingual', 'custom', 'none'], label: '章號格式' },
    pattern: { type: 'text', default: '第{cn}章', label: '自訂格式' },
    prefix: { type: 'text', default: '', label: '前綴' },
    suffix: { type: 'text', default: '', label: '後綴' },
    start: { type: 'number', default: 1, min: 0, max: 999, label: '起始號' },
    reset: { type: 'enum', default: 'book', options: ['book', 'volume', 'part'], label: '重新起算' },
    heading: { type: 'enum', default: 'auto', options: ['auto', 'cn', 'decimal', 'none'], label: '節標題編號' },
  },
};

const P = (p: EditorialStylePreset) => p;

/** Phase 1：把既有的編首頁版式與通用章首構圖登錄成正式 ID（外觀不變，只是有了穩定 ID 與繼承）。 */
export const PRESETS: EditorialStylePreset[] = [
  P({ id: 'PART-01', kind: 'part', schema: 1, name: { 'zh-Hant': '典序', 'zh-Hans': '典序', en: 'Classic' }, design: '經典學術式：編名置中於版心三分之一處', suits: ['學術專著', '研究報告'], recommended: ['psg-cn-gb', 'psg-tw-wenku', 'psg-uk-penguin'], defaults: { align: 'center', top: 33 }, legacy: [{ field: 'partStyle', value: 'center' }] }),
  P({ id: 'PART-02', kind: 'part', schema: 1, name: { 'zh-Hant': '開卷', 'zh-Hans': '开卷', en: 'Open' }, design: '大留白獨立首頁：編名貼近天頭，其下整頁留白', suits: ['人文', '文學'], recommended: ['psg-fr-gallimard', 'psg-se-nordic'], defaults: { align: 'center', top: 8 }, legacy: [{ field: 'partStyle', value: 'top' }] }),
  P({ id: 'PART-03', kind: 'part', schema: 1, name: { 'zh-Hant': '經緯', 'zh-Hans': '经纬', en: 'Grid' }, design: '現代網格式：編名佔上半頁，以細線分隔，編首語接排在下半頁', suits: ['社會科學', '教材'], recommended: ['psg-ch-swiss', 'psg-us-chicago'], defaults: { align: 'center', top: 12 }, legacy: [{ field: 'partStyle', value: 'half' }] }),
  P({ id: 'PART-05', kind: 'part', schema: 1, name: { 'zh-Hant': '界域', 'zh-Hans': '界域', en: 'Numeral' }, design: '大型數字式：超大編號壓在編名之上，靠左', suits: ['教材', '知識讀本'], recommended: ['psg-de-bauhaus', 'psg-ch-swiss'], defaults: { align: 'start', top: 22, rule: false }, legacy: [{ field: 'partStyle', value: 'number' }] }),
  P({ id: 'PART-08', kind: 'part', schema: 1, name: { 'zh-Hant': '星序', 'zh-Hans': '星序', en: 'Offset' }, design: '現代非對稱式：編名靠左，下接通欄長線', suits: ['設計', '跨學科'], recommended: ['psg-us-chicago', 'psg-kr-essay'], defaults: { align: 'start', top: 32 }, legacy: [{ field: 'partStyle', value: 'left' }] }),

  P({ id: 'PART-04', kind: 'part', schema: 1, name: { 'zh-Hant': '墨章', 'zh-Hans': '墨章', en: 'Ink' }, design: '東方典藏式：楷體編名、朱色方印式編號，上下大幅留白', suits: ['文史', '古籍整理', '藝術'], recommended: ['psg-tw-wenku', 'psg-jp-bunko'], defaults: { align: 'center', top: 30, rule: false }, limits: { vertical: '直排書沿用母版直排設計' } }),
  P({ id: 'PART-06', kind: 'part', schema: 1, name: { 'zh-Hant': '重華', 'zh-Hans': '重华', en: 'Frame' }, design: '框線裝飾式：編號與編名收在雙線框內，居中', suits: ['典藏版', '紀念文集'], recommended: ['psg-cn-gb', 'psg-uk-penguin'], defaults: { align: 'center', top: 30 }, limits: { vertical: '直排書沿用母版直排設計' } }),
  P({ id: 'PART-07', kind: 'part', schema: 1, name: { 'zh-Hant': '山河', 'zh-Hans': '山河', en: 'Landscape' }, design: '圖文融合式：上半頁放編首圖（沒有圖時是淡色底面），編名排在下半頁', suits: ['圖文書', '地理', '藝術'], recommended: ['psg-kr-essay', 'psg-se-nordic'], defaults: { align: 'start', top: 58 }, limits: { vertical: '直排書沿用母版直排設計' } }),

  P({ id: 'CH-01', kind: 'chapter', opening: 'center', schema: 1, name: { 'zh-Hant': '文衡', 'zh-Hans': '文衡', en: 'Wenheng' }, design: '經典學術居中式', suits: ['學術專著'], recommended: ['psg-cn-gb', 'psg-tw-wenku'], defaults: { align: 'center', top: 30 }, limits: { vertical: '直排書沿用母版直排章首' }, legacy: [{ field: 'chapterStyle.kind', value: 'center' }] }),
  P({ id: 'CH-03', kind: 'chapter', opening: 'number', schema: 1, name: { 'zh-Hant': '數章', 'zh-Hans': '数章', en: 'Numeral' }, design: '大型數字式', suits: ['教材', '知識讀本'], recommended: ['psg-de-bauhaus', 'psg-ch-swiss'], defaults: { align: 'start', top: 24, rule: false }, limits: { vertical: '直排書沿用母版直排章首' }, legacy: [{ field: 'chapterStyle.kind', value: 'number' }] }),
  P({ id: 'CH-04', kind: 'chapter', opening: 'left', schema: 1, name: { 'zh-Hant': '分野', 'zh-Hans': '分野', en: 'Rule' }, design: '橫線分隔式：章名靠左，下接分隔線', suits: ['社會科學', '研究報告'], recommended: ['psg-us-chicago', 'psg-uk-penguin'], defaults: { align: 'start', top: 28 }, limits: { vertical: '直排書沿用母版直排章首' }, legacy: [{ field: 'chapterStyle.kind', value: 'left' }] }),
  P({ id: 'CH-07', kind: 'chapter', opening: 'band', schema: 1, name: { 'zh-Hant': '界標', 'zh-Hans': '界标', en: 'Tab' }, design: '側邊標記式：切口色帶印章號，章首獨佔一頁', suits: ['教材', '工具書'], recommended: ['psg-se-nordic', 'psg-kr-essay'], defaults: { align: 'start', top: 34 }, limits: { vertical: '直排書沿用母版直排章首' }, legacy: [{ field: 'chapterStyle.kind', value: 'band' }] }),
  P({ id: 'CH-11', kind: 'chapter', opening: 'image-top', schema: 1, name: { 'zh-Hant': '映章', 'zh-Hans': '映章', en: 'Image' }, design: '圖文融合式：章首圖片在上、下、側邊或滿版底圖', suits: ['圖文書', '藝術'], recommended: ['psg-kr-essay', 'psg-fr-gallimard'], defaults: { align: 'start', top: 50, image: 'top' }, limits: { vertical: '直排書沿用母版直排章首' },
    legacy: [{ field: 'chapterStyle.kind', value: 'image-top' }, { field: 'chapterStyle.kind', value: 'image-bottom' }, { field: 'chapterStyle.kind', value: 'image-side' }, { field: 'chapterStyle.kind', value: 'background' }] }),
  P({ id: 'CH-02', kind: 'chapter', opening: 'left', schema: 1, name: { 'zh-Hant': '簡序', 'zh-Hans': '简序', en: 'Minimal' }, design: '現代極簡式：小字章號加寬字距，章名細體大字，無線條', suits: ['人文社科', '現代學術'], recommended: ['psg-se-nordic', 'psg-ch-swiss'], defaults: { align: 'start', top: 30, rule: false }, limits: { vertical: '直排書沿用母版直排設計' } }),
  P({ id: 'CH-05', kind: 'chapter', opening: 'left', schema: 1, name: { 'zh-Hant': '經界', 'zh-Hans': '经界', en: 'Asymmetric' }, design: '左右非對稱式：大號章號佔左欄，章名靠右欄底對齊，下接通欄線', suits: ['設計', '跨學科', '研究報告'], recommended: ['psg-ch-swiss', 'psg-de-bauhaus'], defaults: { align: 'start', top: 26 }, limits: { vertical: '直排書沿用母版直排設計' } }),
  P({ id: 'CH-06', kind: 'chapter', opening: 'center', schema: 1, name: { 'zh-Hant': '雅典', 'zh-Hans': '雅典', en: 'Classical' }, design: '居中典藏式：章號夾在兩段短線之間，章名加寬字距，下接雙線', suits: ['文學', '古典學', '典藏版'], recommended: ['psg-uk-penguin', 'psg-fr-gallimard'], defaults: { align: 'center', top: 30 }, limits: { vertical: '直排書沿用母版直排設計' } }),
  P({ id: 'CH-08', kind: 'chapter', opening: 'center', schema: 1, name: { 'zh-Hant': '方章', 'zh-Hans': '方章', en: 'Framed' }, design: '框線裝飾式：章號與章名收在細雙線框內', suits: ['典藏版', '紀念文集'], recommended: ['psg-cn-gb', 'psg-tw-wenku'], defaults: { align: 'center', top: 28, rule: false }, limits: { vertical: '直排書沿用母版直排設計' } }),
  P({ id: 'CH-09', kind: 'chapter', opening: 'block', schema: 1, name: { 'zh-Hant': '深序', 'zh-Hans': '深序', en: 'Block' }, design: '大面積色塊式：上半頁整片重點色，章號章名反白；可疊章首圖', suits: ['教材', '報告', '圖文書'], recommended: ['psg-us-chicago', 'psg-kr-essay'], defaults: { align: 'start', top: 14, rule: false }, limits: { vertical: '直排書沿用母版直排設計' } }),
  P({ id: 'CH-10', kind: 'chapter', opening: 'center', schema: 1, name: { 'zh-Hant': '墨韻', 'zh-Hans': '墨韵', en: 'Ink' }, design: '東方留白式：朱色方印式章號，楷體章名，大量留白', suits: ['文史', '藝術', '散文'], recommended: ['psg-tw-wenku', 'psg-jp-bunko'], defaults: { align: 'center', top: 36, rule: false }, limits: { vertical: '直排書沿用母版直排設計' } }),
  P({ id: 'CH-12', kind: 'chapter', opening: 'center', schema: 1, name: { 'zh-Hant': '書典', 'zh-Hans': '书典', en: 'Traditional' }, design: '傳統書籍式：章名上下文武雙線，楷體章號', suits: ['古籍整理', '文史', '學術專著'], recommended: ['psg-cn-gb', 'psg-tw-wenku'], defaults: { align: 'center', top: 30, rule: false }, limits: { vertical: '直排書沿用母版直排設計' } }),
  P({ id: 'SEC-01', kind: 'section', schema: 1, name: { 'zh-Hant': '正序', 'zh-Hans': '正序', en: 'Standard' }, design: '標準學術標題：黑體加粗，章節號與標題同行', suits: [], recommended: [], defaults: {}, limits: { vertical: '直排書沿用母版直排設計' } }),
  P({ id: 'SEC-02', kind: 'section', schema: 1, name: { 'zh-Hant': '微界', 'zh-Hans': '微界', en: 'Hairline' }, design: '細橫線標題：標題下方一道細線貫通版心', suits: [], recommended: [], defaults: {}, limits: { vertical: '直排書沿用母版直排設計' } }),
  P({ id: 'SEC-03', kind: 'section', schema: 1, name: { 'zh-Hant': '側序', 'zh-Hans': '側序', en: 'Side rule' }, design: '左側豎線：重點色粗豎線標示節的開始', suits: [], recommended: [], defaults: {}, limits: { vertical: '直排書沿用母版直排設計' } }),
  P({ id: 'SEC-04', kind: 'section', schema: 1, name: { 'zh-Hant': '知章', 'zh-Hans': '知章', en: 'Index' }, design: '數字索引：節號放大成重點色數字，標題接在右側', suits: [], recommended: [], defaults: {}, limits: { vertical: '直排書沿用母版直排設計' } }),
  P({ id: 'SEC-05', kind: 'section', schema: 1, name: { 'zh-Hant': '雅標', 'zh-Hans': '雅標', en: 'Centered' }, design: '居中標題：加寬字距，下接短飾線', suits: [], recommended: [], defaults: {}, limits: { vertical: '直排書沿用母版直排設計' } }),
  P({ id: 'SEC-06', kind: 'section', schema: 1, name: { 'zh-Hant': '方序', 'zh-Hans': '方序', en: 'Tag' }, design: '邊框標籤：節號收在細線框標籤裡，不加底色', suits: [], recommended: [], defaults: {}, limits: { vertical: '直排書沿用母版直排設計' } }),
  P({ id: 'SEC-07', kind: 'section', schema: 1, name: { 'zh-Hant': '墨標', 'zh-Hans': '墨標', en: 'Ink' }, design: '東方傳統：楷體標題，朱色節號獨立一行居中', suits: [], recommended: [], defaults: {}, limits: { vertical: '直排書沿用母版直排設計' } }),
  P({ id: 'SEC-08', kind: 'section', schema: 1, name: { 'zh-Hant': '經標', 'zh-Hans': '經標', en: 'Grid' }, design: '網格對齊：節號佔固定懸掛欄，上方粗線通欄', suits: [], recommended: [], defaults: {}, limits: { vertical: '直排書沿用母版直排設計' } }),
  P({ id: 'SEC-09', kind: 'section', schema: 1, name: { 'zh-Hant': '層序', 'zh-Hans': '層序', en: 'Scale' }, design: '分層字級：大號細體節號與粗體標題基線對齊', suits: [], recommended: [], defaults: {}, limits: { vertical: '直排書沿用母版直排設計' } }),
  P({ id: 'SEC-10', kind: 'section', schema: 1, name: { 'zh-Hant': '清簡', 'zh-Hans': '清簡', en: 'Plain' }, design: '無裝飾極簡：與正文同字體加粗，不著色', suits: [], recommended: [], defaults: {}, limits: { vertical: '直排書沿用母版直排設計' } }),
  P({ id: 'SUB-01', kind: 'subhead', schema: 1, name: { 'zh-Hant': '標準學術式', 'zh-Hans': '標準學術式', en: 'Standard' }, design: '黑體加粗，比正文略大', suits: [], recommended: [], defaults: {}, limits: { vertical: '直排書沿用母版直排設計' } }),
  P({ id: 'SUB-02', kind: 'subhead', schema: 1, name: { 'zh-Hant': '行內編號式', 'zh-Hans': '行內編號式', en: 'Inline number' }, design: '重點色編號與標題同行，編號後空一字', suits: [], recommended: [], defaults: {}, limits: { vertical: '直排書沿用母版直排設計' } }),
  P({ id: 'SUB-03', kind: 'subhead', schema: 1, name: { 'zh-Hant': '懸掛縮排式', 'zh-Hans': '懸掛縮排式', en: 'Hanging' }, design: '編號懸掛在左側，標題換行時對齊標題首字', suits: [], recommended: [], defaults: {}, limits: { vertical: '直排書沿用母版直排設計' } }),
  P({ id: 'SUB-04', kind: 'subhead', schema: 1, name: { 'zh-Hant': '細線標記式', 'zh-Hans': '細線標記式', en: 'Marker' }, design: '標題前一段重點色短線', suits: [], recommended: [], defaults: {}, limits: { vertical: '直排書沿用母版直排設計' } }),
  P({ id: 'SUB-05', kind: 'subhead', schema: 1, name: { 'zh-Hant': '層級字重式', 'zh-Hans': '層級字重式', en: 'Weighted' }, design: '三級半粗、四級楷體常規，以字重區分層級', suits: [], recommended: [], defaults: {}, limits: { vertical: '直排書沿用母版直排設計' } }),
  P({ id: 'SUB-06', kind: 'subhead', schema: 1, name: { 'zh-Hant': '無編號極簡式', 'zh-Hans': '無編號極簡式', en: 'Unnumbered' }, design: '不印小標編號，只以粗體區分', suits: [], recommended: [], defaults: {}, limits: { vertical: '直排書沿用母版直排設計' } }),
  P({ id: 'TOC-01', kind: 'toc', schema: 1, name: { 'zh-Hant': '典錄', 'zh-Hans': '典录', en: 'Classic' }, design: '經典學術式：章名黑體，引導點連到頁碼，節名縮排一級', suits: ['學術專著', '研究報告'], recommended: ['psg-cn-gb', 'psg-tw-wenku'], defaults: { leader: 'dots', folio: 'right' }, limits: { vertical: '直排書沿用母版直排目錄' } }),
  P({ id: 'TOC-02', kind: 'toc', schema: 1, name: { 'zh-Hant': '細界', 'zh-Hans': '细界', en: 'Hairline' }, design: '細線引導：章名與頁碼之間一道細實線', suits: ['人文社科', '現代學術'], recommended: ['psg-ch-swiss', 'psg-se-nordic'], defaults: { leader: 'line', folio: 'right' }, limits: { vertical: '直排書沿用母版直排目錄' } }),
  P({ id: 'TOC-03', kind: 'toc', schema: 1, name: { 'zh-Hant': '隨頁', 'zh-Hans': '随页', en: 'Run-in' }, design: '頁碼緊跟標題：不拉引導線，頁碼以間隔號接在標題後', suits: ['文學', '散文'], recommended: ['psg-fr-gallimard', 'psg-kr-essay'], defaults: { leader: 'none', folio: 'after' }, limits: { vertical: '直排書沿用母版直排目錄' } }),
  P({ id: 'TOC-04', kind: 'toc', schema: 1, name: { 'zh-Hant': '左碼', 'zh-Hans': '左码', en: 'Folio first' }, design: '頁碼在前：頁碼排成左側窄欄，標題對齊在右', suits: ['設計', '藝術'], recommended: ['psg-ch-swiss', 'psg-de-bauhaus'], defaults: { leader: 'none', folio: 'left' }, limits: { vertical: '直排書沿用母版直排目錄' } }),
  P({ id: 'TOC-05', kind: 'toc', schema: 1, name: { 'zh-Hant': '章冠', 'zh-Hans': '章冠', en: 'Numeral' }, design: '大號章號：章號放大成重點色懸掛欄，章名與節名排在右側', suits: ['教材', '知識讀本'], recommended: ['psg-us-chicago', 'psg-de-bauhaus'], defaults: { leader: 'dots', folio: 'right' }, limits: { vertical: '直排書沿用母版直排目錄' } }),
  P({ id: 'TOC-06', kind: 'toc', schema: 1, name: { 'zh-Hant': '中軸', 'zh-Hans': '中轴', en: 'Centered' }, design: '居中對稱：每條目錄置中，頁碼排在標題下方或後方，不拉引導線', suits: ['文學', '典藏版'], recommended: ['psg-fr-gallimard', 'psg-uk-penguin'], defaults: { leader: 'none', folio: 'after' }, limits: { vertical: '直排書沿用母版直排目錄' } }),
  P({ id: 'TOC-07', kind: 'toc', schema: 1, name: { 'zh-Hant': '雙欄', 'zh-Hans': '双栏', en: 'Two columns' }, design: '雙欄目錄：長目錄分兩欄排，省頁且一目了然', suits: ['論文集', '工具書', '大型叢書'], recommended: ['psg-cn-gb', 'psg-us-chicago'], defaults: { leader: 'dots', folio: 'right', columns: '2' }, limits: { vertical: '直排書沿用母版直排目錄' } }),
  P({ id: 'TOC-08', kind: 'toc', schema: 1, name: { 'zh-Hant': '分編', 'zh-Hans': '分编', en: 'Parts' }, design: '編章分層：編名加上方粗線與字距，章名縮排，層次清楚', suits: ['多編專著', '叢書'], recommended: ['psg-cn-gb', 'psg-uk-penguin'], defaults: { leader: 'dots', folio: 'right' }, limits: { vertical: '直排書沿用母版直排目錄' } }),
  P({ id: 'TOC-09', kind: 'toc', schema: 1, name: { 'zh-Hant': '墨錄', 'zh-Hans': '墨录', en: 'Ink' }, design: '東方典雅：楷體章名，朱色章號，細點引導', suits: ['文史', '古籍整理', '藝術'], recommended: ['psg-tw-wenku', 'psg-jp-bunko'], defaults: { leader: 'dots', folio: 'right' }, limits: { vertical: '直排書沿用母版直排目錄' } }),
  P({ id: 'TOC-10', kind: 'toc', schema: 1, name: { 'zh-Hant': '素錄', 'zh-Hans': '素录', en: 'Minimal' }, design: '現代極簡：細體、寬行距，無引導線，頁碼靠右', suits: ['設計', '現代學術'], recommended: ['psg-se-nordic', 'psg-kr-essay'], defaults: { leader: 'none', folio: 'right' }, limits: { vertical: '直排書沿用母版直排目錄' } }),
  P({ id: 'TOC-11', kind: 'toc', schema: 1, name: { 'zh-Hant': '格錄', 'zh-Hans': '格录', en: 'Ruled' }, design: '分隔線式：每章之間一道細線，頁碼靠右', suits: ['報告', '教材'], recommended: ['psg-us-chicago', 'psg-ch-swiss'], defaults: { leader: 'none', folio: 'right' }, limits: { vertical: '直排書沿用母版直排目錄' } }),
  P({ id: 'TOC-12', kind: 'toc', schema: 1, name: { 'zh-Hant': '詳錄', 'zh-Hans': '详录', en: 'Detailed' }, design: '學術詳目：章名粗體，節與小節逐級縮小字號並淡化', suits: ['學位論文', '研究報告'], recommended: ['psg-cn-gb', 'psg-us-chicago'], defaults: { leader: 'dots', folio: 'right' }, limits: { vertical: '直排書沿用母版直排目錄' } }),
  P({ id: 'FM-01', kind: 'matter', schema: 1, name: { 'zh-Hant': '典雅', 'zh-Hans': '典雅', en: 'Classic' }, design: '居中典雅：標題加寬字距置中，下接短飾線', suits: ['學術專著', '典藏版'], recommended: ['psg-cn-gb', 'psg-uk-penguin'], defaults: {}, limits: { vertical: '直排書沿用母版直排設計' } }),
  P({ id: 'FM-02', kind: 'matter', schema: 1, name: { 'zh-Hant': '簡潔', 'zh-Hans': '简洁', en: 'Plain' }, design: '靠左簡潔：標題靠左、細體，無線條', suits: ['現代學術', '設計'], recommended: ['psg-se-nordic', 'psg-ch-swiss'], defaults: {}, limits: { vertical: '直排書沿用母版直排設計' } }),
  P({ id: 'FM-03', kind: 'matter', schema: 1, name: { 'zh-Hant': '界線', 'zh-Hans': '界线', en: 'Ruled' }, design: '上下細線：標題夾在兩道通欄細線之間', suits: ['研究報告', '教材'], recommended: ['psg-us-chicago', 'psg-de-bauhaus'], defaults: {}, limits: { vertical: '直排書沿用母版直排設計' } }),
  P({ id: 'FM-04', kind: 'matter', schema: 1, name: { 'zh-Hant': '墨書', 'zh-Hans': '墨书', en: 'Ink' }, design: '東方楷書：楷體標題置中，朱色細線點綴', suits: ['文史', '藝術'], recommended: ['psg-tw-wenku', 'psg-jp-bunko'], defaults: {}, limits: { vertical: '直排書沿用母版直排設計' } }),
  P({ id: 'FM-05', kind: 'matter', schema: 1, name: { 'zh-Hant': '大題', 'zh-Hans': '大题', en: 'Display' }, design: '大字標題：大號標題靠左，下接重點色通欄線', suits: ['教材', '知識讀本'], recommended: ['psg-de-bauhaus', 'psg-us-chicago'], defaults: {}, limits: { vertical: '直排書沿用母版直排設計' } }),
  P({ id: 'FM-06', kind: 'matter', schema: 1, name: { 'zh-Hant': '小題', 'zh-Hans': '小题', en: 'Compact' }, design: '緊湊小標：標題縮小靠左，緊接正文，適合參考文獻、注釋', suits: ['工具書', '參考文獻多的專著'], recommended: ['psg-cn-gb', 'psg-us-chicago'], defaults: {}, limits: { vertical: '直排書沿用母版直排設計' } }),
  P({ id: 'RUN-01', kind: 'running', schema: 1, name: { 'zh-Hant': '典線', 'zh-Hans': '典线', en: 'Rule' }, design: '經典細線：書眉下方一道細線，字距略寬', suits: ['學術專著'], recommended: ['psg-cn-gb', 'psg-tw-wenku'], defaults: {}, limits: { vertical: '直排書沿用母版直排設計' } }),
  P({ id: 'RUN-02', kind: 'running', schema: 1, name: { 'zh-Hant': '無線', 'zh-Hans': '无线', en: 'Open' }, design: '無線條：書眉淡色小字，不加線', suits: ['文學', '散文'], recommended: ['psg-fr-gallimard', 'psg-kr-essay'], defaults: {}, limits: { vertical: '直排書沿用母版直排設計' } }),
  P({ id: 'RUN-03', kind: 'running', schema: 1, name: { 'zh-Hant': '文武', 'zh-Hans': '文武', en: 'Double' }, design: '文武線：書眉下方粗細雙線', suits: ['典藏版', '古籍整理'], recommended: ['psg-cn-gb', 'psg-tw-wenku'], defaults: {}, limits: { vertical: '直排書沿用母版直排設計' } }),
  P({ id: 'RUN-04', kind: 'running', schema: 1, name: { 'zh-Hant': '重點', 'zh-Hans': '重点', en: 'Accent' }, design: '重點色：書眉文字與頁碼用重點色，不加線', suits: ['教材', '設計'], recommended: ['psg-de-bauhaus', 'psg-ch-swiss'], defaults: {}, limits: { vertical: '直排書沿用母版直排設計' } }),
  P({ id: 'RUN-05', kind: 'running', schema: 1, name: { 'zh-Hant': '楷眉', 'zh-Hans': '楷眉', en: 'Ink' }, design: '楷體書眉：楷體加寬字距，細線', suits: ['文史', '藝術'], recommended: ['psg-tw-wenku', 'psg-jp-bunko'], defaults: {}, limits: { vertical: '直排書沿用母版直排設計' } }),
  P({ id: 'RUN-06', kind: 'running', schema: 1, name: { 'zh-Hant': '粗碼', 'zh-Hans': '粗码', en: 'Bold folio' }, design: '醒目頁碼：頁碼加粗放大，書眉不加線', suits: ['工具書', '教材'], recommended: ['psg-us-chicago', 'psg-de-bauhaus'], defaults: {}, limits: { vertical: '直排書沿用母版直排設計' } }),
  P({ id: 'RUN-07', kind: 'running', schema: 1, name: { 'zh-Hant': '線碼', 'zh-Hans': '线码', en: 'Rule folio' }, design: '頁碼上方短線：頁碼頂上一段重點色短線', suits: ['現代學術', '報告'], recommended: ['psg-ch-swiss', 'psg-se-nordic'], defaults: {}, limits: { vertical: '直排書沿用母版直排設計' } }),
  P({ id: 'RUN-08', kind: 'running', schema: 1, name: { 'zh-Hant': '大寫', 'zh-Hans': '大写', en: 'Caps' }, design: '西文小型大寫：書眉轉大寫、字距加寬（中文不變）', suits: ['英文書', '雙語書'], recommended: ['psg-uk-penguin', 'psg-us-chicago'], defaults: {}, limits: { vertical: '直排書沿用母版直排設計' } }),
  P({ id: 'PARA-01', kind: 'paragraph', schema: 1, name: { 'zh-Hant': '楷引', 'zh-Hans': '楷引', en: 'Kai quote' }, design: '引文：楷體、左右縮排', suits: ['學術專著'], recommended: ['psg-cn-gb'], defaults: {}, limits: { vertical: '直排書沿用母版直排設計' } }),
  P({ id: 'PARA-02', kind: 'paragraph', schema: 1, name: { 'zh-Hant': '側線引', 'zh-Hans': '侧线引', en: 'Side rule' }, design: '引文：左側細豎線，字色略淡', suits: ['現代學術'], recommended: ['psg-ch-swiss'], defaults: {}, limits: { vertical: '直排書沿用母版直排設計' } }),
  P({ id: 'PARA-03', kind: 'paragraph', schema: 1, name: { 'zh-Hant': '小字引', 'zh-Hans': '小字引', en: 'Small' }, design: '引文：小一號字，兩側縮排兩字', suits: ['古籍整理', '文史'], recommended: ['psg-tw-wenku'], defaults: {}, limits: { vertical: '直排書沿用母版直排設計' } }),
  P({ id: 'PARA-04', kind: 'paragraph', schema: 1, name: { 'zh-Hant': '中引', 'zh-Hans': '中引', en: 'Centered' }, design: '引文：置中排列，適合詩句與題詞', suits: ['文學'], recommended: ['psg-fr-gallimard'], defaults: {}, limits: { vertical: '直排書沿用母版直排設計' } }),
  P({ id: 'CHR-01', kind: 'character', schema: 1, name: { 'zh-Hant': '楷著', 'zh-Hans': '楷着', en: 'Kai' }, design: '強調：改用楷體（中文書傳統）', suits: ['中文書'], recommended: ['psg-cn-gb'], defaults: {}, limits: { vertical: '直排書沿用母版直排設計' } }),
  P({ id: 'CHR-02', kind: 'character', schema: 1, name: { 'zh-Hant': '粗著', 'zh-Hans': '粗着', en: 'Bold' }, design: '強調：加粗', suits: ['教材'], recommended: ['psg-us-chicago'], defaults: {}, limits: { vertical: '直排書沿用母版直排設計' } }),
  P({ id: 'CHR-03', kind: 'character', schema: 1, name: { 'zh-Hant': '著重號', 'zh-Hans': '着重号', en: 'Emphasis dots' }, design: '強調：字下加著重號（點）', suits: ['中文書'], recommended: ['psg-tw-wenku'], defaults: {}, limits: { vertical: '直排書沿用母版直排設計' } }),
  P({ id: 'CHR-04', kind: 'character', schema: 1, name: { 'zh-Hant': '斜體', 'zh-Hans': '斜体', en: 'Italic' }, design: '強調：西文斜體、中文楷體', suits: ['英文書', '雙語書'], recommended: ['psg-uk-penguin'], defaults: {}, limits: { vertical: '直排書沿用母版直排設計' } }),
  P({ id: 'OBJ-01', kind: 'object', schema: 1, name: { 'zh-Hant': '三線表', 'zh-Hans': '三线表', en: 'Three-line' }, design: '表格：頂底粗線、表頭下細線（學術標準）', suits: ['學術專著'], recommended: ['psg-cn-gb'], defaults: {}, limits: { vertical: '直排書沿用母版直排設計' } }),
  P({ id: 'OBJ-02', kind: 'object', schema: 1, name: { 'zh-Hant': '全框表', 'zh-Hans': '全框表', en: 'Grid' }, design: '表格：全部格線', suits: ['工具書', '報告'], recommended: ['psg-us-chicago'], defaults: {}, limits: { vertical: '直排書沿用母版直排設計' } }),
  P({ id: 'OBJ-03', kind: 'object', schema: 1, name: { 'zh-Hant': '橫線表', 'zh-Hans': '横线表', en: 'Rows' }, design: '表格：每列之間細橫線，無直線', suits: ['現代學術'], recommended: ['psg-ch-swiss'], defaults: {}, limits: { vertical: '直排書沿用母版直排設計' } }),
  P({ id: 'OBJ-04', kind: 'object', schema: 1, name: { 'zh-Hant': '素表', 'zh-Hans': '素表', en: 'Open' }, design: '表格：只有表頭下一道線', suits: ['文學', '設計'], recommended: ['psg-se-nordic'], defaults: {}, limits: { vertical: '直排書沿用母版直排設計' } }),
];

const BY_ID = new Map(PRESETS.map((p) => [p.id, p]));
export const presetById = (id: string) => BY_ID.get(id);
export const presetsOf = (kind: StyleKind) => PRESETS.filter((p) => p.kind === kind);
export const isKnownPreset = (kind: StyleKind, id: string) => id === MASTER || BY_ID.get(id)?.kind === kind;

/** 舊版設定值 → 新樣式 ID。 */
export function legacyPreset(field: string, value: string): string | undefined {
  return PRESETS.find((p) => p.legacy?.some((l) => l.field === field && l.value === value))?.id;
}

/** 新樣式 ID → 舊版設定值（寫回舊欄位，讓舊程式路徑與舊版網站仍能讀）。 */
export function legacyValue(id: string, field: string): string | undefined {
  return presetById(id)?.legacy?.find((l) => l.field === field)?.value;
}
