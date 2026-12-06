export const isbnDigits = (value) => value.replace(/[\s-]/g, '');
export function checkDigit(first12) {
    let sum = 0;
    for (let i = 0; i < 12; i++)
        sum += Number(first12[i]) * (i % 2 ? 3 : 1);
    return (10 - (sum % 10)) % 10;
}
export function validateIsbn(value) {
    const digits = isbnDigits(value);
    if (!value.trim())
        return { digits, status: 'empty' };
    if (!/^97[89]\d{10}$/.test(digits))
        return { digits, status: 'format' };
    const expected = checkDigit(digits.slice(0, 12));
    return expected === Number(digits[12]) ? { digits, status: 'valid' } : { digits, status: 'checksum', expected };
}
export function epubIsbnError(project, volume) {
    const isbn = validateIsbn(project.volumes[volume]?.epubIsbn ?? '');
    if (isbn.status === 'empty')
        return null;
    if (isbn.status !== 'valid')
        return '請修正 EPUB ISBN。';
    const printIsbns = [...project.volumes.map((item) => item.isbn), project.set?.isbn ?? ''];
    if (printIsbns.some((print) => isbnDigits(print) === isbn.digits)) {
        return 'EPUB ISBN 須與印刷版 ISBN 分開編配。';
    }
    if (project.volumes.some((other, index) => index !== volume && isbnDigits(other.epubIsbn ?? '') === isbn.digits)) {
        return 'EPUB ISBN 與其他分冊重複。請為各冊填寫獨立書號。';
    }
    return null;
}
/** 條碼下方的人眼可讀行，例如「9 787010 268156 ＞」。 */
export const humanReadable = (d) => `${d[0]} ${d.slice(1, 7)} ${d.slice(7)} ＞`;
const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const G = ['0100111', '0110011', '0011011', '0100001', '0011101', '0111001', '0000101', '0010001', '0001001', '0010111'];
const R = ['1110010', '1100110', '1101100', '1000010', '1011100', '1001110', '1010000', '1000100', '1001000', '1110100'];
const PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
export const QUIET_LEFT = 11;
export const QUIET_RIGHT = 7;
/** 依 ISO/IEC 15420 編碼 EAN-13，含左 11、右 7 模組靜區。 */
export function ean13Modules(digits) {
    if (!/^\d{13}$/.test(digits))
        return null;
    const out = [];
    const push = (bits, guard) => {
        for (const b of bits)
            out.push({ bar: b === '1', guard });
    };
    push('0'.repeat(QUIET_LEFT), false);
    push('101', true);
    const parity = PARITY[Number(digits[0])];
    for (let i = 0; i < 6; i++) {
        const d = Number(digits[i + 1]);
        push(parity[i] === 'L' ? L[d] : G[d], false);
    }
    push('01010', true);
    for (let i = 0; i < 6; i++)
        push(R[Number(digits[i + 7])], false);
    push('101', true);
    push('0'.repeat(QUIET_RIGHT), false);
    return out;
}
export const emptyIsbnAssignment = (isbn, product, volumeId) => ({
    isbn, product, ...(volumeId ? { volumeId } : {}), agency: '', registrant: '', title: '', date: '', evidence: '', confirmed: false,
});
export const assignmentReady = (a) => Boolean(a.agency.trim() && a.registrant.trim() && (a.date.trim() || a.evidence.trim()));
const isObj = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v) => (typeof v === 'string' ? v : '');
export function parseIsbnAssignments(v) {
    if (!Array.isArray(v))
        return undefined;
    return v.filter(isObj).slice(0, 200).flatMap((x) => {
        const isbn = isbnDigits(str(x.isbn));
        if (!/^\d{13}$/.test(isbn))
            return [];
        const product = x.product === 'epub' || x.product === 'set' ? x.product : 'print';
        const a = {
            ...emptyIsbnAssignment(isbn, product, str(x.volumeId) || undefined),
            agency: str(x.agency), registrant: str(x.registrant), title: str(x.title), date: str(x.date), evidence: str(x.evidence),
        };
        a.confirmed = x.confirmed === true && assignmentReady(a);
        return [a];
    });
}
/** ISBN 組區（registration group），依國際 ISBN 總部公布的組區號；只作提示，以獲配通知為準。 */
const GROUPS = [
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
export function isbnGroup(digits) {
    const d = isbnDigits(digits);
    return GROUPS.filter((g) => d.startsWith(g.prefix)).sort((a, b) => b.prefix.length - a.prefix.length)[0];
}
/** 書稿中實際使用的書號：各冊印刷版、各冊 EPUB、全套。 */
export function isbnUses(p) {
    const out = [];
    p.volumes.forEach((v, i) => {
        if (v.isbn.trim())
            out.push({ digits: isbnDigits(v.isbn), raw: v.isbn, product: 'print', volumeId: v.id, volumeIndex: i });
        if (v.epubIsbn?.trim())
            out.push({ digits: isbnDigits(v.epubIsbn), raw: v.epubIsbn, product: 'epub', volumeId: v.id, volumeIndex: i });
    });
    if (p.set?.enabled && p.set.isbn.trim())
        out.push({ digits: isbnDigits(p.set.isbn), raw: p.set.isbn, product: 'set' });
    return out;
}
export const isbnAssignmentFor = (records, use) => (records ?? []).find((a) => a.isbn === use.digits);
export function isbnAssignmentStatus(records, use) {
    if (validateIsbn(use.raw).status !== 'valid')
        return 'invalid';
    const a = isbnAssignmentFor(records, use);
    if (!a || !a.confirmed || !assignmentReady(a))
        return 'format-valid';
    if (a.product !== use.product || (use.product !== 'set' && a.volumeId && a.volumeId !== use.volumeId))
        return 'mismatch';
    return 'assigned';
}
