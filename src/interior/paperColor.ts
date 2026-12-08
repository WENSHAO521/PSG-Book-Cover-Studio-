import type { InteriorLayout } from '../core/types';

/** Paper stock is independent of the accent palette and manuscript. */
export const PAPER_COLORS = [
  { name: '純白', color: '#ffffff' },
  { name: '象牙白', color: '#faf8f0' },
  { name: '米白', color: '#f7f1e5' },
  { name: '暖米黃', color: '#f2e8d5' },
  { name: '淺灰白', color: '#f0f0ed' },
  { name: '古籍紙色', color: '#eaddc4' },
] as const;

export function parsePaperColor(value: unknown): string | undefined {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : undefined;
}

/** Current masters use white stock by default; undefined preserves that behavior. */
export function paperColorOf(layout: Pick<InteriorLayout, 'paperColor'>): string {
  return parsePaperColor(layout.paperColor) ?? '#ffffff';
}

/** Export never changes the saved layout. Unprinted paper is represented as white. */
export function paperOutputColor(layout: Pick<InteriorLayout, 'paperColor'>, include: boolean): string {
  return include ? paperColorOf(layout) : '#ffffff';
}

/** Crop marks remain on white slug; only the requested bleed rectangle is filled. */
export function paperBleedInset(bleed: number, pad: number): number {
  return Math.max(0, pad - bleed);
}
