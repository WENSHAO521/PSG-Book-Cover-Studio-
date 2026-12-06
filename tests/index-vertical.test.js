import { describe, expect, it } from 'vitest';
import { defaultInterior, parseInterior, wordCount } from '../src/core/interior';
import { buildIndex, cnsRank, compareTerms, folioList, markRuns, parseTerms, pinyinLetter, strokes, termMatcher } from '../src/interior/indexer';
import { parseInline, runsText } from '../src/interior/markdown';
import { verticalText } from '../src/interior/render';
import { INTERIOR_TEMPLATES } from '../src/interior/templates';
const hit = (page, folio = String(page), volume = 0) => ({ volume, page, folio });
describe('index marks', () => {
    it('parses [[term]], [[shown|key]] and invisible [[|key]] marks before the text', () => {
        const runs = parseInline('見[[孔子]]與[[夫子|孔子]]，[[|改革!農村改革]]完');
        expect(runsText(runs)).toBe('見孔子與夫子，完');
        expect(runs.filter((r) => r.ix).map((r) => r.ix)).toEqual(['孔子', '孔子', '改革!農村改革']);
        expect(runs[1]).toEqual({ t: '', ix: '孔子' });
        expect(wordCount('見[[孔子]]與[[夫子|孔子]]')).toBe(6);
    });
    it('reads a term list with aliases, sub-entries, cross references and comments', () => {
        const t = parseTerms('# 備註\n五年規劃\n孔丘、仲尼 = 孔子\n改革!農村改革\n陶淵明 → 陶潛\n');
        expect(t.rules).toEqual([
            { text: '五年規劃', key: '五年規劃' },
            { text: '孔丘', key: '孔子' },
            { text: '仲尼', key: '孔子' },
            { text: '農村改革', key: '改革!農村改革' },
        ]);
        expect(t.refs).toEqual(['陶淵明→陶潛']);
    });
    it('marks every occurrence, longest term first, and respects Latin word edges', () => {
        const m = termMatcher(parseTerms('改革\n農村改革\nAI').rules);
        const runs = markRuns([{ t: '農村改革與改革，MAIN 與 AI' }, { t: '改革', code: true }], m);
        expect(runs.filter((r) => r.ix).map((r) => r.ix)).toEqual(['農村改革', '改革', 'AI']);
        expect(runsText(runs)).toBe('農村改革與改革，MAIN 與 AI改革');
    });
});
describe('review fixes for the index', () => {
    it('matches terms across bold or italic boundaries and checks Latin edges on the whole word', () => {
        const m = termMatcher(parseTerms('農村改革\nAI').rules);
        const runs = markRuns([{ t: '推動農村' }, { t: '改革', b: true }, { t: '與 M' }, { t: 'AI', b: true }, { t: 'N' }], m);
        expect(runs.filter((r) => r.ix).map((r) => r.ix)).toEqual(['農村改革']);
        expect(runsText(runs)).toBe('推動農村改革與 MAIN');
        expect(runs.find((r) => r.t === '改革')?.b).toBe(true);
    });
    it('does not merge a Roman front-matter page and an Arabic body page into one range', () => {
        expect(folioList([hit(3, 'iv'), hit(4, '1'), hit(5, '2')], { en: false })).toBe('iv，1–2');
    });
});
describe('index sorting', () => {
    it('knows stroke counts and pinyin initials', () => {
        expect(strokes('一')).toBe(1);
        expect(strokes('國')).toBe(11);
        expect(strokes('国')).toBe(8);
        expect(pinyinLetter('張')).toBe('Z');
        expect(pinyinLetter('安')).toBe('A');
    });
    it('groups by stroke count with Latin entries last', () => {
        const hits = new Map([['國家', [hit(3)]], ['人口', [hit(5)]], ['一國兩制', [hit(2)]], ['Smith', [hit(9)]], ['人才', [hit(4)]]]);
        const g = buildIndex(hits, [], 'stroke', 'tc');
        expect(g.map((x) => x.label)).toEqual(['一畫', '二畫', '十一畫', 'S']);
        expect(g[1].entries.map((e) => e.term).sort()).toEqual(['人口', '人才'].sort());
    });
    it('groups by pinyin initial and nests sub-entries and cross references', () => {
        const hits = new Map([['治理', [hit(5)]], ['改革!農村改革', [hit(7)]], ['改革', [hit(2)]], ['安全', [hit(1)]]]);
        const g = buildIndex(hits, ['陶淵明→陶潛'], 'pinyin', 'sc');
        expect(g.map((x) => x.label)).toEqual(['A', 'G', 'T', 'Z']);
        const gai = g[1].entries[0];
        expect(gai.term).toBe('改革');
        expect(gai.subs.map((s) => s.term)).toEqual(['農村改革']);
        expect(g[2].entries[0]).toMatchObject({ term: '陶淵明', see: '陶潛', hits: [] });
    });
    it('merges consecutive pages into ranges and labels volumes', () => {
        expect(folioList([hit(3), hit(4), hit(5), hit(9)], { en: false })).toBe('3–5，9');
        expect(folioList([hit(1, 'iii'), hit(8)], { en: true })).toBe('iii, 8');
        expect(folioList([hit(2, '2', 0), hit(4, '4', 1)], { en: false, volumeLabel: (v) => ['上冊', '下冊'][v] })).toBe('上冊 2；下冊 4');
    });
});
describe('vertical layout', () => {
    it('turns curly quotes into corner brackets and sets short numbers upright', () => {
        expect(verticalText('“十五五”時期')).toBe('「十五五」時期');
        expect(verticalText('他說‘好’')).toBe('他說『好』');
        expect(verticalText("don’t")).toBe('don’t');
        expect(verticalText('第3章，2024年')).toBe('第<span class="ip-tcy">3</span>章，<span class="ip-up">2024</span>年');
        expect(verticalText('3.14 與 v2')).toBe('3.14 與 v2');
    });
    it('keeps the direction through a file round trip and when an old vertical template is migrated', () => {
        // 只有和式縱書預設直排；排列方向是書稿自己的設定
        expect(INTERIOR_TEMPLATES.filter((t) => t.defaults.direction === 'vertical').map((t) => t.id)).toEqual(['psg-jp-bunko']);
        const migrated = parseInterior({ layout: { template: 'v-guji', direction: 'vertical', fontSize: 14 } }, 'tc', 1);
        expect(migrated.layout).toMatchObject({ template: 'psg-jp-bunko', direction: 'vertical', fontSize: 10 });
        const it0 = defaultInterior('tc');
        expect(it0.index.sort).toBe('stroke');
        const raw = JSON.parse(JSON.stringify({ ...it0, layout: { ...it0.layout, direction: 'vertical' }, index: { ...it0.index, terms: '孔子', scope: 'volume', columns: 3 } }));
        const back = parseInterior(raw, 'tc', 1);
        expect(back.layout.direction).toBe('vertical');
        expect(back.index).toMatchObject({ terms: '孔子', scope: 'volume', columns: 2 });
        // 舊檔沒有這兩項
        const old = parseInterior({ layout: { template: 'classic' } }, 'sc', 1);
        expect(old.layout.direction).toBe('horizontal');
        expect(old.index.sort).toBe('pinyin');
    });
});
describe('index stroke order (CNS11643)', () => {
    it('orders same-stroke characters by first stroke: horizontal, vertical, left-falling, dot, turning', () => {
        const hits = new Map([['之', [hit(1)]], ['川', [hit(2)]], ['三', [hit(3)]], ['山', [hit(4)]]]);
        const g = buildIndex(hits, [], 'stroke', 'tc');
        const flat = g.flatMap((x) => x.entries.map((e) => e.term));
        // 三 111、山 252、川 322 同為三畫；之在全字庫是四畫（4134）
        expect(flat).toEqual(['三', '山', '川', '之']);
        expect(g.map((x) => x.label)).toEqual(['三畫', '四畫']);
    });
    it('compares stroke by stroke after the first stroke', () => {
        expect(compareTerms('王', '井', 'stroke')).toBeLessThan(0); // 1121 < 1132
        expect(cnsRank('王')).toBeGreaterThan(0);
        expect(cnsRank('A')).toBe(0);
    });
    it('can fall back to the browser stroke collation', () => {
        const hits = new Map([['山', [hit(1)]], ['三', [hit(2)]]]);
        expect(buildIndex(hits, [], 'stroke', 'tc', false, 'icu').flatMap((x) => x.entries.map((e) => e.term))).toHaveLength(2);
    });
});
