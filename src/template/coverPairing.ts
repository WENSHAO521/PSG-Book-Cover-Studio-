import { CATALOG, type SeriesId } from '../interior/masters/catalog';
import { coverMaster, masterForTemplate } from './masters';
import type { CoverSeriesId } from './masters/types';

/**
 * 封面與正文母版的配對建議（Cover-09）：同名的優先（例如封面「書院」配正文「書院」），
 * 其次依書系對應到正文系列裡氣質相近的款式。只是建議，不會自動改正文。
 */
const BY_SERIES: Record<CoverSeriesId, { series: SeriesId[]; prefer: string[] }> = {
  brand: { series: ['a'], prefer: ['psg-cn-gb'] },
  legacy: { series: ['a'], prefer: ['psg-cn-gb'] },
  pure: { series: ['b'], prefer: ['psg-fr-gallimard', 'psg-uk-penguin'] },
  serieskit: { series: ['a'], prefer: ['psg-cn-gb', 'psg-us-chicago'] },
  oriental: { series: ['a'], prefer: ['psg-tw-wenku', 'psg-jp-bunko'] },
  image: { series: ['a'], prefer: ['psg-kr-essay', 'psg-se-nordic'] },
  geometric: { series: ['c'], prefer: ['psg-ch-swiss', 'psg-de-bauhaus'] },
  glyph: { series: ['b'], prefer: ['psg-jp-bunko', 'psg-tw-wenku'] },
  literary: { series: ['b'], prefer: ['psg-jp-bunko', 'psg-fr-gallimard'] },
  classic: { series: ['a'], prefer: ['psg-cn-guji', 'psg-cn-yian', 'psg-tw-wenku'] },
  academic: { series: ['a'], prefer: ['psg-cn-gb', 'psg-cn-yian', 'psg-tw-wenku'] },
  deluxe: { series: ['a'], prefer: ['psg-cn-yian', 'psg-cn-guji', 'psg-tw-wenku'] },
};

export interface Pairing {
  id: string;
  name: string;
  sub: string;
  /** 為什麼建議這款 */
  why: string;
}

/** 依封面模板（書稿存的 ID）建議至多 n 款正文母版。 */
export function interiorPairings(template: string, n = 3): Pairing[] {
  const m = masterForTemplate(template) ?? coverMaster(template);
  if (!m) return [];
  const out: Pairing[] = [];
  const add = (id: string, why: string) => {
    const e = CATALOG.find((c) => c.id === id);
    if (e && !out.some((o) => o.id === id)) out.push({ id, name: e.name, sub: e.sub, why });
  };
  add(m.id.replace(/^pcm-/, 'psg-'), '同名母版，字體與色調一起設計');
  const map = BY_SERIES[m.series];
  for (const id of map.prefer) add(id, '同一類書系的代表款');
  for (const e of CATALOG) if (map.series.includes(e.series)) add(e.id, '同一類書系');
  return out.slice(0, n);
}
