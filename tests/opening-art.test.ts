import { describe, expect, it } from 'vitest';
import { layoutFor, parseInterior } from '../src/core/interior';
import { bookVars } from '../src/interior/engine';
import { artPPI, CATALOG, masterHeadSizes, masterHeadType, openingArtFrame, openingDecoHTML } from '../src/interior/masters';
import { checkInterior } from '../src/interior/check';

const base = { mode: 'default', opacity: 100, scale: 100, x: 0, y: 0, fit: 'cover' } as const;
const img = { id: 'a', name: 'art.png', src: 'data:image/png;base64,AAAA', width: 2000, height: 1200 };

describe('章首插畫設定', () => {
  it('讀檔時驗證；沒有設定就不寫進去', () => {
    const l = parseInterior({ layout: { template: 'psg-wenheng', art: { mode: 'custom', imageId: 'a', opacity: 5, scale: 120, x: 99, fit: 'x' } } }, 'sc', 1)!.layout;
    expect(l.art).toEqual({ mode: 'custom', imageId: 'a', opacity: 100, scale: 120, x: 0, y: 0, fit: 'cover' });
    expect(parseInterior({ layout: { template: 'psg-wenheng' } }, 'sc', 1)!.layout.art).toBeUndefined();
  });

  it('關閉只拿掉插畫，排印裝飾照留；自訂換成圖片；大小與位移用 transform', () => {
    expect(openingDecoHTML('psg-wenheng', 1, '第一章', { ...base, mode: 'off' })).not.toContain('psg-art');
    expect(openingDecoHTML('psg-lixing', 1, '第一章', { ...base, mode: 'off' })).toContain('>01<');
    const custom = openingDecoHTML('psg-wenheng', 1, '第一章', { ...base, mode: 'custom', scale: 120, x: 10, fit: 'contain' }, img);
    expect(custom).toContain('<img src="data:image/png;base64,AAAA"');
    expect(custom).toContain('object-fit:contain');
    expect(custom).toContain('translate(10%, 0%) scale(1.2)');
    // A01 4.2: default and missing custom images both print a text-only opener.
    expect(openingDecoHTML('psg-wenheng', 1, '第一章')).not.toContain('psg-art');
    expect(openingDecoHTML('psg-wenheng', 1, '', { ...base, mode: 'default' })).not.toContain('psg-art');
    expect(openingDecoHTML('psg-wenheng', 1, '', { ...base, mode: 'custom' })).not.toContain('psg-art');
  });

  it('插畫框按實際開本換算毫米，算出有效解析度', () => {
    const f = openingArtFrame('psg-wenheng', { width: 170, height: 240 })!;
    expect(f.w).toBeCloseTo(129.2);
    expect(f.h).toBeCloseTo(84);
    expect(openingArtFrame('psg-wenheng', { width: 170, height: 240 }, 150)!.w).toBeCloseTo(193.8);
    expect(openingArtFrame('psg-jingwei', { width: 170, height: 240 })).toBeUndefined();
    // 新文衡版心插畫框 129.2 × 84 mm；cover 由較低的有效解析度限制。
    expect(artPPI({ width: 2000, height: 1200 }, f, 'cover')).toBe(363);
    expect(artPPI({ width: 4000, height: 2400 }, f, 'contain')).toBeGreaterThan(300);
  });

  it('品質檢查提醒低解析度的自訂插畫，並不把它算成沒用到的圖片', () => {
    const layout = { ...layoutFor('psg-wenheng'), art: { ...base, mode: 'custom' as const, imageId: 'a' } };
    const adequate = checkInterior({ chapters: [], allChapters: [], images: [img], layout, size: { width: 170, height: 240 }, result: null });
    expect(adequate.some(f => f.id === 'art-ppi')).toBe(false);
    const low = { ...img, width: 1500, height: 900 };
    const out = checkInterior({ chapters: [], allChapters: [], images: [low], layout, size: { width: 170, height: 240 }, result: null });
    expect(out.find((f) => f.id === 'art-ppi')?.title).toContain('272 ppi');
    expect(out.some((f) => f.id === 'unused')).toBe(false);
  });
});

describe('章首大數字', () => {
  it('章號為 0（不編號）時不印裝飾大數字，色帶照留', () => {
    expect(openingDecoHTML('psg-lixing', 0)).not.toMatch(/psg-num/);
    expect(openingDecoHTML('psg-lunzheng', 0)).toContain('psg-split');
    expect(openingDecoHTML('psg-lunzheng', 0)).not.toContain('<span>');
  });
});

describe('章首字號', () => {
  it('預設跟著母版，填了就覆蓋', () => {
    expect(masterHeadSizes('psg-wenheng')).toEqual({ label: 14, title: 24 });
    expect(masterHeadSizes('psg-collegiate')).toEqual({ label: 13, title: 26 });
    const size = { width: 170, height: 240 };
    expect(bookVars(layoutFor('psg-qingxu'), size)['--c-title']).toBe('19pt');
    expect(bookVars({ ...layoutFor('psg-qingxu'), chapterTitleSize: 28, chapterLabelSize: 12 }, size)).toMatchObject({ '--c-title': '28pt', '--c-label': '12pt' });
    const l = parseInterior({ layout: { template: 'psg-wenheng', chapterTitleSize: 99, chapterLabelSize: 12 } }, 'sc', 1)!.layout;
    expect(l.chapterTitleSize).toBe(22);
    // 48 款都有自己的字級，章名介於 17–32 pt
    for (const id of CATALOG.map((c) => c.id)) {
      const t = masterHeadType(id);
      expect(t.title, id).toBeGreaterThanOrEqual(17);
      expect(t.title, id).toBeLessThanOrEqual(32);
      // Modian uses a separate vertical title slip, not a subordinate horizontal kicker.
      if (id === 'psg-modian') {
        expect(masterHeadSizes(id)).toEqual({ label: 15, title: 23 });
        expect(t.label, id).toBeLessThan(t.title);
      } else if (id==='psg-wenheng') {
        expect(t.label).toBe(14); expect(t.label).toBeLessThan(t.title);
      } else {
        expect(t.label, id).toBeLessThan(t.title / 1.8);
      }
    }
    expect(bookVars(layoutFor('psg-modian'), size)).toMatchObject({ '--c-label': '15pt', '--c-title': '23pt' });
    expect(bookVars({ ...layoutFor('psg-modian'), chapterLabelSize: 12, chapterTitleSize: 28 }, size)).toMatchObject({ '--c-label': '12pt', '--c-title': '28pt' });
    expect(l.chapterLabelSize).toBe(12);
  });
});

it('A01 4.2 persists independent part artwork and chapter folio',()=>{
 const l=parseInterior({layout:{...layoutFor('psg-wenheng'),partArt:{...base,mode:'custom',imageId:'part',scale:25,fit:'contain'},art:{...base,mode:'custom',imageId:'chapter'},chapterFolio:true}},'tc',1)!.layout;
 expect(l.partArt?.imageId).toBe('part');expect(l.partArt?.scale).toBe(25);expect(l.art?.imageId).toBe('chapter');expect(l.chapterFolio).toBe(true);
 expect([l.marginTop,l.marginBottom,l.marginInner,l.marginOuter]).toEqual([23,29,28,21]);expect(l.partIntro).toBe('next');
 const result=checkInterior({chapters:[],allChapters:[],images:[{...img,id:'part'}],layout:l,size:{width:170,height:240},result:null});expect(result.some(f=>f.id==='unused')).toBe(false);
});
