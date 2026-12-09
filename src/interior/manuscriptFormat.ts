import { editInlineSelection, INLINE_FONTS, type FormatCommand, type InlineFormat } from './inlineFormat';
import { parseChapter, parseInline, type Run } from './markdown';

// Compare publication semantics, ignoring only user-editable formatting.
// Merge adjacent plain runs, since style boundaries legitimately change.
const STYLE_KEYS = new Set(['b','i','sup','sub','underline','strike','font','size','color']);
function isRun(value: unknown): value is Record<string,unknown> & {t:string} {
  return !!value && typeof value === 'object' && 't' in value && typeof value.t === 'string';
}
function semanticSignature(source: string): string {
  return JSON.stringify(parseChapter(source), (_key: string,value: unknown) => {
    if (value instanceof Map) return [...value.entries()];
    if (!Array.isArray(value) || !value.length || !value.every(isRun)) return value;
    const runs: Record<string,unknown>[] = [];
    for (const run of value) {
      const plain = Object.fromEntries(Object.entries(run).filter(([key]) => !STYLE_KEYS.has(key)));
      const prev = runs.at(-1);
      if (prev && typeof prev.t === 'string' && Object.keys(prev).length === 1 && Object.keys(plain).length === 1) prev.t += run.t;
      else runs.push(plain);
    }
    return runs;
  });
}

/** Explicit formatting transactions must preserve the parsed title, block
 * structure, notes and published text. This also detects newly exposed
 * list/rule/heading/fence syntax and delimiter collisions in surrounding
 * text. Reject atomically rather than silently changing manuscript meaning. */
export function formatSelection(source: string,start: number,end: number,kind: FormatCommand,format: InlineFormat = {}) {
  const edit = editInlineSelection(source,start,end,kind,format);
  if (!edit) return undefined;
  return semanticSignature(source) === semanticSignature(edit.text) ? edit : undefined;
}

/** A read-only proof of an editable selection, using the same transaction
 * validator as actual application. Two distinct fonts avoid rejecting a
 * valid selection that already uses the first probe font. No edit is saved. */
export function fontSelectionPreview(source:string,start:number,end:number): string|undefined {
  if(start>=end || start<0 || end>source.length) return undefined;
  const valid=INLINE_FONTS.slice(0,2).some(font=>formatSelection(source,start,end,'span',{font:font.id}));
  if(!valid) return undefined;
  const text=source.slice(start,end).split('\n').map(line=>visibleRuns(parseInline(line))).join(' ').trim();
  return text?Array.from(text).slice(0,240).join(''):undefined;
}

/** Never expose reference IDs, internal metadata or formula source as a proof. */
function visibleRuns(runs:Run[]):string {
  return runs.map(r=>r.br?' ':r.math!==undefined||r.fn!==undefined||r.ix!==undefined||r.wari!==undefined?'':r.t).join('');
}

/** Use parsed publication paragraphs rather than raw Markdown lines. */
export function publicationFontSample(chapters: Iterable<{md:string}>,fallback='正文字體預覽'):string {
  let short='';
  for(const chapter of chapters){
    for(const block of parseChapter(chapter.md).blocks){
      if(block.type!=='para'||block.role||block.box) continue;
      const text=visibleRuns(block.runs).trim();
      if(!text)continue;
      if(!short)short=text;
      if(Array.from(text).length>=24)return Array.from(text).slice(0,240).join('');
    }
  }
  return Array.from(short||fallback).slice(0,240).join('');
}
