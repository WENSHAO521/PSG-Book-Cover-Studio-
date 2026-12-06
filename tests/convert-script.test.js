import { describe, expect, it } from 'vitest';
import { createChapter, ensureInterior } from '../src/core/interior';
import { createProject } from '../src/core/project';
import { convertMarkdown, convertProjectScript, convertQuotes, loadConverter } from '../src/interior/convertScript';
describe('稿件繁簡轉換', () => {
    it('Markdown 的圖片檔名、網址與程式碼不轉，引號依需要換成直角', async () => {
        const tw = await loadConverter('twp');
        const md = '# 软件与发展\n\n他说“头发”很重要。见 https://example.com/中国 与 ![图说](图1.png)，`代码`不转。';
        expect(convertMarkdown(md, tw, true, true)).toBe('# 軟體與發展\n\n他說「頭髮」很重要。見 https://example.com/中国 與 ![圖說](图1.png)，`代码`不轉。');
    });
    it('~~~ 圍起來的程式碼也不轉', async () => {
        const tw = await loadConverter('twp');
        expect(convertMarkdown('软件\n\n~~~\n头发 = 1\n~~~\n\n头发', tw, false, true)).toBe('軟體\n\n~~~\n头发 = 1\n~~~\n\n頭髮');
    });
    it('英文句子裡的彎引號不換', () => {
        expect(convertQuotes('He said “hello” and don’t.', true)).toBe('He said “hello” and don’t.');
        expect(convertQuotes('「十五五」', false)).toBe('“十五五”');
    });
    it('整本簡轉繁：稿件、書目與用字設定一起改', async () => {
        const p = createProject('sample');
        const it = ensureInterior(p);
        it.chapters.push(createChapter('# 第一章 国家治理\n\n“十五五”时期。', 0));
        const conv = await loadConverter('tw');
        const r = convertProjectScript(p, conv, 'tw', { quotes: true, meta: true });
        expect(r.chapters).toBe(1);
        expect(it.chapters[0].md).toBe('# 第一章 國家治理\n\n「十五五」時期。');
        expect(p.content.titleLine1).toBe('中國發展戰略');
        expect(p.name).toBe('中國發展戰略與政策實踐');
        expect(p.style.script).toBe('tc');
        expect(it.layout.script).toBe('tc');
        expect(p.content.colophon.language).toBe('zh-Hant');
        expect(p.content.publisherEn).toBe('Panorama Scholarly Group Limited');
        // 再轉回簡體
        const back = await loadConverter('cn');
        convertProjectScript(p, back, 'cn', { quotes: true, meta: true });
        expect(it.chapters[0].md).toBe('# 第一章 国家治理\n\n“十五五”时期。');
        expect(p.style.script).toBe('sc');
    });
});
