import { FIGURE_SYNTAX } from '../../interior/figureSyntax';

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
  const endings = source.slice(from, to).match(/\r\n|\r|\n/g) ?? [];
  const eol = endings[0] ?? source.slice(to).match(/\r\n|\r|\n/)?.[0] ?? source.match(/\r\n|\r|\n/)?.[0] ?? '\n';
  // Retain existing separators in the changed range rather than replacing
  // every separator with the first style (e.g. two edits before a debounce).
  let i = 0;
  return source.slice(0, from) + next.slice(start, b).replace(/\n/g, () => endings[i++] ?? eol) + source.slice(to);
}

export type SourceMarkKind = 'note' | 'note-definition' | 'index' | 'reference' | 'anchor' | 'image';
export interface SourceMark { kind: SourceMarkKind; key: string; offset: number; length: number; text: string; body?: string }

/** Source line ranges, including CR, LF and CRLF without changing offsets. */
export function sourceLines(md: string): { text: string; offset: number; ending: string }[] {
  const lines: { text: string; offset: number; ending: string }[] = [];
  let offset = 0;
  for (const m of md.matchAll(/\r\n|\r|\n/g)) {
    const at = m.index!;
    lines.push({ text: md.slice(offset, at), offset, ending: m[0] });
    offset = at + m[0].length;
  }
  lines.push({ text: md.slice(offset), offset, ending: '' });
  return lines;
}

/** Locate explicit manuscript markup without editing the source. Fenced
 * examples are not references. Keep UTF-16 offsets for textarea selections. */
export function manuscriptMarks(md: string): SourceMark[] {
  const out: SourceMark[] = [];
  let fence: string | undefined;
  const lines = sourceLines(md);
  for (let i = 0; i < lines.length; i++) {
    const { text: line, offset } = lines[i]!;
    const f = /^\s{0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (f) {
      const run = f[1]!;
      if (!fence) fence = run;
      else if (run[0] === fence[0] && run.length >= fence.length && !f[2]!.trim()) fence = undefined;
    } else if (!fence) {
      // Mask inline code and escaped punctuation without changing offsets.
      const scan = line.replace(/(`+)(.*?)\1|\\[\\[\]{}!]/g, (m) => ' '.repeat(m.length));
      const add = (kind: SourceMarkKind, pattern: RegExp, keyGroup = 1) => {
        for (const m of scan.matchAll(pattern)) {
          const at = m.index ?? 0;
          out.push({ kind, key: m[keyGroup]!, offset: offset + at, length: m[0].length, text: line.slice(at, at + m[0].length) });
        }
      };
      const definition = /^\[\^([^\]\s]+)\]:[ \t]?/.exec(scan);
      if (definition) {
        const body = [line.slice(definition[0].length)];
        let last = i;
        // Match the publication parser's indented footnote continuations.
        while (last + 1 < lines.length && /^( {2,}|\t)\S/.test(lines[last + 1]!.text)) {
          body.push(lines[++last]!.text.replace(/^(?: {2}|\t)/, ''));
        }
        const end = lines[last]!.offset + lines[last]!.text.length;
        out.push({ kind: 'note-definition', key: definition[1]!, offset, length: end - offset, text: md.slice(offset, end), body: body.join('\n') });
      }
      add('note', /\[\^([^\]\s]+)\](?!:)/g);
      add('index', /\[\[([^\]\n]+)\]\]/g);
      add('reference', /\[@([^\]\s]+)\]/g);
      add('anchor', /\{#([^\s{}#]+)\}/g);
      add('image', new RegExp(FIGURE_SYNTAX.source, 'g'), 2);
      add('image', /<img\s[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi);
    }
  }
  return out.sort((a, b) => a.offset - b.offset);
}

/** Inspection-only representation, never written to Chapter.md. */
export const visibleSourceWhitespace = (line: string) => line
  .replace(/ /g, '·').replace(/\t/g, '⇥').replace(/\u00a0/g, '⍽').replace(/\u3000/g, '□')
  .replace(/\r/g, '␍').replace(/[\u1680\u2000-\u200b\u202f\u205f\u2060\ufeff]/gu, (c) => '⟦U+' + c.codePointAt(0)!.toString(16).toUpperCase() + '⟧');
