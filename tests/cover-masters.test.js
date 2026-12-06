import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ARTWORKS } from '../src/cover/masters/artworks';
import { geo } from '../src/cover/masters/Flat';
import { MASTERS, RETIRED_TEMPLATE_IDS, SERIES } from '../src/cover/masters/registry';
import { templateDef } from '../src/template/templates';
describe('PSG Cover Masters 樣張庫', () => {
    it('登記文衡＋A–F 27 款，ID 唯一且以 pcm- 開頭', () => {
        expect(MASTERS).toHaveLength(28);
        expect(MASTERS[0].id).toBe('pcm-wenheng');
        expect(new Set(MASTERS.map((m) => m.id)).size).toBe(28);
        expect(new Set(MASTERS.map((m) => m.no)).size).toBe(28);
        for (const m of MASTERS) {
            expect(m.id).toMatch(/^pcm-([a-f]-)?[a-z]+$/);
            expect(SERIES.some((s) => s.id === m.series)).toBe(true);
        }
    });
    it('已刪除的舊模板 ID 只留升級對照，不再有自己的版面', () => {
        for (const id of RETIRED_TEMPLATE_IDS)
            expect(templateDef(id).id).toBe('classic');
    });
    it('館藏圖像逐件登記 CC0、來源頁、預覽檔雜湊，且尚未標為已審閱', () => {
        const used = new Set(MASTERS.flatMap((m) => m.art ?? []).filter((a) => a.startsWith('met-')));
        for (const a of ARTWORKS) {
            expect(a.rights).toBe('CC0-1.0');
            expect(a.sourcePage).toMatch(/^https:\/\/www\.metmuseum\.org\/art\/collection\/search\/\d+$/);
            expect(a.imageUrl).toMatch(/^https:\/\/images\.metmuseum\.org\//);
            const bytes = readFileSync(new URL('../src/cover/masters/art/' + a.preview.file, import.meta.url));
            expect(createHash('sha256').update(bytes).digest('hex')).toBe(a.preview.sha256);
            expect(a.visuallyReviewed).toBe(false);
            for (const u of a.uses)
                expect(u.printReady).toBe(u.effectivePpiFromOriginal >= 300);
        }
        for (const id of used)
            expect(ARTWORKS.some((a) => a.id === id), id).toBe(true);
    });
    it('精裝書殼與護封尺寸沿用正式精裝預設', () => {
        expect(geo('case')).toMatchObject({ W: 178, H: 246, S: 33, F: 0, b: 15, hinge: 8 });
        expect(geo('jacket')).toMatchObject({ W: 178, H: 246, S: 33, F: 80 });
        expect(geo('flapped').total).toBe(2 * 80 + 2 * 170 + 28);
    });
});
