import { ARTWORK_CANDIDATES, approvedArtworkIssues, type ArtworkCandidate, type ArtworkProvenance } from './artworkSources';

export interface ApprovedArtwork {
  candidate: ArtworkCandidate;
  source: ArtworkProvenance;
  url: string;
}

export function resolveApprovedArtwork(
  slot: string,
  metadata: Readonly<Record<string, unknown>>,
  images: Readonly<Record<string, string>>,
): ApprovedArtwork | undefined {
  const candidate = ARTWORK_CANDIDATES.find(c => c.slot === slot);
  if (!candidate) return;
  const stem = './approved-artwork/met-' + candidate.objectId;
  const raw = metadata[stem + '.json'];
  const url = images[stem + '.jpg'];
  if (!raw || typeof raw !== 'object' || !url || !url.startsWith('/') || url.startsWith('//')) return;
  const source = raw as ArtworkProvenance;
  if (approvedArtworkIssues(candidate, source).length) return;
  return { candidate, source, url };
}

// Vite packages only repository-local files. The production build also verifies the bytes.
const metadata = import.meta.glob('./approved-artwork/met-*.json', { eager: true, import: 'default' });
const images = import.meta.glob<string>('./approved-artwork/met-*.jpg', { eager: true, query: '?url', import: 'default' });
export const approvedArtworkFor = (slot: string) => resolveApprovedArtwork(slot, metadata, images);
