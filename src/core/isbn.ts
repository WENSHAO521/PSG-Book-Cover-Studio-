import type { Project } from './types';

export const isbnDigits = (value: string) => value.replace(/[\s-]/g, '');

export function checkDigit(first12: string): number {
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(first12[i]) * (i % 2 ? 3 : 1);
  return (10 - (sum % 10)) % 10;
}

export type IsbnStatus = 'empty' | 'format' | 'checksum' | 'valid';

export function validateIsbn(value: string): { digits: string; status: IsbnStatus; expected?: number } {
  const digits = isbnDigits(value);
  if (!value.trim()) return { digits, status: 'empty' };
  if (!/^97[89]\d{10}$/.test(digits)) return { digits, status: 'format' };
  const expected = checkDigit(digits.slice(0, 12));
  return expected === Number(digits[12]) ? { digits, status: 'valid' } : { digits, status: 'checksum', expected };
}

export function epubIsbnError(project: Project, volume: number): string | null {
  const isbn = validateIsbn(project.volumes[volume]?.epubIsbn ?? '');
  if (isbn.status === 'empty') return null;
  if (isbn.status !== 'valid') return '請修正 EPUB ISBN。';
  const printIsbns = [...project.volumes.map((item) => item.isbn), project.set?.isbn ?? ''];
  if (printIsbns.some((print) => isbnDigits(print) === isbn.digits)) {
    return 'EPUB ISBN 須與印刷版 ISBN 分開編配。';
  }
  if (project.volumes.some(other => isbnDigits(other.pdfIsbn ?? '') === isbn.digits)) return 'EPUB ISBN 須與 PDF ISBN 分開編配。';
  if (project.volumes.some((other, index) => index !== volume && isbnDigits(other.epubIsbn ?? '') === isbn.digits)) {
    return 'EPUB ISBN 與其他分冊重複。請為各冊填寫獨立書號。';
  }
  return null;
}

/** Empty means the publisher elects not to assign/display an ISBN for this PDF. */
export function pdfIsbnError(project: Project, volume: number): string | null {
  const raw = project.volumes[volume]?.pdfIsbn ?? '';
  const isbn = validateIsbn(raw);
  if (isbn.status === 'empty') return null;
  if (isbn.status !== 'valid') return '請修正 PDF ISBN。';
  const uses = isbnUses(project);
  if (uses.some(u => u.digits === isbn.digits && !(u.product === 'pdf' && u.volumeIndex === volume))) return 'PDF ISBN 須與其他出版形式及分冊分開編配。';
  if (isbnDigits(project.set?.isbn ?? '') === isbn.digits) return 'PDF ISBN 須與全套 ISBN 分開編配。';
  const use = uses.find(u=>u.product==='pdf' && u.volumeIndex===volume);
  if (!use || isbnAssignmentStatus(project.content.colophon.isbnRecords,use)!=='assigned' || isbnAssignmentFor(project.content.colophon.isbnRecords,use)?.volumeId!==use.volumeId) return '請先確認本冊 PDF ISBN 的正式獲配紀錄。';
  return null;
}

/** 條碼下方的人眼可讀行，例如「9 787010 268156 ＞」。 */
export const humanReadable = (d: string) => `${d[0]} ${d.slice(1, 7)} ${d.slice(7)} ＞`;

const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const G = ['0100111', '0110011', '0011011', '0100001', '0011101', '0111001', '0000101', '0010001', '0001001', '0010111'];
const R = ['1110010', '1100110', '1101100', '1000010', '1011100', '1001110', '1010000', '1000100', '1001000', '1110100'];
const PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];

export const QUIET_LEFT = 11;
export const QUIET_RIGHT = 7;

export interface Ean13Module {
  bar: boolean;
  guard: boolean;
}

/** 依 ISO/IEC 15420 編碼 EAN-13，含左 11、右 7 模組靜區。 */
export function ean13Modules(digits: string): Ean13Module[] | null {
  if (!/^\d{13}$/.test(digits)) return null;
  const out: Ean13Module[] = [];
  const push = (bits: string, guard: boolean) => {
    for (const b of bits) out.push({ bar: b === '1', guard });
  };
  push('0'.repeat(QUIET_LEFT), false);
  push('101', true);
  const parity = PARITY[Number(digits[0])]!;
  for (let i = 0; i < 6; i++) {
    const d = Number(digits[i + 1]);
    push(parity[i] === 'L' ? L[d]! : G[d]!, false);
  }
  push('01010', true);
  for (let i = 0; i < 6; i++) push(R[Number(digits[i + 7])]!, false);
  push('101', true);
  push('0'.repeat(QUIET_RIGHT), false);
  return out;
}

// ---------- ISBN 編配與正式獲配（智能版權頁 2.0） ----------

/**
 * 格式有效（13 位、校驗碼正確）不等於正式獲配。正式獲配須記錄編配機構、登記出版者、
 * 獲配日期或通知編號，並由人工確認；確認時同時記錄登記書名，供書目歸屬核查。
 */
export type IsbnProduct = 'print' | 'epub' | 'pdf' | 'set';

export interface IsbnAssignment {
  /** 13 位數字（不含連字號） */
  isbn: string;
  product: IsbnProduct;
  /** 印刷版、EPUB 所屬分冊 */
  volumeId?: string;
  /** 編配機構 */
  agency: string;
  /** 書號登記的出版者 */
  registrant: string;
  /** 登記書名（確認時的書名，用於書目歸屬核查） */
  title: string;
  /** 獲配日期 YYYY-MM-DD */
  date: string;
  /** 獲配通知編號或文件位置 */
  evidence: string;
  confirmed: boolean;
}

export const emptyIsbnAssignment = (isbn: string, product: IsbnProduct, volumeId?: string): IsbnAssignment => ({
  isbn, product, ...(volumeId ? { volumeId } : {}), agency: '', registrant: '', title: '', date: '', evidence: '', confirmed: false,
});

export const assignmentReady = (a: IsbnAssignment) => Boolean(a.agency.trim() && a.registrant.trim() && (a.date.trim() || a.evidence.trim()));

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown) => (typeof v === 'string' ? v : '');

export function parseIsbnAssignments(v: unknown): IsbnAssignment[] | undefined {
  if (!Array.isArray(v)) return undefined;
  return v.filter(isObj).slice(0, 200).flatMap((x) => {
    const isbn = isbnDigits(str(x.isbn));
    if (!/^\d{13}$/.test(isbn)) return [];
    const product: IsbnProduct = x.product === 'epub' || x.product === 'pdf' || x.product === 'set' ? x.product : 'print';
    const a: IsbnAssignment = {
      ...emptyIsbnAssignment(isbn, product, str(x.volumeId) || undefined),
      agency: str(x.agency), registrant: str(x.registrant), title: str(x.title), date: str(x.date), evidence: str(x.evidence),
    };
    a.confirmed = x.confirmed === true && assignmentReady(a);
    return [a];
  });
}

/** ISBN 組區（registration group），依國際 ISBN 總部公布的組區號；只作提示，以獲配通知為準。 */
const GROUPS: { prefix: string; label: string; region?: string; agency?: string }[] = [
  { prefix: '978962', label: '香港', region: 'HK', agency: '香港公共圖書館書刊註冊組' },
  { prefix: '978988', label: '香港', region: 'HK', agency: '香港公共圖書館書刊註冊組' },
  { prefix: '97899937', label: '澳門', region: 'MO' }, { prefix: '97899965', label: '澳門', region: 'MO' },
  { prefix: '97899981', label: '澳門', region: 'MO' }, { prefix: '97899996', label: '澳門', region: 'MO' },
  { prefix: '978957', label: '台灣地區', region: 'TW' }, { prefix: '978986', label: '台灣地區', region: 'TW' }, { prefix: '978626', label: '台灣地區', region: 'TW' },
  { prefix: '9789971', label: '新加坡', region: 'SG' }, { prefix: '978981', label: '新加坡', region: 'SG' },
  { prefix: '97889', label: '韓國', region: 'KR' }, { prefix: '97911', label: '韓國', region: 'KR' },
  { prefix: '9798', label: '美國', region: 'US' },
  { prefix: '9787', label: '中國內地', region: 'CN' },
  { prefix: '9784', label: '日本', region: 'JP' },
  { prefix: '9782', label: '法語區' }, { prefix: '9783', label: '德語區' },
  { prefix: '9780', label: '英語區' }, { prefix: '9781', label: '英語區' },
];

export function isbnGroup(digits: string) {
  const d = isbnDigits(digits);
  return GROUPS.filter((g) => d.startsWith(g.prefix)).sort((a, b) => b.prefix.length - a.prefix.length)[0];
}

export interface IsbnUse {
  digits: string;
  raw: string;
  product: IsbnProduct;
  volumeId?: string;
  volumeIndex?: number;
}

/** 書稿中實際使用的書號：各冊印刷版、各冊 EPUB、全套。 */
export function isbnUses(p: Project): IsbnUse[] {
  const out: IsbnUse[] = [];
  p.volumes.forEach((v, i) => {
    if (v.isbn.trim()) out.push({ digits: isbnDigits(v.isbn), raw: v.isbn, product: 'print', volumeId: v.id, volumeIndex: i });
    if (v.epubIsbn?.trim()) out.push({ digits: isbnDigits(v.epubIsbn), raw: v.epubIsbn, product: 'epub', volumeId: v.id, volumeIndex: i });
    if (v.pdfIsbn?.trim()) out.push({ digits: isbnDigits(v.pdfIsbn), raw: v.pdfIsbn, product: 'pdf', volumeId: v.id, volumeIndex: i });
  });
  if (p.set?.enabled && p.set.isbn.trim()) out.push({ digits: isbnDigits(p.set.isbn), raw: p.set.isbn, product: 'set' });
  return out;
}

export const isbnAssignmentFor = (records: IsbnAssignment[] | undefined, use: Pick<IsbnUse, 'digits'>) => (records ?? []).find((a) => a.isbn === use.digits);

/** 單一書號的狀態：格式有效與正式獲配分開。 */
export type IsbnAssignmentStatus = 'invalid' | 'format-valid' | 'assigned' | 'mismatch';

export function isbnAssignmentStatus(records: IsbnAssignment[] | undefined, use: IsbnUse): IsbnAssignmentStatus {
  if (validateIsbn(use.raw).status !== 'valid') return 'invalid';
  const a = isbnAssignmentFor(records, use);
  if (!a || !a.confirmed || !assignmentReady(a)) return 'format-valid';
  if (a.product !== use.product || (use.product !== 'set' && a.volumeId && a.volumeId !== use.volumeId)) return 'mismatch';
  return 'assigned';
}
