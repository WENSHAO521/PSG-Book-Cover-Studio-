/** Cross-frame line-break policy. Offsets refer to render.unitChars, not UTF-16.
 * Zero means move to the next frame; only an empty frame can force a split.
 * Ordinary CJK text may continue at a legal character boundary. */
const NO_START = new Set([...'，。、；：？！）」』】》〉〕］｝’”…—·・%‰,.;:?!)]}ー々ぁぃぅぇぉっゃゅょァィゥェォッャュョ\uFFFC']);
const NO_END = new Set([...'（「『【《〈〔［｛‘“([{\u200B']);
const WORD = /[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{Script=Hangul}\p{Nd}]/u;
const JOIN = /^['’\u2010\u2011\-.,:/\u00b7]$/u;
const EXTEND = /\p{M}|\u200d|\ufe0e|\ufe0f|\p{Emoji_Modifier}/u;
const RI = /[\u{1f1e6}-\u{1f1ff}]/u;
export function safeFlowCut(chars, from, limit) {
    const end = Math.min(chars.length, from + limit);
    for (let cut = end; cut > from; cut--) {
        if (cut === chars.length)
            return cut - from;
        const left = chars[cut - 1] ?? '', right = chars[cut] ?? '';
        if (NO_START.has(right) || NO_END.has(left) || EXTEND.test(right) || left === '\u200d')
            continue;
        if (WORD.test(left) && WORD.test(right))
            continue;
        if (WORD.test(left) && JOIN.test(right) && WORD.test(chars[cut + 1] ?? ''))
            continue;
        if (JOIN.test(left) && WORD.test(chars[cut - 2] ?? '') && WORD.test(right))
            continue;
        if (RI.test(left) && RI.test(right)) {
            let n = 0;
            for (let j = cut - 1; j >= 0 && RI.test(chars[j] ?? ''); j--)
                n++;
            if (n % 2)
                continue;
        }
        return cut - from;
    }
    return 0;
}
