/** 依國家／地區、紙種與用途推薦 PSG 自建 ICC。只推薦已驗證並打包的檔案。 */
import { PSG_V2_BUNDLED, type PsgPaper, type PsgProfileId, type PsgProfileV2, type PsgRegion } from './open-v2';

export type IccUsage = 'cover' | 'interior' | 'ebook';
export type IccRecommendation = { profile: PsgProfileV2; level: 'primary' | 'alternative'; reason: string };

type Rule = { id: PsgProfileId; level: 'primary' | 'alternative'; reason: string };

const CN = 'GB/T 17934.2-2021 等同採用 ISO 12647-2:2013，故直接使用依 ISO 12647-2 數據構建的描述檔。';

const TABLE: Record<PsgRegion, Record<Exclude<PsgPaper, 'screen'>, Rule[]>> = {
  EU: {
    coated: [{ id: 'psg-v2-eu-coated', level: 'primary', reason: '現行歐洲塗布紙（含螢光增白劑）條件。' },
      { id: 'psg-v2-eu-coated-classic', level: 'alternative', reason: '印廠仍以舊版 FOGRA39 條件打樣時使用。' }],
    uncoated: [{ id: 'psg-v2-eu-uncoated', level: 'primary', reason: '現行歐洲非塗布白紙條件。' }],
    lwc: [{ id: 'psg-v2-eu-coated-classic', level: 'alternative', reason: '尚無輕塗紙專用描述檔，以經典塗布條件代替，請印廠確認總墨量。' }],
  },
  NA: {
    coated: [{ id: 'psg-v2-na-coated', level: 'primary', reason: '對齊北美高級塗布紙公開目標值。' }],
    uncoated: [{ id: 'psg-v2-na-uncoated', level: 'primary', reason: '對齊北美書刊非塗布紙公開目標值，總墨量 260%。' }],
    lwc: [{ id: 'psg-v2-na-publication', level: 'primary', reason: '對齊北美出版塗布（雜誌）紙公開目標值，總墨量 280%。' }],
  },
  JP: {
    coated: [{ id: 'psg-v2-jp-coated', level: 'primary', reason: '對齊日本公開發表的銅版紙目標值。' }],
    uncoated: [{ id: 'psg-v2-jp-uncoated', level: 'primary', reason: '對齊日本公開發表的非塗布書刊紙目標值，總墨量 260%。' }],
    lwc: [{ id: 'psg-v2-jp-coated', level: 'alternative', reason: '尚無日本輕塗紙描述檔，以銅版紙條件代替，請印廠確認總墨量。' }],
  },
  CN: {
    coated: [{ id: 'psg-v2-eu-coated', level: 'primary', reason: '中國銅版紙。' + CN },
      { id: 'psg-v2-eu-coated-classic', level: 'alternative', reason: '印廠以 FOGRA39 條件打樣時使用。' + CN }],
    uncoated: [{ id: 'psg-v2-eu-uncoated', level: 'primary', reason: '中國膠版紙，總墨量 270%。' + CN }],
    lwc: [{ id: 'psg-v2-eu-coated-classic', level: 'alternative', reason: '尚無輕塗紙描述檔，以經典塗布條件代替。' + CN }],
  },
  INTL: {
    coated: [{ id: 'psg-v2-eu-coated', level: 'primary', reason: '未指定地區時的國際通用塗布紙條件。' }],
    uncoated: [{ id: 'psg-v2-eu-uncoated', level: 'primary', reason: '未指定地區時的國際通用非塗布紙條件。' }],
    lwc: [{ id: 'psg-v2-eu-coated-classic', level: 'alternative', reason: '尚無輕塗紙描述檔，以經典塗布條件代替。' }],
  },
};

const MICRO: Rule = { id: 'psg-v2-micro', level: 'primary', reason: '電子書與螢幕預覽用的輕量描述檔（< 20 KB），不用於印刷交件。' };

export function recommendIcc(region: PsgRegion, paper: PsgPaper, usage: IccUsage): IccRecommendation[] {
  const rules = usage === 'ebook' || paper === 'screen'
    ? [MICRO]
    : TABLE[region][paper];
  const out: IccRecommendation[] = [];
  for (const r of rules) {
    const profile = PSG_V2_BUNDLED.find(p => p.id === r.id);
    if (profile) out.push({ profile, level: r.level, reason: r.reason });
  }
  return out;
}

/** 首選；沒有首選時用替代。 */
export const bestIcc = (region: PsgRegion, paper: PsgPaper, usage: IccUsage) =>
  recommendIcc(region, paper, usage)[0] ?? null;
