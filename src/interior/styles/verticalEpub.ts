/** Reflow-safe vertical EPUB styling. No paper folios, absolute page
 * coordinates, background artwork, or fixed page breaks are exported. */
export function verticalEpubEditorialCss(accent?: string, vertical = true): string {
  // The palette comes from the validated book layout. Use only CSS hex colors.
  const color = accent && /^#[0-9a-f]{6}$/i.test(accent) ? accent : '#8a1c1c';
  const css = `
.vrtl .ch-head.es-ch,.vrtl .ch-head.es-part,.vrtl .ch-head.es-fm { margin-block: 1.5em 1em; padding: 0; border: 0; }
.vrtl .ch-head.es-ch h1,.vrtl .ch-head.es-part h1,.vrtl .ch-head.es-fm h1 { margin: 0; padding: 0; font-size: 1.65em; line-height: 1.4; }
.vrtl .ch-head.es-ch .ch-num,.vrtl .ch-head.es-part .ch-num { text-indent: 0; color: ${color}; margin: 0; margin-block-end: .6em; }
.vrtl .ch-head.es-CH-01 h1,.vrtl .ch-head.es-PART-01 h1 { font-weight: 700; letter-spacing: .2em; }
.vrtl .ch-head.es-CH-02 h1,.vrtl .ch-head.es-FM-02 h1 { font-weight: 400; letter-spacing: .05em; }
.vrtl .ch-head.es-CH-02 .ch-num { font-size: .8em; letter-spacing: .3em; }
.vrtl .ch-head.es-CH-03 .ch-num,.vrtl .ch-head.es-CH-05 .ch-num { font-size: 1.4em; font-weight: 800; }
.vrtl .ch-head.es-CH-04,.vrtl .ch-head.es-PART-03,.vrtl .ch-head.es-PART-08 { border-block-end: .6pt solid ${color}; padding-block-end: .5em; }
.vrtl .ch-head.es-CH-05 h1 { padding-inline-start: 1em; }
.vrtl .ch-head.es-CH-06 h1,.vrtl .ch-head.es-CH-12 h1,.vrtl .ch-head.es-FM-03 h1 { border-block-end: 2pt double currentColor; padding-block-end: .4em; }
.vrtl .ch-head.es-CH-07 { border-inline-start: 3pt solid ${color}; padding-inline-start: .6em; }
.vrtl .ch-head.es-CH-08,.vrtl .ch-head.es-PART-06 { border: 2pt double ${color}; padding: .6em; }
.vrtl .ch-head.es-CH-09 { background: ${color}; color: #fff; padding: .7em; }
.vrtl .ch-head.es-CH-09 h1,.vrtl .ch-head.es-CH-09 .ch-num { color: #fff; }
.vrtl .ch-head.es-CH-10 h1,.vrtl .ch-head.es-PART-04 h1,.vrtl .ch-head.es-FM-04 h1 { font-family: KaiTi, Kaiti SC, serif; font-weight: 400; color: ${color}; }
.vrtl .ch-head.es-CH-11 h1 { font-weight: 500; letter-spacing: .13em; }
.vrtl .vimage-flow { margin: 1em; break-inside: avoid; }
.vrtl .vimage-flow img { max-width: 100%; max-height: 75vh; object-fit: contain; }
.vrtl .ch-head.es-CH-10 .ch-num { border: 1pt solid ${color}; padding: .3em; }
.vrtl .ch-head.es-PART-02 h1 { text-align: start; letter-spacing: .15em; }
.vrtl .ch-head.es-PART-05 h1,.vrtl .ch-head.es-FM-05 h1 { font-size: 2em; font-weight: 800; }
.vrtl .ch-head.es-PART-07 { border-block-start: 4pt solid ${color}; padding-block-start: .5em; }
.vrtl .ch-head.es-FM-01 h1 { font-weight: 400; letter-spacing: .3em; }
.vrtl .ch-head.es-FM-06 h1 { font-size: 1.25em; }
.vrtl .ip-h.es-sec,.vrtl .ip-h.es-sub { margin: 0; margin-block: 1em .5em; padding: 0; }
.vrtl .ip-h.es-SEC-01 .ip-hn,.vrtl .ip-h.es-SEC-08 .ip-hn,.vrtl .ip-h.es-SUB-02 .ip-hn { color: ${color}; }
.vrtl .ip-h.es-SEC-02 { border-block-end: .5pt solid currentColor; padding-block-end: .25em; }
.vrtl .ip-h.es-SEC-03 { border-inline-start: 2pt solid ${color}; padding-inline-start: .5em; }
.vrtl .ip-h.es-SEC-04 .ip-hn { font-size: 1.6em; color: ${color}; }
.vrtl .ip-h.es-SEC-05,.vrtl .ip-h.es-SEC-07 { text-align: center; font-weight: 400; letter-spacing: .15em; }
.vrtl .ip-h.es-SEC-06 .ip-hn { border: .5pt solid ${color}; color: ${color}; padding-inline: .2em; }
.vrtl .ip-h.es-SEC-07 { font-family: KaiTi, Kaiti SC, serif; }
.vrtl .ip-h.es-SEC-07 .ip-hn { display: block; color: ${color}; }
.vrtl .ip-h.es-SEC-08 { border-block-start: 1pt solid currentColor; padding-block-start: .25em; }
.vrtl .ip-h.es-SEC-09 .ip-hn { font-size: 1.4em; font-weight: 400; }
.vrtl .ip-h.es-SEC-10 { font-family: inherit; font-size: 1.05em; }
.vrtl .ip-h.es-SUB-01 { font-weight: 700; }
.vrtl .ip-h.es-SUB-03 { padding-inline-start: 1em; }
.vrtl .ip-h.es-SUB-04 { border-inline-start: .8pt solid ${color}; padding-inline-start: .4em; }
.vrtl .ip-h.es-SUB-05.ip-h3 { font-weight: 600; }
.vrtl .ip-h.es-SUB-05.ip-h4 { font-family: KaiTi, Kaiti SC, serif; font-weight: 400; }
.vrtl .ip-h.es-SUB-06 .ip-hn { display: none; }
.vrtl .es-paragraph-PARA-01 .ip-quote,.vrtl .es-paragraph-PARA-04 .ip-quote { font-family: KaiTi, Kaiti SC, serif; }
.vrtl .es-paragraph-PARA-02 .ip-quote { border-block-start: 1pt solid ${color}; padding-block-start: .5em; }
.vrtl .es-paragraph-PARA-03 .ip-quote { font-size: .9em; }
.vrtl .es-paragraph-PARA-04 .ip-quote { text-align: center; }
.vrtl .es-character-CHR-01 em { font-family: KaiTi, Kaiti SC, serif; font-style: normal; }
.vrtl .es-character-CHR-02 em { font-weight: 700; font-style: normal; }
.vrtl .es-character-CHR-03 em { text-emphasis: filled dot; text-emphasis-position: over right; font-style: normal; }
.vrtl .es-character-CHR-04 em { font-family: KaiTi, Kaiti SC, serif; font-style: italic; }
.vrtl .es-object-OBJ-01 table,.vrtl .es-object-OBJ-03 table { border: 0; border-block: 1pt solid currentColor; }
.vrtl .es-object-OBJ-01 th,.vrtl .es-object-OBJ-04 th { border: 0; border-block-end: .5pt solid currentColor; }
.vrtl .es-object-OBJ-02 table,.vrtl .es-object-OBJ-02 th,.vrtl .es-object-OBJ-02 td { border: .5pt solid currentColor; }
.vrtl .es-object-OBJ-03 tbody tr + tr td { border-block-start: .3pt solid currentColor; }
.vrtl .es-object-OBJ-04 table { border: 0; }
`;
  if (vertical) return css;
  // Reuse the direction-neutral editorial styles in horizontal flow. Root
  // paragraph/character/object classes are on the chapter section itself.
  return css.replaceAll('.vrtl .es-', '.chapter-flow.es-').replaceAll('.vrtl ', '.chapter-flow ')
    .replace('text-emphasis-position: over right', 'text-emphasis-position: under right')
    .replace('border-block-start: 1pt solid '+color+'; padding-block-start: .5em;', 'border-inline-start: 1pt solid '+color+'; padding-inline-start: .5em;');
}
