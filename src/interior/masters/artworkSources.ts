/** Curated source candidates, not approved or bundled assets. */
export interface ArtworkCandidate {
  masterId: string;
  slot: string;
  objectId: number;
  title: string;
  artist: string;
  fit: 'contain' | 'cover';
}
export const ARTWORK_CANDIDATES: readonly ArtworkCandidate[] = [
  { masterId: 'psg-ink-landscape', slot: 'A41-ink-landscape-opening', objectId: 49458, title: 'Landscape', artist: 'Zhang Xiong', fit: 'contain' },
  { masterId: 'psg-wenheng', slot: 'A01-wenheng-landscape', objectId: 36155, title: 'Landscape', artist: 'Cheng Tinglu', fit: 'contain' },
  { masterId: 'psg-qingxu', slot: 'A17-qingxu-plum', objectId: 737796, title: 'Plum blossoms', artist: 'Zhang Xiong', fit: 'contain' },
  { masterId: 'psg-yaji', slot: 'A19-yaji-bamboo', objectId: 36164, title: 'Bamboo', artist: 'Chen Ran', fit: 'contain' },
  { masterId: 'psg-dongya', slot: 'A34-dongya-plum', objectId: 36001, title: 'Plum Blossoms', artist: 'Wen Zhi', fit: 'contain' },
  { masterId: 'psg-natural-sciences', slot: 'A48-natural-leaf', objectId: 697702, title: 'Erica Fulgida', artist: 'Pierre Joseph Redouté', fit: 'contain' },
  { masterId: 'psg-modian', slot: 'A18-modian-landscape', objectId: 49472, title: 'Fragrant Mountains', artist: 'Wu Dacheng', fit: 'contain' },
];
export const MET_RIGHTS_POLICY = 'https://www.metmuseum.org/policies/terms-and-conditions';
export const metObjectPage = (id: number) => 'https://www.metmuseum.org/art/collection/search/' + id;

/** Effective source resolution at the actual placed image scale; no upsampling. */
export function artworkEffectivePpi(
  pixels: { width: number; height: number },
  frame: { width: number; height: number },
  fit: 'cover' | 'contain',
  scale = 1,
): number | undefined {
  if (![pixels.width, pixels.height, frame.width, frame.height, scale].every(v => Number.isFinite(v) && v > 0)) return undefined;
  const horizontal = pixels.width * 25.4 / (frame.width * scale);
  const vertical = pixels.height * 25.4 / (frame.height * scale);
  return fit === 'cover' ? Math.min(horizontal, vertical) : Math.max(horizontal, vertical);
}
export interface ArtworkProvenance {
  objectId: number;
  sourcePage: string;
  imageUrl: string;
  rights: 'CC0-1.0';
  isPublicDomain: boolean;
  width: number;
  height: number;
  sha256: string;
  /** Explicit editorial acceptance, not automatically granted by source metadata. */
  visuallyReviewed: boolean;
}
export function artworkReleaseIssues(
  source: ArtworkProvenance, frame: { width: number; height: number }, fit: 'cover' | 'contain', scale = 1,
): string[] {
  const issues: string[] = [];
  if (!Number.isSafeInteger(source.objectId) || source.objectId <= 0 || source.sourcePage !== metObjectPage(source.objectId)) issues.push('source');
  if (!/^https:\/\/images\.metmuseum\.org\//.test(source.imageUrl)) issues.push('image-origin');
  if (source.rights !== 'CC0-1.0' || !source.isPublicDomain) issues.push('rights');
  if (!/^[a-f0-9]{64}$/.test(source.sha256)) issues.push('checksum');
  const ppi = artworkEffectivePpi(source, frame, fit, scale);
  if (ppi === undefined || ppi < 300) issues.push('resolution');
  if (!source.visuallyReviewed) issues.push('visual-review');
  return issues;
}

/** Only curator-reviewed local image pairs may be selected, never a remote URL. */
export function approvedArtworkIssues(candidate: ArtworkCandidate, source: ArtworkProvenance): string[] {
  const issues: string[] = [];
  if (source.objectId !== candidate.objectId || source.sourcePage !== metObjectPage(candidate.objectId)) issues.push('source');
  if (!/^https:\/\/images\.metmuseum\.org\//.test(source.imageUrl)) issues.push('image-origin');
  if (source.rights !== 'CC0-1.0' || source.isPublicDomain !== true) issues.push('rights');
  if (!/^[a-f0-9]{64}$/.test(source.sha256)) issues.push('checksum');
  if (!Number.isSafeInteger(source.width) || !Number.isSafeInteger(source.height) || source.width <= 0 || source.height <= 0) issues.push('dimensions');
  if (source.visuallyReviewed !== true) issues.push('visual-review');
  return issues;
}

/** Read JPEG dimensions from the actual encoded image (no EXIF or manifest trust). */
export function jpegPixelSize(bytes: Uint8Array): { width: number; height: number } | undefined {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let pos = 2; pos + 4 <= bytes.length;) {
    if (bytes[pos++] !== 0xff) return;
    while (bytes[pos] === 0xff) pos++;
    const marker = bytes[pos++];
    if (marker === 0xda || marker === 0xd9) return;
    if (marker === 0x01 || (marker !== undefined && marker >= 0xd0 && marker <= 0xd7)) continue;
    if (pos + 2 > bytes.length) return;
    const len = view.getUint16(pos);
    if (len < 2 || pos + len > bytes.length) return;
    if (marker !== undefined && [0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker) && len >= 8) {
      const height = view.getUint16(pos + 3);
      const width = view.getUint16(pos + 5);
      return width && height ? { width, height } : undefined;
    }
    pos += len;
  }
}
