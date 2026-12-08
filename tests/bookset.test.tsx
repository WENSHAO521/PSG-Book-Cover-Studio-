import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { cnCount, defaultBookSet, parseBookSet, parsePrice, setInfoOf, setPriceText, sumPrices, volumeIsbnSettled, volumeUsesSetIsbn } from '../src/core/bookset';
import { stepStates } from '../src/ui/progress';
import { colophonText } from '../src/core/colophon';
import { checkContent } from '../src/core/preflight';
import { bookOf, createProject, createVolume, parseProject, serializeProject } from '../src/core/project';
import type { Project } from '../src/core/types';
import { Jacket } from '../src/template/Jacket';
import { parseRoute, routeHref } from '../src/ui/route';

const SET_ISBN = '978-7-01-026817-0';

function threeVolumes(): Project {
  const p = createProject('sample');
  p.volumes[0]!.label = '上册';
  p.volumes.push({ ...createVolume(p.volumes[0]!.spec, '中册'), isbn: '978-7-01-026816-3', price: '定价 98.00 元' });
  p.volumes.push({ ...createVolume(p.volumes[0]!.spec, '下册'), isbn: '978-7-01-026818-7', price: '定价 108.5 元' });
  // 舊版專案沒有 distribution，既有顯示選項仍須可讀。
  p.set = { enabled: true, isbn: SET_ISBN, autoPrice: true, price: '', countNote: true, backPrice: 'both', backBarcode: 'volume', colophon: true };
  return p;
}

describe('set price', () => {
  it('reads the amount out of a price line', () => {
    expect(parsePrice('定价 128.00 元')).toEqual({ before: '定价 ', value: 128, decimals: 2, after: ' 元' });
    expect(parsePrice('HK$1,280')).toMatchObject({ before: 'HK$', value: 1280, decimals: 0 });
    expect(parsePrice('待定')).toBeNull();
  });
  it('sums volume prices in the first volume’s wording', () => {
    expect(sumPrices(['定价 128.00 元', '定价 98.00 元', '定价 108.5 元'], 'sc', true).text).toBe('全套定价 334.50 元（全三册）');
    expect(sumPrices(['定價：120 元', '定價：80 元'], 'tc', false).text).toBe('全套定價：200 元');
    expect(sumPrices(['HK$100', 'HK$50'], 'sc', false).text).toBe('全套定价 HK$150');
    const gap = sumPrices(['定价 10 元', ''], 'sc', true);
    expect(gap.total).toBeNull();
    expect(gap.missing).toEqual([1]);
    expect(sumPrices(['定价 10 元', 'HK$10'], 'sc', true).mixed).toBe(true);
    expect(cnCount(12)).toBe('十二');
    expect(cnCount(24)).toBe('二十四');
  });
  it('uses the manual price when auto-sum is off', () => {
    const p = threeVolumes();
    expect(setPriceText(p)).toBe('全套定价：334.50 元（全三册）');
    p.set = { ...p.set!, autoPrice: false, price: '全套定价 298.00 元' };
    expect(setPriceText(p)).toBe('全套定价：298.00 元（全三册）');
  });
});

describe('set data', () => {
  it('is only active for two or more volumes and when enabled', () => {
    const p = threeVolumes();
    expect(setInfoOf(p)?.isbn).toBe(SET_ISBN);
    p.set!.enabled = false;
    expect(setInfoOf(p)).toBeNull();
    const single = createProject('sample');
    single.set = defaultBookSet();
    expect(bookOf(single).set).toBeNull();
  });
  it('round-trips and tolerates bad values', () => {
    const p = threeVolumes();
    p.set!.backBarcode = 'both';
    expect(parseProject(serializeProject(p)).set).toEqual(p.set);
    expect(parseBookSet({ backPrice: 'nope', isbn: 5 })).toMatchObject({ backPrice: 'both', isbn: '', enabled: true });
    expect(parseProject(serializeProject(createProject('blank'))).set).toBeUndefined();
  });
});

describe('set preflight', () => {
  it('checks the set ISBN and flags a clash with a volume ISBN', () => {
    const p = threeVolumes();
    expect(checkContent(p, 'print').find((f) => f.id === 'set-isbn')?.severity).toBe('pass');
    p.set!.isbn = '978-7-01-026817-1';
    expect(checkContent(p, 'print').find((f) => f.id === 'set-isbn')?.severity).toBe('error');
    p.set!.isbn = p.volumes[1]!.isbn;
    const clash = checkContent(p, 'print').find((f) => f.id === 'set-isbn');
    expect(clash?.severity).toBe('error');
    expect(clash?.detail).toContain('中册');
  });
  it('requires a set ISBN only when it is printed', () => {
    const p = threeVolumes();
    p.set!.isbn = '';
    expect(checkContent(p, 'print').find((f) => f.id === 'set-isbn')?.severity).toBe('warning');
    p.set!.backBarcode = 'set';
    expect(checkContent(p, 'print').find((f) => f.id === 'set-isbn')?.severity).toBe('error');
    p.set!.backBarcode = 'volume';
    p.set!.colophon = false;
    expect(checkContent(p, 'print').find((f) => f.id === 'set-isbn')).toBeUndefined();
  });
  it('warns when volume prices cannot be summed', () => {
    const p = threeVolumes();
    p.volumes[2]!.price = '';
    const f = checkContent(p, 'print').find((x) => x.id === 'set-price');
    expect(f?.severity).toBe('warning');
    expect(f?.detail).toContain('下册');
  });
});

describe('set on the back cover and colophon', () => {
  it('prints volume and set prices and the chosen barcodes', () => {
    const p = threeVolumes();
    const back = (q: Project) => render(<Jacket book={bookOf(q, 1)} />).container.querySelector('.back')!;
    let el = back(p);
    expect([...el.querySelectorAll('.price')].map((x) => x.textContent)).toEqual(['定价 98.00 元', '全套定价：334.50 元（全三册）']);
    expect(el.querySelectorAll('.code')).toHaveLength(1);
    p.set!.backBarcode = 'both';
    p.set!.backPrice = 'set';
    el = back(p);
    expect([...el.querySelectorAll('.price')].map((x) => x.textContent)).toEqual(['全套定价：334.50 元（全三册）']);
    expect([...el.querySelectorAll('.code-tag')].map((x) => x.textContent)).toEqual(['中册', '全套']);
    p.set!.backBarcode = 'set';
    el = back(p);
    expect(el.querySelector('.code')?.getAttribute('data-field')).toBe('set.isbn');
  });
  it('adds set ISBN and price to the CIP and colophon rows', () => {
    const p = threeVolumes();
    const t = colophonText(p, 1);
    expect(t.cip).toContain('ISBN 978-7-01-026816-3（中册）');
    expect(t.cip).toContain(`ISBN ${SET_ISBN}（全套）`);
    expect(t.rows).toContainEqual(['全套书号', `ISBN ${SET_ISBN}`]);
    expect(t.rows).toContainEqual(['全套定价', '334.50 元（全三册）']);
    p.set!.colophon = false;
    expect(colophonText(p, 1).rows.some(([k]) => k === '全套书号' || k === '全套定价')).toBe(false);
  });
  it('hides an empty volume ISBN when the set ISBN is filled', () => {
    const p = threeVolumes();
    p.volumes[0]!.isbn = '';
    const t = colophonText(p, 0);
    expect(t.cip.join('\n')).not.toContain('待填');
    expect(t.cip).toContain(`ISBN ${SET_ISBN}（全套）`);
    expect(t.rows.some(([k]) => k === '书号')).toBe(false);
    p.set!.isbn = '';
    expect(colophonText(p, 0).cip.join('\n')).toContain('ISBN（待填）');
  });
});

describe('set route', () => {
  it('lives in the publishing-info workspace; the old link still opens it', () => {
    expect(parseRoute('#/set/abc')).toEqual({ view: 'project', id: 'abc', ws: 'info', panel: 'set' });
    expect(routeHref({ view: 'project', id: 'a b', ws: 'info', panel: 'set' })).toBe('#/p/a%20b/info/set');
  });
});

describe('set-only ISBN and per-volume production', () => {
  it('shows the set barcode on a volume with no ISBN and reports malformed values', () => {
    const p = threeVolumes();
    p.volumes[0]!.isbn = '';
    const { container } = render(<Jacket book={bookOf(p, 0)} />);
    expect(container.querySelector('[data-panel="back"] .code')?.getAttribute('data-field')).toBe('set.isbn');
    p.volumes[0]!.isbn = '---';
    expect(checkContent(p, 'print').find((finding) => finding.id === 'isbn')?.severity).toBe('error');
  });

  it('records whole-set words independently and totals print sheets using each volume’s settings', () => {
    const p = threeVolumes();
    p.content.colophon.wordCount = '420 千字';
    Object.assign(p.volumes[0]!, { format: 24, pagesPerSheet: 20 });
    p.volumes[0]!.spec.pages = 160;
    p.volumes[1]!.spec.pages = 200;
    p.volumes[2]!.spec.pages = 160;
    p.content.colophon.layout.detail = 'detailed';
    const reopened = parseProject(serializeProject(p));
    const rows = colophonText(reopened).rows;
    expect(rows).toContainEqual(['开本', '1/24']);
    expect(rows).toContainEqual(['页数', '160']);
    expect(rows).toContainEqual(['印张', '8']);
    expect(rows).toContainEqual(['全套印张', '30.5']);
    expect(rows).toContainEqual(['全套字数', '420 千字']);
    expect(rows.find(([name]) => name === '本册字数')).toBeUndefined();
    reopened.volumes[0]!.wordCount = '120 千字';
    expect(colophonText(reopened).rows).toContainEqual(['本册字数', '120 千字']);
  });

  it('does not add different currencies', () => {
    const p = threeVolumes();
    p.volumes[0]!.currency = 'CNY';
    p.volumes[1]!.currency = 'HKD';
    p.volumes[2]!.currency = 'CNY';
    expect(setPriceText(p)).toBe('');
    expect(checkContent(p, 'print').find((finding) => finding.id === 'set-price')?.title).toContain('幣別不一致');
  });
});

describe('a set ISBN makes per-volume ISBNs optional', () => {
  it('does not ask for a volume ISBN anywhere once the set ISBN is valid', () => {
    const p = threeVolumes();
    p.volumes.forEach((v) => { v.isbn = ''; });
    p.volumes.forEach((_, i) => {
      expect(volumeUsesSetIsbn(p, i)).toBe(true);
      expect(volumeIsbnSettled(p, i)).toBe(true);
      expect(checkContent(p, 'print', i).find((f) => f.id === 'isbn')?.severity).toBe('pass');
      const text = colophonText(p, i).rows.map(([, v]) => v).join(' ');
      expect(text).not.toContain('待填');
      expect(text).toContain(SET_ISBN);
    });
    expect(stepStates(p).info.tone).toBe('done');
  });

  it('keeps an entered volume ISBN and still asks when there is no usable set ISBN', () => {
    const p = threeVolumes();
    expect(volumeUsesSetIsbn(p, 1)).toBe(false);
    expect(bookOf(p, 1).isbn).toBe('978-7-01-026816-3');
    p.volumes[0]!.isbn = '';
    p.set!.isbn = '978-7-01';
    expect(volumeIsbnSettled(p, 0)).toBe(false);
    p.set!.isbn = SET_ISBN;
    p.set!.enabled = false;
    expect(volumeIsbnSettled(p, 0)).toBe(false);
    expect(stepStates(p).info.tone).toBe('todo');
  });
});
