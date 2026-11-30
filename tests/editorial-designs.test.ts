import { describe, expect, it } from 'vitest';
import { CATALOG } from '../src/interior/masters/catalog';
import { EDITORIAL_DESIGNS, editorialDesignClass, EDITORIAL_COMPONENTS, editorialComponentClass, editorialComponentVars, EDITORIAL_TOCS, editorialTocClass, editorialTocVars } from '../src/interior/masters/editorialDesigns';
import { BODY_PROFILES } from '../src/interior/masters/bodyProfiles';

describe('R2 editorial design identity and scope', () => {
  it('preserves all catalog identities and supplies body and editorial rules to every master', () => {
    expect(CATALOG).toHaveLength(48);
    expect(Object.keys(EDITORIAL_DESIGNS).sort()).toEqual(CATALOG.map(c => c.id).sort());
    expect(Object.keys(BODY_PROFILES).sort()).toEqual(CATALOG.map(c => c.id).sort());
    for (const c of CATALOG) {
      expect(EDITORIAL_DESIGNS[c.id]?.intent).toBeTruthy();
      expect(editorialDesignClass({ template: c.id, direction: 'horizontal', masterRevision: 2 })).toContain('psg-design-r2');
    }
  });
  it('defaults to the current master and does not pretend to implement vertical design', () => {
    expect(editorialDesignClass({ template: 'psg-wenheng', direction: 'horizontal' })).toContain('psg-design-r2');
    expect(editorialDesignClass({ template: 'psg-wenheng', direction: 'vertical', masterRevision: 2 })).toBe('');
    expect(editorialDesignClass({ template: 'unknown', direction: 'horizontal', masterRevision: 2 })).toBe('');
  });
});

describe('R5 discipline-specific component profiles',()=>{
  it('covers all 48 catalog identities with distinct complete profile tuples',()=>{
    expect(Object.keys(EDITORIAL_COMPONENTS).sort()).toEqual(CATALOG.map(c=>c.id).sort());
    expect(new Set(Object.values(EDITORIAL_COMPONENTS).map(p=>JSON.stringify(p))).size).toBe(48);
    for(const c of CATALOG){
      const layout={template:c.id,direction:'horizontal' as const};
      const p=EDITORIAL_COMPONENTS[c.id]!;
      const vars=editorialComponentVars(layout);
      expect(editorialComponentClass(layout)).toContain('ec-'+p.treatment);
      expect(p.recordShare).toBeGreaterThanOrEqual(30);
      expect(p.recordShare).toBeLessThanOrEqual(50);
      expect(vars['--ec-record']).toBe(p.recordShare+'fr');
      expect(vars['--ec-image']).toBe((100-p.recordShare)+'fr');
    }
  });
  it('leaves unknown and vertical styles unmodified',()=>{
    expect(editorialComponentClass({template:'psg-yunzhang',direction:'vertical'})).toBe('');
    expect(editorialComponentVars({template:'unknown',direction:'horizontal'})).toEqual({});
  });
});

describe('R6 master-specific contents profiles',()=>{
  it('covers every original identity with a distinct and bounded profile',()=>{
    expect(Object.keys(EDITORIAL_TOCS).sort()).toEqual(CATALOG.map(c=>c.id).sort());
    expect(new Set(Object.values(EDITORIAL_TOCS).map(p=>JSON.stringify(p))).size).toBe(48);
    for(const c of CATALOG){
      const p=EDITORIAL_TOCS[c.id]!;
      const layout={template:c.id,direction:'horizontal' as const};
      expect(editorialTocClass(layout)).toContain('et-'+p.treatment);
      expect(editorialTocVars(layout)['--et-leading']).toBe(String(p.leading));
      expect(editorialTocVars(layout)['--et-leader']).toBe(p.leader);
      expect(p.leading).toBeGreaterThanOrEqual(1.4);
      expect(p.indent).toBeGreaterThan(0);
      expect(p.folioWidth).toBeGreaterThanOrEqual(2.4);
    }
  });
  it('does not override vertical or unknown templates',()=>{
    expect(editorialTocClass({template:'psg-yunzhang',direction:'vertical'})).toBe('');
    expect(editorialTocVars({template:'unknown',direction:'horizontal'})).toEqual({});
  });
});
