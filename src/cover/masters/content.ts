import type { CoverText } from './types';

const ABSTRACT = [
  '「十五五」時期（2026—2030 年）是中國基本實現社會主義現代化進程中承前啟後的關鍵時期。如何將國家戰略目標與資源投入轉化為可持續的制度能力、發展動能和民生福祉，是這一階段的重要課題。',
  '本書以體制機制改革為主線，構建「轉化鏈」分析框架，通過六編十八章，系統考察國家治理、經濟發展、文化建設、健康與人口、教育及人工智慧六大領域的政策邏輯與運行機制。',
];

const BIOS = [
  { name: '宋成文', bio: '經濟學博士，研究員，長期從事宏觀經濟政策、國家發展規劃與制度經濟學研究。' },
  { name: '吳夢舟', bio: '管理學博士，副教授，研究方向為公共政策分析、產業轉型升級與區域經濟治理。' },
  { name: '王昕萌', bio: '法學博士，副研究員，專注國家治理現代化與行政體制改革。' },
  { name: '徐榮利', bio: '經濟學博士，致力於科技創新政策與數位經濟發展戰略研究。' },
  { name: '陳霏霏', bio: '公共管理博士，研究領域為社會保障制度與城鄉融合發展。' },
  { name: '林語澄', bio: '社會學博士，研究公共服務供給與基層治理。' },
];

const BASE: CoverText = {
  title: '中國發展戰略與政策實踐',
  subtitle: '「十五五」時期的體制機制改革與現代化路徑探索',
  titleEn: 'China’s Development Strategy and Policy Practice',
  authors: ['宋成文', '吳夢舟'],
  role: '編著',
  series: '全景學術文庫',
  publisher: '全景學術集團',
  publisherEn: 'Panorama Scholarly Group',
  abstract: ABSTRACT,
  bios: BIOS.slice(0, 2),
  quote: '戰略目標要轉化為制度能力，關鍵在於中間的轉化鏈。',
  isbn: '9787010268156',
  isbnLabel: '978-7-01-026815-6',
  price: '定價 128.00 元',
  years: ['2026', '2027', '2028', '2029', '2030'],
};

export type PresetId = 'std' | 'long' | 'multi' | 'mixed';

/** 統一測試內容：所有母版用同一份文字，方便並排比較。 */
export const PRESETS: { id: PresetId; label: string; text: CoverText }[] = [
  { id: 'std', label: '標準', text: BASE },
  {
    id: 'long',
    label: '長書名',
    text: {
      ...BASE,
      title: '國家治理體系與治理能力現代化進程中的制度邏輯、實施機制與政策評估',
      subtitle: '基於國家治理、經濟、文化、健康、教育與人工智慧六大領域的比較研究（2026—2030）',
      titleEn: 'Institutional Logic, Implementation Mechanisms and Policy Evaluation in the Modernisation of State Governance',
    },
  },
  { id: 'multi', label: '多作者', text: { ...BASE, authors: BIOS.map((b) => b.name), bios: BIOS, role: '等著' } },
  {
    id: 'mixed',
    label: '中英混排',
    text: {
      ...BASE,
      title: '人工智慧治理：LLM 時代的公共政策',
      subtitle: 'Governing AI in the Public Sector',
      titleEn: 'Governing AI: Public Policy in the Age of Large Language Models',
      authors: ['宋成文', 'Margaret L. Hughes'],
      role: '著',
      bios: [BIOS[0]!, { name: 'Margaret L. Hughes', bio: 'Professor of Public Policy; research on algorithmic accountability and digital government.' }],
    },
  },
];

export const presetText = (id: PresetId) => (PRESETS.find((p) => p.id === id) ?? PRESETS[0]!).text;

export const VOL_LABELS = ['卷一', '卷二', '卷三', '卷四', '卷五', '卷六'];
