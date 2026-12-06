import { describe, expect, it } from 'vitest';
import { createChapter, ensureInterior } from '../src/core/interior';
import { createProject } from '../src/core/project';
import { glyphFindings, withGlyphs } from '../src/interior/check';
/** 測試用的假字型宣告：只要 family 與 unicodeRange。 */
const face = (family, unicodeRange) => ({ family, weight: '400', style: 'normal', unicodeRange, status: 'unloaded' });
describe('正文缺字檢查', () => {
    const p = createProject('blank');
    const layout = ensureInterior(p).layout;
    // 簡化：讓正文堆疊的第一個中文字族只涵蓋基本漢字與 ASCII
    const fonts = [face('Noto Serif SC', 'U+0020-007E, U+3000-303F, U+4E00-9FFF'), face('Noto Serif TC', 'U+0020-007E, U+3000-303F, U+4E00-9FFF')];
    it('字族堆疊都沒有的字會列出，並指到稿件第一處', () => {
        const md = '# 第一章\n\n人名𠀋與𪚥。';
        const ch = createChapter(md);
        const f = glyphFindings([ch], layout, fonts);
        expect(f).toHaveLength(1);
        expect(f[0].title).toContain('2 個字');
        expect(f[0].chapter).toBe(ch.id);
        expect(md.slice(f[0].offset, f[0].offset + f[0].length)).toBe('𠀋');
    });
    it('公式與程式碼不檢查；沒有字型清單時不檢查', () => {
        const ch = createChapter('# 第一章\n\n公式 $\\alpha$ 與 `𠀋`。');
        expect(glyphFindings([ch], layout, fonts)).toHaveLength(0);
        expect(glyphFindings([createChapter('# 一\n\n𠀋')], layout, [])).toHaveLength(0);
    });
    it('有缺字時拿掉「內文檢查通過」', () => {
        const merged = withGlyphs([{ id: 'ok', severity: 'pass', title: '', detail: '' }], [{ id: 'glyph-x', severity: 'warning', title: '', detail: '' }]);
        expect(merged.map((f) => f.id)).toEqual(['glyph-x']);
    });
    it('圖檔名、隱藏索引詞、注碼與屬性不算印出的字', () => {
        const md = '# 第一章\n\n![圖說](𠀋.png){#𠀋 width=50%}\n\n正文[[|𠀋]]與[[人名|𠀋]]。[^𠀋]\n\n[^𠀋]: 注。';
        expect(glyphFindings([createChapter(md)], layout, fonts)).toHaveLength(0);
    });
    it('缺字同時出現在檔名與正文時，指到正文那一處', () => {
        const md = '# 第一章\n\n![圖說](𠀋.png)\n\n正文有𠀋字。';
        const f = glyphFindings([createChapter(md)], layout, fonts);
        expect(f).toHaveLength(1);
        expect(f[0].offset).toBe(md.indexOf('有𠀋') + 1);
    });
});
