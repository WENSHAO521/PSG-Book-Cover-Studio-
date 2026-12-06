import { jsx as _jsx } from "react/jsx-runtime";
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MasterCover } from '../src/cover/engine';
import { sampleBook } from '../src/cover/masters/content';
import { MASTERS } from '../src/cover/masters/registry';
import { caseE } from './fixtures/contributor-cases';
/**
 * 全部現行封面母版（文衡＋A–F）的署名回歸驗收（規格 §二十三）：
 * 同一份貢獻者資料套進每一款，封面要有主署名與次要署名，書脊不擠入整理者，
 * 拉丁姓名不逐字母直排，RTL 署名帶方向。
 */
const doc = (html) => new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
const text = (d, sel) => [...d.querySelectorAll(sel)].map((e) => e.textContent ?? '').join('|');
function withContributors(id, contributors, lang) {
    const book = sampleBook({ masterId: id, preset: 'std', part: 'jacket' });
    book.content = { ...book.content, contributors, credits: undefined };
    if (lang)
        book.lang = lang;
    return book;
}
describe(`封面署名回歸：全部 ${MASTERS.length} 款母版`, () => {
    const e = caseE().content.contributors;
    it('案例 E：封面主署名＋次要署名，書脊只印主作者', () => {
        const bad = [];
        for (const m of MASTERS) {
            const d = doc(renderToStaticMarkup(_jsx(MasterCover, { book: withContributors(m.id, e), palette: "book" })));
            const front = text(d, '[data-el="front.authors"], [data-el="front.byline2"], [data-el="front.role"]');
            const spine = text(d, '[data-el^="spine.authors"]');
            // 範例書是簡體：姓名用貢獻者的簡體寫法（不自動轉換，由多語言姓名提供）
            if (!front.includes('王亚南'))
                bad.push(`${m.id} 封面缺主作者`);
            if (!front.includes('宋成文'))
                bad.push(`${m.id} 封面缺整理者`);
            if (!/整理/.test(front) || !/导读/.test(front))
                bad.push(`${m.id} 封面缺「整理、导读」`);
            if (spine.includes('宋成文'))
                bad.push(`${m.id} 整理者擠入書脊`);
        }
        expect(bad).toEqual([]);
    });
    it('西文姓名在直排書脊不逐字母直排（mixed 方向）', () => {
        const latin = [{ id: 'x', kind: 'person', name: 'James C. Scott', nameLang: 'en', bio: '', roles: [{ role: 'author' }] }];
        const bad = [];
        for (const m of MASTERS) {
            const d = doc(renderToStaticMarkup(_jsx(MasterCover, { book: withContributors(m.id, latin), palette: "book" })));
            for (const el of d.querySelectorAll('[data-el^="spine.authors"] span, [data-el^="spine.authors"]')) {
                const s = el.getAttribute('style') ?? '';
                if (el.textContent?.includes('Scott') && /text-orientation:\s*upright/.test(s))
                    bad.push(m.id);
            }
        }
        expect(bad).toEqual([]);
    });
    it('RTL 姓名帶 dir="rtl"', () => {
        const ar = [{ id: 'a', kind: 'person', name: 'نجيب محفوظ', nameLang: 'ar', bio: '', roles: [{ role: 'author' }] }];
        const missing = [];
        for (const m of MASTERS) {
            const html = renderToStaticMarkup(_jsx(MasterCover, { book: withContributors(m.id, ar), palette: "book" }));
            if (!html.includes('نجيب محفوظ'))
                missing.push(`${m.id} 沒有姓名`);
            else if (!/dir="(auto|rtl)"[^>]*>نجيب محفوظ</.test(html))
                missing.push(`${m.id} 姓名沒有隔離書寫方向`);
        }
        expect(missing).toEqual([]);
    });
});
