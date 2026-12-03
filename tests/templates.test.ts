import { DESIGN_META, isRedesigned } from '../src/interior/design';
import { describe, expect, it } from 'vitest';
import { INTERIOR_TEMPLATES, interiorTemplate, resolveTemplateId } from '../src/interior/templates';
import { filterTemplates, LEGACY_TEMPLATE_IDS, TEMPLATE_CATEGORIES, TEMPLATE_META, TEMPLATE_REGISTRY } from '../src/interior/registry';
import { ARTS, CATALOG, LEGACY_TO_MASTER, openingDecoHTML, openingOf, RETIRED_MASTERS, SPECS } from '../src/interior/masters';
import { layoutFor, parseInterior } from '../src/core/interior';
import { bookClass, bookVars } from '../src/interior/engine';

/** 2026-11 以前的 40 款模板 */
const OLD_40 = [
  'classic', 'modern', 'literary', 'guji', 'journal', 'textbook', 'western', 'airy', 'mono', 'report', 'magazine', 'legal', 'annals',
  'ink', 'scroll', 'thesis', 'kids', 'poetry', 'tech', 'nordic', 'v-classic', 'v-guji', 'v-literary', 'v-poetry',
  'compact', 'interdisciplinary', 'annotated', 'governance', 'economics', 'thinktank', 'british', 'american', 'german', 'swiss', 'japanese',
  'critical', 'science', 'medical', 'v-academic', 'v-commentary',
];

const NEW_IDS = ['psg-cn-gb', 'psg-tw-wenku', 'psg-jp-bunko', 'psg-kr-essay', 'psg-uk-penguin', 'psg-us-chicago', 'psg-de-bauhaus', 'psg-fr-gallimard', 'psg-ch-swiss', 'psg-se-nordic'];

describe('正文模板註冊表（十國版式）', () => {
  it('十款新模板取代參考板 A–E 與更早的模板，ID 一律 psg- 開頭、不重複', () => {
    expect(INTERIOR_TEMPLATES.map((t) => t.id)).toEqual(NEW_IDS);
    for (const id of NEW_IDS) {
      expect(TEMPLATE_META[id], id).toBeDefined();
      expect(SPECS[id], id).toBeDefined();
      expect(isRedesigned(id), id).toBe(true);
    }
    expect(Object.keys(TEMPLATE_META).sort()).toEqual([...NEW_IDS].sort());
    expect(Object.keys(SPECS).sort()).toEqual([...NEW_IDS].sort());
  });

  it('預設值取自模板規格（毫米、點），meta.json 可覆寫', () => {
    for (const t of INTERIOR_TEMPLATES) {
      const s = SPECS[t.id]!;
      const o = DESIGN_META[t.id]!.layout ?? {};
      expect(t.defaults.fontSize, t.id).toBe(o.fontSize ?? s.body.size);
      if (o.leading === undefined && o.fontSize === undefined) expect(t.defaults.leading * s.body.size, t.id).toBeCloseTo(s.body.lead, 1);
      expect([t.defaults.marginTop, t.defaults.marginBottom, t.defaults.marginInner, t.defaults.marginOuter], t.id).toEqual([o.marginTop ?? s.m.t, o.marginBottom ?? s.m.b, o.marginInner ?? s.m.i, o.marginOuter ?? s.m.o]);
      expect(TEMPLATE_META[t.id]!.trims[0], t.id).toEqual(s.trim);
    }
    expect(interiorTemplate('psg-jp-bunko').defaults.direction).toBe('vertical');
    expect(interiorTemplate('psg-de-bauhaus').defaults.chapterNumbering).toBe('arabic');
    expect(interiorTemplate('psg-fr-gallimard').defaults.chapterOpening).toBe('inline');
    expect(interiorTemplate('psg-kr-essay').defaults.chapterOpening).toBe('dedicated');
  });

  it('舊 40 款、2026-12-02 刪除的 48 款與 2026-12-03 刪除的 A–E 六款 ID 全部對應到新模板', () => {
    expect(OLD_40.every((old) => LEGACY_TEMPLATE_IDS.includes(old))).toBe(true);
    for (const old of [...OLD_40, ...Object.keys(RETIRED_MASTERS)]) {
      const id = LEGACY_TO_MASTER[old]!;
      expect(NEW_IDS, old).toContain(id);
      expect(resolveTemplateId(old)).toBe(id);
      expect(interiorTemplate(old).id).toBe(id);
    }
    expect(Object.keys(RETIRED_MASTERS)).toHaveLength(54);
    expect(resolveTemplateId('psg-sujian')).toBe('psg-fr-gallimard');
    expect(resolveTemplateId('psg-plain')).toBe('psg-uk-penguin');
    expect(resolveTemplateId('psg-congshu')).toBe('psg-cn-gb');
    expect(resolveTemplateId('psg-guya')).toBe('psg-jp-bunko');
    expect(resolveTemplateId('psg-tuban')).toBe('psg-kr-essay');
    expect(resolveTemplateId('psg-pangzhu')).toBe('psg-ch-swiss');
    expect(resolveTemplateId('psg-wenheng')).toBe('psg-fr-gallimard');
    expect(resolveTemplateId('psg-hexu')).toBe('psg-jp-bunko');
    expect(resolveTemplateId('psg-cn-gb')).toBe('psg-cn-gb');
    expect(resolveTemplateId('nope')).toBeUndefined();
  });

  it('舊書稿開啟時換成新模板並套用新預設值，保留直排與字形', () => {
    const l = parseInterior({ layout: { template: 'psg-wenheng', fontSize: 14, marginTop: 40, columns: 2, script: 'tc', art: { mode: 'default' } } }, 'sc', 1)!.layout;
    expect(l).toEqual({ ...layoutFor('psg-fr-gallimard', 'tc') });
    const v = parseInterior({ layout: { template: 'psg-sujian', direction: 'vertical' } }, 'tc', 1)!.layout;
    expect(v).toMatchObject({ template: 'psg-fr-gallimard', direction: 'vertical' });
    const old = parseInterior({ layout: { template: 'classic' } }, 'tc', 1)!.layout;
    expect(old.template).toBe('psg-tw-wenku');
    // 新模板的書稿照常保留使用者的調整
    expect(parseInterior({ layout: { template: 'psg-cn-gb', fontSize: 12 } }, 'sc', 1)!.layout.fontSize).toBe(12);
    expect(parseInterior({ layout: { template: 'psg-fr-gallimard', chapterOpening: 'dedicated' } }, 'sc', 1)!.layout.chapterOpening).toBe('dedicated');
  });

  it('三個系列各有模板', () => {
    expect(TEMPLATE_CATEGORIES.map((c) => c.id)).toEqual(['a', 'b', 'c']);
    const count = Object.fromEntries(TEMPLATE_CATEGORIES.map((c) => [c.id, TEMPLATE_REGISTRY.filter((t) => t.category === c.id).length]));
    expect(count).toEqual({ a: 4, b: 3, c: 3 });
  });

  it('每款都有章首構圖；插畫編號都在登記表裡', () => {
    for (const c of CATALOG) {
      const L = openingOf(c.id);
      expect(L, c.id).toBeDefined();
      if (L!.art) expect(ARTS[L!.art], `${c.id} ${L!.art}`).toBeDefined();
    }
  });

  it('韓式留白章首：預設上方留白不放圖，可換自訂圖或關閉', () => {
    expect(openingDecoHTML('psg-kr-essay', 1)).not.toContain('data-medium="museum-image"');
    const custom = openingDecoHTML('psg-kr-essay', 1, '第一章', { mode: 'custom', opacity: 100, scale: 100, x: 0, y: 0, fit: 'cover' }, { src: 'data:image/png;base64,AAAA', width: 1000, height: 1000 });
    expect(custom).toContain('data-art="custom"');
    expect(openingDecoHTML('psg-kr-essay', 1, '', { mode: 'off', opacity: 100, scale: 100, x: 0, y: 0, fit: 'cover' })).not.toContain('psg-art');
    expect(openingDecoHTML('psg-fr-gallimard', 3)).not.toContain('psg-art');
  });

  it('引擎套用模板：只有 psg-v3 與自己的 tpl-，外觀交給 template.css', () => {
    for (const id of NEW_IDS) {
      const l = layoutFor(id);
      expect(bookClass(l).split(/\s+/).filter((c) => c.startsWith('tpl-')), id).toEqual(['tpl-' + id]);
      expect(bookClass(l)).toContain('psg-v3');
      expect(bookVars(l, { width: 170, height: 240 })['--accent'], id).toBe(SPECS[id]!.accent);
    }
    expect(bookClass(layoutFor('psg-fr-gallimard'))).toContain('chapter-inline');
    expect(bookClass(layoutFor('psg-kr-essay'))).toContain('v3-master-opening');
    expect(bookClass(layoutFor('psg-jp-bunko'))).toContain('is-vertical');
  });
});

describe('模板篩選', () => {
  it('依系列、方向、色彩篩選', () => {
    expect(filterTemplates(TEMPLATE_REGISTRY, { category: 'a' }).map((t) => t.id)).toEqual(['psg-cn-gb', 'psg-tw-wenku', 'psg-jp-bunko', 'psg-kr-essay']);
    expect(filterTemplates(TEMPLATE_REGISTRY, { direction: 'vertical' }).map((t) => t.id)).toEqual(['psg-jp-bunko']);
    for (const t of filterTemplates(TEMPLATE_REGISTRY, { color: 'duo' })) expect(t.color).toBe('duo');
  });

  it('搜尋名稱、副名、英文名、適用類型與系列名，不分大小寫與空白', () => {
    expect(filterTemplates(TEMPLATE_REGISTRY, { q: 'nordic' }).map((t) => t.id)).toEqual(['psg-se-nordic']);
    expect(filterTemplates(TEMPLATE_REGISTRY, { q: '直排' }).map((t) => t.id)).toContain('psg-jp-bunko');
    expect(filterTemplates(TEMPLATE_REGISTRY, { q: '切口旁註' }).map((t) => t.id)).toEqual(['psg-tw-wenku']);
    expect(filterTemplates(TEMPLATE_REGISTRY, { q: 'zzz-none' })).toHaveLength(0);
  });

  it('收藏與最近使用依傳入順序，略過不存在的 ID', () => {
    expect(filterTemplates(TEMPLATE_REGISTRY, { category: 'favorites' }, ['psg-jp-bunko', 'gone', 'psg-cn-gb']).map((t) => t.id)).toEqual(['psg-jp-bunko', 'psg-cn-gb']);
    expect(filterTemplates(TEMPLATE_REGISTRY, { category: 'recent', direction: 'vertical' }, [], ['psg-cn-gb', 'psg-jp-bunko']).map((t) => t.id)).toEqual(['psg-jp-bunko']);
  });
});
