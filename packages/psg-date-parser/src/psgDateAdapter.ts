/** Isolated compatibility adapter. Strict parser remains separately available. */
import { parse as strictParse, format as strictFormat, type BibliographicDate } from './psgDateParser';

export function parse(input: string | number, end?: string | number): BibliographicDate {
  // Preserve invalid dates, ambiguous numeric orders, and unrecognized suffixes
  // as raw; never manufacture a valid date or silently drop source information.
  return strictParse(input, end);
}

export function format(date: BibliographicDate, delimiter = '-'): string {
  // The observed Citation.js format API serializes the first endpoint.
  // The product-owned strict API still supports formatting the entire interval.
  const endpoints = date?.['date-parts'];
  return strictFormat(endpoints?.length ? { ...date, 'date-parts': [endpoints[0]!] } : date, delimiter);
}
