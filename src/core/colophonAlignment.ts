/** Presentation only. Never alter source wording, punctuation or line breaks. */
export const COLOPHON_ALIGNMENTS = [
  { id: 'smart', label: '智能對齊（推薦）' },
  { id: 'start', label: '自然對齊（依語言方向）' },
  { id: 'justify', label: '長段落兩端對齊' },
  { id: 'master', label: '跟隨母版設定' },
] as const;
export type ColophonAlignment = (typeof COLOPHON_ALIGNMENTS)[number]['id'];
export const colophonAlignmentOf = (value: unknown): ColophonAlignment =>
  COLOPHON_ALIGNMENTS.find(a=>a.id===value)?.id ?? 'smart';

/** Conservative classification: no tracking/stretching identifiers or contact
 * details. Only prose gets justified; the browser leaves its last line natural.
 * For record values additionally require sentence-like punctuation, to avoid
 * treating long names, titles and identifiers as prose. */
export function justifyColophonText(text: string, kind: 'rights' | 'catalog' | 'value', alignment: unknown): boolean {
  const mode = colophonAlignmentOf(alignment);
  if (mode === 'start' || mode === 'master') return false;
  const s = text.trim();
  if (!s || /(?:https?:\/\/|www\.|\b\S+@\S+|^\s*(?:ISBN|ISSN|DOI|CLC|UDC|DDC)\b)/iu.test(s)) return false;
  if (kind === 'value' && !/[。；！？;!?]|\.\s/u.test(s)) return false;
  // CJK often lacks word spaces; count script characters rather than words.
  const cjk = s.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu)?.length ?? 0;
  const words = s.match(/[\p{L}\p{M}]+/gu)?.length ?? 0;
  const strong = mode === 'justify';
  return cjk >= (strong ? 12 : 28) || (s.length >= (strong ? 40 : 80) && words >= (strong ? 8 : 14));
}
