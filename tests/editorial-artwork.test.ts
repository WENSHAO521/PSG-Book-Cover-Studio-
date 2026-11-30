import { describe, expect, it } from 'vitest';
import { CATALOG, openingDecoHTML, openingArtFrame, openingOf, artSVG, TYPOGRAPHIC_OPENINGS, openingPlacement } from '../src/interior/masters';
import { ARTWORK_DIRECTIONS, ARTWORK_PILOTS } from '../src/interior/masters/editorialArtwork';
import { UNIVERSAL_R2_ART, UNIVERSAL_MASTER_IDS } from '../src/interior/masters/universalR2';
import { ARTWORK_CANDIDATES } from '../src/interior/masters/artworkSources';

describe('R2 hybrid artwork', () => {
  it('records a design direction for exactly the 48 existing identities', () => {
    expect(Object.keys(ARTWORK_DIRECTIONS).sort()).toEqual(CATALOG.map(c => c.id).sort());
    expect(Object.keys(ARTWORK_PILOTS)).toHaveLength(37);
  });

  it.each([
    ['psg-celue', 'css'], ['psg-modern-academic', 'css'], ['psg-zonghe', 'css'],
    ['psg-moxing', 'svg'], ['psg-creative-arts', 'svg'],
    ['psg-guancha', 'css'], ['psg-pinggu', 'css'], ['psg-yunzhang', 'css'], ['psg-cangshu', 'svg'],
    ['psg-shuyuan','css'], ['psg-jinshi','css'],
    ['psg-gezhi','css'], ['psg-boya-research','svg'], ['psg-xueyuan','svg'],
    ['psg-qingxu','svg'], ['psg-modian','css'], ['psg-yaji','svg'], ['psg-fengwu','svg'],
    ['psg-boya-humanities','svg'], ['psg-shiyi','svg'], ['psg-shilun','svg'],
    ['psg-hexu','svg'], ['psg-dongya','svg'], ['psg-chosonhak','svg'],
    ['psg-english-humanities','svg'], ['psg-global-studies','svg'], ['psg-interdisciplinary','svg'], ['psg-international','svg'], ['psg-keji','svg'], ['psg-shengtai','svg'],
    ['psg-ink-landscape','svg'], ['psg-huizhou','svg'], ['psg-dunhuang','svg'], ['psg-maritime','svg'], ['psg-cosmic','svg'], ['psg-urban','svg'], ['psg-natural-sciences','svg'],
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
  it('keeps six distinct illustrated compositions and two typographic openings',()=>{
    const ids=['psg-yunzhang','psg-shuyuan','psg-jinshi','psg-gezhi','psg-boya-research','psg-xueyuan'];
    const markup=ids.map(id=>openingDecoHTML(id,1,'第一章'));
    expect(new Set(markup).size).toBe(6);
    for(const html of markup){expect(html).toMatch(/data-medium="(?:svg|css)"/);expect(html).not.toContain('<image ');}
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
    expect(rows.filter(r=>r.medium==='svg'||r.medium==='css')).toHaveLength(37);
    expect(rows.filter(r=>r.medium==='original'||r.medium==='missing')).toHaveLength(0);
    expect(rows.filter(r=>r.medium==='typographic')).toHaveLength(11);
  });
  it.each(['qingxu','modian','yaji','fengwu','boya-humanities','shiyi','shilun','hexu','dongya','chosonhak','english-humanities','global-studies','interdisciplinary','international','keji','shengtai','ink-landscape','huizhou','dunhuang','maritime','cosmic','urban','natural-sciences'])('replaces the actual legacy asset for %s',id=>{
    const slot=openingOf('psg-'+id)?.art;
    expect(slot).toBeTruthy();
    const markup=openingDecoHTML('psg-'+id,1,'第一章');
    const art=ARTWORK_PILOTS[slot!]!.render();
    expect(markup).toContain(art);
    if (UNIVERSAL_R2_ART[slot!]) expect(art).toBe(artSVG(slot!));
    else expect(art).not.toBe(artSVG(slot!));
    expect(markup).not.toContain('data-medium="original"');
  });
});

it('all physical artwork slots have a replacement and distinct authored markup',()=>{
  const slots=CATALOG.flatMap(c=>openingOf(c.id)?.art?[openingOf(c.id)!.art!]:[]);
  expect(slots).toHaveLength(38);
  expect(new Set(slots).size).toBe(38);
  const illustrated = slots.filter(slot => slot !== 'A01-wenheng-landscape');
  const plates=illustrated.map(slot=>ARTWORK_PILOTS[slot]?.render());
  expect(plates.every(Boolean)).toBe(true);
  expect(new Set(plates).size).toBe(37);
  for(const slot of illustrated) {
    const art = ARTWORK_PILOTS[slot]?.render();
    if (UNIVERSAL_R2_ART[slot]) expect(art,slot).toBe(artSVG(slot));
    else expect(art,slot).not.toBe(artSVG(slot));
  }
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

 describe('Universal R2 A01–A06 and A18',()=>{
  it.each(['yunzhang','shuyuan','jinshi','gezhi','modian'])('renders text-free CSS art for %s',id=>{
    const master='psg-'+id;
    const html=openingDecoHTML(master,7,'第七章');
    expect(html).toContain('data-medium="css"');
    expect(html).toContain('u-'+id);
    expect(html).not.toMatch(/<svg|<canvas|<img|文衡|雲章|書院|金石之學|格致|墨典/);
    expect(html.replace(/<[^>]*>/g,'').trim()).toBe('');
    expect(openingDecoHTML(master,7,'第七章',{mode:'off',opacity:100,scale:100,x:0,y:0,fit:'cover'})).not.toContain('u-r2');
  });
  it('uses the actual chapter number for Jingshi, not a fixed sample number',()=>{
    const html=openingDecoHTML('psg-jingshi',7,'第七章');
    expect(html).toContain('>07<');
    expect(html).toContain('data-composition="edict"');
    expect(html.match(/<i><\/i>/g)).toHaveLength(8);
    expect(openingDecoHTML('psg-jingshi',0,'')).not.toContain('psg-num');
  });
 });

 it('migrated masters have only one current artwork source and no retired museum candidates',()=>{
   expect(UNIVERSAL_MASTER_IDS.size).toBe(7);
   for(const id of UNIVERSAL_MASTER_IDS){
     expect(ARTWORK_CANDIDATES.some(c=>c.masterId===id),id).toBe(false);
     const slot=openingOf(id)?.art;
     if(!slot)continue;
     if(id==='psg-wenheng'){
       expect(ARTWORK_PILOTS[slot]).toBeUndefined();
       expect(artSVG(slot)).toBe('');
       expect(openingDecoHTML(id,1,'第一章')).not.toContain('psg-art');
       continue;
     }
     expect(ARTWORK_PILOTS[slot],id).toBe(UNIVERSAL_R2_ART[slot]);
     expect(artSVG(slot),id).toBe(UNIVERSAL_R2_ART[slot]!.render());
     expect(artSVG(slot),id).not.toMatch(/<svg|<img|<canvas/);
   }
 });
