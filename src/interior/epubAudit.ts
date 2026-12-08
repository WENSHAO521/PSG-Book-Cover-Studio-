import type { PreparedChapter } from './engine';
import type { Run } from './markdown';
import { blockNoteIds, noteIds } from './render';

export interface EpubAuditBlock {
  selector: string;
  text?: string;
  cells?: (string | undefined)[];
  alt?: string;
  id?: string;
  role?: string;
  rows?: number[];
  tableNotes?: (string | undefined)[];
  tableCaption?: string;
}
export interface EpubAuditChapter {
  path: string;
  title: string;
  heading?: string;
  titleId?: string;
  blocks: EpubAuditBlock[];
  notes: number;
  noteTexts: (string | undefined)[];
  noteRefs?: string[];
}

/** Compare the resolved source model, not generated HTML. Preserve the base
 * text of ruby and wari; treat each inline formula as an opaque atom. Internal
 * print-page reference tokens are still excluded from exact comparison. */
const INLINE_MATH = '\uFFFC';
function simpleText(runs: Run[]): string | undefined {
  if (runs.some(r => /[\uE000-\uF8FF]/u.test(r.t))) return undefined;
  return runs.map(r => r.fn || r.ix ? '' : r.br ? '\n' : r.math !== undefined ? INLINE_MATH : r.wari ?? r.t).join('');
}

/** Notes follow reading order, not the order in which HTML fragments are built. */
export function sourceNoteOrder(c: PreparedChapter): string[] {
  const ids = [...new Set([...noteIds(c.sourceTitle ?? c.titleRuns), ...c.blocks.flatMap(b => blockNoteIds(b))])];
  const seen = new Set(ids);
  for (const id of ids) for (const nested of noteIds(c.notes.get(id) ?? [])) {
    if (!seen.has(nested)) { seen.add(nested); ids.push(nested); }
  }
  return ids;
}

export function expectedEpubChapter(c: PreparedChapter, path: string): EpubAuditChapter {
  const blocks: EpubAuditBlock[] = [];
  for (const b of c.blocks) {
    const anchor = 'id' in b && b.id ? { id: b.id } : {};
    switch (b.type) {
      case 'pagebreak': break;
      case 'para':
        blocks.push({ selector: b.role === 'blank' ? 'p.ip-blank' : 'p.ip-p:not(.ip-blank)', ...anchor, role: b.role, text: simpleText(b.runs) });
        break;
      case 'heading': blocks.push({ selector: 'h' + (b.level + 1) + '.ip-h', ...anchor, text: simpleText(b.runs) }); break;
      case 'figure': blocks.push({ selector: b.record ? 'section.ip-plate' : 'figure.fig', ...anchor, alt: b.alt ?? '', text: simpleText(b.caption) }); break;
      case 'table': blocks.push({ selector: 'div.ip-tbl', ...anchor, cells: [...(b.head ?? []), ...b.rows.flat()].map(simpleText), rows: b.rows.map(row => row.length), tableCaption: simpleText(b.caption), tableNotes: (b.note ?? []).map(simpleText) }); break;
      case 'code': blocks.push({ selector: 'pre.ip-code', text: b.lines.join('\n') }); break;
      case 'math': blocks.push({ selector: 'div.ip-math', ...anchor }); break;
      case 'rule': blocks.push({ selector: 'hr.rule' }); break;
      case 'parallel': blocks.push({ selector: 'div.ip-parallel-pair', cells: [simpleText(b.left), simpleText(b.right)] }); break;
      case 'diagram': blocks.push({ selector: 'figure.ip-research-diagram', ...anchor }); break;
    }
  }
  const ids = sourceNoteOrder(c);
  const refs = [
    ...noteIds(c.sourceTitle ?? c.titleRuns),
    ...c.blocks.flatMap(b => b.type === 'para'
      ? [...(b.box?.first && b.box.label && b.role !== 'blank' ? noteIds(b.box.title ?? []) : []), ...noteIds(b.runs)]
      : blockNoteIds(b)),
    ...ids.flatMap(id => noteIds(c.notes.get(id) ?? [])),
  ];
  const numbers = new Map(ids.map((id, i) => [id, i + 1]));
  return { path, title: c.title, titleId: c.titleId, heading: simpleText(c.sourceTitle ?? c.titleRuns), blocks, notes: ids.length, noteTexts: ids.map(id => simpleText(c.notes.get(id) ?? [])), noteRefs: refs.map(id => '#fn-' + numbers.get(id)) };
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
    if (e.matches('.ip-mi')) return e.querySelector('math,.ip-math-error') ? INLINE_MATH : '';
    if (e.matches('.ip-rt,.ip-mk,.ip-box-l,.ip-box-t,.ip-hn,.ip-cl,.cl,.ip-rights-credit,.ip-auto-gap,.ip-origp,a[role="doc-noteref"]')) return '';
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
  if (expected.titleId && header?.getAttribute('id') !== expected.titleId) fail('章名錨點遺失');
  if (!h1 || (expected.heading !== undefined && expected.heading !== '' && manuscriptText(h1) !== expected.heading)) fail('章名缺失或不一致');
  const elements = Array.from(section.children).filter(e => !e.matches('header.ch-head,.vimage-flow,section.notes')).map(e => e.matches('.ip-box-mixed') && e.children.length === 1 ? e.children[0]! : e);
  if (elements.length !== expected.blocks.length) fail('正文區塊數量不一致（' + expected.blocks.length + ' → ' + elements.length + '）');
  expected.blocks.forEach((b, i) => {
    const el = elements[i];
    if (!el?.matches(b.selector)) { fail('第 ' + (i + 1) + ' 個區塊缺失或類型不一致'); return; }
    const where = '第 ' + (i + 1) + ' 個區塊';
    if (b.id && el.getAttribute('id') !== b.id) fail(where + '錨點遺失');
    if (b.role && !el.classList.contains('ip-'+b.role)) fail(where + '段落角色不一致');
    if (b.selector === 'div.ip-math' && !el.querySelector('math')) fail(where + 'MathML 公式遺失');
    if (b.selector === 'figure.ip-research-diagram' && !el.querySelector('svg')) fail(where + '研究圖遺失');
    if (b.rows) {
      const rows = Array.from(el.querySelectorAll('tbody > tr'));
      if (rows.length !== b.rows.length || rows.some((row,j) => row.children.length !== b.rows?.[j])) fail(where + '表格行列不一致');
    }
    if (b.tableCaption !== undefined && manuscriptText(el.querySelector('.ip-tcap') ?? el.ownerDocument.createElement('span')) !== b.tableCaption) fail(where + '表題文字不一致');
    if (b.tableNotes) {
      const notes = Array.from(el.querySelectorAll('.ip-tnote > p'));
      if (notes.length !== b.tableNotes.length) fail(where + '表注數量不一致');
      b.tableNotes.forEach((text,j) => { if (text !== undefined && notes[j] && manuscriptText(notes[j]!) !== text) fail(where+'表注文字不一致'); });
    }
    if (b.alt !== undefined) {
      const img = el.querySelector('img');
      if (!img?.getAttribute('src')?.trim() || img.getAttribute('alt') !== b.alt) fail(where + '圖片或替代文字不一致');
    }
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
  // Compare the multiset, not the visual position of references. Repeated
  // references to the same note are significant; reflow is not.
  if (expected.noteRefs) {
    const actual = Array.from(section.querySelectorAll('a[role="doc-noteref"]'), a => a.getAttribute('href') ?? '').sort();
    const wanted = [...expected.noteRefs].sort();
    if (actual.length !== wanted.length || actual.some((ref, i) => ref !== wanted[i])) fail('注釋引用數量或指向不一致');
  }
  const notes = Array.from(section.querySelectorAll('aside[role="doc-footnote"]'));
  if (notes.length !== expected.notes) fail('注釋數量不一致');
  expected.noteTexts.forEach((text, i) => {
    const p = notes[i]?.querySelector('p');
    if (!notes[i]) return; // Count mismatch is reported above.
    if (!p) { fail('第 ' + (i + 1) + ' 條注釋正文遺失'); return; }
    if (text === undefined) return;
    const clone = p.cloneNode(true) as Element;
    clone.querySelector('a[role="doc-backlink"]')?.remove();
    if (manuscriptText(clone).replace(/^\u2002/, '') !== text) fail('第 ' + (i + 1) + ' 條注釋文字不一致');
  });
  return errors;
}
