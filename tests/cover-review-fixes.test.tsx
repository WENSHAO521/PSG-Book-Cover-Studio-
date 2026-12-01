import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { defaultBookSet } from '../src/core/bookset';
import { checkContent } from '../src/core/preflight';
import { bookOf, createProject, createVolume } from '../src/core/project';
import { coverTextFromBook, MasterCover } from '../src/cover/engine';

const SET_ISBN = '978-7-01-026817-0';

function threeVolumes(template: string) {
  const p = createProject('sample', template);
  p.volumes[0]!.label = '上册';
  p.volumes.push({ ...createVolume(p.volumes[0]!.spec, '中册'), isbn: '978-7-01-026816-3', price: '定价 98.00 元' });
  p.volumes.push({ ...createVolume(p.volumes[0]!.spec, '下册'), isbn: '978-7-01-026818-7', price: '定价 108.5 元' });
  p.set = { ...defaultBookSet(), isbn: SET_ISBN };
  return p;
}

describe('PR #64 審查修正', () => {
  it('新母版的封底依全套設定印本冊、全套或兩個條碼與定價', () => {
    const p = threeVolumes('pcm-yazheng');
    p.set!.backBarcode = 'both';
    p.set!.backPrice = 'both';
    const t = coverTextFromBook(bookOf(p, 1));
    expect(t.codes!.map((c) => c.tag)).toEqual(['中册', '全套']);
    expect(t.prices).toHaveLength(2);
    expect(t.prices![1]).toContain('全套');
    const html = renderToStaticMarkup(<MasterCover book={bookOf(p, 1)} palette="book" />);
    expect(html.match(/class="cm-b cm-barcode"/g)).toHaveLength(2);
    expect(html).toContain('全套 ISBN 978-7-01-026817-0');

    p.set!.backBarcode = 'set';
    p.set!.backPrice = 'set';
    const s = coverTextFromBook(bookOf(p, 1));
    expect(s.codes!.map((c) => c.isbnLabel)).toEqual([SET_ISBN]);
    expect(s.prices!.every((x) => x.includes('全套'))).toBe(true);

    // 本冊沒有書號、只有全套書號時印全套條碼
    p.set!.backBarcode = 'volume';
    p.volumes[1]!.isbn = '';
    expect(coverTextFromBook(bookOf(p, 1)).codes!.map((c) => c.isbnLabel)).toEqual([SET_ISBN]);
  });

  it('單冊書稿填了分冊名稱時，新母版的書脊仍印冊次', () => {
    const p = createProject('sample', 'pcm-yazheng');
    expect(renderToStaticMarkup(<MasterCover book={bookOf(p)} palette="book" />)).not.toContain('上册');
    p.volumes[0]!.label = '上册';
    expect(renderToStaticMarkup(<MasterCover book={bookOf(p)} palette="book" />)).toContain('上册');
  });

  it('新母版不檢查不會輸出的舊版封面圖，改檢查內建館藏圖的實際解析度', () => {
    const p = createProject('sample', 'pcm-yazheng');
    p.style.art = { ...p.style.art, image: { src: 'data:,', width: 100, height: 100, name: 'x' } as never };
    expect(checkContent(p, 'print').some((f) => f.id === 'img-cover')).toBe(false);
    p.style.template = 'classic';
    expect(checkContent(p, 'print').find((f) => f.id === 'img-cover')?.severity).toBe('error');

    // 長卷改用博物館原圖後約 188 ppi：提醒但不擋輸出
    const c = createProject('sample', 'pcm-changjuan');
    const f = checkContent(c, 'print').find((x) => x.id === 'img-builtin');
    expect(f?.severity).toBe('warning');
    expect(f?.title).toMatch(/約 1[5-9]\d ppi/);
    // 弘文、雅集換成高解析度作品後沒有低於 150 ppi 的錯誤
    for (const id of ['pcm-hongwen', 'pcm-yaji']) expect(checkContent(createProject('sample', id), 'print').find((x) => x.id === 'img-builtin')?.severity, id).toBe('warning');
    c.style.coverNoArt = true;
    expect(checkContent(c, 'print').some((x) => x.id === 'img-builtin')).toBe(false);
    expect(checkContent(createProject('sample', 'pcm-yazheng'), 'print').some((x) => x.id === 'img-builtin')).toBe(false);
    expect(checkContent(createProject('sample', 'pcm-boguan'), 'print').find((x) => x.id === 'img-builtin')?.severity).toBe('warning');
  });
});
