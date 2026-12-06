import { describe, expect, it } from 'vitest';
import { chapterStyleDefaults, defaultInterior, layoutFor, parseInterior, createChapter } from '../src/core/interior';
import { bookClass, resolvedPartStyle } from '../src/interior/engine';
import { styleFindings } from '../src/interior/check';
import { applyStyle, createCustomStyle, deleteCustomStyle, exportCustomStyles, importCustomStyles, legacyBookSlots, MASTER, parseEditorialStyles, PRESETS, presetById, renderLayout, resolveSlot, setStyleProp, styleReferences, switchMasterStyles, KIND_PROPS, } from '../src/interior/styles';
const book = () => {
    const it = defaultInterior('tc');
    it.layout = layoutFor('psg-cn-gb', 'tc');
    it.chapters = [createChapter('# 第一章\n\n正文', 0, 'body'), createChapter('# 第二章\n\n正文', 1, 'body')];
    return it;
};
describe('樣式註冊中心', () => {
    it('ID 唯一、格式穩定、每款都有三語名稱與 schema 版本', () => {
        const ids = PRESETS.map((p) => p.id);
        expect(new Set(ids).size).toBe(ids.length);
        for (const p of PRESETS) {
            expect(p.id).toMatch(/^(PART|CH|SEC|SUB|TOC|FM|RUN|NUM|PARA|CHR|OBJ)-\d{2}$/);
            expect(p.schema).toBeGreaterThanOrEqual(1);
            expect(p.name['zh-Hant'] && p.name['zh-Hans'] && p.name.en).toBeTruthy();
            // 預設值都在屬性定義的範圍內
            for (const [k, v] of Object.entries(p.defaults)) {
                const d = KIND_PROPS[p.kind]?.[k];
                expect(d, `${p.id}.${k}`).toBeDefined();
                if (d?.type === 'number')
                    expect(v).toBeGreaterThanOrEqual(d.min);
                if (d?.type === 'enum')
                    expect(d.options).toContain(v);
            }
        }
    });
    it('舊版編首頁與章首設定都有明確映射，不建立重複樣式', () => {
        for (const v of ['center', 'top', 'half', 'left', 'number']) {
            const slots = legacyBookSlots({ partStyle: v });
            expect(presetById(slots.part.preset)?.legacy?.some((l) => l.value === v)).toBe(true);
        }
        expect(legacyBookSlots({ partStyle: 'auto' }).part?.preset).toBe(MASTER);
        for (const k of ['center', 'left', 'number', 'band', 'image-top', 'image-bottom', 'image-side', 'background']) {
            expect(legacyBookSlots({ chapterStyle: chapterStyleDefaults(k) }).chapter?.preset).toMatch(/^CH-\d\d$/);
        }
        expect(legacyBookSlots({ chapterStyle: chapterStyleDefaults('image-bottom') }).chapter?.props?.image).toEqual({ m: 'set', v: 'bottom' });
    });
});
describe('樣式繼承解析', () => {
    it('系統預設 → 全書 → 分冊 → 頁面類型 → 章節 → 局部，由低到高', () => {
        const it0 = book();
        const vol = 'v1', ch = it0.chapters[0].id;
        expect(resolveSlot(it0, 'part')).toMatchObject({ preset: 'PART-01', presetSource: 'system' });
        applyStyle(it0, { level: 'book' }, 'part', 'PART-05');
        expect(resolveSlot(it0, 'part')).toMatchObject({ preset: 'PART-05', presetSource: 'book' });
        applyStyle(it0, { level: 'volume', id: vol }, 'part', 'PART-02');
        expect(resolveSlot(it0, 'part', { volumeId: vol }).preset).toBe('PART-02');
        expect(resolveSlot(it0, 'part', { volumeId: 'other' }).preset).toBe('PART-05');
        applyStyle(it0, { level: 'pageType', id: 'body' }, 'part', 'PART-03');
        expect(resolveSlot(it0, 'part', { volumeId: vol, pageType: 'body' }).preset).toBe('PART-03');
        applyStyle(it0, { level: 'chapter', id: ch }, 'part', 'PART-08');
        expect(resolveSlot(it0, 'part', { volumeId: vol, pageType: 'body', chapterId: ch })).toMatchObject({ preset: 'PART-08', presetSource: 'chapter' });
        expect(resolveSlot(it0, 'part', { chapterId: ch, local: { part: { preset: 'PART-01' } } })).toMatchObject({ preset: 'PART-01', presetSource: 'local' });
    });
    it('繼承、母版預設、自訂、停用四種狀態不混淆', () => {
        const it0 = book();
        applyStyle(it0, { level: 'book' }, 'part', 'PART-05');
        // 繼承：取樣式預設
        expect(resolveSlot(it0, 'part').props.rule).toEqual({ value: false, source: 'book' });
        expect(resolveSlot(it0, 'part').props.top.value).toBe(22);
        // 自訂
        setStyleProp(it0, { level: 'book' }, 'part', 'top', { m: 'set', v: 40 });
        expect(resolveSlot(it0, 'part').props.top).toEqual({ value: 40, source: 'book' });
        // 分冊停用分隔線：值為空但標記 off，和「沒設定」不同
        setStyleProp(it0, { level: 'volume', id: 'v1' }, 'part', 'rule', { m: 'off' });
        expect(resolveSlot(it0, 'part', { volumeId: 'v1' }).props.rule).toEqual({ value: null, source: 'volume', off: true });
        // 章節明確回到母版預設：越過上層的自訂
        setStyleProp(it0, { level: 'chapter', id: 'c' }, 'part', 'top', { m: 'master' });
        expect(resolveSlot(it0, 'part', { chapterId: 'c' }).props.top).toEqual({ value: 22, source: 'master' });
        // 拿掉覆寫＝回到繼承
        setStyleProp(it0, { level: 'book' }, 'part', 'top', undefined);
        expect(resolveSlot(it0, 'part').props.top.value).toBe(22);
        // 超出範圍的值夾回範圍內
        setStyleProp(it0, { level: 'book' }, 'part', 'top', { m: 'set', v: 999 });
        expect(resolveSlot(it0, 'part').props.top.value).toBe(80);
    });
    it('引用不存在的樣式：改用母版設計並提出 P0 錯誤，不靜默失敗', () => {
        const it0 = book();
        it0.styles = { schema: 1, book: { toc: { preset: 'TOC-99' } }, chapters: { [it0.chapters[1].id]: { part: { preset: 'CH-01' } } } };
        const r = resolveSlot(it0, 'toc');
        expect(r.preset).toBe(MASTER);
        expect(r.warnings[0]).toContain('TOC-99');
        const f = styleFindings(renderLayout(it0), it0.chapters);
        expect(f.filter((x) => x.severity === 'error')).toHaveLength(2);
        expect(f.some((x) => x.chapter === it0.chapters[1].id)).toBe(true);
    });
    it('直排書不支援的章首樣式：明確標示限制', () => {
        const it0 = book();
        it0.layout.direction = 'vertical';
        applyStyle(it0, { level: 'book' }, 'chapter', 'CH-03');
        const r = resolveSlot(it0, 'chapter');
        expect(r.preset).toBe(MASTER);
        expect(r.warnings[0]).toContain('直排');
        expect(styleFindings(renderLayout(it0), it0.chapters)[0].severity).toBe('warning');
    });
});
describe('既有正文母版整合與相容', () => {
    it('舊編首頁設定經解析器後外觀完全不變', () => {
        for (const id of ['psg-cn-gb', 'psg-ch-swiss', 'psg-jp-bunko']) {
            const l = layoutFor(id, 'tc');
            for (const v of [undefined, 'center', 'top', 'half', 'left', 'number']) {
                expect(resolvedPartStyle({ ...l, partStyle: v })).toBe(v ?? 'center');
            }
        }
        expect(resolvedPartStyle({ ...layoutFor('psg-us-chicago', 'tc'), partStyle: 'auto' })).toBeTruthy();
    });
    it('書本根節點帶上解析後的樣式 class；新樣式寫回舊欄位', () => {
        const it0 = book();
        expect(bookClass(renderLayout(it0))).toContain('es-part-PART-01');
        expect(bookClass(renderLayout(it0))).toContain('es-chapter-master');
        applyStyle(it0, { level: 'book' }, 'part', 'PART-05');
        expect(it0.layout.partStyle).toBe('number');
        expect(bookClass(renderLayout(it0))).toMatch(/\bpart-number\b/);
        expect(bookClass(renderLayout(it0))).toContain('es-part-PART-05');
        applyStyle(it0, { level: 'book' }, 'part', 'PART-01');
        expect(it0.layout.partStyle).toBeUndefined();
        applyStyle(it0, { level: 'book' }, 'part', undefined);
        expect(it0.styles).toBeUndefined();
    });
    it('換母版三種做法：預設保留自訂、固定外觀、全部重設', () => {
        const it0 = book();
        it0.layout.chapterStyle = chapterStyleDefaults('number');
        applyStyle(it0, { level: 'chapter', id: 'c1' }, 'part', 'PART-02');
        const a = structuredClone(it0);
        switchMasterStyles(a);
        expect(a.styles).toEqual(it0.styles);
        const b = structuredClone(it0);
        switchMasterStyles(b, 'keep');
        expect(b.styles?.book?.part?.preset).toBe('PART-01');
        expect(b.styles?.book?.chapter?.preset).toBe('CH-03');
        const c = structuredClone(it0);
        switchMasterStyles(c, 'reset');
        expect(c.styles).toBeUndefined();
        expect(c.layout.chapterStyle).toBeUndefined();
    });
});
describe('資料遷移與讀檔', () => {
    it('舊書稿沒有樣式資料：照常開啟，全部沿用母版', () => {
        const it0 = parseInterior({ layout: { template: 'psg-cn-gb', partStyle: 'half' }, chapters: [] }, 'tc', 1);
        expect(it0.styles).toBeUndefined();
        expect(it0.layout.partStyle).toBe('half');
        expect(resolveSlot(it0, 'part').preset).toBe('PART-03');
    });
    it('讀檔冪等：重複讀取不重複轉換、不損毀；不認得的欄位丟掉、不認得的樣式 ID 保留待檢查', () => {
        const it0 = book();
        applyStyle(it0, { level: 'book' }, 'part', 'PART-05');
        applyStyle(it0, { level: 'chapter', id: it0.chapters[0].id }, 'chapter', 'CH-07');
        setStyleProp(it0, { level: 'book' }, 'part', 'rule', { m: 'off' });
        createCustomStyle(it0, 'part', 'PART-02', '我的編首', { top: 12 });
        const raw = JSON.parse(JSON.stringify({ ...it0, styles: { ...it0.styles, junk: 1, book: { ...it0.styles.book, toc: { preset: 'TOC-77', props: { x: { m: 'weird' } } } } } }));
        const once = parseInterior(raw, 'tc', 2);
        const twice = parseInterior(JSON.parse(JSON.stringify(once)), 'tc', 2);
        expect(twice).toEqual(once);
        expect(once.styles?.book?.toc).toEqual({ preset: 'TOC-77' });
        expect(once.styles.junk).toBeUndefined();
        expect(once.styles?.custom).toHaveLength(1);
        expect(once.layout.styles).toBeUndefined();
    });
    it('刪掉章節後，指向該章的樣式設定一併清除，不影響其他設定', () => {
        const it0 = book();
        applyStyle(it0, { level: 'chapter', id: 'gone' }, 'chapter', 'CH-03');
        applyStyle(it0, { level: 'chapter', id: it0.chapters[0].id }, 'chapter', 'CH-04');
        const out = parseInterior(JSON.parse(JSON.stringify(it0)), 'tc', 2);
        expect(Object.keys(out.styles.chapters)).toEqual([it0.chapters[0].id]);
    });
    it('非法資料不會讓書稿打不開', () => {
        for (const bad of [null, 3, 'x', [], { book: 'x' }, { book: { part: { preset: '<script>' } } }, { custom: [{ id: 'nope' }] }]) {
            expect(() => parseEditorialStyles(bad)).not.toThrow();
        }
        expect(parseEditorialStyles({ book: { part: { preset: '<script>' } } })).toBeUndefined();
    });
});
describe('自訂樣式', () => {
    it('建立、引用檢查、內建樣式不能刪', () => {
        const it0 = book();
        const c = createCustomStyle(it0, 'part', 'PART-05', '大數字・紅', { top: 30 });
        applyStyle(it0, { level: 'volume', id: 'v2' }, 'part', c.id);
        expect(resolveSlot(it0, 'part', { volumeId: 'v2' })).toMatchObject({ preset: c.id });
        expect(resolveSlot(it0, 'part', { volumeId: 'v2' }).props.top.value).toBe(30);
        expect(styleReferences(it0.styles, c.id)).toHaveLength(1);
        expect(deleteCustomStyle(it0, c.id)).toMatchObject({ ok: false });
        expect(deleteCustomStyle(it0, 'PART-01')).toMatchObject({ ok: false, reason: expect.stringContaining('內建') });
        applyStyle(it0, { level: 'volume', id: 'v2' }, 'part', undefined);
        expect(deleteCustomStyle(it0, c.id)).toEqual({ ok: true });
        expect(it0.styles).toBeUndefined();
    });
    it('匯出後匯入另一本書：ID 衝突換新、底樣式不存在的略過', () => {
        const a = book();
        const c = createCustomStyle(a, 'chapter', 'CH-04', '分野・細線');
        const json = exportCustomStyles(a.styles.custom);
        const b = book();
        createCustomStyle(b, 'chapter', 'CH-03', '既有');
        b.styles.custom[0].id = c.id;
        const bad = JSON.parse(json);
        bad.presets.push({ ...c, id: 'custom-x', base: 'CH-99' });
        const r = importCustomStyles(b, JSON.stringify(bad));
        expect(r.added).toHaveLength(1);
        expect(r.added[0].id).not.toBe(c.id);
        expect(r.errors).toHaveLength(1);
        expect(importCustomStyles(b, 'not json').errors[0]).toContain('JSON');
        expect(importCustomStyles(b, '{"format":"other"}').errors[0]).toContain('樣式檔');
    });
});
