/** Shared figure syntax for publication parsing and manuscript navigation.
 * Groups: alt text, destination, optional quoted caption, optional attributes. */
export const FIGURE_SYNTAX = /!\[([^\]]*)\]\(\s*<?([^)\s>]+)>?(?:\s+["']([^"']*)["'])?\s*\)\s*(\{[^}]*\})?/;
export const FIGURE = new RegExp('^' + FIGURE_SYNTAX.source + '$');
