import { describe, expect, it } from 'vitest';
import { glyphLayout, hiIndex } from '../src/cover/layout/glyph';
import { LAYOUT_MASTER_SPECS } from '../src/cover/layout/catalog';
const inside = (G, l) => l.cells.every((p) => p.x >= G.box.x - 0.01 && p.y >= G.box.y - 0.01 && p.x + l.s <= G.box.x + G.box.w + 0.01 && p.y + l.s <= G.box.y + G.box.h + 0.01);
const overlap = (l) => l.cells.some((a, i) => l.cells.some((b, j) => i < j && Math.abs(a.x - b.x) < l.s - 0.01 && Math.abs(a.y - b.y) < l.s - 0.01));
describe('F 書名造型排字', () => {
    const F = LAYOUT_MASTER_SPECS.filter((m) => m.series === 'glyph');
    it('8 款書名造型母版，編號 151–158', () => {
        expect(F.map((m) => m.no)).toEqual([151, 152, 153, 154, 155, 156, 157, 158]);
        for (const m of F)
            expect(m.layout.glyph, m.id).toBeDefined();
    });
    it('1 到 32 字的書名：每款都不出框、字格不互相疊壓', () => {
        const bad = [];
        for (const m of F) {
            const G = m.layout.glyph;
            for (let n = 1; n <= 32; n++) {
                const l = glyphLayout(n, G, 30);
                if (l.cells.length !== n || !inside(G, l) || overlap(l) || !(l.s > 3))
                    bad.push(`${m.id} n=${n} s=${l.s.toFixed(1)}`);
            }
        }
        expect(bad).toEqual([]);
    });
    it('錯落版式至少兩欄、雙數欄往下錯開', () => {
        const G = F.find((m) => m.id === 'pcm-f-cuoluo').layout.glyph;
        const l = glyphLayout(4, G, 30);
        expect(new Set(l.cells.map((p) => p.x.toFixed(2))).size).toBe(2);
        expect(l.cells[2].y).toBeGreaterThan(l.cells[0].y);
    });
    it('階梯書名長時一階多字（最多 6 階），對角拆成前後兩半', () => {
        const stair = { mode: 'stair', box: { x: 20, y: 22, w: 136, h: 156 }, scale: 1.25 };
        expect(glyphLayout(5, stair, 30).mode).toBe('stair');
        const long = glyphLayout(32, stair, 30);
        expect(long.mode).toBe('stair');
        expect(new Set(long.cells.map((p) => p.y.toFixed(2))).size).toBe(6);
        expect(long.s).toBeGreaterThanOrEqual(9);
        const split = { mode: 'split', box: { x: 20, y: 22, w: 136, h: 196 } };
        const l = glyphLayout(4, split, 30);
        expect(l.cells[0].x).toBeLessThan(l.cells[3].x);
        expect(l.cells[0].y).toBeLessThan(l.cells[3].y);
    });
    it('長書名退回分行時不壓到版式留給圖與資訊的區域', () => {
        for (const id of ['pcm-f-tiba', 'pcm-f-juanzhou']) {
            const G = F.find((m) => m.id === id).layout.glyph;
            const R = G.fallback ?? G.box;
            for (const n of [40, 48, 60, 72]) {
                const l = glyphLayout(n, G, 30);
                if (l.mode === G.mode)
                    continue;
                expect(l.cells.every((p) => p.x >= R.x - 0.01 && p.y >= R.y - 0.01 && p.x + l.s <= R.x + R.w + 0.01 && p.y + l.s <= R.y + R.h + 0.01), `${id} n=${n}`).toBe(true);
            }
        }
    });
    it('點題字預設第三字，書名不足三字取最後一字', () => {
        expect(hiIndex(5)).toBe(2);
        expect(hiIndex(2)).toBe(1);
        expect(hiIndex(5, -1)).toBe(4);
    });
});
describe('書名字格與封面書法字體', () => {
    it('西文與數字連續最多四個一格，漢字一字一格', async () => {
        const { glyphTokens } = await import('../src/cover/layout/render');
        expect(glyphTokens('人工智慧 LLM 時代')).toEqual(['人', '工', '智', '慧', 'LLM', '時', '代']);
        expect(glyphTokens('2026年度Governance')).toEqual(['2026', '年', '度', 'Gove', 'rnan', 'ce']);
    });
    it('書名字體可選仙人掌明體與兩款繁體毛筆字，單一字重的字體不假加粗', async () => {
        const { parseCoverType, titleWeightOf } = await import('../src/cover/engine/coverType');
        for (const f of ['cactus', 'masa', 'bakudai']) {
            expect(parseCoverType({ titleFont: f })?.titleFont).toBe(f);
            expect(titleWeightOf({ titleFont: f, titleWeight: 900 })).toBe(400);
        }
        expect(titleWeightOf({ titleFont: 'serif', titleWeight: 900 })).toBe(900);
        const { readFileSync, readdirSync, statSync } = await import('node:fs');
        const css = readFileSync('src/styles/fonts.css', 'utf8');
        expect(css).toContain("@import '../fonts/brush/brush.css';");
        // 兩款毛筆字切片後改名（OFL 保留字型名稱），每片都小於 1 MB，部署才不會卡在大檔
        const brush = readFileSync('src/fonts/brush/brush.css', 'utf8');
        for (const [fam, dir] of [['QJ Xingshu', 'qj-xingshu'], ['QJ Maobi', 'qj-maobi']]) {
            expect(brush).toContain(`font-family: '${fam}'`);
            const files = readdirSync('src/fonts/brush/' + dir);
            expect(files.length).toBeGreaterThan(10);
            for (const f of files) {
                expect(statSync(`src/fonts/brush/${dir}/${f}`).size).toBeLessThan(1_000_000);
                expect(brush).toContain(`./${dir}/${f}`);
            }
        }
        expect(css).not.toMatch(/MasaFont|Bakudai/);
    });
    it('每款特色書名字體都有載入，字重吸附到字型實際有的字重', async () => {
        const { TITLE_FONTS, snapWeight, sideFontOf, fitsLanguage } = await import('../src/cover/engine/titleFonts');
        const { FONT } = await import('../src/cover/masters/kit');
        const { readFileSync } = await import('node:fs');
        const css = readFileSync('src/styles/fonts.css', 'utf8');
        for (const f of TITLE_FONTS) {
            expect(FONT[f.key]).toBeTruthy();
            if (!('family' in f) || f.family.startsWith('QJ '))
                continue;
            // 字體庫 lazy 字體不在 fonts.css（tests/fontLibrary.test.ts 檢查它們的樣式表）
            if ('lib' in f && f.lib)
                continue;
            const pkg = f.family.toLowerCase().replace(/\s+/g, '-');
            for (const w of f.weights)
                expect(css).toContain(`@fontsource/${pkg}/${w}.css`);
            expect(FONT[f.key]).toContain(`'${f.family}'`);
        }
        expect(snapWeight('zenmincho', 800)).toBe(700);
        expect(snapWeight('playfair', 850)).toBe(900);
        expect(snapWeight('serif', 650)).toBe(650);
        expect(sideFontOf('nanumbrush')).toBe('serif');
        expect(sideFontOf('cormorant')).toBe('cormorant');
        expect(fitsLanguage('iansui', 'zh-Hant')).toBe(true);
        expect(fitsLanguage('iansui', 'zh-Hans')).toBe(false);
        expect(fitsLanguage('cinzel', 'de')).toBe(true);
        expect(fitsLanguage('serif', 'ko')).toBe(true);
    });
});
describe('F 系列換款', () => {
    it('換掉的階梯、對角讀檔時換成題跋、冊頁；卷軸保留', async () => {
        const { upgradeMasterId } = await import('../src/template/masters/registry');
        expect(upgradeMasterId('pcm-f-jieti')).toBe('pcm-f-tiba');
        expect(upgradeMasterId('pcm-f-duijiao')).toBe('pcm-f-ceye');
        expect(upgradeMasterId('pcm-f-juanzhou')).toBeUndefined();
    });
});
describe('樣張庫專屬範例書', () => {
    it('A–F 每款母版都有自己的範例書，不共用《中国发展战略》', async () => {
        const { OWN_BOOKS } = await import('../src/cover/masters/books');
        for (const m of LAYOUT_MASTER_SPECS)
            expect(OWN_BOOKS[m.id], m.id).toBeTruthy();
    });
});
