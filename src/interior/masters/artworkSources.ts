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
