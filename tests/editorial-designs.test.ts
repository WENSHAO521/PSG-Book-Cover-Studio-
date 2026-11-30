import { describe, expect, it } from 'vitest';
import { CATALOG } from '../src/interior/masters/catalog';
import { EDITORIAL_DESIGNS, editorialDesignClass } from '../src/interior/masters/editorialDesigns';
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
