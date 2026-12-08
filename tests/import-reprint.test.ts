import { describe, expect, it } from 'vitest';
import { createChapter, defaultInterior, layoutFor, parseInterior } from '../src/core/interior';
import { chapterRole, detectRole, resolveRoles, rolesOf, unitOf } from '../src/core/structure';
import { applyTargets, cnToInt, compareImport, headingPatterns, planImport, preflightImport } from '../src/core/importPlan';
import { applyEdition, editionMode, reprintConflicts, touchSourceSetting } from '../src/core/edition';
import { diffChars, hunksOf, sourceDiff } from '../src/interior/sourceDiff';
import { chapterNumbers, volumeChapters } from '../src/interior/useTypeset';
import { prepareChapter } from '../src/interior/engine';

const CN = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二', '十三', '十四', '十五', '十六', '十七'];
const seventeen = CN.map((n, i) => `# 第${n}篇 論題${i + 1}\n\n## 一、緣起\n\n子曰：「學而時習之,不亦說乎?」\n`).join('\n');

describe('篇的上下文判定', () => {
  it('單看標題時篇是待確認，不再固定判為編', () => {
    expect(detectRole('第三篇 實證').role).toBe('pending');
    expect(detectRole('上篇').role).toBe('pending');
    expect(detectRole('第一編 總論').role).toBe('part');
    expect(unitOf('第十七篇 論題')).toBe('篇');
    expect(unitOf('第二编 制度')).toBe('編');
    expect(unitOf('第一部分 背景')).toBe('部分');
    expect(unitOf('Chapter 3')).toBe('Chapter');
  });

  it('各篇之間沒有下層章節：十七篇全部照章排，保留原始篇名', () => {
    const it = defaultInterior('tc');
    it.chapters = planImport([{ name: 'book.md', md: seventeen }], {}).map((p) => createChapter(p.md));
    expect(it.chapters).toHaveLength(17);
    const roles = rolesOf(it);
    expect(it.chapters.every((c) => chapterRole(c, roles) === 'chapter')).toBe(true);
    expect([...roles.values()].every((r) => r.status === 'context')).toBe(true);
    // 章序照常連續；章名的「第N篇」由作者自寫，排版不另加章號
    const n = chapterNumbers(it, 1);
    expect(it.chapters.map((c) => n.get(c.id))).toEqual(CN.map((_, i) => i + 1));
    const p = prepareChapter(volumeChapters(it, 0)[16]!, 17, it.layout, []);
    expect(p.label).toBe('第十七篇');
    expect(p.title).toBe('論題17');
    expect(it.chapters[16]!.md.startsWith('# 第十七篇 論題17')).toBe(true);
  });

  it('篇下有章時篇排成編', () => {
    const list = ['# 第一篇 理論', '# 第一章 問題', '# 第二章 方法', '# 第二篇 實證', '# 第三章 案例'].map((md) => createChapter(md));
    const roles = resolveRoles(list);
    expect(list.map((c) => roles.get(c.id)!.role)).toEqual(['part', 'chapter', 'chapter', 'part', 'chapter']);
  });

  it('全書規則優先於自動判定，單章手動指定又優先於規則', () => {
    const list = ['# 第一篇 理論', '# 第一章 問題', '# 第二篇 實證'].map((md) => createChapter(md));
    list[2]!.role = 'part';
    const roles = resolveRoles(list, { 篇: 'chapter' });
    expect(list.map((c) => roles.get(c.id)!.role)).toEqual(['chapter', 'chapter', 'part']);
    expect(roles.get(list[0]!.id)!.status).toBe('rule');
    expect(roles.get(list[2]!.id)!.status).toBe('manual');
  });

  it('卷、部分仍待確認（不改變舊書稿的排法），但附上下文建議', () => {
    const list = ['# 第一卷 史料', '# 甲', '# 第二卷 史論'].map((md) => createChapter(md));
    const roles = resolveRoles(list);
    expect(roles.get(list[0]!.id)).toMatchObject({ role: 'chapter', status: 'pending', suggest: 'part' });
  });

  it('映射規則與出版模式存檔後讀回不丟失；舊專案沒有這兩項', () => {
    const it = defaultInterior('tc');
    it.structure = { rules: { 篇: 'chapter', 卷: 'part' } };
    applyEdition(it, 'reprint');
    const back = parseInterior(JSON.parse(JSON.stringify(it)), 'tc', 1)!;
    expect(back.structure).toEqual({ rules: { 篇: 'chapter', 卷: 'part' } });
    expect(back.edition).toEqual({ mode: 'reprint' });
    expect(back.layout).toMatchObject({ punct: false, quotes: 'keep', chapterNumbering: 'none', headingNumbers: false });
    const old = parseInterior({ chapters: [{ id: 'a', kind: 'body', volume: 0, md: '# 第一篇 x' }], structure: { rules: { 篇: 'bogus', 不明: 'part' } } }, 'tc', 1)!;
    expect(old.structure).toBeUndefined();
    expect(old.edition).toBeUndefined();
    expect(editionMode(old)).toBe('standard');
  });
});

describe('匯入結構確認', () => {
  it('依語義單位分組，批量改層級只改 # 記號、不改標題文字', () => {
    const md = '## 第一篇 甲\n\n正文\n\n### 一、乙\n\n正文\n\n## 第二篇 丙\n\n正文';
    const pats = headingPatterns([{ name: 'a.md', md }]);
    expect(pats.map((p) => p.key)).toEqual(['2|篇', '3|其他']);
    const out = applyTargets(md, { '2|篇': 'chapter', '3|其他': 'section' });
    expect(out).toBe('# 第一篇 甲\n\n正文\n\n## 一、乙\n\n正文\n\n# 第二篇 丙\n\n正文');
    const plan = planImport([{ name: 'a.md', md }], { '2|篇': 'chapter', '3|其他': 'section' });
    expect(plan.map((p) => [p.title, p.role])).toEqual([['第一篇 甲', 'chapter'], ['第二篇 丙', 'chapter']]);
    expect(compareImport([{ name: 'a.md', md }], plan)).toMatchObject({ identical: true, delta: 0, chapters: 2 });
  });

  it('自動判斷特殊章節位置', () => {
    const md = ['# 出版說明', '# 凡例', '# 導讀', '# 序言', '# 第一篇 甲', '# 附錄一 年表', '# 後記'].join('\n\n文字\n\n');
    const plan = planImport([{ name: 'a.md', md }], {});
    expect(plan.map((p) => p.kind)).toEqual(['front', 'front', 'front', 'front', 'body', 'back', 'back']);
  });

  it('預檢：缺圖、注文、編號不連續、程式碼區塊與重複章名', () => {
    const md = '# 第一篇 甲\n\n![](a.png) ![](b.png)[^1]\n\n# 第三篇 乙\n\n```\ncode\n\n# 第三篇 乙';
    const items = preflightImport([{ name: 'a.md', md }], ['a.png']);
    const titles = items.map((i) => i.title);
    expect(titles).toContain('缺圖：b.png');
    expect(titles).toContain('1 個注號沒有注文');
    expect(titles).toContain('程式碼區塊沒有結束');
    expect(titles.some((t) => t.includes('編號不連續'))).toBe(true);
    expect(cnToInt('十七')).toBe(17);
    expect(cnToInt('二十一')).toBe(21);
    expect(cnToInt('一百零五')).toBe(105);
  });
});

describe('文獻再版模式', () => {
  const src = '# 第一篇 學而\n\n子曰:"學而時習之,不亦說乎?"……  有朋自遠方來。\n\n## 時習\n\n註文 ABC ，異體字「爲」與「為」並存。[^1]\n\n[^1]: 見《論語》.';
  it('標準模式會改標點；差異分成內容變更與純排版差異', () => {
    const l = layoutFor('psg-cn-gb', 'tc');
    const d = sourceDiff(createChapter(src), { ...l, manuscriptMode: 'standard', punct: true, headingNumbers: true }, 1);
    expect(d.content).toBeGreaterThan(0);
    expect(d.hunks.some((h) => h.kind === 'punct')).toBe(true);
    expect(d.hunks.every((h) => h.kind !== 'text')).toBe(true);
    expect(d.numbering.length).toBeGreaterThan(0);
  });

  it('文獻再版：排版要印的文字與原文一字不差，也不自動加編號', () => {
    const it = defaultInterior('tc');
    applyEdition(it, 'reprint');
    const d = sourceDiff(createChapter(src), it.layout, 1);
    expect(d.hunks).toEqual([]);
    expect(d.numbering).toEqual([]);
    expect(reprintConflicts(it.layout)).toEqual([]);
    const p = prepareChapter(createChapter(src), 1, it.layout, []);
    expect(p.fixes).toBe(0);
  });

  it('文獻再版下打開標點整理：模式切到自訂並列出衝突；切回標準恢復母版預設', () => {
    const it = defaultInterior('tc');
    applyEdition(it, 'reprint');
    it.layout.punct = true;
    touchSourceSetting(it, 'punct');
    expect(editionMode(it)).toBe('custom');
    expect(reprintConflicts(it.layout)).toContain('自動整理標點已開啟');
    applyEdition(it, 'standard');
    expect(it.layout.punct).toBe(layoutFor(it.layout.template, 'tc').punct);
  });

  it('文獻再版下啟用空白規範化會標示為自訂', () => {
    const it = defaultInterior('tc');
    applyEdition(it, 'reprint');
    it.layout.manuscriptMode = 'standard';
    it.layout.normalizeWhitespace = true;
    touchSourceSetting(it, 'normalizeWhitespace');
    expect(editionMode(it)).toBe('custom');
    expect(reprintConflicts(it.layout)).toContain('空白規範化已開啟');
  });

  it('逐字差異：純空白算排版差異、字母數字算文字變更', () => {
    expect(hunksOf('甲  乙', '甲乙', 'x')[0]!.kind).toBe('layout');
    expect(hunksOf('甲,乙', '甲，乙', 'x')[0]!.kind).toBe('punct');
    expect(hunksOf('爲之', '為之', 'x')[0]!.kind).toBe('text');
    const ops = diffChars('abcdef', 'abXdeYf');
    expect(ops.filter((o) => o.t !== '=').map((o) => o.t + o.c).join('')).toBe('-c+X+Y');
  });
});

describe('文獻再版與編號系統', () => {
  it('切到文獻再版時，編號系統各層的章號與節編號覆寫一併關閉；之後再設會列為衝突', () => {
    const it = defaultInterior('tc');
    it.styles = { schema: 1, book: { numbering: { props: { format: { m: 'set', v: 'cn' }, heading: { m: 'set', v: 'decimal' }, prefix: { m: 'set', v: '' } } } }, chapters: { c1: { numbering: { props: { format: { m: 'set', v: 'arabic' } } } } } };
    expect(reprintConflicts(it.layout, it.styles)).toEqual(expect.arrayContaining(['編號系統設了章號格式', '編號系統設了節標題編號']));
    applyEdition(it, 'reprint');
    expect(it.styles.book!.numbering!.props!.format).toEqual({ m: 'set', v: 'none' });
    expect(it.styles.book!.numbering!.props!.heading).toEqual({ m: 'set', v: 'none' });
    expect(it.styles.chapters!.c1!.numbering!.props!.format).toEqual({ m: 'set', v: 'none' });
    expect(reprintConflicts(it.layout, it.styles)).toEqual([]);
    it.styles.chapters!.c1!.numbering!.props!.format = { m: 'set', v: 'roman' };
    expect(reprintConflicts({ ...it.layout, styles: it.styles })).toContain('編號系統設了章號格式');
  });
});
