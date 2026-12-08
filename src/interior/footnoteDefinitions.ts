const FOOTDEF = /^\[\^([^\]\s]+)\]:[ \t]?(.*)$/;

/**
 * Extract non-printing footnote definitions without turning their Markdown
 * block separators into visible blank paragraphs. Only an empty separator
 * introduced by removal is consumed; extra authored lines and whitespace
 * characters remain intact. Input lines are not mutated.
 */
export function extractFootnoteDefinitions(lines: readonly string[]) {
  const body: string[] = [];
  const definitions: { id: string; parts: string[] }[] = [];
  let fence: string | null = null;
  let trailingNote = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const f = /^\s*(`{3,}|~{3,})(.*)$/.exec(line);
    if (f) {
      if (!fence) fence = f[1]!;
      else if (f[1]![0] === fence[0] && f[1]!.length >= fence.length && !f[2]!.trim()) fence = null;
    }
    const m = fence || f ? null : FOOTDEF.exec(line);
    if (!m) {
      body.push(line);
      if (line.trim()) trailingNote = false;
      continue;
    }
    trailingNote = true;
    const parts = [m[2]!];
    while (i + 1 < lines.length && /^( {2,}|\t)\S/.test(lines[i + 1]!)) parts.push(lines[++i]!.replace(/^(?: {2}|\t)/, ''));
    definitions.push({ id: m[1]!, parts });

    // A definition between two Markdown block separators needs only one
    // separator after extraction. Consecutive definitions apply the same
    // rule, without collapsing an arbitrary run of authored blank lines.
    if (lines[i + 1] === '' && (body.length === 0 || /^[ \t]*$/.test(body[body.length - 1]!))) i++;
  }
  // At EOF, the separator before the final definition is not a body line.
  if (trailingNote && body[body.length - 1] === '') body.pop();
  return { body, definitions };
}
