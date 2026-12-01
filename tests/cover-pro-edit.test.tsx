import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { bookOf, createProject, parseProject } from '../src/core/project';
import { MasterCover } from '../src/cover/engine';
import { cleanEdit, elemLabel, parseCoverEdits } from '../src/cover/engine/edits';
import { inferField } from '../src/cover/masters/kit';
import type { CoverText } from '../src/cover/masters/types';
import { cleanCustom } from '../src/ui/customMasters';

const T: CoverText = {
  title: '中國古代城市史', subtitle: '從聚落到都會', titleEn: 'A History of Chinese Cities', authors: ['王某某'], role: '著',
  series: '文明叢書', publisher: '全景出版社', publisherEn: 'PSG', abstract: ['本書討論古代城市的形成與演變，涵蓋三千年。'],
  bios: [{ name: '王某某', bio: '王某某，歷史學者，長期研究城市史。' }], quote: '', isbn: '9787000000000', isbnLabel: 'ISBN 978-7-000-00000-0', price: '定價：88.00元', years: [],
};

describe('Cover-08 逐元素調整資料', () => {
  it('清理調整值：夾在範圍內、去掉預設值與無效值', () => {
    expect(cleanEdit({ dx: 500, dy: -0.004, size: 100, color: '#ABCDEF', font: 'kai', hidden: 'yes' })).toEqual({ dx: 200, color: '#abcdef', font: 'kai' });
    expect(cleanEdit({ size: 10 })).toEqual({ size: 40 });
    expect(cleanEdit({ color: 'red', font: 'comic' })).toBeUndefined();
    expect(cleanEdit(null)).toBeUndefined();
  });

  it('讀檔只留新母版與正確的元素鍵', () => {
    expect(parseCoverEdits({
      'pcm-moyun': { 'front.title': { dx: 3 }, 'side.title': { dx: 1 }, 'back.abstract': { size: 100 } },
      classic: { 'front.title': { dx: 3 } },
      'pcm-xingtu': 'x',
    })).toEqual({ 'pcm-moyun': { 'front.title': { dx: 3 } } });
    expect(parseCoverEdits({})).toBeUndefined();
    const p = createProject('sample', 'pcm-moyun');
    const raw = JSON.parse(JSON.stringify(p));
    raw.style.coverEdits = { 'pcm-moyun': { 'front.title': { dy: 4, hidden: true } } };
    raw.style.coverNoArt = true;
    const back = parseProject(JSON.stringify(raw));
    expect(bookOf(back).style.coverEdits).toEqual({ 'pcm-moyun': { 'front.title': { dy: 4, hidden: true } } });
    expect(bookOf(back).style.coverNoArt).toBe(true);
  });

  it('依文字判斷元素的書稿欄位', () => {
    expect(inferField('中國古代城市史', T)).toBe('title');
    expect(inferField('從聚落到都會', T)).toBe('subtitle');
    expect(inferField('A HISTORY OF CHINESE CITIES', T)).toBe('titleEn');
    expect(inferField('王某某，歷史學者，長期研究城市史。', T)).toBe('bios');
    expect(inferField('本書討論古代城市的形成與演變，涵蓋三千年。', T)).toBe('abstract');
    expect(inferField('全景出版社', T)).toBe('publisher');
    expect(inferField('王某某 著', T)).toBe('authors');
    expect(inferField('ISBN 978-7-000-00000-0', T)).toBe('isbn');
    expect(inferField('內容提要', T)).toBe('label:內容提要');
    expect(elemLabel('front.title')).toBe('封面・書名');
    expect(elemLabel('back.label:內容提要')).toBe('封底・「內容提要」');
  });

  it('編輯器裡的新母版標出可調整元素並套用調整，樣張庫不受影響', () => {
    const book = bookOf(createProject('sample', 'pcm-moyun'));
    const plain = renderToStaticMarkup(<MasterCover book={book} palette="book" />);
    expect(plain).toContain('data-el="front.title"');
    expect(plain).not.toContain('data-el="front.title" data-field="titleLine1" data-hidden');
    expect(renderToStaticMarkup(<MasterCover book={book} />)).not.toContain('data-el=');
    book.style.coverEdits = { 'pcm-moyun': { 'front.title': { dx: 5, dy: -2, color: '#123456', hidden: true } } };
    const html = renderToStaticMarkup(<MasterCover book={book} palette="book" />);
    const tag = html.match(/<[^>]*data-el="front\.title"[^>]*>/)![0];
    expect(tag).toContain('data-hidden');
    expect(tag).toContain('translate:5mm -2mm');
    expect(tag).toContain('#123456');
    book.style.coverNoArt = true;
    expect(renderToStaticMarkup(<MasterCover book={book} palette="book" />).length).toBeLessThan(html.length);
  });

  it('自訂母版只收啟用中的新母版與有效配色', () => {
    const pal = { paper: '#ffffff', ink: '#111111', text: '#222222', accent: '#aa0000', band: '#cccccc', price: '#333333' };
    const c = cleanCustom({ name: '  我的墨韻  ', base: 'pcm-moyun', palette: pal, edits: { 'front.title': { dx: 2 }, 'x.y': { dx: 1 }, 'back.isbn': {} }, noArt: true });
    expect(c).toMatchObject({ name: '我的墨韻', base: 'pcm-moyun', edits: { 'front.title': { dx: 2 } }, noArt: true });
    expect(cleanCustom({ name: 'a', base: 'pcm-wenheng', palette: pal })).toBeNull();
    expect(cleanCustom({ name: 'a', base: 'grid', palette: pal })).toBeNull();
    expect(cleanCustom({ name: 'a', base: 'pcm-moyun', palette: { ...pal, ink: 'black' } })).toBeNull();
  });
});
