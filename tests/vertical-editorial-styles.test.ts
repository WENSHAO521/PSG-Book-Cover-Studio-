import { describe, expect, it } from 'vitest';
import { createChapter, defaultInterior, layoutFor } from '../src/core/interior';
import { bookClass, prepareChapter, openingPage, verticalOpeningDedicated } from '../src/interior/engine';
import { applyStyle, MASTER, PRESETS, renderLayout, resolveSlot } from '../src/interior/styles';
import { tocStyleOf } from '../src/interior/styles/toc';
import { layoutWithPreset, styleSampleHTML } from '../src/interior/styles/thumb';

function book() {
  const interior = defaultInterior('tc');
  interior.layout = { ...layoutFor('psg-cn-gb', 'tc'), language: 'zh-Hant', direction: 'vertical' };
  return interior;
}

describe('vertical editorial style selection', () => {
  it.each(PRESETS.filter((p) => p.id !== 'CH-11'))('resolves and renders $id without silently reverting to the master', (p) => {
    const it0 = book();
    applyStyle(it0, { level: 'book' }, p.kind, p.id);
    const slot = resolveSlot(it0, p.kind);
    expect(slot.preset).toBe(p.id);
    expect(slot.warnings).toEqual([]);
    const l = renderLayout(it0);
    expect(bookClass(l)).toContain('is-vertical');
    expect(bookClass(l) + ' ' + styleSampleHTML(l, p.kind)).toContain(p.id);
  });

  it('applies separate set/volume contents presets, including two vertical tracks', () => {
    const it0 = book();
    applyStyle(it0, { level: 'book' }, 'toc', 'TOC-01');
    applyStyle(it0, { level: 'volume', id: 'v2' }, 'toc', 'TOC-04');
    applyStyle(it0, { level: 'pageType', id: 'setToc' }, 'toc', 'TOC-07');
    expect(tocStyleOf(it0, 'volume', 'v1').entry).toContain('es-TOC-01');
    expect(tocStyleOf(it0, 'volume', 'v2').entry).toContain('toc-folio-left');
    expect(tocStyleOf(it0, 'set', 'v2')).toMatchObject({ cols: 2, head: 'es-toc-head es-TOC-07' });
    const sample = layoutWithPreset(it0, 'toc', 'TOC-02');
    expect(styleSampleHTML(sample, 'toc')).toContain('toc-leader-line');
    expect(styleSampleHTML(sample, 'toc')).not.toContain('es-TOC-07');
    expect(resolveSlot(it0, 'toc', { pageType: 'setToc' }).preset).toBe('TOC-07');
  });

  it('uses scoped chapter and section styles without changing Markdown', () => {
    const it0 = book();
    const ch = createChapter('# 標題\n\n## 節標題\n\n正文', 1, 'body');
    it0.chapters = [ch];
    const before = ch.md;
    applyStyle(it0, { level: 'book' }, 'chapter', 'CH-01');
    applyStyle(it0, { level: 'volume', id: 'v2' }, 'chapter', 'CH-08');
    applyStyle(it0, { level: 'chapter', id: ch.id }, 'section', 'SEC-03');
    const l = renderLayout(it0);
    const c = prepareChapter(ch, 1, l, [], null, undefined, { volumeId: 'v2' });
    expect(c.es?.head).toContain('es-CH-08');
    expect(c.es?.section).toContain('es-SEC-03');
    expect(openingPage(c, l, []).span).toContain('es-CH-08');
    expect(ch.md).toBe(before);
    applyStyle(it0, { level: 'chapter', id: ch.id }, 'chapter', MASTER);
    const restored = prepareChapter(ch, 1, renderLayout(it0), [], null, undefined, { volumeId: 'v2' });
    expect(restored.es?.head ?? '').not.toContain('es-CH-08');
  });

  it('retains saved presets when switching between supported writing directions', () => {
    const it0 = book();
    applyStyle(it0, { level: 'book' }, 'chapter', 'CH-07');
    applyStyle(it0, { level: 'book' }, 'toc', 'TOC-09');
    const ch = createChapter('# 標題\n\n正文', 0, 'body');
    let l = renderLayout(it0);
    expect(verticalOpeningDedicated(prepareChapter(ch, 1, l, []), l)).toBe(true);
    it0.layout = { ...it0.layout, direction: 'horizontal' };
    expect(resolveSlot(it0, 'chapter').preset).toBe('CH-07');
    expect(resolveSlot(it0, 'toc').preset).toBe('TOC-09');
    it0.layout = { ...it0.layout, direction: 'vertical' };
    expect(resolveSlot(it0, 'chapter').preset).toBe('CH-07');
    l = renderLayout(it0);
    expect(verticalOpeningDedicated(prepareChapter(ch, 1, l, []), l)).toBe(true);
  });

  it('keeps the unsupported image opening as an explicit fallback, not a fake selectable style', () => {
    const it0 = book();
    applyStyle(it0, { level: 'book' }, 'chapter', 'CH-11');
    expect(resolveSlot(it0, 'chapter').preset).toBe(MASTER);
    expect(resolveSlot(it0, 'chapter').warnings.join(' ')).toContain('直排');
    expect(it0.styles?.book?.chapter?.preset).toBe('CH-11');
    it0.layout = { ...it0.layout, direction: 'horizontal' };
    expect(resolveSlot(it0, 'chapter').preset).toBe('CH-11');
  });
});
