import { describe, expect, it } from 'vitest';
import { resolveApprovedArtwork, approvedArtworkFor } from '../src/interior/masters/approvedArtwork';
import { ARTWORK_CANDIDATES, jpegPixelSize, metObjectPage, type ArtworkProvenance } from '../src/interior/masters/artworkSources';

const candidate = ARTWORK_CANDIDATES[0]!;
const stem = './approved-artwork/met-' + candidate.objectId;
const approved: ArtworkProvenance = {
  objectId: candidate.objectId, sourcePage: metObjectPage(candidate.objectId),
  imageUrl: 'https://images.metmuseum.org/CRDImages/example.jpg',
  rights: 'CC0-1.0', isPublicDomain: true, width: 3000, height: 2000,
  sha256: 'a'.repeat(64), visuallyReviewed: true,
};
const resolve = (source: unknown, url: string) => resolveApprovedArtwork(candidate.slot, { [stem + '.json']: source }, { [stem + '.jpg']: url });

describe('approved artwork resolution', () => {
  it('requires an approved matching local image pair', () => {
    expect(resolve(approved, '/assets/met-test.jpg')?.candidate).toEqual(candidate);
    expect(resolve({ ...approved, visuallyReviewed: false }, '/assets/met-test.jpg')).toBeUndefined();
    expect(resolve({ ...approved, objectId: 42 }, '/assets/met-test.jpg')).toBeUndefined();
    expect(resolve({ ...approved, width: 0 }, '/assets/met-test.jpg')).toBeUndefined();
    expect(resolve(approved, 'https://example.org/image.jpg')).toBeUndefined();
    expect(resolve(approved, '//example.org/image.jpg')).toBeUndefined();
    expect(resolve(approved, '')).toBeUndefined();
    expect(approvedArtworkFor('unknown')).toBeUndefined();
  });
  it('reads the encoded dimensions rather than trusting the manifest', () => {
    // Minimal JPEG SOF0 marker with one component; only tests header parsing.
    const header = Uint8Array.from([0xff,0xd8,0xff,0xc0,0,11,8,0x07,0xd0,0x0b,0xb8,1,1,0x11,0,0xff,0xd9]);
    expect(jpegPixelSize(header)).toEqual({ width: 3000, height: 2000 });
    expect(jpegPixelSize(header.slice(0, 8))).toBeUndefined();
    expect(jpegPixelSize(Uint8Array.of(0,1,2,3))).toBeUndefined();
  });
});
