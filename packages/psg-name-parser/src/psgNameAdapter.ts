/** Isolated adapter for observed Citation.js name API conventions. */
import { parse as strictParse, format as strictFormat, type BibliographicName } from './psgNameParser';

export function parse(input: string): BibliographicName {
  if (typeof input !== 'string' || !input.trim()) throw new TypeError('Expected nonempty name');
  const parsed = strictParse(input);
  // Preserve a single token in the existing family field to avoid changing
  // bibliography sort keys or surname-based citations in saved projects.
  // Explicit product-level literal names remain available through strictParse.
  if (typeof parsed.literal === 'string' && !/\s/u.test(input.trim())) {
    return { family: input.trim() };
  }
  return parsed;
}

export function format(name: BibliographicName, reversed = false): string {
  if (typeof name.literal === 'string' || !name.suffix) return strictFormat(name, reversed);
  const family = [name['non-dropping-particle'], name.family].filter(Boolean).join(' ');
  const given = [name.given, name['dropping-particle']].filter(Boolean).join(' ');
  // Match the observed formatting convention rather than impose a new one.
  return reversed
    ? [family, name.suffix, given].filter(Boolean).join(', ')
    : [given, name.suffix, family].filter(Boolean).join(' ');
}
