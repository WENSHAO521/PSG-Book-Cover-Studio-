import type { Chapter, Interior, InteriorLayout } from '../../core/types';
import { openingPage, prepareChapter } from '../engine';
import { bookLanguage, isLatinLanguage } from '../language';
import { blockHTML, type RenderCtx } from '../render';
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
  applyStyle(it, { level: 'book' }, kind, preset);
  return renderLayout(it);
}

/** 一頁示範內容的 HTML（.ip-page），外層要包 bookClass／bookVars。 */
export function styleSampleHTML(layout: InteriorLayout, kind: StyleKind, images: Interior['images'] = []): string {
  const s = sampleSet(layout);
  const md = kind === 'part' ? s.part : kind === 'chapter' ? s.chapter : s.body;
  const ch: Chapter = { id: `sample-${kind}`, kind: 'body', volume: 0, md };
  const l = kind === 'section' || kind === 'subhead' ? { ...layout, headingNumbers: true } : layout;
  const c = prepareChapter(ch, kind === 'part' ? 0 : 1, l, images);
  const ctx: RenderCtx = {
    images, script: l.script, en: isLatinLanguage(bookLanguage(l)), label: (id) => id, vertical: false,
    ...(c.es?.section || c.es?.subhead ? { headCls: { 2: c.es.section, 3: c.es.subhead, 4: c.es.subhead } } : {}),
  };
  const body = c.blocks.map((b) => blockHTML(b, ctx)).join('');
  if (kind === 'section' || kind === 'subhead') {
    return `<div class="ip-page is-recto kind-body"><div class="ip-body"><div class="ip-span"></div><div class="ip-cols"><div class="ip-frame">${body}</div></div></div><div class="ip-folio"><span>2</span></div></div>`;
  }
  const op = openingPage(c, l, images);
  return `<div class="ip-page is-recto kind-opening${op.deco ? ' has-deco' : ''}">${op.deco ?? ''}<div class="ip-body"><div class="ip-span">${op.span}</div><div class="ip-cols"><div class="ip-frame">${body}</div></div></div><div class="ip-folio"><span>1</span></div></div>`;
}
