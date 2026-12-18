import { joinTitle, parseSpineTitleLayout } from '../cover/engine/spineLayout';
import { DEPOSIT_STATES, type LegalDepositRecord } from './publishingRules';
import { electronicPrice, parseBookSet, resolvePricing, setInfoOf } from './bookset';
import { SPINE_RANGE } from './geometry';
import { CUSTOM_PAPER, paperById } from './papers';
import { validatedTrimId } from './trimSizes';
import { effectiveSpec, hardcoverOf, parseHardcover } from './hardcover';
import { parseInterior } from './interior';
import { defaultArt, defaultColophon, defaultQr, defaultSpineArt, parseArt, parseColophon, parseQr, parseSpineArt } from './extras';
import { resolveStoredTemplate } from '../template/masters/compat';
import { upgradeMasterId } from '../template/masters/registry';
import { parseCoverEdits } from '../cover/engine/edits';
import { parseCoverType } from '../cover/engine/coverType';
import { parseFontRefs } from './fontChecks';
import { coverTemplateDef } from '../template/coverTemplates';
import { DEFAULT_TEMPLATE, DEFAULT_VOLUME_MARK, templateDef, VOLUME_MARKS } from '../template/templates';
import { SAMPLE_TC } from './sampleTc';
import { allNames } from './contributors';
import { CURRENT_DATA_VERSION, migrateContributors } from './migrations';
import { parseOriginalWork } from './rights';
import type { LanguageTag } from './languages';
import { parseFinishSettings } from '../finish/model';
import type { Book, ChineseScript, Content, FinishProcess, FinishTarget, Palette, Project, Spec, Style, Volume, VolumeMarkId, WatermarkPosition, WatermarkSettings, WatermarkStyleId } from './types';

export const uid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export interface WatermarkStyle {
  id: WatermarkStyleId;
  label: string;
  family: string | null;
  size: number;
  lineHeight: number;
  weight: number;
  opacity: number;
}

/** 字體名稱用各字體本身的語言：簡體字體用簡體，繁體字體用繁體，西文字體保留原名。 */
export const FONT_NAMES: Record<string, string> = {
  'Long Cang': '龙藏体',
  'Zhi Mang Xing': '志莽行书',
  'Liu Jian Mao Cao': '刘建毛草',
  'LXGW WenKai TC': '霞鶩文楷',
  'Noto Serif SC': '思源宋体',
  'Noto Sans SC': '思源黑体',
  'Noto Serif TC': '思源宋體',
  'Noto Sans TC': '思源黑體',
  'Noto Serif': 'Noto Serif',
  'IBM Plex Mono': 'IBM Plex Mono',
};
export const fontName = (family: string) => FONT_NAMES[family] ?? family;

/** 原版模板提供的六種封面水印。 */
export const WATERMARKS: WatermarkStyle[] = [
  { id: 'longcang', label: '龙藏体', family: 'Long Cang', size: 86, lineHeight: 1.05, weight: 400, opacity: 0.062 },
  { id: 'zhimang', label: '志莽行书', family: 'Zhi Mang Xing', size: 86, lineHeight: 1.05, weight: 400, opacity: 0.058 },
  { id: 'liujian', label: '刘建毛草', family: 'Liu Jian Mao Cao', size: 92, lineHeight: 1, weight: 400, opacity: 0.06 },
  { id: 'wenkai', label: '霞鶩文楷', family: 'LXGW WenKai TC', size: 76, lineHeight: 1.15, weight: 700, opacity: 0.05 },
  { id: 'serif', label: '思源宋体', family: 'Noto Serif SC', size: 74, lineHeight: 1.15, weight: 900, opacity: 0.042 },
  { id: 'none', label: '不用水印', family: null, size: 86, lineHeight: 1.05, weight: 400, opacity: 0 },
];

export const watermarkStyle = (id: WatermarkStyleId) => WATERMARKS.find((w) => w.id === id) ?? WATERMARKS[0]!;

export const ORIGINAL_PALETTE: Palette = { ...templateDef('classic').palette };

export const DEFAULT_SPEC: Spec = {
  trimWidth: 170,
  trimHeight: 240,
  spine: 28,
  frontFlap: 80,
  backFlap: 80,
  bleed: 3,
  binding: 'flapped',
  pages: 0,
  paperThickness: 0.1,
  bindingAllowance: 1,
  autoSpine: true,
};

export const WM_STRENGTH = { min: 25, max: 300 } as const;
export const WM_SIZE = { min: 50, max: 160 } as const;
export const WM_POSITIONS: { id: WatermarkPosition; label: string }[] = [
  { id: 'auto', label: '模板預設' },
  { id: 'left', label: '靠左' },
  { id: 'center', label: '置中' },
  { id: 'bottom', label: '底部橫排' },
];
/** 模板預設的水印設定：只有原本就有水印的模板預設開啟。 */
export const watermarkFor = (template: string): WatermarkSettings => ({ show: coverTemplateDef(template).watermark, position: 'auto', strength: 100, size: 100 });

export const DEFAULT_STYLE: Style = {
  template: DEFAULT_TEMPLATE, watermark: 'longcang', wm: watermarkFor(DEFAULT_TEMPLATE), volumeMark: DEFAULT_VOLUME_MARK, logoTone: 'auto', booksLogo: true, script: 'sc', qjywMark: true,
  art: defaultArt(), spineArt: defaultSpineArt(), palette: { ...ORIGINAL_PALETTE },
};

const DEFAULT_HEADINGS = {
  authors: '作者简介',
  publisher: '出版机构',
  abstract: '内容提要',
  intro: '著作简介',
  values: '研究价值',
  readers: '读者对象',
};

const PUBLISHER = {
  publisherZh: '全景學術集團有限公司',
  publisherEn: 'Panorama Scholarly Group Limited',
  publisherUrl: 'www.panorama-sg.com',
  publisherIntro:
    '全景学术集团有限公司（Panorama Scholarly Group Limited）是一家面向全球的独立学术出版与学术服务机构，致力于学术著作、学术期刊及研究成果的出版与传播，倡导学术独立、严谨求实与开放交流，促进跨学科研究与国际学术合作。',
};

/** 原版範例《中国发展战略与政策实践》的全部文字；script 為 tc 時給繁體字版。 */
export function sampleContent(script: ChineseScript = 'sc'): Content {
  if (script === 'tc') {
    const colophon = defaultColophon(true);
    colophon.language = 'zh-Hant';
    colophon.subjects = [...SAMPLE_TC.subjects];
    return {
      pinyin: 'ZHONGGUO FAZHAN ZHANLUE\nYU ZHENGCE SHIJIAN',
      titleLine1: SAMPLE_TC.titleLine1,
      titleConnector: SAMPLE_TC.titleConnector,
      titleLine2: SAMPLE_TC.titleLine2,
      subtitle: SAMPLE_TC.subtitle,
      contributors: SAMPLE_TC.authors.map((a) => ({ id: uid(), kind: 'person' as const, name: a.name, nameLang: 'zh-Hant' as const, bio: a.bio, roles: [{ role: 'compiler-author' as const }] })),
      spineTitle: '',
      watermark: SAMPLE_TC.watermark,
      abstract: [...SAMPLE_TC.abstract],
      keywords: [...SAMPLE_TC.keywords],
      meta: [...SAMPLE_TC.meta],
      intro: [...SAMPLE_TC.intro],
      values: SAMPLE_TC.values.map((v) => ({ id: uid(), ...v })),
      readers: SAMPLE_TC.readers,
      ...PUBLISHER,
      publisherIntro: SAMPLE_TC.publisherIntro,
      headings: { ...SAMPLE_TC.headings },
      qr: defaultQr(`https://${PUBLISHER.publisherUrl}`),
      colophon,
    };
  }
  return {
    pinyin: 'ZHONGGUO FAZHAN ZHANLUE\nYU ZHENGCE SHIJIAN',
    titleLine1: '中国发展战略',
    titleConnector: '与',
    titleLine2: '政策实践',
    subtitle: '“十五五”时期的体制机制改革与现代化路径探索',
    contributors: [
      ['宋成文', '经济学博士，研究员，长期从事宏观经济政策、国家发展规划与制度经济学研究，主持多项国家级社科基金项目。'],
      ['吴梦舟', '管理学博士，副教授，主要研究方向为公共政策分析、产业转型升级与区域经济治理。'],
      ['王昕萌', '法学博士，副研究员，专注国家治理现代化、行政体制改革与法治化营商环境建设。'],
      ['徐荣利', '经济学博士，致力于新质生产力、科技创新政策与数字经济发展战略研究。'],
      ['陈霏霏', '公共管理博士，主要研究领域为社会保障制度、城乡融合发展与民生政策评估。'],
    ].map(([name, bio]) => ({ id: uid(), kind: 'person' as const, name: name!, nameLang: 'zh-Hans' as const, bio: bio!, roles: [{ role: 'compiler-author' as const }] })),
    spineTitle: '',
    watermark: '中国发展战略',
    abstract: [
      '“十五五”时期（2026—2030年）是中国基本实现社会主义现代化进程中承前启后、夯实基础、全面发力的关键时期。如何将国家战略目标与资源投入转化为可持续的制度能力、发展动能和民生福祉，是这一阶段面临的重要课题。',
      '本书以体制机制改革为主线，构建“转化链”分析框架，通过六编十八章，系统考察国家治理、经济发展、文化建设、健康与人口、教育及人工智能六大领域的政策逻辑、运行机制与现实制约，分析战略目标向实际发展成效转化过程中的关键障碍及其形成原因，探索差异化的改革路径与政策实施机制。',
      '全书融合理论阐释、制度分析、政策研究与实践案例，旨在为理解中国式现代化的战略逻辑、推进“十五五”规划实施以及面向2035年的长期发展提供学术参考与实践启示。',
    ],
    keywords: ['“十五五”规划', '中国式现代化', '体制机制改革', '发展战略与政策实践'],
    meta: ['出版发行 全景學術集團有限公司', '装帧设计 全景印務', '上架建议 政治·经济／学术专著'],
    intro: [
      '本书立足“十五五”时期中国经济社会发展的历史方位，以体制机制改革为主线，围绕国家治理、经济发展、文化建设、健康与人口、教育及人工智能六大领域展开研究。',
      '全书构建“转化链”分析框架，系统考察国家战略目标向制度能力、发展动能与民生福祉转化的内在机制，分析不同领域的现实制约与改革需求，探索中国式现代化的政策实施机制与实践路径。',
    ],
    values: [
      { id: uid(), title: '理论探索', text: '构建“转化缺口”与“转化链”分析框架，拓展中国式现代化与公共治理研究的理论视角。' },
      { id: uid(), title: '跨领域比较', text: '揭示六大领域政策实施中的共性问题与差异化改革需求，推动跨学科研究。' },
      { id: uid(), title: '政策实践', text: '聚焦规划实施、资源配置、政策执行与治理效能，为公共决策与体制机制改革提供研究参考。' },
    ],
    readers: '高校及科研机构研究人员、智库学者、党政机关干部、公共政策研究与实践工作者及相关专业研究生。',
    ...PUBLISHER,
    headings: { ...DEFAULT_HEADINGS },
    qr: defaultQr(`https://${PUBLISHER.publisherUrl}`),
    colophon: defaultColophon(true),
  };
}

export function blankContent(script: ChineseScript = 'sc'): Content {
  const tc = script === 'tc';
  const colophon = defaultColophon();
  if (tc) colophon.language = 'zh-Hant';
  return {
    pinyin: '',
    titleLine1: '',
    titleConnector: '',
    titleLine2: '',
    subtitle: '',
    contributors: [{ id: uid(), kind: 'person', name: '', nameLang: tc ? 'zh-Hant' : 'zh-Hans', bio: '', roles: [{ role: 'author' }] }],
    spineTitle: '',
    watermark: '',
    abstract: [''],
    keywords: [],
    meta: [tc ? '出版發行 全景學術集團有限公司' : '出版发行 全景學術集團有限公司'],
    intro: [''],
    values: [],
    readers: '',
    ...PUBLISHER,
    ...(tc ? { publisherIntro: SAMPLE_TC.publisherIntro } : {}),
    headings: tc ? { ...SAMPLE_TC.headings } : { ...DEFAULT_HEADINGS },
    qr: defaultQr(`https://${PUBLISHER.publisherUrl}`),
    colophon,
  };
}

function parseLegalDeposit(value: unknown): LegalDepositRecord | undefined {
  if (!isObj(value)) return undefined;
  const date = (input: unknown) => typeof input === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input)
    && Number.isFinite(Date.parse(input)) && new Date(input).toISOString().slice(0, 10) === input ? input : '';
  return {
    status: DEPOSIT_STATES.find(({ id }) => id === value.status)?.id ?? 'review',
    due: date(value.due), submitted: date(value.submitted),
    copies: typeof value.copies === 'number' && Number.isSafeInteger(value.copies) && value.copies >= 0 ? value.copies : 0,
    receipt: str(value.receipt),
  };
}

export function createVolume(spec: Spec = DEFAULT_SPEC, label = ''): Volume {
  return { id: uid(), label, isbn: '', price: '', spec: { ...spec } };
}

/** script：書稿用字（簡體 sc／繁體 tc），決定範例文字、封面與正文的用字及版權頁語言。 */
export function createProject(kind: 'sample' | 'blank', template = DEFAULT_TEMPLATE, name?: string, script: ChineseScript = 'sc'): Project {
  const now = Date.now();
  const tc = script === 'tc';
  const content = kind === 'sample' ? sampleContent(script) : blankContent(script);
  const volume = createVolume();
  if (kind === 'sample') {
    volume.isbn = '978-7-01-026815-6';
    volume.price = tc ? SAMPLE_TC.price : '定价 128.00 元';
  }
  content.colophon.followBook = true;
  return {
    schema: 2,
    dataVersion: CURRENT_DATA_VERSION,
    id: uid(),
    name: name ?? (kind === 'sample' ? (tc ? SAMPLE_TC.name : '中国发展战略与政策实践') : '未命名書稿'),
    createdAt: now,
    updatedAt: now,
    content,
    style: { ...styleFor(template), script },
    volumes: [volume],
  };
}

/** 套用模板時連同模板的預設配色一起換上。 */
export function styleFor(template: string, watermark: WatermarkStyleId = 'longcang', volumeMark: VolumeMarkId = DEFAULT_VOLUME_MARK): Style {
  const def = coverTemplateDef(template);
  return { template: def.id, watermark, wm: watermarkFor(def.id), volumeMark, logoTone: 'auto', booksLogo: true, script: 'sc', qjywMark: true, art: defaultArt(), spineArt: defaultSpineArt(), palette: { ...def.palette } };
}

/** 取出某一冊實際要排版的資料。 */
export function bookOf(p: Project, index = 0, part?: 'jacket' | 'case'): Book {
  const i = Math.min(Math.max(0, index), p.volumes.length - 1);
  const v = p.volumes[i]!;
  const hc = hardcoverOf(v.spec);
  const which = hc ? (v.spec.binding === 'flapped' ? (part ?? 'jacket') : 'case') : null;
  const spines = p.volumes.map((x) => effectiveSpec(x.spec, which ?? undefined).spine);
  return {
    spineOffset: spines.slice(0, i).reduce((n, w) => n + w, 0),
    spineTotal: spines.reduce((n, w) => n + w, 0),
    content: p.content,
    style: p.style,
    spec: which ? effectiveSpec(v.spec, which) : v.spec,
    block: v.spec,
    part: which,
    isbn: v.isbn,
    price: resolvePricing(p, i).volume,
    volumeLabel: p.volumes.length > 1 || v.label.trim() ? v.label.trim() : '',
    volumeIndex: i,
    volumeId: v.id,
    volumeCount: p.volumes.length,
    set: setInfoOf(p, i),
    ...(p.interior?.layout.language || p.interior?.layout.fontFaces ? { lang: { language: p.interior.layout.language, fontFaces: p.interior.layout.fontFaces } } : {}),
  };
}

/** Use the formal design, but never reuse the paper/EPUB barcode or paper price. */
export function electronicPdfBook(p: Project, index = 0): Book {
  const book = bookOf(p,index);
  const volume=p.volumes[book.volumeIndex]!;
  return {...book,isbn:volume.pdfIsbn?.trim() ?? '',price:electronicPrice(volume,'pdf').text,set:null};
}

export const volumeName = (p: Project, i: number) => p.volumes[i]?.label.trim() || (p.volumes.length > 1 ? `第 ${i + 1} 冊` : '單冊');

export const fullTitle = (c: Content) => `${c.titleLine1}${c.titleConnector}${c.titleLine2}`.trim();

/** 書目與版權頁的完整題名；封面、書脊和 ONIX 主書名仍獨立處理副書名。 */
export function bibliographicTitle(c: Content, fallback: string): string {
  const title = fullTitle(c) || fallback;
  const subtitle = c.subtitle.trim().replace(/^\s*[—–]+\s*/, '');
  if (!subtitle || title.includes(subtitle)) return title;
  return c.colophon.language === 'en' ? `${title}: ${subtitle}` : `${title}——${subtitle}`;
}
/** 書脊書名：另填的書脊書名優先；否則接起書名各行（兩行都是西文時中間補空白）。 */
export const spineTitle = (c: Content) => c.spineTitle.trim() || joinTitle(c.titleLine1, c.titleConnector, c.titleLine2);
/** 全部貢獻者的原始姓名（搜尋、PDF 作者欄、簡介）。印刷署名請用 creditLines。 */
export const authorNames = (c: Content) => allNames(c.contributors);

/** 書籍主要語言：正文版式的書籍語言，舊書稿依封面用字。 */
export function bookLanguageOf(p: Pick<Project, 'interior' | 'style'>): LanguageTag {
  const l = p.interior?.layout.language;
  return l ?? (p.style.script === 'tc' ? 'zh-Hant' : 'zh-Hans');
}

/** 某冊書的書籍語言（Book 沒有 lang 時依封面用字）。 */
export const bookLang = (book: Pick<Book, 'lang' | 'style'>): LanguageTag => book.lang?.language ?? (book.style.script === 'tc' ? 'zh-Hant' : 'zh-Hans');

/** 各出版位置的署名語言：預設跟隨書籍語言，可在署名設定取消跟隨。 */
export function creditLang(c: Content, book: LanguageTag, placement: 'cover' | 'spine' | 'titlePage'): LanguageTag {
  const s = c.credits;
  return (placement === 'cover' ? s?.coverLang : placement === 'spine' ? s?.spineLang : s?.titleLang) ?? book;
}

/** 版權頁語言：跟隨書籍語言（followBook）或單獨指定。 */
export const colophonLang = (p: Pick<Project, 'content' | 'interior' | 'style'>): LanguageTag =>
  p.content.colophon.followBook ? bookLanguageOf(p) : p.content.colophon.language;

/** 讀檔：貢獻者（新資料直接讀，舊資料遷移）與署名設定、原著資訊。 */
function contributorFields(c: Record<string, unknown>, script: unknown, bookLanguage: unknown, dataVersion: unknown): Pick<Content, 'contributors' | 'credits' | 'original'> {
  const m = migrateContributors(c, { script, bookLanguage, makeId: uid, dataVersion });
  const original = parseOriginalWork(c.original);
  return {
    contributors: m.contributors,
    ...(m.credits && Object.keys(m.credits).length ? { credits: m.credits } : {}),
    ...(original ? { original } : {}),
  };
}

// ---------- 讀檔驗證 ----------

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown, fallback = '') => (typeof v === 'string' ? v : fallback);
const num = (v: unknown, fallback: number, min: number, max: number) =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : fallback;
const strList = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
const HEX = /^#[0-9a-f]{6}$/i;

export class ProjectFileError extends Error {}

/** 讀入專案檔（.qjyw.json，舊版 .psg.json 也相容）。結構錯誤時丟出 ProjectFileError；個別欄位不合法時以預設值補上。 */
export function parseProject(raw: string | unknown, { keepId = true } = {}): Project {
  let data: unknown = raw;
  if (typeof raw === 'string') {
    try {
      data = JSON.parse(raw);
    } catch {
      throw new ProjectFileError('檔案不是有效的 JSON。');
    }
  }
  if (!isObj(data) || (data.app !== 'psg-book-cover-studio' && data.schema !== 1 && data.schema !== 2)) {
    throw new ProjectFileError('這不是全景印務的專案檔。');
  }
  const body = isObj(data.project) ? data.project : data;
  if (body.schema !== 1 && body.schema !== 2) throw new ProjectFileError('不支援的專案檔版本。');
  const c = isObj(body.content) ? body.content : {};
  const st = isObj(body.style) ? body.style : {};
  const pal = isObj(st.palette) ? st.palette : {};
  const h = isObj(c.headings) ? c.headings : {};
  const base = blankContent();
  const content: Content = {
    pinyin: str(c.pinyin),
    titleLine1: str(c.titleLine1),
    titleConnector: str(c.titleConnector),
    titleLine2: str(c.titleLine2),
    subtitle: str(c.subtitle),
    ...contributorFields(c, st.script, isObj(body.interior) && isObj(body.interior.layout) ? body.interior.layout.language : undefined, body.dataVersion),
    spineTitle: str(c.spineTitle),
    ...(typeof c.seriesName === 'string' ? { seriesName: c.seriesName } : {}),
    ...(typeof c.seriesNo === 'string' ? { seriesNo: c.seriesNo } : {}),
    watermark: str(c.watermark),
    abstract: strList(c.abstract),
    keywords: strList(c.keywords),
    meta: strList(c.meta),
    intro: strList(c.intro),
    values: (Array.isArray(c.values) ? c.values : []).filter(isObj).map((v) => ({
      id: str(v.id) || uid(),
      title: str(v.title),
      text: str(v.text),
    })),
    readers: str(c.readers),
    publisherIntro: str(c.publisherIntro, base.publisherIntro),
    publisherUrl: str(c.publisherUrl, base.publisherUrl),
    publisherZh: str(c.publisherZh, base.publisherZh),
    publisherEn: str(c.publisherEn, base.publisherEn),
    headings: {
      authors: str(h.authors, base.headings.authors),
      publisher: str(h.publisher, base.headings.publisher),
      abstract: str(h.abstract, base.headings.abstract),
      intro: str(h.intro, base.headings.intro),
      values: str(h.values, base.headings.values),
      readers: str(h.readers, base.headings.readers),
    },
    qr: parseQr(c.qr, base.qr.url),
    colophon: parseColophon(c.colophon, st.script === 'tc' ? 'zh-Hant' : 'zh-Hans'),
  };
  // 第 1 版專案只有一冊：開本在 spec，書號與定價在 content
  const rawVolumes = body.schema === 1 ? [{ label: '', isbn: c.isbn, price: c.price, spec: body.spec }] : Array.isArray(body.volumes) ? body.volumes : [];
  const volumes: Volume[] = rawVolumes.filter(isObj).slice(0, 24).map((v) => ({
    id: str(v.id) || uid(),
    label: str(v.label),
    isbn: str(v.isbn),
    ...(typeof v.epubIsbn === 'string' && v.epubIsbn.trim() ? { epubIsbn: v.epubIsbn } : {}),
    ...(typeof v.pdfIsbn === 'string' && v.pdfIsbn.trim() ? { pdfIsbn: v.pdfIsbn } : {}),
    ...(typeof v.pdfPrice === 'string' && v.pdfPrice.trim() ? { pdfPrice: v.pdfPrice } : {}),
    ...(typeof v.epubPrice === 'string' && v.epubPrice.trim() ? { epubPrice: v.epubPrice } : {}),
    ...(typeof v.pdfCurrency === 'string' && /^[A-Z]{3}$/.test(v.pdfCurrency) ? { pdfCurrency: v.pdfCurrency } : {}),
    ...(typeof v.epubCurrency === 'string' && /^[A-Z]{3}$/.test(v.epubCurrency) ? { epubCurrency: v.epubCurrency } : {}),
    ...(isObj(v.legalDeposit) ? { legalDeposit: parseLegalDeposit(v.legalDeposit) } : {}),
    price: str(v.price),
    ...(typeof v.currency === 'string' && /^[A-Z]{3}$/.test(v.currency) ? { currency: v.currency } : {}),
    ...(typeof v.format === 'number' && Number.isInteger(v.format) && v.format >= 1 && v.format <= 128 ? { format: v.format } : {}),
    ...(typeof v.pagesPerSheet === 'number' && Number.isInteger(v.pagesPerSheet) && v.pagesPerSheet >= 1 && v.pagesPerSheet <= 256 ? { pagesPerSheet: v.pagesPerSheet } : {}),
    spec: parseSpec(isObj(v.spec) ? v.spec : {}),
    ...(typeof v.wordCount === 'string' && v.wordCount.trim() ? { wordCount: v.wordCount } : {}),
    ...(typeof v.printRun === 'string' && v.printRun.trim() ? { printRun: v.printRun } : {}),
    ...(typeof v.printerOverride === 'string' && v.printerOverride.trim() ? { printerOverride: v.printerOverride } : {}),
    ...(typeof v.printingPlaceOverride === 'string' && v.printingPlaceOverride.trim() ? { printingPlaceOverride: v.printingPlaceOverride } : {}),
    ...(typeof v.printingOverride === 'string' && v.printingOverride.trim() ? { printingOverride: v.printingOverride } : {}),
  }));
  if (volumes.length === 0) volumes.push(createVolume());
  const watermark = WATERMARKS.some((w) => w.id === st.watermark) ? (st.watermark as WatermarkStyleId) : DEFAULT_STYLE.watermark;
  const color = (v: unknown, fb: string) => (typeof v === 'string' && HEX.test(v) ? v : fb);
  const { template } = resolveStoredTemplate(st.template);
  const fb = coverTemplateDef(template).palette;
  // 退役母版換成新款時，配色一併換成新款預設色（舊配色是為舊版面調的）
  const pv = typeof st.template === 'string' && upgradeMasterId(st.template) ? {} : pal;
  const volumeMark = VOLUME_MARKS.some((v) => v.id === st.volumeMark) ? (st.volumeMark as VolumeMarkId) : DEFAULT_VOLUME_MARK;
  const wmRaw = isObj(st.wm) ? st.wm : {};
  const wmDefault = watermarkFor(template);
  const wm: WatermarkSettings = {
    // 舊檔用「不用水印」字體代表關閉
    show: st.watermark === 'none' ? false : typeof wmRaw.show === 'boolean' ? wmRaw.show : wmDefault.show,
    position: WM_POSITIONS.some((x) => x.id === wmRaw.position) ? (wmRaw.position as WatermarkPosition) : 'auto',
    strength: num(wmRaw.strength, 100, WM_STRENGTH.min, WM_STRENGTH.max),
    size: num(wmRaw.size, 100, WM_SIZE.min, WM_SIZE.max),
  };
  const coverEdits = parseCoverEdits(st.coverEdits);
  const coverType = parseCoverType(st.coverType);
  const spineTitleLayout = parseSpineTitleLayout(st.spineTitleLayout);
  const fontRefs = parseFontRefs(st.fontRefs);
  const style: Style = {
    template,
    watermark: watermark === 'none' ? 'longcang' : watermark,
    wm,
    volumeMark,
    logoTone: st.logoTone === 'dark' || st.logoTone === 'light' ? st.logoTone : 'auto',
    booksLogo: st.booksLogo !== false,
    script: st.script === 'tc' ? 'tc' : 'sc',
    qjywMark: st.qjywMark !== false,
    art: parseArt(st.art),
    spineArt: parseSpineArt(st.spineArt),
    palette: {
      paper: color(pv.paper, fb.paper),
      ink: color(pv.ink, fb.ink),
      text: color(pv.text, fb.text),
      accent: color(pv.accent, fb.accent),
      band: color(pv.band, fb.band),
      price: color(pv.price, fb.price),
    },
    ...(isObj(st.finishes) ? { finishes: parseFinishes(st.finishes) } : {}),
    ...(() => { const fs = parseFinishSettings(st.finishSettings); return fs ? { finishSettings: fs } : {}; })(),
    ...(coverEdits ? { coverEdits } : {}),
    ...(st.coverNoArt === true ? { coverNoArt: true } : {}),
    ...(coverType ? { coverType } : {}),
    ...(spineTitleLayout ? { spineTitleLayout } : {}),
    ...(fontRefs ? { fontRefs } : {}),
  };
  const now = Date.now();
  const interior = parseInterior(body.interior, style.script, volumes.length);
  const set = parseBookSet(body.set);
  return {
    schema: 2,
    dataVersion: CURRENT_DATA_VERSION,
    id: keepId && str(body.id) ? str(body.id) : uid(),
    name: str(body.name) || fullTitle(content) || '未命名書稿',
    createdAt: num(body.createdAt, now, 0, Number.MAX_SAFE_INTEGER),
    updatedAt: num(body.updatedAt, now, 0, Number.MAX_SAFE_INTEGER),
    content,
    style,
    volumes,
    ...(interior ? { interior } : {}),
    ...(set ? { set } : {}),
  };
}

function parseSpec(s: Record<string, unknown>): Spec {
  const d = DEFAULT_SPEC;
  const trimWidth = num(s.trimWidth, d.trimWidth, 80, 400);
  const trimHeight = num(s.trimHeight, d.trimHeight, 100, 500);
  const trimPresetId = s.trimWidth === trimWidth && s.trimHeight === trimHeight
    ? validatedTrimId(s.trimPresetId, trimWidth, trimHeight) : undefined;
  return {
    trimWidth,
    trimHeight,
    ...(trimPresetId ? { trimPresetId } : {}),
    spine: num(s.spine, d.spine, SPINE_RANGE.min, SPINE_RANGE.max),
    frontFlap: num(s.frontFlap, d.frontFlap, 0, 200),
    backFlap: num(s.backFlap, d.backFlap, 0, 200),
    bleed: num(s.bleed, d.bleed, 0, 15),
    binding: s.binding === 'paperback' ? 'paperback' : 'flapped',
    ...(s.bindingSide === 'right' ? { bindingSide: 'right' as const } : {}),
    pages: num(s.pages, 0, 0, 5000),
    paperThickness: num(s.paperThickness, d.paperThickness, 0, 2),
    ...(typeof s.paper === 'string' && (paperById(s.paper) || s.paper === CUSTOM_PAPER) ? { paper: s.paper } : {}),
    bindingAllowance: num(s.bindingAllowance, d.bindingAllowance, 0, 20),
    autoSpine: s.autoSpine === true,
    ...(s.pagesManual === true ? { pagesManual: true } : {}),
    ...(s.hardcover ? { hardcover: parseHardcover(s.hardcover) } : {}),
  };
}

export function serializeProject(p: Project): string {
  return JSON.stringify({ app: 'psg-book-cover-studio', schema: 2, project: p }, null, 2);
}

const FINISH_TARGET_IDS: FinishTarget[] = ['title', 'subtitle', 'author', 'pinyin', 'volume', 'watermark', 'ornament', 'image', 'frontPress', 'spineTitle', 'spineAuthor', 'spinePress'];
const FINISH_PROCESS_IDS: FinishProcess[] = ['gold', 'silver', 'uv', 'emboss', 'deboss'];

/** 加工設定：舊分類與逐元素鍵（el:<元素鍵>）都保留；未知鍵、未知工藝與同一元素的擊凸＋壓凹（保留先出現的）丟棄。 */
function parseFinishes(raw: Record<string, unknown>): Partial<Record<FinishTarget, FinishProcess[]>> {
  const out: Partial<Record<FinishTarget, FinishProcess[]>> = {};
  const keys = [...FINISH_TARGET_IDS, ...Object.keys(raw).filter((k) => /^el:[A-Za-z0-9][A-Za-z0-9._:#-]{0,80}$/.test(k)).slice(0, 400)] as FinishTarget[];
  for (const t of keys) {
    let list = Array.isArray(raw[t]) ? [...new Set((raw[t] as unknown[]).filter((x): x is FinishProcess => FINISH_PROCESS_IDS.includes(x as FinishProcess)))] : [];
    if (list.includes('emboss') && list.includes('deboss')) list = list.filter((x) => x !== (list.indexOf('emboss') < list.indexOf('deboss') ? 'deboss' : 'emboss'));
    if (list.length) out[t] = list;
  }
  return out;
}
