import { CATALOG, type SeriesId } from '../interior/masters/catalog';
import { coverMaster, masterForTemplate } from './masters';
import type { CoverSeriesId } from './masters/types';

/**
 * 封面與正文母版的配對建議（Cover-09）：同名的優先（例如封面「書院」配正文「書院」），
 * 其次依書系對應到正文系列裡氣質相近的款式。只是建議，不會自動改正文。
 */
const BY_SERIES: Record<CoverSeriesId, { series: SeriesId[]; prefer: string[] }> = {
  brand: { series: ['a'], prefer: ['psg-sujian'] },
  scholarly: { series: ['a', 'b'], prefer: ['psg-sujian', 'psg-congshu'] },
  governance: { series: ['b', 'e'], prefer: ['psg-congshu', 'psg-pangzhu'] },
  history: { series: ['d', 'a'], prefer: ['psg-tuban', 'psg-sujian'] },
  philosophy: { series: ['a', 'c'], prefer: ['psg-sujian', 'psg-guya'] },
  global: { series: ['a', 'b'], prefer: ['psg-plain', 'psg-congshu'] },
  science: { series: ['e'], prefer: ['psg-pangzhu', 'psg-congshu'] },
  arts: { series: ['d', 'a'], prefer: ['psg-tuban', 'psg-sujian'] },
  legacy: { series: ['a'], prefer: ['psg-sujian'] },
  pure: { series: ['a'], prefer: ['psg-sujian', 'psg-plain'] },
  serieskit: { series: ['b'], prefer: ['psg-congshu', 'psg-sujian'] },
  oriental: { series: ['c'], prefer: ['psg-guya', 'psg-sujian'] },
  image: { series: ['d'], prefer: ['psg-tuban', 'psg-sujian'] },
  geometric: { series: ['e'], prefer: ['psg-pangzhu', 'psg-congshu'] },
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
