// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { epubSafeFixedStyles } from '../src/interior/epubFixedSafeCss';

describe('fixed-layout EPUB stylesheet', () => {
  it('moves CSS direction onto dir attributes and strips forbidden properties', () => {
    const css = '/* 註解 */\n.book.is-rtl .page { direction: rtl; color: red; }\n.book.is-rtl :is(.math, code) { direction: ltr; unicode-bidi: isolate; }\n.box { flex-direction: column; }';
    const pages = [{ folio: '1', html: '<div class="book is-rtl"><div class="page"><p>א<code>x</code></p></div></div>' }];
    const out = epubSafeFixedStyles(css, pages);
    expect(out.css).not.toMatch(/(^|[;{\s])direction\s*:/);
    expect(out.css).not.toContain('unicode-bidi');
    expect(out.css).toContain('color: red');
    expect(out.css).toContain('flex-direction: column');
    expect(out.css).toContain('/* 註解 */');
    // 只剩方向宣告的規則整條拿掉
    expect(out.css).not.toContain(':is(.math, code)');
    expect(out.pages[0]!.html).toContain('<div class="page" dir="rtl">');
    expect(out.pages[0]!.html).toContain('<code dir="ltr">');
  });

  it('keeps at-rules, font faces and untouched pages as they are', () => {
    const css = '@font-face{font-family:"A";src:url("fonts/a.woff2");}\n@media print { .x { direction: rtl; margin: 0; } }\n.y{color:blue}';
    const pages = [{ folio: '1', html: '<p class="y">a</p>' }];
    const out = epubSafeFixedStyles(css, pages);
    expect(out.css).toContain('@font-face{font-family:"A";src:url("fonts/a.woff2");}');
    expect(out.css).toMatch(/@media print \{\s*\.x \{ margin: 0; \}\s*\}/);
    expect(out.pages[0]).toBe(pages[0]);
  });

  it('replaces selectors EPUBCheck cannot parse with classes on the matched elements', () => {
    const css = '.a:has(> .b) .c, .plain { color: red; }\n.a:has(> .zzz) .c { color: blue; }';
    const pages = [{ folio: '1', html: '<div class="a"><div class="b"></div><p class="c">x</p></div>' }];
    const out = epubSafeFixedStyles(css, pages);
    expect(out.css).not.toContain(':has(>');
    expect(out.css).toContain('.plain');
    expect(out.css).not.toContain('color: blue');
    const cls = /\.(psg-fx-\d+)/.exec(out.css)?.[1];
    expect(cls).toBeTruthy();
    expect(out.pages[0]!.html).toContain(`<p class="c ${cls}">`);
  });
});
