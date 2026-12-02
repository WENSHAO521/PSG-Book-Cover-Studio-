import { CATALOG, type SeriesId } from '../interior/masters/catalog';
import { coverMaster, masterForTemplate } from './masters';
import type { CoverSeriesId } from './masters/types';

/**
 * 封面與正文母版的配對建議（Cover-09）：同名的優先（例如封面「書院」配正文「書院」），
 * 其次依書系對應到正文系列裡氣質相近的款式。只是建議，不會自動改正文。
 */
const BY_SERIES: Record<CoverSeriesId, { series: SeriesId[]; prefer: string[] }> = {
  brand: { series: ['classic'], prefer: ['psg-wenheng'] },
  scholarly: { series: ['classic'], prefer: ['psg-boya-research', 'psg-xueyuan', 'psg-gezhi'] },
  governance: { series: ['modern'], prefer: ['psg-guancha', 'psg-celue', 'psg-jingshi'] },
  history: { series: ['humanities'], prefer: ['psg-shilun', 'psg-cangshu', 'psg-fengwu'] },
  philosophy: { series: ['humanities', 'eastasia'], prefer: ['psg-qingxu', 'psg-modian', 'psg-hexu'] },
  global: { series: ['international'], prefer: ['psg-collegiate', 'psg-global-studies', 'psg-comparative'] },
  science: { series: ['applied', 'modern'], prefer: ['psg-keji', 'psg-shuju', 'psg-moxing'] },
  arts: { series: ['humanities', 'signature'], prefer: ['psg-shiyi', 'psg-creative-arts', 'psg-yaji'] },
  legacy: { series: ['classic'], prefer: ['psg-wenheng'] },
  pure: { series: ['classic'], prefer: ['psg-wenheng', 'psg-xueyuan'] },
  serieskit: { series: ['classic', 'international'], prefer: ['psg-boya-research', 'psg-collegiate'] },
  oriental: { series: ['eastasia', 'humanities'], prefer: ['psg-modian', 'psg-hexu', 'psg-cangshu'] },
  image: { series: ['humanities', 'signature'], prefer: ['psg-shilun', 'psg-fengwu', 'psg-shiyi'] },
  geometric: { series: ['modern', 'applied'], prefer: ['psg-guancha', 'psg-shuju', 'psg-moxing'] },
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
