/**
 * 樣式系統樣張：在瀏覽器裡用正式引擎排一本小書（書前、兩編、三章、節與小標、書後），
 * 依頁面種類標上 data-proof，供視覺基線與各階段前後比較使用。
 * 只給 e2e 測試在 Vite 開發伺服器上動態載入，不進正式產品。
 */
import { Measurer, bookClass, bookLang, bookVars, loadFonts, paginateChapter, prepareChapter } from '../../src/interior/engine';
import { composeVolume, pageHTML } from '../../src/interior/compose';
import { createProject } from '../../src/core/project';
import { createChapter, defaultInterior, layoutFor } from '../../src/core/interior';
import { chapterNumbers, volumeChapters } from '../../src/interior/useTypeset';
import type { Interior, InteriorLayout } from '../../src/core/types';
import { renderLayout } from '../../src/interior/styles';
import '../../src/styles/fonts.css';
import '../../src/interior/interior.css';
import '../../src/interior/masters/masters.css';
import '../../src/interior/design/styles';

const P = '制度能力取決於不同層級能否交換資訊，地方經驗經過整理後才能回到中央決策。本節以地域、時段及資料來源三個層次說明分析方法，並逐一核對原始記錄。';
const para = (n: number) => Array.from({ length: n }, () => P + P).join('\n\n');

export const PROOF_MD = [
  ['front', '# 序言\n\n' + para(3)],
  ['body', '# 第一編　制度與治理\n\n本編討論國家能力的形成條件，從財政、人事與資訊三個方面展開。'],
  ['body', '# 第一章　國家能力的歷史來源\n\n' + para(2) + '\n\n## 第一節　財政汲取與行政整合\n\n' + para(3) + '\n\n### 一、地方財政的分層\n\n' + para(2) + '\n\n#### （一）縣級預算\n\n' + para(2) + '\n\n## 第二節　人事制度與官僚理性\n\n' + para(3)],
  ['body', '# 第二章　資訊、統計與治理技術的長期演變及其對地方行政體系的深遠影響\n\n' + para(2) + '\n\n## 第一節　統計制度\n\n' + para(4)],
  ['body', '# 第二編　社會與市場\n\n本編轉向社會與市場的互動。'],
  ['body', '# 第三章　市場秩序\n\n' + para(2) + '\n\n## 第一節　契約與信任\n\n' + para(3)],
  ['back', '# 後記\n\n' + para(2)],
] as const;

/** 其他語言的測試書（真實語句，非機器翻譯的示意文字）。 */
const L = {
  en: { p: 'State capacity depends on whether information can travel between levels of government; local experience must be organised before it can return to central decision-making. This section reads the evidence alongside historical context and checks every figure against the original record.', front: 'Preface', part1: 'Part I Institutions and Governance', intro: 'This part examines how fiscal, personnel and information systems shaped the modern state.', ch1: 'The Historical Origins of State Capacity', s1: 'Fiscal Extraction and Administrative Integration', s2: 'Personnel Systems and Bureaucratic Rationality', sub: 'Layers of Local Finance', ch2: 'Information, Statistics and the Long Evolution of Governing Technologies in Local Administration', ch3: 'Market Order', part2: 'Part II Society and Markets', back: 'Afterword' },
  de: { p: 'Staatliche Leistungsfähigkeit hängt davon ab, ob Informationen zwischen den Verwaltungsebenen ausgetauscht werden können; lokale Erfahrungen müssen geordnet werden, bevor sie in zentrale Entscheidungen einfließen. Dieser Abschnitt prüft jede Angabe anhand der ursprünglichen Aufzeichnungen.', front: 'Vorwort', part1: 'Teil I Institutionen und Regierung', intro: 'Dieser Teil untersucht Finanz-, Personal- und Informationssysteme.', ch1: 'Die historischen Ursprünge staatlicher Leistungsfähigkeit', s1: 'Finanzabschöpfung und Verwaltungsintegration', s2: 'Personalwesen und bürokratische Rationalität', sub: 'Ebenen der Kommunalfinanzen', ch2: 'Information, Statistik und die langfristige Entwicklung der Verwaltungstechniken in der Kommunalverwaltung', ch3: 'Marktordnung', part2: 'Teil II Gesellschaft und Markt', back: 'Nachwort' },
  ko: { p: '국가 역량은 서로 다른 행정 층위 사이에서 정보가 교환될 수 있는지에 달려 있으며, 지방의 경험은 정리된 뒤에야 중앙의 의사 결정으로 돌아갈 수 있다. 이 절에서는 지역, 시기, 자료 출처의 세 층위에서 분석 방법을 설명하고 원자료를 하나하나 대조한다.', front: '머리말', part1: '제1부 제도와 통치', intro: '이 부에서는 재정, 인사, 정보의 세 측면에서 국가 역량의 형성 조건을 논의한다.', ch1: '국가 역량의 역사적 기원', s1: '재정 추출과 행정 통합', s2: '인사 제도와 관료적 합리성', sub: '지방 재정의 층위', ch2: '정보, 통계, 그리고 지방 행정 체계에 깊은 영향을 미친 통치 기술의 장기적 변화', ch3: '시장 질서', part2: '제2부 사회와 시장', back: '맺음말' },
  ja: { p: '国家の統治能力は、異なる行政の層の間で情報が交換できるかどうかにかかっている。地方の経験は整理されてはじめて中央の意思決定へと戻ることができる。本節では地域・時期・史料の三つの層から分析方法を説明し、原記録と一つずつ照合する。', front: '序文', part1: '第一部　制度と統治', intro: '本部では財政・人事・情報の三つの側面から国家能力の形成条件を論じる。', ch1: '国家能力の歴史的起源', s1: '財政の汲み上げと行政の統合', s2: '人事制度と官僚制の合理性', sub: '地方財政の階層', ch2: '情報・統計と地方行政に深い影響を与えた統治技術の長期的変遷', ch3: '市場の秩序', part2: '第二部　社会と市場', back: 'あとがき' },
} as const;

export function proofMd(lang?: keyof typeof L): (readonly ['front' | 'body' | 'back', string])[] {
  if (!lang) return PROOF_MD.map((x) => [x[0], x[1]] as const);
  const t = L[lang];
  const pp = (n: number) => Array.from({ length: n }, () => t.p).join('\n\n');
  return [
    ['front', `# ${t.front}\n\n${pp(3)}`],
    ['body', `# ${t.part1}\n\n${t.intro}`],
    ['body', `# ${t.ch1}\n\n${pp(2)}\n\n## ${t.s1}\n\n${pp(3)}\n\n### ${t.sub}\n\n${pp(2)}\n\n## ${t.s2}\n\n${pp(3)}`],
    ['body', `# ${t.ch2}\n\n${pp(4)}`],
    ['body', `# ${t.part2}\n\n${t.intro}`],
    ['body', `# ${t.ch3}\n\n${pp(4)}`],
    ['back', `# ${t.back}\n\n${pp(2)}`],
  ];
}

export interface ProofOptions {
  template: string;
  /** 測試書語言（預設中文稿） */
  lang?: keyof typeof L;
  size?: { width: number; height: number };
  patch?: (layout: InteriorLayout, interior: Interior) => void;
  zoom?: number;
}

/** 排出整本樣張，放進 #proof；每頁加上 data-proof（toc、part、opening、body、front、back）。 */
export async function renderProof(o: ProofOptions) {
  const project = createProject('blank');
  const size = o.size ?? { width: 148, height: 210 };
  const layout = layoutFor(o.template, 'tc');
  layout.art = { mode: 'off', opacity: 100, scale: 100, x: 0, y: 0, fit: 'cover' };
  const interior: Interior = { ...defaultInterior('tc'), layout, chapters: proofMd(o.lang).map(([k, md]) => createChapter(md, 0, k)) };
  o.patch?.(layout, interior);
  // 樣式系統：排版用的版式帶著 interior.styles（與正式排版的 renderLayout 相同）
  const layout2 = renderLayout(interior);
  const nums = chapterNumbers(interior, 1);
  const chapters = volumeChapters(interior, 0);
  const prepared = chapters.map((c) => prepareChapter(c, nums.get(c.id) ?? 0, layout2, []));
  await loadFonts(layout2, prepared.map((p) => p.text).join(''));
  const m = new Measurer(layout2, size);
  const t0 = performance.now();
  try {
    const layouts = new Map(prepared.map((c) => [c.id, paginateChapter(c, m, layout2, [])]));
    const vol = composeVolume({ project: { ...project, interior }, interior, volume: 0, chapters: prepared, layouts, startPage: 1, measurer: m });
    const ms = performance.now() - t0;
    const book = document.createElement('div');
    book.id = 'proof';
    book.className = bookClass(layout2);
    book.lang = bookLang(layout2);
    for (const [k, v] of Object.entries(bookVars(layout2, size))) book.style.setProperty(k, v);
    book.style.cssText += `;display:flex;flex-wrap:wrap;gap:8px;width:${Math.ceil(size.width * 3.78 * 2 + 40)}px;zoom:${o.zoom ?? 1}`;
    book.innerHTML = vol.pages.map((p, i) => pageHTML(p, i)).join('');
    document.body.replaceChildren(book);
    const kindOf = (i: number) => {
      const p = vol.pages[i]!;
      if (p.kind === 'toc-first' || p.kind === 'toc') return 'toc';
      const ch = prepared.find((c) => c.id === p.chapter);
      if (!ch) return p.kind;
      if (ch.part) return 'part';
      if (ch.kind !== 'body') return ch.kind;
      return p.kind;
    };
    book.querySelectorAll<HTMLElement>('.ip-page').forEach((el, i) => el.setAttribute('data-proof', kindOf(i)));
    return { pages: vol.pages.length, ms: Math.round(ms), warnings: vol.warnings, overflow: vol.pages.filter((p) => p.overflow).length, overflowAt: vol.pages.flatMap((p, i) => (p.overflow ? [`${i}:${kindOf(i)}:${p.kind}`] : [])), toc: vol.toc.map((e) => `${e.level}|${e.num}|${e.text}|${e.folio}`) };
  } finally {
    m.destroy();
  }
}
