import { describe, expect, it } from 'vitest';
import { createChapter, defaultInterior } from '../src/core/interior';
import { chapterRole, detectRole, firstTitle, roleStatus } from '../src/core/structure';
import { chapterNumbers } from '../src/interior/useTypeset';
describe('稿件結構辨識', () => {
    it('有明確編號的編、篇、部與 Part 判定為編', () => {
        for (const t of ['第一編 理論基礎', '第二编　制度', '第3篇 實證', '第一部 總論', '上編：歷史', 'Part I Foundations', 'PART 2'])
            expect(detectRole(t).role, t).toBe('part');
    });
    it('章與一般章名判定為章', () => {
        for (const t of ['第一章 導論', 'Chapter 3: Methods', '轉化鏈分析', '上海的城市治理', '中編纂者'])
            expect(detectRole(t).role, t).toBe('chapter');
    });
    it('說不準的回傳待確認', () => {
        for (const t of ['第一部分 背景', '第一卷', '上卷 史料', 'Book II'])
            expect(detectRole(t).role, t).toBe('pending');
    });
    it('取第一個一級標題，略過 front matter 與錨點', () => {
        expect(firstTitle('---\ntitle: x\n---\n\n# 第一編 總論 {#p1}\n\n正文')).toBe('第一編 總論');
    });
    it('手動指定優先；書前書後一律當章；待確認照章處理', () => {
        expect(chapterRole({ kind: 'body', md: '# 第一部分 背景' })).toBe('chapter');
        expect(roleStatus({ kind: 'body', md: '# 第一部分 背景' })).toBe('pending');
        expect(chapterRole({ kind: 'body', md: '# 第一部分 背景', role: 'part' })).toBe('part');
        expect(roleStatus({ kind: 'body', md: '# 第一部分 背景', role: 'part' })).toBe('manual');
        expect(chapterRole({ kind: 'body', md: '# 第一編 總論', role: 'chapter' })).toBe('chapter');
        expect(chapterRole({ kind: 'front', md: '# 第一編 總論' })).toBe('chapter');
    });
    it('編不佔章號，章序照常連續', () => {
        const it = defaultInterior('tc');
        it.chapters = [createChapter('# 第一編 理論'), createChapter('# 問題的提出'), createChapter('# 研究方法'), createChapter('# 第二編 實證'), createChapter('# 案例分析')];
        const n = chapterNumbers(it, 1);
        expect(it.chapters.map((c) => n.get(c.id) ?? 0)).toEqual([0, 1, 2, 0, 3]);
    });
});
describe('編首頁設定', () => {
    it('編首語另頁時，編名後面先強制換頁；章不受影響', async () => {
        const { prepareChapter } = await import('../src/interior/engine');
        const { layoutFor } = await import('../src/core/interior');
        const l = { ...layoutFor('classic', 'tc'), partIntro: 'next' };
        const part = prepareChapter(createChapter('# 第一編 理論\n\n編首語。'), 0, l, []);
        expect(part.part).toBe(true);
        expect(part.blocks[0]).toEqual({ type: 'pagebreak', force: true });
        const ch = prepareChapter(createChapter('# 問題\n\n正文。'), 1, l, []);
        expect(ch.blocks[0]?.type).toBe('para');
        const same = prepareChapter(createChapter('# 第一編 理論\n\n編首語。'), 0, { ...layoutFor('classic', 'tc'), partIntro: 'same' }, []);
        expect(same.blocks[0]?.type).toBe('para');
    });
});
describe('小標自動編號不和作者自寫的編號重複', () => {
    it('recognises numbers the author already wrote', async () => {
        const { hasOwnHeadingNumber } = await import('../src/interior/engine');
        for (const t of ['第二節 研究方法', '二、既有研究', '（一）早期設計', '(2) 晚近', '1.2 方法', '1.2.3 資料', '3. 結果', '1 引言', '① 甲', 'A. Intro'])
            expect(hasOwnHeadingNumber(t), t).toBe(true);
        for (const t of ['研究背景', '2024年的改革', '3D列印的應用', '一國兩制', '十分重要的問題', '1.5倍的增長', '20%的人口'])
            expect(hasOwnHeadingNumber(t), t).toBe(false);
    });
    it('does not print 一、一、 when headings already carry numbers', async () => {
        const { makeLabeler } = await import('../src/interior/engine');
        const { layoutFor } = await import('../src/core/interior');
        const label = makeLabeler('body', 1, { ...layoutFor('textbook', 'tc'), chapterNumbering: 'cn', headingNumbers: true });
        const h = (level, t) => label({ type: 'heading', level, runs: [{ t }] });
        // 3.0 母版把作者自寫的編號拆成獨立的 num，不再另印一套；自動編號接續作者的序號。
        expect(h(2, '第一節 背景')).toMatchObject({ num: '第一節' });
        expect(h(3, '研究方法')).toMatchObject({ num: '一、' });
        expect(h(3, '二、資料')).toMatchObject({ num: '二、' });
        expect(h(3, '分析')).toMatchObject({ num: '三、' });
    });
});
it('Wenheng 4.2 preserves authored section numbers as independent typographic labels', async () => {
    const { prepareChapter } = await import('../src/interior/engine');
    const { layoutFor } = await import('../src/core/interior');
    const c = prepareChapter(createChapter('# 第一章 測試\n\n## 第一節 研究方法\n\n文字。\n\n### 一、資料來源\n\n文字。'), 1, layoutFor('psg-wenheng', 'tc'), []);
    const h = c.blocks.filter(b => b.type === 'heading');
    expect(h.map(b => b.type === 'heading' ? b.num : '')).toEqual(['第一節', '一、']);
    expect(h.map(b => b.type === 'heading' ? b.runs.map(r => r.t).join('') : '')).toEqual(['研究方法', '資料來源']);
});
