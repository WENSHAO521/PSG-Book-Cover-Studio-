import { describe, expect, it } from 'vitest';
import { CATALOG, ARTS } from '../src/interior/masters';
import { ARTWORK_CANDIDATES, artworkEffectivePpi, artworkReleaseIssues, metObjectPage, type ArtworkProvenance } from '../src/interior/masters/artworkSources';

describe('museum artwork release policy', () => {
  it('maps only real existing masters and art slots to unique source objects', () => {
    expect(new Set(ARTWORK_CANDIDATES.map(c => c.objectId)).size).toBe(ARTWORK_CANDIDATES.length);
    for (const c of ARTWORK_CANDIDATES) {
      expect(CATALOG.some(m => m.id === c.masterId)).toBe(true);
      expect(ARTS[c.slot]).toBeDefined();
    }
  });
  it('uses the actual placed scale and distinguishes contain from crop', () => {
    const image = { width: 3000, height: 1000 };
    const frame = { width: 100, height: 100 };
    expect(artworkEffectivePpi(image, frame, 'cover')).toBeCloseTo(254);
    expect(artworkEffectivePpi(image, frame, 'contain')).toBeCloseTo(762);
    expect(artworkEffectivePpi(image, frame, 'contain', 2)).toBeCloseTo(381);
    expect(artworkEffectivePpi(image, { width: 0, height: 100 }, 'contain')).toBeUndefined();
  });
  it('requires provenance, resolution and explicit human review', () => {
    const source: ArtworkProvenance = {
      objectId: 49458, sourcePage: metObjectPage(49458),
      imageUrl: 'https://images.metmuseum.org/CRDImages/example.jpg',
      rights: 'CC0-1.0', isPublicDomain: true, width: 3000, height: 3000,
      sha256: 'a'.repeat(64), visuallyReviewed: true,
    };
    expect(artworkReleaseIssues(source, { width: 100, height: 100 }, 'cover')).toEqual([]);
    expect(artworkReleaseIssues({ ...source, visuallyReviewed: false, isPublicDomain: false, sha256: '', imageUrl: 'https://example.org/image.jpg' }, { width: 300, height: 300 }, 'cover')).toEqual(['image-origin', 'rights', 'checksum', 'resolution', 'visual-review']);
  });
});
