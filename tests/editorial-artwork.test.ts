import { describe, expect, it } from 'vitest';
import { CATALOG, openingDecoHTML, openingArtFrame, openingOf, artSVG, TYPOGRAPHIC_OPENINGS, openingPlacement } from '../src/interior/masters';
import { ARTWORK_DIRECTIONS, ARTWORK_PILOTS } from '../src/interior/masters/editorialArtwork';

describe('R2 hybrid artwork', () => {
  it('records a design direction for exactly the 48 existing identities', () => {
    expect(Object.keys(ARTWORK_DIRECTIONS).sort()).toEqual(CATALOG.map(c => c.id).sort());
    expect(Object.keys(ARTWORK_PILOTS)).toHaveLength(38);
  });

  it.each([
    ['psg-celue', 'css'], ['psg-modern-academic', 'css'], ['psg-zonghe', 'css'],
    ['psg-moxing', 'svg'], ['psg-creative-arts', 'svg'],
    ['psg-guancha', 'css'], ['psg-pinggu', 'css'], ['psg-yunzhang', 'svg'], ['psg-cangshu', 'svg'],
    ['psg-wenheng','svg'], ['psg-shuyuan','css'], ['psg-jinshi','svg'],
    ['psg-gezhi','svg'], ['psg-boya-research','svg'], ['psg-xueyuan','css'],
    ['psg-qingxu','css'], ['psg-modian','css'], ['psg-yaji','css'], ['psg-fengwu','svg'],
    ['psg-boya-humanities','css'], ['psg-shiyi','svg'], ['psg-shilun','css'],
    ['psg-hexu','css'], ['psg-dongya','css'], ['psg-chosonhak','css'],
    ['psg-english-humanities','svg'], ['psg-global-studies','svg'], ['psg-interdisciplinary','svg'], ['psg-international','svg'], ['psg-keji','svg'], ['psg-shengtai','svg'],
    ['psg-ink-landscape','css'], ['psg-huizhou','css'], ['psg-dunhuang','svg'], ['psg-maritime','svg'], ['psg-cosmic','svg'], ['psg-urban','svg'], ['psg-natural-sciences','svg'],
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
    expect(new Set(ids.map(id=>ARTWORK_PILOTS[openingOf(id)!.art!]!.render())).size).toBe(7);
    for(const html of markup){expect(html).toMatch(/data-medium="(?:css|svg)"/);expect(html).not.toContain('<image ');}
    expect(openingDecoHTML('psg-jingshi',1,'第一章')).toContain('psg-num');
    expect(openingDecoHTML('psg-jingshi',1,'第一章')).not.toContain('psg-art');
  });
});

describe('R7 default artwork provenance audit',()=>{
  it('classifies actual default markup for all 48 identities instead of counting design directions',()=>{
    const rows=CATALOG.map(c=>{
      const markup=openingDecoHTML(c.id,1,'第一章');
      return {id:c.id,medium:markup.match(/data-medium="([^"]+)"/)?.[1]??'typographic'};
    });
    expect(rows.filter(r=>r.medium==='svg'||r.medium==='css')).toHaveLength(38);
    expect(rows.filter(r=>r.medium==='original'||r.medium==='missing')).toHaveLength(0);
    expect(rows.filter(r=>r.medium==='typographic')).toHaveLength(10);
  });
  it.each(['qingxu','modian','yaji','fengwu','boya-humanities','shiyi','shilun','hexu','dongya','chosonhak','english-humanities','global-studies','interdisciplinary','international','keji','shengtai','ink-landscape','huizhou','dunhuang','maritime','cosmic','urban','natural-sciences'])('replaces the actual legacy asset for %s',id=>{
    const slot=openingOf('psg-'+id)?.art;
    expect(slot).toBeTruthy();
    const markup=openingDecoHTML('psg-'+id,1,'第一章');
    const art=ARTWORK_PILOTS[slot!]!.render();
    expect(markup).toContain(art);
    expect(art).not.toBe(artSVG(slot!));
    expect(markup).not.toContain('data-medium="original"');
  });
});

it('all physical artwork slots have a replacement and distinct authored markup',()=>{
  const slots=CATALOG.flatMap(c=>openingOf(c.id)?.art?[openingOf(c.id)!.art!]:[]);
  expect(slots).toHaveLength(38);
  expect(new Set(slots).size).toBe(38);
  const plates=slots.map(slot=>ARTWORK_PILOTS[slot]?.render());
  expect(plates.every(Boolean)).toBe(true);
  expect(new Set(plates).size).toBe(38);
  for(const slot of slots)expect(ARTWORK_PILOTS[slot]?.render(),slot).not.toBe(artSVG(slot));
});

describe('pure typographic opening compositions',()=>{
  it('covers exactly the ten masters without artwork; keeps authored settings independent',()=>{
    const ids=CATALOG.filter(c=>!openingOf(c.id)?.art).map(c=>c.id);
    expect(Object.keys(TYPOGRAPHIC_OPENINGS).sort()).toEqual(ids.sort());
    const motifs=new Set<string>();
    for(const id of ids){
      const profile=TYPOGRAPHIC_OPENINGS[id]!;
      const html=openingDecoHTML(id,1,'第一章');
      motifs.add(profile.motif);
      expect(html).toContain('data-composition="'+profile.motif+'"');
      expect(html).not.toContain('data-medium=');
      expect(openingArtFrame(id,{width:170,height:240})).toBeUndefined();
      expect(openingPlacement(id)?.top).toBe(profile.top);
      expect(openingPlacement(id)?.align).toBe(profile.align);
      expect(openingDecoHTML(id,1,'第一章',{mode:'off',opacity:100,scale:100,x:0,y:0,fit:'cover'})).toBe(html);
    }
    expect(motifs.size).toBe(10);
  });
});

it('keeps the migrated cultural plates entirely HTML/CSS, without embedded SVG or image dependencies',()=>{
  for(const id of ["qingxu","modian","yaji","boya-humanities","ink-landscape","hexu","dongya"]){
    const slot=openingOf('psg-'+id)?.art;
    const art=ARTWORK_PILOTS[slot!]!;
    expect(art.medium,id).toBe('css');
    expect(art.render(),id).toContain('ed-artwork');
    expect(art.render(),id).not.toMatch(/<svg|<img|<canvas|url\s*\(/i);
  }
});

it('keeps the five architectural plates native HTML and CSS',()=>{
  for(const id of ["shuyuan","xueyuan","shilun","chosonhak","huizhou"]){
    const plate=ARTWORK_PILOTS[openingOf('psg-'+id)!.art!]!;
    expect(plate.medium,id).toBe('css');
    expect(plate.render(),id).toContain('ed-artwork');
    expect(plate.render(),id).not.toMatch(/<svg|<img|<canvas|url\s*\(/i);
  }
});
