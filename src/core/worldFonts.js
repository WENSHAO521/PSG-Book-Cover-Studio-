/**
 * 中文字族沒有的文字，依序往後找的網路字型（全部是 Noto 系列，SIL OFL 1.1，由 src/styles/fonts.css 載入）。
 * 每個字族都帶 unicode-range 切片：排在中文字族後面，只有中文字族缺的字才會用到，而且只下載那幾個字所在的切片。
 * 封面母版、文衡封面（jacket.css 的 --psg-world-*）與內文排版共用這一份清單。
 */
/** 宋體（襯線）系：有襯線版的文字用襯線版，沒有的用黑體版補。 */
export const WORLD_SERIF = [
    'Noto Sans HK',
    'Noto Serif JP',
    'Noto Serif KR',
    'Noto Serif',
    'Noto Serif Hebrew',
    'Noto Naskh Arabic',
    'Noto Sans Syriac',
    'Noto Serif Devanagari',
    'Noto Sans Bengali',
    'Noto Sans Gurmukhi',
    'Noto Sans Gujarati',
    'Noto Sans Tamil',
    'Noto Sans Telugu',
    'Noto Sans Kannada',
    'Noto Sans Malayalam',
    'Noto Sans Sinhala',
    'Noto Serif Thai',
    'Noto Sans Lao',
    'Noto Sans Khmer',
    'Noto Sans Myanmar',
    'Noto Serif Tibetan',
    'Noto Sans Mongolian',
    'Noto Sans Yi',
    'Noto Sans Georgian',
    'Noto Sans Armenian',
    'Noto Sans Ethiopic',
    'Noto Sans Math',
    'Noto Sans Symbols 2',
];
/** 黑體（無襯線）系。 */
export const WORLD_SANS = [
    'Noto Sans HK',
    'Noto Sans JP',
    'Noto Sans KR',
    'Noto Sans',
    'Noto Sans Hebrew',
    'Noto Sans Arabic',
    'Noto Sans Syriac',
    'Noto Sans Devanagari',
    'Noto Sans Bengali',
    'Noto Sans Gurmukhi',
    'Noto Sans Gujarati',
    'Noto Sans Tamil',
    'Noto Sans Telugu',
    'Noto Sans Kannada',
    'Noto Sans Malayalam',
    'Noto Sans Sinhala',
    'Noto Sans Thai',
    'Noto Sans Lao',
    'Noto Sans Khmer',
    'Noto Sans Myanmar',
    'Noto Serif Tibetan',
    'Noto Sans Mongolian',
    'Noto Sans Yi',
    'Noto Sans Georgian',
    'Noto Sans Armenian',
    'Noto Sans Ethiopic',
    'Noto Sans Math',
    'Noto Sans Symbols 2',
];
/** CSS font-family 片段（單引號）。 */
export const worldCss = (list) => list.map((f) => `'${f}'`).join(', ');
/**
 * 以西文為主的文字：拉丁、希臘、西里爾字母佔字母的大多數，幾乎沒有中日韓字。
 * 這種段落要用西文排法（靠左、可斷字、不加中文字距、不首行縮兩字），否則窄欄左右對齊會把字距拉得很開。
 */
export function isLatinText(s) {
    let latin = 0;
    let cjk = 0;
    for (const ch of s) {
        const c = ch.codePointAt(0);
        if ((c >= 0x41 && c <= 0x5a) || (c >= 0x61 && c <= 0x7a) || (c >= 0xc0 && c <= 0x24f) || (c >= 0x370 && c <= 0x52f) || (c >= 0x1e00 && c <= 0x1fff))
            latin++;
        else if ((c >= 0x3040 && c <= 0x30ff) || (c >= 0x3400 && c <= 0x9fff) || (c >= 0xac00 && c <= 0xd7af) || (c >= 0xf900 && c <= 0xfaff) || (c >= 0x20000 && c <= 0x3134f))
            cjk++;
    }
    return latin >= 3 && cjk * 8 <= latin;
}
/** 西文段落的 lang（讓瀏覽器依英文規則斷字）。 */
export const latinLang = (s) => (isLatinText(s) ? 'en' : undefined);
