import type { PreparedChapter } from './engine';
import type { Block, Run } from './markdown';

export interface EpubExpectedBlock {
  kind: Exclude<Block['type'], 'pagebreak'>;
  role?: string;
  level?: number;
  id?: string;
  text?: string;
  breaks?: number;
  rows?: number;
  cells?: number[];
}
export interface EpubExpectedChapter {
  path: string;
  title: string;
  titleId?: string;
  blocks: EpubExpectedBlock[];
  notes: number;
}
export interface EpubFidelityReport {
  errors: string[];
  chapters: number;
  blocks: number;
  textBlocks: number;
}

/** Check directly against parsed manuscript runs, not the generated HTML.
 * Complex inline objects (notes, ruby, math, original-page marks) are excluded
 * from exact text comparisons until they have a separate semantic comparator. */
function plainRuns(runs: Run[]): { text: string; breaks: number } | undefined {
  if (runs.some(r => r.fn || r.ix || r.math !== undefined || r.wari !== undefined || r.ruby !== undefined)) return undefined;
  return { text: runs.map(r => r.br ? '\n' : r.t).join(''), breaks: runs.filter(r => r.br).length };
}

export function expectedEpubChapter(chapter: PreparedChapter, path: string, notes: number): EpubExpectedChapter {
  const blocks: EpubExpectedBlock[] = [];
  for (const b of chapter.blocks) {
    if (b.type === 'pagebreak') continue;
    const expected: EpubExpectedBlock = {kind: b.type, ...('id' in b && b.id ? {id:b.id} : {})};
    if (b.type === 'para') {
      expected.role = b.role;
      // Markers, box headings and blank lines have extra generated content.
      if (!b.box && !b.marker && b.role !== 'blank') Object.assign(expected, plainRuns(b.runs));
    }
    if (b.type === 'heading') {
      expected.level = b.level + 1;
      Object.assign(expected, plainRuns(b.runs));
    }
    if (b.type === 'code') expected.text = b.lines.join('\n');
    if (b.type === 'table') {
      expected.rows = b.rows.length;
      expected.cells = b.rows.map(row => row.length);
    }
    blocks.push(expected);
  }
  return {path, title:chapter.title, titleId:chapter.titleId, blocks, notes};
}

function kindOf(el: Element): EpubExpectedBlock['kind'] | undefined {
  if (el.matches('p.ip-p')) return 'para';
  if (el.matches('h3.ip-h,h4.ip-h,h5.ip-h')) return 'heading';
  if (el.matches('figure.fig,section.ip-plate')) return 'figure';
  if (el.matches('.ip-tbl')) return 'table';
  if (el.matches('.ip-math')) return 'math';
  if (el.matches('pre.ip-code')) return 'code';
  if (el.matches('hr.rule')) return 'rule';
  if (el.matches('.ip-parallel-pair')) return 'parallel';
  if (el.matches('.ip-research-diagram')) return 'diagram';
  return undefined;
}

function textWithBreaks(el: Element): string {
  const visit = (n: Node): string => {
    if (n.nodeType === 3 || n.nodeType === 4) return n.nodeValue ?? '';
    if (n.nodeType !== 1) return '';
    if ((n as Element).localName === 'br') return '\n';
    return Array.from(n.childNodes, visit).join('');
  };
  return visit(el);
}

/** Verifies packaged chapter order, block order/type, anchors, plain text,
 * explicit breaks, table dimensions and note count. This is a prepared-model
 * audit; it does not certify the original Markdown parser or PDF pagination. */
export async function auditEpubContent(bytes: Uint8Array, expected: EpubExpectedChapter[]): Promise<EpubFidelityReport> {
  const errors: string[] = [];
  const report = {errors, chapters:0, blocks:0, textBlocks:0};
  const {default: JSZip} = await import('jszip');
  const zip = await JSZip.loadAsync(bytes);
  const parser = new DOMParser();
  const read = async (path: string) => {
    const raw = await zip.file(path)?.async('string');
    if (raw === undefined) return null;
    const xml = parser.parseFromString(raw,'application/xml');
    return xml.getElementsByTagName('parsererror').length ? null : xml;
  };
  const opf = await read('OEBPS/content.opf');
  const manifest = new Map(Array.from(opf?.getElementsByTagNameNS('*','item') ?? [], el => [el.getAttribute('id'), el.getAttribute('href')]));
  const order = Array.from(opf?.getElementsByTagNameNS('*','itemref') ?? [], el => manifest.get(el.getAttribute('idref')))
    .filter((path): path is string => !!path && /^text\/ch\d+\.xhtml$/.test(path)).map(path => 'OEBPS/'+path);
  if (JSON.stringify(order) !== JSON.stringify(expected.map(c => c.path))) errors.push('EPUB 章節數量或閱讀順序與排版模型不一致');
  for (const chapter of expected) {
    const doc = await read(chapter.path);
    const root = doc?.querySelector('.chapter-flow');
    const prefix = chapter.path + '（'+chapter.title+'）：';
    if (!root) { errors.push(prefix+'缺少章節正文'); continue; }
    report.chapters++;
    if (chapter.titleId && root.querySelector('header.ch-head')?.getAttribute('id') !== chapter.titleId) errors.push(prefix+'章名錨點遺失');
    const elements = Array.from(root.children).filter(el => !el.matches('header.ch-head,figure.vimage-flow,section.notes')).map(el => el.matches('.ip-box-mixed') ? el.firstElementChild ?? el : el);
    if (elements.length !== chapter.blocks.length) errors.push(prefix+'區塊數量不一致（預期 '+chapter.blocks.length+'，實際 '+elements.length+'）');
    for (const [i, b] of chapter.blocks.entries()) {
      const el = elements[i];
      const location = prefix+'第 '+(i+1)+' 區塊：';
      if (!el || kindOf(el) !== b.kind) { errors.push(location+'區塊類型或順序不一致（'+b.kind+'）'); continue; }
      report.blocks++;
      if (b.id && el.getAttribute('id') !== b.id) errors.push(location+'錨點遺失');
      if (b.level && el.localName !== 'h'+b.level) errors.push(location+'標題層級不一致');
      if (b.role && !el.classList.contains('ip-'+b.role)) errors.push(location+'段落角色不一致');
      if (b.text !== undefined) {
        const target = b.kind === 'heading' ? el.querySelector('.ip-ht') : el;
        report.textBlocks++;
        if (!target || textWithBreaks(target) !== b.text) errors.push(location+'文字或換行與排版模型不一致');
        if (b.breaks !== undefined && target?.querySelectorAll('br').length !== b.breaks) errors.push(location+'手動換行數量不一致');
      }
      if (b.kind === 'table') {
        const rows = Array.from(el.querySelectorAll('tbody > tr'));
        if (rows.length !== b.rows || rows.some((row,j) => row.children.length !== b.cells?.[j])) errors.push(location+'表格行列不一致');
      }
      if (b.kind === 'figure' && !el.querySelector('img')) errors.push(location+'圖片遺失');
    }
    if (root.querySelectorAll('aside[role="doc-footnote"]').length !== chapter.notes) errors.push(prefix+'章末注釋數量不一致');
  }
  return report;
}
