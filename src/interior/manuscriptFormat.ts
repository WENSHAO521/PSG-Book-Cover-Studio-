import { editInlineSelection, type FormatCommand, type InlineFormat } from './inlineFormat';
import { parseChapter } from './markdown';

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
