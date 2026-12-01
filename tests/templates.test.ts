import { DESIGN_META, isRedesigned } from '../src/interior/design';
import { describe, expect, it } from 'vitest';
import { INTERIOR_TEMPLATES, interiorTemplate, resolveTemplateId } from '../src/interior/templates';
import { filterTemplates, LEGACY_TEMPLATE_IDS, TEMPLATE_CATEGORIES, TEMPLATE_META, TEMPLATE_REGISTRY } from '../src/interior/registry';
import { ARTS, CATALOG, LEGACY_TO_MASTER, openingDecoHTML, openingOf, SPECS } from '../src/interior/masters';
import { layoutFor, parseInterior } from '../src/core/interior';
import { bookClass, bookVars } from '../src/interior/engine';

/** 2026-11 以前的 40 款模板 */
const OLD_40 = [
  'classic', 'modern', 'literary', 'guji', 'journal', 'textbook', 'western', 'airy', 'mono', 'report', 'magazine', 'legal', 'annals',
  'ink', 'scroll', 'thesis', 'kids', 'poetry', 'tech', 'nordic', 'v-classic', 'v-guji', 'v-literary', 'v-poetry',
  'compact', 'interdisciplinary', 'annotated', 'governance', 'economics', 'thinktank', 'british', 'american', 'german', 'swiss', 'japanese',
  'critical', 'science', 'medical', 'v-academic', 'v-commentary',
];

describe('PSG 編輯母版註冊表', () => {
  it('48 款母版取代舊模板，ID 一律 psg- 開頭、不重複', () => {
    expect(INTERIOR_TEMPLATES).toHaveLength(48);
    const ids = INTERIOR_TEMPLATES.map((t) => t.id);
    expect(new Set(ids).size).toBe(48);
    for (const id of ids) {
      expect(id.startsWith('psg-'), id).toBe(true);
      expect(TEMPLATE_META[id], id).toBeDefined();
      expect(SPECS[id], id).toBeDefined();
    }
    expect(Object.keys(TEMPLATE_META).sort()).toEqual([...ids].sort());
  });

  it('預設值取自母版規格（毫米、點）', () => {
    for (const t of INTERIOR_TEMPLATES) {
      const s = SPECS[t.id]!;
      // 3.0 新版可在 design/interior/<id>/meta.json 覆寫預設值
      const o = isRedesigned(t.id) ? DESIGN_META[t.id]!.layout ?? {} : {};
      expect(t.defaults.fontSize, t.id).toBe(o.fontSize ?? s.body.size);
      if (o.leading === undefined && o.fontSize === undefined) expect(t.defaults.leading * s.body.size, t.id).toBeCloseTo(s.body.lead, 1);
      expect([t.defaults.marginTop, t.defaults.marginBottom, t.defaults.marginInner, t.defaults.marginOuter], t.id).toEqual([o.marginTop ?? s.m.t, o.marginBottom ?? s.m.b, o.marginInner ?? s.m.i, o.marginOuter ?? s.m.o]);
      expect(t.defaults.columns, t.id).toBe(s.cols === 2 ? 2 : 1);
      expect(TEMPLATE_META[t.id]!.trims[0], t.id).toEqual(s.trim);
    }
  });

  it('舊 40 款 ID 全部對應到新母版', () => {
    expect([...LEGACY_TEMPLATE_IDS].sort()).toEqual([...OLD_40].sort());
    for (const old of OLD_40) {
      const id = LEGACY_TO_MASTER[old]!;
      expect(id, old).toMatch(/^psg-/);
      expect(resolveTemplateId(old)).toBe(id);
      expect(interiorTemplate(old).id).toBe(id);
    }
    expect(resolveTemplateId('psg-qingxu')).toBe('psg-qingxu');
    expect(resolveTemplateId('nope')).toBeUndefined();
  });

  it('舊書稿開啟時換成新母版並套用新預設值，保留直排與字形', () => {
    const l = parseInterior({ layout: { template: 'classic', fontSize: 14, marginTop: 40, columns: 2, script: 'tc' } }, 'sc', 1)!.layout;
    expect(l).toEqual({ ...layoutFor('psg-wenheng', 'tc') });
    const v = parseInterior({ layout: { template: 'v-poetry', direction: 'vertical' } }, 'tc', 1)!.layout;
    expect(v).toMatchObject({ template: 'psg-shiyi', direction: 'vertical' });
    // 新母版的書稿照常保留使用者的調整
    expect(parseInterior({ layout: { template: 'psg-wenheng', fontSize: 12 } }, 'sc', 1)!.layout.fontSize).toBe(12);
  });

  it('A01 replaces the retired preset in place and preserves manuscript-specific settings', () => {
    const old = {template:'psg-wenheng',marginTop:23,marginBottom:22,marginInner:23,marginOuter:19,fontSize:10.5,leading:1.82,columns:2,art:{mode:'default'}};
    const l = parseInterior({layout:old},'tc',1)!.layout;
    expect([l.marginTop,l.marginBottom,l.marginInner,l.marginOuter]).toEqual([23,29,28,21]);
    expect(l.leading*10.5).toBeCloseTo(17.5,1);
    expect(l.art?.mode).toBe('off');
    expect(l.balanceLastColumns).toBe(true);
    const custom=parseInterior({layout:{...old,marginInner:35,balanceLastColumns:false,art:{mode:'custom',imageId:'art-1'}}},'tc',1)!.layout;
    expect(custom.marginInner).toBe(35);
    expect(custom.art?.imageId).toBe('art-1');
    expect(custom.balanceLastColumns).toBe(false);
    expect(CATALOG.filter(c=>c.id==='psg-wenheng')).toHaveLength(1);
  });

  it('七個系列各有母版：常規 40 款、特色 8 款', () => {
    expect(TEMPLATE_CATEGORIES).toHaveLength(7);
    const count = Object.fromEntries(TEMPLATE_CATEGORIES.map((c) => [c.id, TEMPLATE_REGISTRY.filter((t) => t.category === c.id).length]));
    expect(count).toEqual({ classic: 8, modern: 8, humanities: 8, international: 8, eastasia: 4, applied: 4, signature: 8 });
  });

  it('每款都有章首構圖；插畫編號都在登記表裡', () => {
    for (const c of CATALOG) {
      const L = openingOf(c.id);
      expect(L, c.id).toBeDefined();
      if (L!.art) expect(ARTS[L!.art], `${c.id} ${L!.art}`).toBeDefined();
    }
  });

  it('章首裝飾層：插畫按頁面百分比定位，大數字印本章章號', () => {
    expect(openingDecoHTML('psg-wenheng', 3)).not.toContain('psg-art');
    const html = openingDecoHTML('psg-wenheng',3,'第三章',{mode:'custom',opacity:100,scale:100,x:0,y:0,fit:'contain'},{src:'data:image/png;base64,AAAA',width:1000,height:1000});
    expect(html).toContain('data-art="custom"');
    expect(html).toContain('left:12%;right:12%;bottom:12%;height:35%');
    expect(openingDecoHTML('psg-lixing', 7)).toContain('>07<');
    expect(openingDecoHTML('psg-dunhuang', 1)).toContain('psg-bg');
  });

  it('引擎套用母版：底層模板、母版 class 與顏色變數；A01 直排書也支援獨立章首構圖', () => {
    // 舊版（legacy）母版：底層模板＋母版 class
    for(const id of ['wenheng','yunzhang','shuyuan','jinshi','jingshi','gezhi','modian'].filter(id=>!isRedesigned('psg-'+id))){
      const classes = bookClass(layoutFor('psg-'+id)).split(/\s+/);
      expect(classes.filter(c=>c.startsWith('tpl-'))).toEqual(['tpl-universal','tpl-psg-'+id]);
    }
    // 任選一款仍走舊樣式層的母版（逐批改版後會越來越少）
    const legacyId = CATALOG.map((c) => c.id).find((id) => !isRedesigned(id));
    if (legacyId) {
    const legacy = layoutFor(legacyId);
    expect(bookClass(legacy)).toContain('tpl-' + legacyId);
    expect(bookClass(legacy)).toContain(' psg ');
    }
    // 3.0 新版：只有 psg-v3 與自己的 tpl-，外觀交給 template.css；A01 直排書仍用獨立章首
    const l = layoutFor('psg-wenheng');
    expect(bookClass(l).split(/\s+/).filter(c=>c.startsWith('tpl-'))).toEqual(['tpl-psg-wenheng']);
    expect(bookClass(l)).toContain('psg-v3');
    expect(bookVars(l, { width: 170, height: 240 })['--accent']).toBe(SPECS['psg-wenheng']!.accent);
    expect(bookClass({ ...l, direction: 'vertical' })).toContain('v3-master-opening');
  });
});

describe('模板篩選', () => {
  it('依系列、欄數、色彩篩選', () => {
    expect(filterTemplates(TEMPLATE_REGISTRY, { category: 'signature' })).toHaveLength(8);
    expect(filterTemplates(TEMPLATE_REGISTRY, { columns: 2 }).map((t) => t.id).sort()).toEqual(['psg-comparative', 'psg-international', 'psg-maritime', 'psg-shuju']);
    for (const t of filterTemplates(TEMPLATE_REGISTRY, { color: 'mono' })) expect(t.color).toBe('mono');
  });

  it('搜尋名稱、副名、英文名、適用類型與系列名，不分大小寫與空白', () => {
    expect(filterTemplates(TEMPLATE_REGISTRY, { q: 'collegiate' }).map((t) => t.id)).toEqual(['psg-collegiate']);
    expect(filterTemplates(TEMPLATE_REGISTRY, { q: '敦煌' }).map((t) => t.id)).toContain('psg-dunhuang');
    expect(filterTemplates(TEMPLATE_REGISTRY, { q: '朱墨文衡' }).map((t) => t.id)).toEqual(['psg-wenheng']);
    expect(filterTemplates(TEMPLATE_REGISTRY, { q: '特色出版' })).toHaveLength(8);
    expect(filterTemplates(TEMPLATE_REGISTRY, { q: 'zzz-none' })).toHaveLength(0);
  });

  it('收藏與最近使用依傳入順序，略過不存在的 ID', () => {
    expect(filterTemplates(TEMPLATE_REGISTRY, { category: 'favorites' }, ['psg-qingxu', 'gone', 'psg-wenheng']).map((t) => t.id)).toEqual(['psg-qingxu', 'psg-wenheng']);
    expect(filterTemplates(TEMPLATE_REGISTRY, { category: 'recent', columns: 2 }, [], ['psg-wenheng', 'psg-maritime']).map((t) => t.id)).toEqual(['psg-maritime']);
  });
});
