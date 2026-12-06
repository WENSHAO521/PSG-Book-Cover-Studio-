import { describe, expect, it } from 'vitest';
import { createChapter, defaultInterior, layoutFor } from '../src/core/interior';
import { chapterNumberLabel, prepareChapter } from '../src/interior/engine';
import { chapterLabel } from '../src/interior/render';
import { termsOf } from '../src/interior/language';
import { cnDigits, renderLayout, romanUpper, setStyleProp } from '../src/interior/styles';
import { chapterNumbers } from '../src/interior/useTypeset';
const book = () => {
    const it = defaultInterior('tc');
    it.layout = layoutFor('psg-cn-gb', 'tc');
    it.chapters = [
        createChapter('# 第一編 總論', 0, 'body'),
        createChapter('# 背景\n\n## 問題\n\n正文', 0, 'body'),
        createChapter('# 方法', 0, 'body'),
        createChapter('# 第二編 分論', 1, 'body'),
        createChapter('# 結果', 1, 'body'),
    ];
    return it;
};
const numFmt = (it, props) => {
    if (it.styles?.book)
        delete it.styles.book.numbering;
    for (const [k, v] of Object.entries(props))
        setStyleProp(it, { level: 'book' }, 'numbering', k, { m: 'set', v });
};
describe('統一編號系統', () => {
    it('沒有設定時與舊版章號完全相同', () => {
        const it = book();
        const layout = renderLayout(it);
        for (const style of ['cn', 'arabic', 'en', 'none']) {
            const l = { ...layout, chapterNumbering: style };
            for (const n of [1, 9, 12, 105])
                expect(chapterNumberLabel(l, n)).toBe(chapterLabel(n, style, termsOf(l)));
        }
    });
    it('各種章號格式', () => {
        const cases = [
            ['cn', '第十二章'], ['cn-plain', '十二'], ['cn-upper', '第壹拾貳章'], ['arabic', '第 12 章'], ['pad2', '12'], ['pad3', '012'],
            ['roman', 'XII'], ['chapter', 'Chapter 12'], ['CHAPTER', 'CHAPTER 12'], ['bilingual', '第十二章 Chapter 12'], ['none', ''],
        ];
        for (const [format, want] of cases) {
            const it = book();
            numFmt(it, { format });
            expect(chapterNumberLabel(renderLayout(it), 12), format).toBe(want);
        }
    });
    it('自訂格式與前後綴', () => {
        const it = book();
        numFmt(it, { format: 'custom', pattern: '第{cn}講（{nn}）' });
        expect(chapterNumberLabel(renderLayout(it), 3)).toBe('第三講（03）');
        numFmt(it, { format: 'pad2', prefix: '§ ', suffix: '.' });
        expect(chapterNumberLabel(renderLayout(it), 3)).toBe('§ 03.');
    });
    it('大寫數字與羅馬數字', () => {
        expect(cnDigits(10, true)).toBe('壹拾');
        expect(cnDigits(105, true)).toBe('壹佰零伍');
        expect(cnDigits(11)).toBe('十一');
        expect(romanUpper(1999)).toBe('MCMXCIX');
    });
    it('起始號與重新起算', () => {
        const it = book();
        const ids = it.chapters.map((c) => c.id);
        expect([...chapterNumbers(it, 2).entries()]).toEqual([[ids[1], 1], [ids[2], 2], [ids[4], 3]]);
        numFmt(it, { start: 5 });
        expect(chapterNumbers(it, 2).get(ids[1])).toBe(5);
        numFmt(it, { reset: 'volume' });
        expect(chapterNumbers(it, 2).get(ids[4])).toBe(1);
    });
    it('節標題可以不編號，或改用中文編號', () => {
        const it = book();
        it.layout.headingNumbers = true;
        it.layout.chapterNumbering = 'arabic';
        const ch = it.chapters[1];
        const num = () => {
            const p = prepareChapter(ch, 1, renderLayout(it), []);
            return p.blocks.find((b) => b.type === 'heading')?.num;
        };
        expect(num()).toBe('1.1');
        numFmt(it, { heading: 'cn' });
        expect(num()).toBe('第一節');
        numFmt(it, { heading: 'none' });
        expect(num()).toBeUndefined();
    });
});
