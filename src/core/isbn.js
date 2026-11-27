export const isbnDigits = (value) => value.replace(/[\s-]/g, '');
export function checkDigit(first12) {
    let sum = 0;
    for (let i = 0; i < 12; i++)
        sum += Number(first12[i]) * (i % 2 ? 3 : 1);
    return (10 - (sum % 10)) % 10;
}
export function validateIsbn(value) {
    const digits = isbnDigits(value);
    if (!digits)
        return { digits, status: 'empty' };
    if (!/^97[89]\d{10}$/.test(digits))
        return { digits, status: 'format' };
    const expected = checkDigit(digits.slice(0, 12));
    return expected === Number(digits[12]) ? { digits, status: 'valid' } : { digits, status: 'checksum', expected };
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
