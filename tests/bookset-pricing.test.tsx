import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { defaultBookSet, distributionOf, resolvedBarcode, resolvePricing, volumeUsesSetIsbn } from '../src/core/bookset';
import { colophonPlain, colophonText } from '../src/core/colophon';
import { colophonBlockHTML } from '../src/core/colophonPage';
import { bibCsv, bibRecords, onix } from '../src/core/metadata';
import { checkContent } from '../src/core/preflight';
import { bookOf, createProject, createVolume, parseProject, serializeProject } from '../src/core/project';
import { specSheet } from '../src/core/specsheet';
import { coverTextFromBook, MasterCover } from '../src/cover/engine';
import type { Project } from '../src/core/types';

const SET_ISBN = '978-7-01-026817-0';
const VOLUME_ISBNS = ['978-7-01-026815-6', '978-7-01-026816-3'];
const SET_PRICE = '全套定價：HKD 368.00（全兩冊）';

function setProject(): Project {
  const p = createProject('blank', 'classic', '測試套書', 'tc');
  p.content.titleLine1 = '測試套書';
  p.volumes[0]!.label = '上冊';
  p.volumes.push(createVolume(p.volumes[0]!.spec, '下冊'));
  p.set = { ...defaultBookSet(), isbn: SET_ISBN, price: '368.00', currency: 'HKD' };
  return p;
}

const priceFindings = (p: Project, volume = 0) => checkContent(p, 'print', volume).filter((f) => f.id === 'price' || f.id === 'set-price');

describe('多冊發行與統一售價', () => {
  it('預設只發行整套，全套價在各輸出一致，並非本冊定價', () => {
    const p = setProject();
    expect(p.set).toMatchObject({ distribution: 'set', autoPrice: false, backBarcode: 'set' });
    for (const i of [0, 1]) {
      const b = bookOf(p, i);
      expect(resolvePricing(p, i)).toMatchObject({ mode: 'set', requiresSet: true, requiresVolume: false, volume: '', set: SET_PRICE });
      expect(priceFindings(p, i)).toEqual([]);
      expect(coverTextFromBook(b).prices).toEqual([SET_PRICE]);
      expect(colophonText(p, i).rows).toContainEqual(['全套定價', 'HKD 368.00（全兩冊）']);
      expect(colophonPlain(colophonText(p, i))).not.toContain('定價：HKD 184');
      expect(colophonBlockHTML(p, i)).toContain('HKD 368.00（全兩冊）');
      expect(volumeUsesSetIsbn(p, i)).toBe(true);
    }
    const records = bibRecords(p);
    expect(records.slice(0, 2).map((r) => [r.price, r.amount, r.currency])).toEqual([['', null, ''], ['', null, '']]);
    expect(records.find((r) => r.parts)).toMatchObject({ price: SET_PRICE, amount: 368, currency: 'HKD' });
    expect(bibCsv([p])).toContain(SET_PRICE);
    expect(specSheet(p)).toContain(SET_PRICE);
    expect(specSheet(p)).not.toContain('定價：＿＿＿＿＿＿');
    expect(onix([p], '出版社')).toContain('<PriceAmount>368.00</PriceAmount>');
  });

  it('各母版和版權頁輸出使用相同的整套定價', () => {
    const p = setProject();
    p.volumes[0]!.price = 'HKD 99.00'; // 歷史價格，不得在僅整套模式輸出
    for (const template of ['classic', 'pcm-a-sujian', 'pcm-b-jingdian']) {
      p.style.template = template;
      const html = renderToStaticMarkup(<MasterCover book={bookOf(p)} palette="book" />);
      expect(html, template).toContain(SET_PRICE);
      expect(html, template).not.toContain('HKD 99.00');
      expect(colophonBlockHTML(p, 0), template).toContain('HKD 368.00（全兩冊）');
    }
  });

  it('各冊獨立發行只要求及輸出本冊價格', () => {
    const p = setProject();
    p.set!.distribution = 'volume';
    p.volumes[0]!.price = 'HKD 160.00';
    p.volumes[1]!.price = 'HKD 180.00';
    p.volumes.forEach((v, i) => { v.isbn = VOLUME_ISBNS[i]!; });
    expect(resolvePricing(p)).toMatchObject({ requiresSet: false, requiresVolume: true, set: '', volume: 'HKD 160.00' });
    expect(priceFindings(p)).toEqual([]);
    expect(coverTextFromBook(bookOf(p)).prices).toEqual(['HKD 160.00']);
    expect(colophonText(p).rows).toContainEqual(['定價', 'HKD 160.00']);
    expect(colophonPlain(colophonText(p))).not.toContain('368.00');
    expect(bibRecords(p).some((r) => r.parts)).toBe(false);
    p.volumes[1]!.price = '';
    expect(priceFindings(p, 1).map((f) => f.id)).toEqual(['price']);
    expect(priceFindings(p, 0)).toEqual([]);
  });

  it('雙模式手動及加總可互換，保留原先全套價與分冊價', () => {
    const p = setProject();
    p.set!.distribution = 'both';
    p.volumes[0]!.price = 'HKD 160.20';
    p.volumes[1]!.price = 'HKD 180.30';
    expect(resolvePricing(p).set).toBe(SET_PRICE);
    expect(coverTextFromBook(bookOf(p)).prices).toEqual(['HKD 160.20', SET_PRICE]);
    p.set!.autoPrice = true;
    expect(resolvePricing(p).set).toBe('全套定價：HKD 340.50（全兩冊）');
    expect(p.set!.price).toBe('368.00');
    expect(bibRecords(p).find((r) => r.parts)?.amount).toBe(340.5);
    p.set!.distribution = 'set';
    expect(resolvePricing(p).set).toBe(SET_PRICE);
    p.set!.distribution = 'both';
    expect(resolvePricing(p).set).toContain('340.50');
    p.set!.autoPrice = false;
    expect(resolvePricing(p).set).toBe(SET_PRICE);
    expect(p.volumes.map((v) => v.price)).toEqual(['HKD 160.20', 'HKD 180.30']);
  });

  it('自動加總拒絕缺價、無法辨識金額與混合幣別', () => {
    const p = setProject();
    Object.assign(p.set!, { distribution: 'both', autoPrice: true });
    p.volumes[0]!.price = 'HKD 20.00';
    expect(resolvePricing(p).sum.missing).toEqual([1]);
    expect(priceFindings(p).map((f) => f.id)).toContain('set-price');
    p.volumes[1]!.price = '待定';
    expect(resolvePricing(p).set).toBe('');
    p.volumes[1]!.price = 'USD 30.00';
    expect(resolvePricing(p).sum.mixed).toBe(true);
    expect(priceFindings(p).find((f) => f.id === 'set-price')?.title).toContain('幣別不一致');
    p.volumes[1]!.price = 'HKD -30.00';
    expect(resolvePricing(p).set).toBe('');
  });

  it('整套與分冊的 ISBN、條碼與定價各自檢查', () => {
    const p = setProject();
    expect(resolvedBarcode(p)).toBe('set');
    p.volumes[0]!.isbn = VOLUME_ISBNS[0]!;
    expect(onix([p], '出版社').match(/<Product>/g)).toHaveLength(1);
    expect(onix([p], '出版社')).toContain(`<IDValue>${VOLUME_ISBNS[0]!.replace(/-/g, '')}</IDValue>`);
    p.set!.distribution = 'both';
    expect(resolvedBarcode(p)).toBe('both');
    expect(volumeUsesSetIsbn(p, 1)).toBe(false);
    expect(checkContent(p, 'print', 1).find((f) => f.id === 'isbn')?.severity).toBe('warning');
    expect(onix([p], '出版社').match(/<Product>/g)).toHaveLength(2);
    p.set!.backBarcode = 'volume';
    p.set!.barcodeManual = true;
    expect(coverTextFromBook(bookOf(p)).codes?.map((c) => c.isbnLabel)).toEqual([VOLUME_ISBNS[0]]);
    p.set!.distribution = 'set';
    p.set!.distribution = 'both';
    expect(resolvedBarcode(p)).toBe('volume');
    expect(p.set!.price).toBe('368.00');
  });

  it('匯入、IndexedDB 同款物件解析及重開保留模式、幣別和歷史價格', () => {
    const p = setProject();
    p.volumes[0]!.price = 'HKD 180.00';
    p.volumes[1]!.price = 'HKD 188.00';
    p.set!.autoPrice = true;
    const fromObject = parseProject(structuredClone(p));
    const fromJson = parseProject(serializeProject(p));
    for (const q of [fromObject, fromJson]) {
      expect(q.set).toEqual(p.set);
      expect(q.volumes.map((v) => v.price)).toEqual(['HKD 180.00', 'HKD 188.00']);
      expect(resolvePricing(q).set).toBe(SET_PRICE);
      q.set!.distribution = 'both';
      expect(resolvePricing(q).set).toBe(SET_PRICE);
    }
  });

  it('既有專案沿用設定，已有手填全套價且各冊無價不再要求分冊價格', () => {
    const p = setProject();
    delete p.set!.distribution;
    p.set!.backPrice = 'both';
    expect(distributionOf(parseProject(structuredClone(p)))).toBe('set');
    expect(priceFindings(p)).toEqual([]);
    p.set!.autoPrice = true;
    p.volumes[0]!.price = 'HKD 100';
    p.volumes[1]!.price = 'HKD 200';
    expect(distributionOf(p)).toBe('both');
    expect(resolvePricing(p).set).toBe('全套定價：HKD 300（全兩冊）');
    delete p.set;
    expect(distributionOf(parseProject(structuredClone(p)))).toBe('volume');
  });
});
