// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { htmlToMarkdown } from '../src/ui/docx';
describe('word to markdown', () => {
    it('converts headings, marks, lists, tables, images with captions and footnotes', () => {
        const html = [
            '<h1>第一章 開端</h1>',
            '<p>正文<strong>粗體</strong>與<em>斜體</em><sup><a href="#footnote-1" id="footnote-ref-1">[1]</a></sup>，2*3。</p>',
            '<ul><li>甲<ul><li>乙</li></ul></li><li>丙</li></ul>',
            '<table><tr><td><p>欄 A</p></td><td><p>欄|B</p></td></tr><tr><td><p>1</p></td><td><p>2</p></td></tr></table>',
            '<p><img src="稿-01.png" /></p><p>圖 1 年度指數</p>',
            '<ol><li id="footnote-1"><p>注釋文字。 <a href="#footnote-ref-1">↑</a></p></li></ol>',
        ].join('');
        const md = htmlToMarkdown(html);
        expect(md).toContain('# 第一章 開端');
        expect(md).toContain('正文**粗體**與*斜體*[^1]，2\\*3。');
        expect(md).toContain('- 甲\n  - 乙\n- 丙');
        expect(md).toContain('| 欄 A | 欄\\|B |\n| --- | --- |\n| 1 | 2 |');
        expect(md).toContain('![年度指數](稿-01.png)');
        expect(md.trim().endsWith('[^1]: 注釋文字。')).toBe(true);
    });
});
