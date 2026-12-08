import { defaultBookSet } from '../../core/bookset';
import { mapLegacyRole } from '../../core/contributors';
import { DEFAULT_HARDCOVER } from '../../core/hardcover';
import { bookOf, createProject, createVolume, uid } from '../../core/project';
import type { Book, Project } from '../../core/types';
import type { Part } from './types';
import { OWN_BOOKS, applyOwnBook } from './books';

/**
 * 樣張庫與逐款驗收共用的書稿：一律是正式的書稿資料（Project），經 coverTextFromBook 轉成封面文字，
 * 與正式編輯器走同一條路，不另外寫一份母版專用的示例文字。
 *
 * - std：原版範例《中国发展战略与政策实践》的全部出版內容（文衡的基準）；樣張庫另傳 own，A–E 各款改用 books.ts 的專屬範例書；
 * - long／multi／mixed：長書名、多作者、中英混排；
 * - full：壓力測試，所有出版元素同時打開且都偏長（長書名、六位作者與長簡介、長篇提要、
 *   兩冊套書兩個條碼與兩個定價、出版社完整名稱、水印、QR Code）。
 */
export type PresetId = 'std' | 'long' | 'multi' | 'mixed' | 'full';

export const PRESETS: { id: PresetId; label: string }[] = [
  { id: 'std', label: '標準' },
  { id: 'long', label: '長書名' },
  { id: 'multi', label: '多作者' },
  { id: 'mixed', label: '中英混排' },
  { id: 'full', label: '完整壓力' },
];

export const VOL_LABELS = ['卷一', '卷二', '卷三', '卷四', '卷五', '卷六'];

const LONG_TITLE = { titleLine1: '国家治理体系与治理能力现代化进程中的', titleConnector: '', titleLine2: '制度逻辑、实施机制与政策评估' };
const LONG_SUB = '基于国家治理、经济、文化、健康、教育与人工智能六大领域的比较研究（2026—2030）';
const LONG_PINYIN = 'GUOJIA ZHILI TIXI YU ZHILI NENGLI XIANDAIHUA JINCHENG ZHONG DE\nZHIDU LUOJI、SHISHI JIZHI YU ZHENGCE PINGGU';

const MORE_AUTHORS = [
  { name: '林语澄', bio: '社会学博士，研究公共服务供给、基层治理与社区营造，曾任多项地方政府决策咨询项目首席专家，出版专著三部。' },
  { name: '欧阳明远', bio: '历史学博士，教授，长期从事中国近现代制度史与地方治理史研究，兼任学术期刊编委。' },
];

/** 依預設組成一份完整書稿。 */
export function sampleProject(preset: PresetId, template = 'classic', ownBook = false): Project {
  const p = createProject('sample', template);
  const c = p.content;
  // 樣張庫的標準內容：A–E 各款用自己的專屬範例書，文衡用原版範例（驗收測試不開，仍是同一份書稿逐款比對）
  const own = ownBook && preset === 'std' ? OWN_BOOKS[template] : undefined;
  if (own) {
    applyOwnBook(c, own, uid);
    p.style = { ...p.style, script: 'tc' };
    p.volumes[0]!.price = own.price;
  }
  if (preset === 'long' || preset === 'full') {
    Object.assign(c, LONG_TITLE, { subtitle: LONG_SUB, pinyin: LONG_PINYIN, spineTitle: '国家治理现代化的制度逻辑与政策评估' });
  }
  if (preset === 'multi' || preset === 'full') {
    const role = mapLegacyRole('等著', 'zh-Hans').role;
    c.contributors = [...c.contributors, ...MORE_AUTHORS.map((a) => ({ id: uid(), kind: 'person' as const, nameLang: 'zh-Hans' as const, ...a, roles: [] }))]
      .slice(0, 6).map((x) => ({ ...x, roles: [structuredClone(role)] }));
  }
  if (preset === 'mixed') {
    p.style = { ...p.style, script: 'tc' };
    Object.assign(c, {
      titleLine1: '人工智慧治理', titleConnector: '', titleLine2: 'LLM 時代的公共政策', subtitle: 'Governing AI in the Public Sector',
      pinyin: 'GOVERNING AI: PUBLIC POLICY IN THE AGE OF LARGE LANGUAGE MODELS',
      watermark: '人工智慧',
      headings: { authors: '作者簡介', publisher: '出版機構', abstract: '內容提要', intro: '著作簡介', values: '研究價值', readers: '讀者對象' },
    });
    c.contributors = [
      { id: uid(), kind: 'person', name: '宋成文', nameLang: 'zh-Hant', bio: '經濟學博士，研究員，長期從事宏觀經濟政策與國家發展規劃研究。', roles: [{ role: 'author' }] },
      { id: uid(), kind: 'person', name: 'Margaret L. Hughes', nameLang: 'en', bio: 'Professor of Public Policy; research on algorithmic accountability and digital government.', roles: [{ role: 'author' }] },
    ];
  }
  if (preset === 'full') {
    c.abstract = [
      ...c.abstract,
      '本书还附有大量图表、数据附录与政策文本索引，便于读者对照查阅；各编均以问题导向展开，兼顾理论深度与实务可操作性，适合作为公共政策、发展经济学与国家治理相关课程的参考读物。',
    ];
    c.keywords = [...c.keywords, '国家治理现代化', '政策评估'];
    c.meta = [...c.meta, '责任编辑 欧阳明远　特约审校 林语澄'];
    c.contributors = c.contributors.map((a) => ({ ...a, bio: a.bio + '近年来在国内外权威期刊发表论文数十篇，多项成果获省部级以上奖励。' }));
    c.publisherZh = '全景学术出版集团（香港）有限公司';
    c.publisherEn = 'Panorama Scholarly Publishing Group (Hong Kong) Limited';
    c.qr = { ...c.qr, show: true };
    p.style = { ...p.style, wm: { ...p.style.wm, show: true } };
    // 兩冊套書：本冊與全套兩個條碼、兩個定價
    p.volumes[0]!.label = '上册';
    p.volumes.push({ ...createVolume(p.volumes[0]!.spec, '下册'), isbn: '978-7-01-026816-3', price: '定价 118.00 元' });
    p.set = { ...defaultBookSet(), distribution: 'both', autoPrice: true, isbn: '978-7-01-026817-0', backBarcode: 'both', backPrice: 'both' };
  }
  return p;
}

/** 樣張庫的一冊：指定母版、預設、裝幀部件與開本。 */
export function sampleBook(o: { masterId: string; templateId?: string; preset: PresetId; part: Part; trim?: { W: number; H: number; S: number }; vols?: number; vol?: number; noArt?: boolean; showAll?: boolean; own?: boolean }): Book {
  const p = sampleProject(o.preset, o.templateId ?? o.masterId, o.own);
  const trim = o.trim ?? { W: 170, H: 240, S: 28 };
  if (o.noArt) p.style = { ...p.style, wm: { ...p.style.wm, show: false }, coverNoArt: true };
  const spec = { ...p.volumes[0]!.spec, trimWidth: trim.W, trimHeight: trim.H, spine: trim.S };
  if (o.part === 'paperback') spec.binding = 'paperback';
  if (o.part === 'case') Object.assign(spec, { binding: 'paperback', hardcover: { ...DEFAULT_HARDCOVER, enabled: true } });
  if (o.part === 'jacket') Object.assign(spec, { binding: 'flapped', hardcover: { ...DEFAULT_HARDCOVER, enabled: true } });
  const vols = Math.max(o.vols ?? 1, p.volumes.length);
  const labels = ['上册', '中册', '下册', '第四册', '第五册', '第六册'];
  p.volumes = Array.from({ length: vols }, (_, i) => ({
    ...(p.volumes[i] ?? createVolume(spec, '')),
    spec: { ...spec },
    label: vols > 1 ? (p.volumes[i]?.label || labels[i] || '') : p.volumes[i]?.label ?? '',
    isbn: p.volumes[i]?.isbn ?? p.volumes[0]!.isbn,
    price: p.volumes[i]?.price || p.volumes[0]!.price,
  }));
  return bookOf(p, o.vol ?? 0);
}
