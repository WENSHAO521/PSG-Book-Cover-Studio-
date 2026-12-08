/** Textarea displays LF only. Keep the original line endings outside the
 * edited range, including mixed CRLF/LF manuscripts. */
export const editorText = (source: string) => source.replace(/\r\n?/g, '\n');
export const editorOffset = (source: string, offset: number) => editorText(source.slice(0, offset)).length;
export function sourceOffset(source: string, offset: number): number {
  let at = 0;
  for (let n = 0; n < offset && at < source.length; n++, at++) {
    if (source[at] === '\r' && source[at + 1] === '\n') at++;
  }
  return at;
}
export function applyEditorText(source: string, next: string): string {
  const previous = editorText(source);
  if (previous === next) return source;
  let start = 0;
  while (start < previous.length && start < next.length && previous[start] === next[start]) start++;
  let a = previous.length, b = next.length;
  while (a > start && b > start && previous[a - 1] === next[b - 1]) { a--; b--; }
  const from = sourceOffset(source, start), to = sourceOffset(source, a);
  const eol = source.slice(from, to).match(/\r\n|\r|\n/)?.[0] ?? source.match(/\r\n|\r|\n/)?.[0] ?? '\n';
  return source.slice(0, from) + next.slice(start, b).replace(/\n/g, eol) + source.slice(to);
}

export type SourceMarkKind = 'note' | 'note-definition' | 'index' | 'reference' | 'anchor' | 'image';
export interface SourceMark { kind: SourceMarkKind; key: string; offset: number; length: number; text: string }

/** Locate explicit manuscript markup without editing the source. Fenced
 * examples are not references. Keep UTF-16 offsets for textarea selections. */
export function manuscriptMarks(md: string): SourceMark[] {
  const out: SourceMark[] = [];
  let fence: string | undefined;
  let offset = 0;
  for (const line of md.split('\n')) {
    const f = /^\s{0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (f) {
      const run = f[1]!;
      if (!fence) fence = run;
      else if (run[0] === fence[0] && run.length >= fence.length && !f[2]!.trim()) fence = undefined;
    } else if (!fence) {
      // Mask inline code and escaped punctuation without changing offsets.
      const scan = line.replace(/(`+)(.*?)\1|\\[\\[\]{}!]/g, (m) => ' '.repeat(m.length));
      const add = (kind: SourceMarkKind, pattern: RegExp) => {
        for (const m of scan.matchAll(pattern)) {
          const at = m.index ?? 0;
          out.push({ kind, key: m[1]!, offset: offset + at, length: m[0].length, text: line.slice(at, at + m[0].length) });
        }
      };
      add('note-definition', /^\[\^([^\]\s]+)\]:/g);
      add('note', /\[\^([^\]\s]+)\](?!:)/g);
      add('index', /\[\[([^\]\n]+)\]\]/g);
      add('reference', /\[@([^\]\s]+)\]/g);
      add('anchor', /\{#([^\s{}#]+)\}/g);
      add('image', /!\[[^\]\n]*\]\(([^)\n]+)\)/g);
    }
    offset += line.length + 1;
  }
  return out.sort((a, b) => a.offset - b.offset);
}

/** Inspection-only representation, never written to Chapter.md. */
export const visibleSourceWhitespace = (line: string) => line
  .replace(/ /g, '·').replace(/\t/g, '⇥').replace(/\u00a0/g, '⍽').replace(/\u3000/g, '□')
  .replace(/\r/g, '␍').replace(/[\u1680\u2000-\u200b\u202f\u205f\u2060\ufeff]/gu, (c) => '⟦U+' + c.codePointAt(0)!.toString(16).toUpperCase() + '⟧');
