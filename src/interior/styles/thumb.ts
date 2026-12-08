import type { Chapter, Interior, InteriorLayout } from '../../core/types';
import { isVertical, openingPage, prepareChapter, verticalOpeningDedicated } from '../engine';
import { bookLanguage, isLatinLanguage } from '../language';
import { blockHTML, esc, type RenderCtx } from '../render';
import { tocEntryAtoms, tocHeadHTML, type TocEntry } from '../compose';
import { TERMS, termsOf } from '../language';
import { tocStyleOf } from './toc';
import { applyStyle } from './data';
import type { StyleKind } from './types';
import { renderLayout } from './index';

/**
 * 樣式挑選器的縮圖：用真的排版引擎（同一個解析器、同一份 CSS）把一小段示範內容排成一頁，
 * 不是靜態圖片。換母版、換語言、換顏色時縮圖跟著變。
 */

const SAMPLE: Record<'tc' | 'sc' | 'latin', { part: string; chapter: string; body: string }> = {
  tc: {
    part: '# 第一編 制度與轉化\n\n本編討論規劃目標如何經由制度、組織與回饋機制，轉化為可觀察的發展成效。',
    chapter: '# 轉化鏈分析\n\n改革開放以來，中國通過五年規劃持續設定國家發展目標，並以財政、金融、土地與人才等資源加以支撐。然而目標與成效之間並非自動銜接。\n\n本章把這一現象稱為轉化缺口，並嘗試從制度供給、組織能力與回饋機制三個維度加以刻畫。',
    body: '# 轉化鏈分析\n\n## 問題的提出\n\n改革開放以來，中國通過五年規劃持續設定國家發展目標，並以多種資源加以支撐。\n\n### 研究範圍\n\n本章討論制度供給、組織能力與回饋機制三個維度。\n\n#### 資料來源\n\n資料取自歷年統計年鑑。',
  },
  sc: {
    part: '# 第一编 制度与转化\n\n本编讨论规划目标如何经由制度、组织与反馈机制，转化为可观察的发展成效。',
    chapter: '# 转化链分析\n\n改革开放以来，中国通过五年规划持续设定国家发展目标，并以财政、金融、土地与人才等资源加以支撑。然而目标与成效之间并非自动衔接。\n\n本章把这一现象称为转化缺口，并尝试从制度供给、组织能力与反馈机制三个维度加以刻画。',
    body: '# 转化链分析\n\n## 问题的提出\n\n改革开放以来，中国通过五年规划持续设定国家发展目标，并以多种资源加以支撑。\n\n### 研究范围\n\n本章讨论制度供给、组织能力与反馈机制三个维度。\n\n#### 资料来源\n\n资料取自历年统计年鉴。',
  },
  latin: {
    part: '# Part I Institutions and Delivery\n\nThis part asks how planning targets become observable outcomes through institutions, organisations and feedback.',
    chapter: '# The Delivery Chain\n\nSince the reform era, national plans have set development targets and backed them with fiscal, financial and human resources. Targets and outcomes, however, do not connect by themselves.\n\nThis chapter calls the gap a delivery deficit.',
    body: '# The Delivery Chain\n\n## Framing the Question\n\nNational plans have set development targets and backed them with resources.\n\n### Scope\n\nThree dimensions are discussed: supply, capacity and feedback.\n\n#### Sources\n\nData come from statistical yearbooks.',
  },
};

const sampleSet = (layout: InteriorLayout) => (isLatinLanguage(bookLanguage(layout)) ? SAMPLE.latin : layout.script === 'sc' ? SAMPLE.sc : SAMPLE.tc);

/** 套用某款樣式後的版式（全書層；不改動原書稿）。 */
export function layoutWithPreset(interior: Pick<Interior, 'layout' | 'styles'>, kind: StyleKind, preset: string): InteriorLayout {
  const it = structuredClone({ layout: interior.layout, styles: interior.styles, images: [], chapters: [] }) as unknown as Interior;
  delete (it.layout as { styles?: unknown }).styles;
  // A sample is an isolated preset, not the real book's page/volume/chapter override.
  if (it.styles) {
    for (const maps of [it.styles.volumes, it.styles.pageTypes, it.styles.chapters]) {
      for (const map of Object.values(maps ?? {})) if (map) delete map[kind];
    }
    if (it.styles.book) delete it.styles.book[kind];
  }
  applyStyle(it, { level: 'book' }, kind, preset);
  return renderLayout(it);
}

type Entry = Omit<TocEntry, 'page' | 'chapter'>;
const TOC_SAMPLE: Record<'tc' | 'sc' | 'latin', Entry[]> = {
  tc: [
    { level: 1, num: '', text: '前言', folio: 'i' },
    { level: 1, part: true, num: '', text: '第一編　制度與轉化', folio: '1', alt: 'Part I Institutions and Delivery' },
    { level: 1, inPart: true, num: '第一章', text: '轉化鏈分析', folio: '3', alt: 'The Delivery Chain' },
    { level: 2, inPart: true, num: '第一節', text: '問題的提出', folio: '4' },
    { level: 2, inPart: true, num: '第二節', text: '分析框架', folio: '12' },
    { level: 1, inPart: true, num: '第二章', text: '制度供給與組織能力', folio: '27', alt: 'Institutions and Capacity' },
    { level: 2, inPart: true, num: '第一節', text: '財政汲取', folio: '28' },
    { level: 1, part: true, num: '', text: '第二編　回饋與調適', folio: '55', alt: 'Part II Feedback' },
    { level: 1, inPart: true, num: '第三章', text: '地方經驗的回饋機制', folio: '57', alt: 'Local Feedback' },
    { level: 1, num: '', text: '參考文獻', folio: '89', alt: 'References' },
  ],
  sc: [
    { level: 1, num: '', text: '前言', folio: 'i' },
    { level: 1, part: true, num: '', text: '第一编　制度与转化', folio: '1', alt: 'Part I Institutions and Delivery' },
    { level: 1, inPart: true, num: '第一章', text: '转化链分析', folio: '3', alt: 'The Delivery Chain' },
    { level: 2, inPart: true, num: '第一节', text: '问题的提出', folio: '4' },
    { level: 2, inPart: true, num: '第二节', text: '分析框架', folio: '12' },
    { level: 1, inPart: true, num: '第二章', text: '制度供给与组织能力', folio: '27', alt: 'Institutions and Capacity' },
    { level: 2, inPart: true, num: '第一节', text: '财政汲取', folio: '28' },
    { level: 1, part: true, num: '', text: '第二编　反馈与调适', folio: '55', alt: 'Part II Feedback' },
    { level: 1, inPart: true, num: '第三章', text: '地方经验的反馈机制', folio: '57', alt: 'Local Feedback' },
    { level: 1, num: '', text: '参考文献', folio: '89', alt: 'References' },
  ],
  latin: [
    { level: 1, num: '', text: 'Preface', folio: 'ix' },
    { level: 1, part: true, num: '', text: 'Part I Institutions and Delivery', folio: '1' },
    { level: 1, inPart: true, num: '1', text: 'The Delivery Chain', folio: '3' },
    { level: 2, inPart: true, num: '1.1', text: 'Framing the Question', folio: '4' },
    { level: 2, inPart: true, num: '1.2', text: 'An Analytical Frame', folio: '12' },
    { level: 1, inPart: true, num: '2', text: 'Institutions and Capacity', folio: '27' },
    { level: 2, inPart: true, num: '2.1', text: 'Fiscal Extraction', folio: '28' },
    { level: 1, part: true, num: '', text: 'Part II Feedback', folio: '55' },
    { level: 1, inPart: true, num: '3', text: 'Local Feedback', folio: '57' },
    { level: 1, num: '', text: 'References', folio: '89' },
  ],
};

/** 一頁示範內容的 HTML（.ip-page），外層要包 bookClass／bookVars。 */
export function styleSampleHTML(layout: InteriorLayout, kind: StyleKind, images: Interior['images'] = []): string {
  const vertical = isVertical(layout);
  if (kind === 'toc') {
    const st = tocStyleOf({ layout, styles: layout.styles }, 'volume');
    const entries = TOC_SAMPLE[isLatinLanguage(bookLanguage(layout)) ? 'latin' : layout.script === 'sc' ? 'sc' : 'tc'];
    const html = tocEntryAtoms(entries, vertical, 'volume', true, true, { ...st, lang2: layout.language2 }).map((a) => a.html);
    const second = layout.language2 ? TERMS[layout.language2].toc : undefined;
    const head = tocHeadHTML(termsOf(layout).toc, '', st, second, vertical, layout.language2);
    const half = Math.ceil(html.length / 2);
    const frames = st.cols === 2 ? [html.slice(0, half), html.slice(half)] : [html];
    return `<div class="ip-page is-recto kind-toc-first"><div class="ip-body"><div class="ip-span">${head}</div><div class="ip-cols">${frames.map((f) => `<div class="ip-frame">${f.join('')}</div>`).join('')}</div></div><div class="ip-folio"><span>v</span></div></div>`;
  }
  const s = sampleSet(layout);
  const latin = isLatinLanguage(bookLanguage(layout));
  const extra: Partial<Record<StyleKind, string>> = latin ? {
    matter: '# Preface\n\nThis book grew out of a decade of fieldwork. *Delivery*, not design, is its subject.\n\nI thank colleagues who read the drafts.',
    paragraph: '# The Delivery Chain\n\nNational plans set targets and back them with resources.\n\n> Targets and outcomes do not connect by themselves; institutions must carry them.\n\nThis chapter calls the gap a delivery deficit.',
    character: '# The Delivery Chain\n\nNational plans set targets, but *outcomes* depend on *institutions* that carry them.\n\nThis chapter calls the gap a *delivery deficit*.',
    object: '# The Delivery Chain\n\nTable 1 summarises the cases.\n\n| Province | Target | Outcome |\n| --- | --- | --- |\n| North | 8.0 | 7.4 |\n| South | 7.5 | 7.9 |\n| West | 9.0 | 6.8 |\n\nTable: Targets and outcomes',
    running: s.body,
  } : {
    matter: layout.script === 'sc' ? '# 序言\n\n本书源于十年的田野调查。书中讨论的是*落实*，而不是设计。\n\n谨向审阅书稿的同仁致谢。' : '# 序言\n\n本書源於十年的田野調查。書中討論的是*落實*，而不是設計。\n\n謹向審閱書稿的同仁致謝。',
    paragraph: layout.script === 'sc' ? '# 转化链分析\n\n国家规划设定目标，并以资源加以支撑。\n\n> 目标与成效之间并非自动衔接，必须经由制度加以承接。\n\n本章把这一现象称为转化缺口。' : '# 轉化鏈分析\n\n國家規劃設定目標，並以資源加以支撐。\n\n> 目標與成效之間並非自動銜接，必須經由制度加以承接。\n\n本章把這一現象稱為轉化缺口。',
    character: layout.script === 'sc' ? '# 转化链分析\n\n国家规划设定目标，但*成效*取决于承接目标的*制度*。\n\n本章把这一现象称为*转化缺口*。' : '# 轉化鏈分析\n\n國家規劃設定目標，但*成效*取決於承接目標的*制度*。\n\n本章把這一現象稱為*轉化缺口*。',
    object: layout.script === 'sc' ? '# 转化链分析\n\n表 1 汇总各案例。\n\n| 省份 | 目标 | 成效 |\n| --- | --- | --- |\n| 北部 | 8.0 | 7.4 |\n| 南部 | 7.5 | 7.9 |\n| 西部 | 9.0 | 6.8 |\n\nTable: 目标与成效' : '# 轉化鏈分析\n\n表 1 彙總各案例。\n\n| 省份 | 目標 | 成效 |\n| --- | --- | --- |\n| 北部 | 8.0 | 7.4 |\n| 南部 | 7.5 | 7.9 |\n| 西部 | 9.0 | 6.8 |\n\nTable: 目標與成效',
    running: s.body,
  };
  const md = extra[kind] ?? (kind === 'part' ? s.part : kind === 'chapter' ? s.chapter : s.body);
  const ch: Chapter = { id: `sample-${kind}`, kind: kind === 'matter' ? 'front' : 'body', volume: 0, md };
  const l = kind === 'section' || kind === 'subhead' ? { ...layout, headingNumbers: true } : layout;
  const c = prepareChapter(ch, kind === 'part' ? 0 : 1, l, images);
  const ctx: RenderCtx = {
    images, script: l.script, en: isLatinLanguage(bookLanguage(l)), label: (id) => id, vertical,
    ...(c.es?.section || c.es?.subhead ? { headCls: { 2: c.es.section, 3: c.es.subhead, 4: c.es.subhead } } : {}),
  };
  const body = c.blocks.map((b) => blockHTML(b, ctx)).join('');
  if (kind === 'section' || kind === 'subhead' || kind === 'running' || kind === 'paragraph' || kind === 'character' || kind === 'object') {
    const rh = `<div class="ip-rh"><span class="ip-rh-t">${esc(c.title)}</span></div>`;
    return `<div class="ip-page is-recto kind-body">${rh}<div class="ip-body"><div class="ip-span"></div><div class="ip-cols"><div class="ip-frame">${body}</div></div></div><div class="ip-folio"><span>27</span></div></div>`;
  }
  const op = openingPage(c, l, images);
  // A neutral sample image area is shown only in the gallery when no
  // image is selected; it never enters a real manuscript or export.
  if (c.es?.verticalImage && op.span.includes(' no-art"')) {
    op.span = op.span.replace(' no-art"', ' sample-art"').replace('<div class="ip-vimage-heading">', '<div class="ip-vimage-art ip-vimage-placeholder" aria-hidden="true"></div><div class="ip-vimage-heading">');
  }
  return `<div class="ip-page is-recto kind-opening${op.deco ? ' has-deco' : ''}">${op.deco ?? ''}<div class="ip-body"><div class="ip-span">${op.span}</div><div class="ip-cols"><div class="ip-frame">${verticalOpeningDedicated(c, l) ? '' : body}</div></div></div><div class="ip-folio"><span>1</span></div></div>`;
}
