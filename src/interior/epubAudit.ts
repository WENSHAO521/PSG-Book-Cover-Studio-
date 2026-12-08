import type { PreparedChapter } from './engine';
import type { Run } from './markdown';
import { blockNoteIds, noteIds } from './render';

export interface EpubAuditBlock {
  selector: string;
  text?: string;
  cells?: (string | undefined)[];
  alt?: string;
  breaks?: number;
}
export interface EpubAuditChapter {
  path: string;
  title: string;
  heading?: string;
  blocks: EpubAuditBlock[];
  notes: number;
  noteTexts: (string | undefined)[];
}

/** Compare the resolved source model, not HTML produced by the export renderer.
 * Complex inline constructs are structurally checked but not falsely compared
 * with plain text (MathML, ruby, note numbers and print-page references). */
function simpleText(runs: Run[]): string | undefined {
  if (runs.some(r => r.math !== undefined || r.wari !== undefined || r.ruby !== undefined || /[\uE000-\uF8FF]/u.test(r.t))) return undefined;
  return runs.map(r => r.fn || r.ix ? '' : r.br ? '\n' : r.t).join('');
}

export function expectedEpubChapter(c: PreparedChapter, path: string): EpubAuditChapter {
  const blocks: EpubAuditBlock[] = [];
  for (const b of c.blocks) {
    switch (b.type) {
      case 'pagebreak': break;
      case 'para':
        blocks.push({ selector: b.role === 'blank' ? 'p.ip-blank' : 'p.ip-p:not(.ip-blank)', text: simpleText(b.runs), breaks: b.runs.filter(r => r.br).length + (b.role === 'blank' ? 1 : 0) });
        break;
      case 'heading': blocks.push({ selector: 'h' + (b.level + 1) + '.ip-h', text: simpleText(b.runs), breaks: b.runs.filter(r => r.br).length }); break;
      case 'figure': blocks.push({ selector: b.record ? 'section.ip-plate' : 'figure.fig', alt: b.alt ?? '', text: simpleText(b.caption) }); break;
      case 'table': blocks.push({ selector: 'div.ip-tbl', cells: [...(b.head ?? []), ...b.rows.flat()].map(simpleText) }); break;
      case 'code': blocks.push({ selector: 'pre.ip-code', text: b.lines.join('\n') }); break;
      case 'math': blocks.push({ selector: 'div.ip-math' }); break;
      case 'rule': blocks.push({ selector: 'hr.rule' }); break;
      case 'parallel': blocks.push({ selector: 'div.ip-parallel-pair', cells: [simpleText(b.left), simpleText(b.right)] }); break;
      case 'diagram': blocks.push({ selector: 'figure.ip-research-diagram' }); break;
    }
  }
  const ids = [...new Set([...noteIds(c.sourceTitle ?? c.titleRuns), ...c.blocks.flatMap(b => blockNoteIds(b))])];
  return { path, title: c.title, heading: simpleText(c.sourceTitle ?? c.titleRuns), blocks, notes: ids.length, noteTexts: ids.map(id => simpleText(c.notes.get(id) ?? [])) };
}

/** Text nodes are compared exactly, including authored whitespace; generated
 * numbering, box labels and visual spacing are excluded. */
function manuscriptText(el: Element): string {
  const walk = (node: Node): string => {
    if (node.nodeType === 3) {
      const text = node.textContent ?? '';
      const next = node.nextSibling;
      return next?.nodeType === 1 && (next as Element).matches('a[role="doc-noteref"]') ? text.replace(/\u2060$/, '') : text;
    }
    if (node.nodeType !== 1) return '';
    const e = node as Element;
    if (e.matches('.ip-mk,.ip-box-l,.ip-box-t,.ip-hn,.ip-cl,.cl,.ip-rights-credit,.ip-auto-gap,.ip-origp,a[role="doc-noteref"]')) return '';
    if (e.localName === 'br') return '\n';
    return Array.from(e.childNodes).map(walk).join('');
  };
  return walk(el);
}
export function auditEpubChapter(doc: Document, expected: EpubAuditChapter): string[] {
  const errors: string[] = [];
  const fail = (msg: string) => errors.push(expected.path + '：' + msg);
  const section = doc.querySelector('.chapter-flow');
  if (!section) return [expected.path + '：缺少正文'];
  const header = Array.from(section.children).find(e => e.matches('header.ch-head'));
  const h1 = header?.querySelector('h1');
  if (!h1 || (expected.heading !== undefined && expected.heading !== '' && manuscriptText(h1) !== expected.heading)) fail('章名缺失或不一致');
  const elements = Array.from(section.children).filter(e => !e.matches('header.ch-head,.vimage-flow,section.notes')).map(e => e.matches('.ip-box-mixed') && e.children.length === 1 ? e.children[0]! : e);
  if (elements.length !== expected.blocks.length) fail('正文區塊數量不一致（' + expected.blocks.length + ' → ' + elements.length + '）');
  expected.blocks.forEach((b, i) => {
    const el = elements[i];
    if (!el?.matches(b.selector)) { fail('第 ' + (i + 1) + ' 個區塊缺失或類型不一致'); return; }
    const where = '第 ' + (i + 1) + ' 個區塊';
    if (b.breaks !== undefined && b.text !== undefined && el.querySelectorAll('br').length !== b.breaks) fail(where + '換行不一致');
    if (b.alt !== undefined && el.querySelector('img')?.getAttribute('alt') !== b.alt) fail(where + '圖片或替代文字不一致');
    if (b.text !== undefined) {
      const target = b.alt !== undefined ? el.querySelector('figcaption') : el;
      let actual = target ? manuscriptText(target) : '';
      if (el.matches('.ip-blank') && actual.endsWith('\n')) actual = actual.slice(0,-1);
      if (actual !== b.text) fail(where + '文字或空白不一致');
    }
    if (b.cells) {
      const cells = Array.from(el.querySelectorAll(b.selector === 'div.ip-parallel-pair' ? '.ip-parallel-text' : 'table th,table td'));
      if (cells.length !== b.cells.length) fail(where + '儲存格／平行段落數量不一致');
      b.cells.forEach((text, j) => {
        if (text !== undefined && cells[j] && manuscriptText(cells[j]!) !== text) fail(where + '第 ' + (j + 1) + ' 項文字不一致');
      });
    }
  });
  const notes = Array.from(section.querySelectorAll('aside[role="doc-footnote"]'));
  if (notes.length !== expected.notes) fail('注釋數量不一致');
  expected.noteTexts.forEach((text, i) => {
    const p = notes[i]?.querySelector('p');
    if (!p || text === undefined) return;
    const clone = p.cloneNode(true) as Element;
    clone.querySelector('a[role="doc-backlink"]')?.remove();
    if (manuscriptText(clone).replace(/^\u2002/, '') !== text) fail('第 ' + (i + 1) + ' 條注釋文字不一致');
  });
  return errors;
}
