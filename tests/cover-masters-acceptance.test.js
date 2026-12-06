import { jsx as _jsx } from "react/jsx-runtime";
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MasterCover } from '../src/cover/engine';
import { sampleBook } from '../src/cover/masters/content';
import { MASTERS } from '../src/cover/masters/registry';
import { CoverBody, CoverFace } from '../src/template/CoverBody';
import { Sheet } from '../src/template/Sheet';
/**
 * A–E 版式母版出版元素驗收：同一份書稿套進 19 款母版，逐款檢查元素覆蓋、固定 ID、
 * 無寫死樣稿與母版名、繁簡一致、逐元素調整、各輸出共用同一份渲染。
 * 版面不疊壓、不越出安全區由 e2e/cover-masters.spec.ts 在瀏覽器裡量測。
 */
const ENGINE = MASTERS.slice(1);
/** 每款母版都必須有的元素（勒口只在帶勒口的展開面檢查）。副題與拼音由各版式的文字順序決定，不列為必有。 */
const REQUIRED = {
    front: ['title', 'title1', 'connector', 'title2', 'authors', 'role', 'publisher', 'publisherEn', 'logo'],
    back: ['absHead', 'abstract', 'keywords', 'meta', 'booksLogo', 'isbn', 'price'],
    spine: ['spineTitle', 'publisher', 'publisherEn', 'logo'],
    frontFlap: ['introHead', 'intro', 'valuesHead', 'values', 'readersHead', 'readers'],
    backFlap: ['biosHead', 'bios', 'pressHead', 'publisherIntro', 'qr', 'url'],
};
const render = (id, preset, part, extra = {}) => {
    const book = sampleBook({ masterId: id, preset, part, ...extra });
    return { book, html: renderToStaticMarkup(_jsx(MasterCover, { book: book, palette: "book" })) };
};
const keysOf = (html) => [...html.matchAll(/data-el="([^"]+)"/g)].map((m) => m[1]);
const textOf = (html) => html.replace(/<style[^]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ');
describe('A–E 版式母版出版元素驗收', () => {
    it('同一份書稿：19 款都具備文衡的整套出版元素', () => {
        const missing = [];
        for (const m of ENGINE) {
            // 標準書稿有連接詞；三冊套書的第二冊有冊次與全套條碼；完整壓力稿有書法水印與 QR Code
            const keys = new Set([
                ...keysOf(render(m.id, 'std', 'jacket').html),
                ...keysOf(render(m.id, 'full', 'jacket', { vols: 3, vol: 1 }).html),
            ]);
            const need = Object.entries(REQUIRED).flatMap(([panel, ks]) => ks.map((k) => `${panel}.${k}`));
            need.push('front.volume', 'spine.volume', 'back.isbnSet', 'front.watermark');
            for (const k of need)
                if (!keys.has(k))
                    missing.push(`${m.no} ${m.id} ${k}`);
        }
        expect(missing).toEqual([]);
    });
    it('每個元素鍵在一份展開面裡只出現一次（固定且唯一的 ID）', () => {
        const dup = [];
        for (const m of ENGINE) {
            for (const [preset, part] of [['full', 'jacket'], ['std', 'paperback'], ['multi', 'case']]) {
                const seen = new Map();
                for (const k of keysOf(render(m.id, preset, part, { vols: 3, vol: 1 }).html))
                    seen.set(k, (seen.get(k) ?? 0) + 1);
                for (const [k, n] of seen)
                    if (n > 1)
                        dup.push(`${m.id} ${preset}/${part} ${k}×${n}`);
            }
        }
        expect(dup).toEqual([]);
    });
    it('沒有寫死的樣稿、宣傳語或母版名稱', () => {
        const bad = [];
        for (const m of ENGINE) {
            const t = textOf(render(m.id, 'full', 'jacket').html);
            for (const w of [m.zh, m.en === 'Panorama' ? '' : m.en, '母版', 'Lorem', '示例', '範例', 'Sample'])
                if (w && t.includes(w))
                    bad.push(`${m.id}: ${w}`);
        }
        expect(bad).toEqual([]);
    });
    it('沒有資料的元素不輸出：清空副書名、拼音、QR Code、關鍵詞', () => {
        for (const m of ENGINE) {
            const book = sampleBook({ masterId: m.id, preset: 'std', part: 'jacket' });
            const c = book.content;
            c.subtitle = '';
            c.pinyin = '';
            c.keywords = [];
            c.qr.show = false;
            const keys = new Set(keysOf(renderToStaticMarkup(_jsx(MasterCover, { book: book, palette: "book" }))));
            for (const k of ['front.subtitle', 'front.pinyin', 'back.keywords', 'backFlap.qr', 'back.qr'])
                expect(keys.has(k), `${m.id} ${k}`).toBe(false);
        }
    });
    it('繁體書稿：母版自帶的固定文字（圖表標籤、條碼標籤、QR 說明）都用繁體', () => {
        const SC = /[发书内简价图学术国与读对机构册设计议载数种层览将应]/;
        const bad = [];
        for (const m of ENGINE) {
            const { html } = render(m.id, 'mixed', 'jacket', { vols: 3, vol: 1 });
            for (const tag of html.matchAll(/<(div|span|text|g)[^>]*data-el="([^"]*(?:deco:|isbn|qrCaption)[^"]*)"[^>]*>([^]*?)<\/\1>/g)) {
                const t = textOf(tag[3]);
                if (SC.test(t))
                    bad.push(`${m.id} ${tag[2]}: ${t.trim().slice(0, 30)}`);
            }
        }
        expect(bad).toEqual([]);
    });
    it('換母版不改書稿：書名、作者、ISBN、定價逐款一致', () => {
        const sig = (html) => ['front.title1', 'front.title2', 'back.isbn', 'back.price', 'backFlap.url']
            .map((k) => textOf(html.match(new RegExp(`<[^>]*data-el="${k.replace('.', '\\.')}"[^>]*>([^]*?)</(div|span)>`))?.[1] ?? '').replace(/\s+/g, ''));
        const base = sig(render(ENGINE[0].id, 'std', 'jacket').html);
        expect(base.every(Boolean)).toBe(true);
        for (const m of ENGINE)
            expect(sig(render(m.id, 'std', 'jacket').html), m.id).toEqual(base);
    });
    it('換母版不改物理尺寸：展開面與裁切尺寸逐款相同', () => {
        for (const part of ['jacket', 'paperback', 'case']) {
            const size = (id) => {
                const html = renderToStaticMarkup(_jsx(CoverBody, { book: sampleBook({ masterId: id, preset: 'std', part }) }));
                return [html.match(/class="psg-cover-engine"[^>]*style="[^"]*width:([\d.]+)px;height:([\d.]+)px/)?.slice(1), html.match(/class="cm-flat"[^>]*width:([\d.]+mm);height:([\d.]+mm)/)?.slice(1)];
            };
            const base = size(ENGINE[0].id);
            expect(base[0]).toBeDefined();
            expect(base[1]).toBeDefined();
            for (const m of ENGINE)
                expect(size(m.id), `${m.id} ${part}`).toEqual(base);
        }
    });
    it('逐元素調整：文字與圖片的位置、大小、顏色、透明度、顯示都套用，且只影響本款', () => {
        for (const m of ENGINE) {
            const { book, html } = render(m.id, 'std', 'jacket');
            const art = keysOf(html).find((k) => k.startsWith('art.') && k !== 'art.base' && k !== 'art.illus') ?? keysOf(html).find((k) => k.startsWith('art.'));
            book.style.coverEdits = {
                [m.id]: {
                    'front.title': { dx: 4, dy: -3, color: '#123456', opacity: 60, size: 120 },
                    'back.abstract': { hidden: true },
                    ...(art ? { [art]: { dx: 2, opacity: 50, scale: 110 } } : {}),
                },
            };
            const out = renderToStaticMarkup(_jsx(MasterCover, { book: book, palette: "book" }));
            const tag = (k) => out.match(new RegExp(`<[^>]*data-el="${k.replace(/[.*]/g, '\\$&')}"[^>]*>`))?.[0] ?? '';
            expect(tag('front.title'), m.id).toContain('translate:4mm -3mm');
            expect(tag('front.title'), m.id).toContain('#123456');
            expect(tag('front.title'), m.id).toMatch(/opacity:0?\.6/);
            expect(tag('back.abstract'), m.id).toContain('data-hidden');
            if (art)
                expect(tag(art), `${m.id} ${art}`).toMatch(/opacity|translate|transform/);
            // 另一款母版不受影響
            const other = ENGINE.find((x) => x.id !== m.id);
            const ob = sampleBook({ masterId: other.id, preset: 'std', part: 'jacket' });
            ob.style.coverEdits = book.style.coverEdits;
            expect(renderToStaticMarkup(_jsx(MasterCover, { book: ob, palette: "book" }))).not.toContain('#123456');
        }
    });
    it('畫布、縮圖、印張（PDF／CMYK）、圖片與 EPUB 共用同一份母版渲染', () => {
        for (const m of ENGINE) {
            const book = sampleBook({ masterId: m.id, preset: 'full', part: 'jacket' });
            book.style.coverEdits = { [m.id]: { 'front.subtitle': { dx: 3, color: '#654321' } } };
            // 每次渲染的 SVG 裁切路徑 ID 帶流水號，比較前先統一
            const norm = (h) => h.replace(/(id="|url\(#|href="#)[^"')]+/g, '$1X');
            const flat = norm(renderToStaticMarkup(_jsx(MasterCover, { book: book, masterId: m.id, palette: "book" })));
            const body = norm(renderToStaticMarkup(_jsx(CoverBody, { book: book })));
            expect(body, m.id).toContain(flat);
            for (const mode of ['print', 'proof', 'digital'])
                expect(norm(renderToStaticMarkup(_jsx(Sheet, { book: book, mode: mode }))), `${m.id} ${mode}`).toContain(flat);
            expect(norm(renderToStaticMarkup(_jsx(CoverFace, { book: book, face: "front" }))), m.id).toContain(flat);
        }
    });
});
