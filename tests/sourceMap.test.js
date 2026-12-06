import { describe, expect, it } from 'vitest';
import { locateInPages, locateInSource, pageText } from '../src/interior/sourceMap';
const md = '# 第一章 转化链\n\n## 问题的提出\n\n国家治理现代化是一个长期过程[^1]，需要**制度能力**的持续转化。\n\n第二段从这里开始，讨论 GDP 与 2025 年的目标。\n\n[^1]: 注释。';
describe('預覽與稿件互相定位', () => {
    it('預覽上點到的字（標點已整理、注碼已移除）能找回原稿位置', () => {
        const at = locateInSource(md, '需要制度能力的持续转化。');
        expect(md.slice(at.offset, at.offset + 2)).toBe('需要');
    });
    it('標題帶自動編號時錯開幾個字再找', () => {
        const at = locateInSource(md, '一、问题的提出');
        expect(md.slice(at.offset, at.offset + 2)).toBe('问题');
    });
    it('點在段尾時改用前面的字', () => {
        const at = locateInSource(md, '。', '讨论 GDP 与 2025 年的目标');
        expect(md.slice(at.offset - 2, at.offset)).toBe('目标');
    });
    it('找不到時回傳 null', () => {
        expect(locateInSource(md, '完全不相干的一段文字')).toBeNull();
    });
    it('稿件游標所在的字排在哪一頁', () => {
        const pages = [
            { index: 4, html: '<p>国家治理现代化是一个长期过程<sup class="ip-fnref">1</sup>，需要</p>' },
            { index: 5, html: '<p>制度能力的持续转化。</p><p>第二段从这里开始，讨论 GDP 与 2025 年的目标。</p>' },
        ];
        expect(locateInPages(pages, md, md.indexOf('长期'))).toBe(4);
        expect(locateInPages(pages, md, md.indexOf('第二段'))).toBe(5);
        expect(locateInPages(pages, md, md.indexOf('的目标') + 3)).toBe(5);
    });
    it('頁面文字去掉注碼與標籤', () => {
        expect(pageText('<p>甲<sup class="ip-fnref">①</sup>乙&amp;丙</p>')).toBe('甲乙&丙');
    });
});
