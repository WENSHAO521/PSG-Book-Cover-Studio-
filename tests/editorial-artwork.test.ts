import { describe, expect, it } from 'vitest';
import { CATALOG, openingDecoHTML, openingArtFrame } from '../src/interior/masters';
import { ARTWORK_DIRECTIONS, ARTWORK_PILOTS } from '../src/interior/masters/editorialArtwork';

describe('R2 hybrid artwork', () => {
  it('records a design direction for exactly the 48 existing identities', () => {
    expect(Object.keys(ARTWORK_DIRECTIONS).sort()).toEqual(CATALOG.map(c => c.id).sort());
    expect(Object.keys(ARTWORK_PILOTS)).toHaveLength(15);
  });

  it.each([
    ['psg-celue', 'css'], ['psg-modern-academic', 'css'], ['psg-zonghe', 'css'],
    ['psg-moxing', 'svg'], ['psg-creative-arts', 'svg'],
    ['psg-guancha', 'css'], ['psg-pinggu', 'css'], ['psg-yunzhang', 'svg'], ['psg-cangshu', 'svg'],
    ['psg-wenheng','svg'], ['psg-shuyuan','svg'], ['psg-jinshi','svg'],
    ['psg-gezhi','svg'], ['psg-boya-research','svg'], ['psg-xueyuan','svg'],
  ])('uses the new artwork in the real chapter opening for %s', (id, medium) => {
    const html = openingDecoHTML(id, 1, '第一章');
    expect(html).toContain('data-medium="' + medium + '"');
    expect(html).toContain(medium === 'svg' ? '<svg' : 'ed-artwork');
    const frame = openingArtFrame(id, { width: 170, height: 240 });
    expect(frame?.w).toBeGreaterThan(0);
    expect(frame?.h).toBeGreaterThan(0);
    const settings = { opacity: 80, scale: 110, x: 0, y: 0, fit: 'contain' as const };
    expect(openingDecoHTML(id, 1, '第一章', { ...settings, mode: 'off' })).not.toContain('data-medium=');
    const custom = openingDecoHTML(id, 1, '第一章', { ...settings, mode: 'custom' }, { src: 'data:image/png;base64,AA==', width: 3000, height: 3000 });
    expect(custom).toContain('data-medium="image"');
    expect(custom).toContain('object-fit:contain');
    expect(custom).not.toContain('ed-artwork');
  });
});

describe('R7.1 classic opening assets',()=>{
  it('keeps seven distinct illustrated compositions and one typographic opening',()=>{
    const ids=['psg-wenheng','psg-yunzhang','psg-shuyuan','psg-jinshi','psg-gezhi','psg-boya-research','psg-xueyuan'];
    const markup=ids.map(id=>openingDecoHTML(id,1,'第一章'));
    expect(new Set(markup.map(s=>s.match(/<svg[\s\S]*?<\/svg>/)?.[0])).size).toBe(7);
    for(const html of markup){expect(html).toContain('data-medium="svg"');expect(html).not.toContain('<image ');}
    expect(openingDecoHTML('psg-jingshi',1,'第一章')).toContain('psg-num');
    expect(openingDecoHTML('psg-jingshi',1,'第一章')).not.toContain('psg-art');
  });
});
