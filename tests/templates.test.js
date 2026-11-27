import { describe, expect, it } from 'vitest';
import { INTERIOR_TEMPLATES } from '../src/interior/templates';
import { filterTemplates, LEGACY_TEMPLATE_IDS, TEMPLATE_CATEGORIES, TEMPLATE_META, TEMPLATE_REGISTRY } from '../src/interior/registry';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
const css = readFileSync(resolve(process.cwd(), 'src/interior/interior.css'), 'utf8');
describe('正文模板註冊表', () => {
    it('共 40 套：34 套橫排、6 套直排', () => {
        expect(INTERIOR_TEMPLATES).toHaveLength(40);
        expect(TEMPLATE_REGISTRY.filter((t) => t.direction === 'horizontal')).toHaveLength(34);
        expect(TEMPLATE_REGISTRY.filter((t) => t.direction === 'vertical')).toHaveLength(6);
    });
    it('ID 不重複，每套都有中繼資料', () => {
        const ids = INTERIOR_TEMPLATES.map((t) => t.id);
        expect(new Set(ids).size).toBe(ids.length);
        for (const id of ids)
            expect(TEMPLATE_META[id], id).toBeDefined();
        expect(Object.keys(TEMPLATE_META).sort()).toEqual([...ids].sort());
    });
    it('原有 24 套 ID 全部保留，新增 16 套', () => {
        expect(LEGACY_TEMPLATE_IDS).toHaveLength(24);
        const ids = new Set(INTERIOR_TEMPLATES.map((t) => t.id));
        for (const id of LEGACY_TEMPLATE_IDS)
            expect(ids.has(id), id).toBe(true);
        const added = TEMPLATE_REGISTRY.filter((t) => t.added);
        expect(added).toHaveLength(16);
        for (const t of added)
            expect(LEGACY_TEMPLATE_IDS.includes(t.id)).toBe(false);
    });
    it('七大分類各有模板，直排分類只放直排', () => {
        expect(TEMPLATE_CATEGORIES).toHaveLength(7);
        const count = Object.fromEntries(TEMPLATE_CATEGORIES.map((c) => [c.id, TEMPLATE_REGISTRY.filter((t) => t.category === c.id).length]));
        expect(count).toEqual({ academic: 8, policy: 5, international: 5, humanities: 5, textbook: 5, literary: 6, vertical: 6 });
        for (const t of TEMPLATE_REGISTRY)
            expect(t.category === 'vertical', t.id).toBe(t.direction === 'vertical');
    });
    it('每套模板都有自己的樣式規則', () => {
        for (const t of INTERIOR_TEMPLATES)
            expect(css.includes(`.tpl-${t.id} {`), t.id).toBe(true);
    });
});
describe('模板篩選', () => {
    it('依分類、方向、欄數、色彩篩選', () => {
        expect(filterTemplates(TEMPLATE_REGISTRY, { category: 'policy' })).toHaveLength(5);
        expect(filterTemplates(TEMPLATE_REGISTRY, { direction: 'vertical' })).toHaveLength(6);
        expect(filterTemplates(TEMPLATE_REGISTRY, { columns: 2 }).map((t) => t.id).sort()).toEqual(['journal', 'magazine', 'swiss']);
        for (const t of filterTemplates(TEMPLATE_REGISTRY, { color: 'mono' }))
            expect(t.color).toBe('mono');
    });
    it('搜尋名稱、英文名、適用類型與分類名，不分大小寫與空白', () => {
        expect(filterTemplates(TEMPLATE_REGISTRY, { q: 'swiss' }).map((t) => t.id)).toEqual(['swiss']);
        expect(filterTemplates(TEMPLATE_REGISTRY, { q: '智庫' }).map((t) => t.id)).toContain('thinktank');
        expect(filterTemplates(TEMPLATE_REGISTRY, { q: '東亞直排' })).toHaveLength(6);
        expect(filterTemplates(TEMPLATE_REGISTRY, { q: 'zzz-none' })).toHaveLength(0);
    });
    it('收藏與最近使用依傳入順序，略過不存在的 ID', () => {
        expect(filterTemplates(TEMPLATE_REGISTRY, { category: 'favorites' }, ['swiss', 'gone', 'classic']).map((t) => t.id)).toEqual(['swiss', 'classic']);
        expect(filterTemplates(TEMPLATE_REGISTRY, { category: 'recent', direction: 'vertical' }, [], ['classic', 'v-guji']).map((t) => t.id)).toEqual(['v-guji']);
    });
});
