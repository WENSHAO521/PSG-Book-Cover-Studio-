import { describe, expect, it } from 'vitest';
import { bibCsv, bibRecords, currencyOf, onix } from '../src/core/metadata';
import { defaultBookSet } from '../src/core/bookset';
import { createProject, createVolume } from '../src/core/project';
import { isLineArtPixels } from '../src/ui/interiorFiles';
describe('書目匯出', () => {
    it('幣別', () => {
        expect(currencyOf('定价 98.00 元')).toBe('');
        expect(currencyOf('CNY 98.00')).toBe('CNY');
        expect(currencyOf('HK$ 180')).toBe('HKD');
        expect(currencyOf('USD $100')).toBe('USD');
        expect(currencyOf('CNY ￥98.00')).toBe('CNY');
        expect(currencyOf('$100')).toBe('');
        expect(currencyOf('NT$ 450')).toBe('TWD');
    });
    it('CSV 每冊一行並加 BOM', () => {
        const p = createProject('sample');
        const csv = bibCsv([p]);
        expect(csv.startsWith('﻿ISBN,書名')).toBe(true);
        expect(csv.trim().split('\r\n')).toHaveLength(2);
    });
    it('書目與 ONIX 保留代碼後帶貨幣符號的定價', () => {
        const p = createProject('sample');
        p.volumes[0].price = 'USD $100';
        expect(bibRecords(p)[0]).toMatchObject({ currency: 'USD', amount: 100 });
        const xml = onix([p], '出版社');
        expect(xml).toContain('<PriceAmount>100.00</PriceAmount>');
        expect(xml).toContain('<CurrencyCode>USD</CurrencyCode>');
    });
    it('exports an independent EPUB product without a print price, date or availability claim', () => {
        const p = createProject('sample');
        p.volumes[0].isbn = '978-7-01-026817-0';
        p.volumes[0].epubIsbn = '978-1-108-94808-1';
        p.content.colophon.imprint = 'Panorama Scholarly Books';
        const epub = bibRecords(p).find((record) => record.epub);
        expect(epub).toMatchObject({ isbn: '9781108948081', pages: 0, date: '', amount: null });
        const xml = onix([p], 'Publisher');
        expect(xml.match(/<Product>/g)).toHaveLength(2);
        expect(xml).toContain('<ProductForm>ED</ProductForm>');
        expect(xml).toContain('<ProductFormDetail>E101</ProductFormDetail>');
        expect(xml).toContain('<ImprintName>Panorama Scholarly Books</ImprintName>');
        expect(xml).not.toContain('<PublishingStatus>04</PublishingStatus>');
        expect(xml).not.toContain('<ProductAvailability>20</ProductAvailability>');
        p.volumes[0].epubIsbn = '9787010268170';
        expect(onix([p], 'Publisher').match(/<Product>/g)).toHaveLength(1);
    });
    it('ONIX 含書號與尺寸', () => {
        const p = createProject('sample');
        p.volumes[0].isbn = '978-7-01-026816-3';
        const x = onix([p], '出版社', new Date(2026, 10, 26));
        expect(x).toContain('<IDValue>9787010268163</IDValue>');
        expect(x).toContain('<MeasureUnitCode>mm</MeasureUnitCode>');
        expect(x).toContain('<SentDateTime>20261126</SentDateTime>');
    });
});
describe('線稿判斷', () => {
    it('黑白為線稿，彩色不是', () => {
        const px = (r, g, b, n) => Array.from({ length: n }, () => [r, g, b, 255]).flat();
        expect(isLineArtPixels([...px(255, 255, 255, 95), ...px(0, 0, 0, 5)])).toBe(true);
        expect(isLineArtPixels([...px(255, 255, 255, 50), ...px(200, 40, 40, 50)])).toBe(false);
        expect(isLineArtPixels(px(128, 128, 128, 100))).toBe(false);
    });
});
it('exports one set product and keeps unidentified component volumes out of ONIX product records', () => {
    const p = createProject('sample');
    p.volumes[0].isbn = '';
    p.volumes.push(createVolume(p.volumes[0].spec, '下冊'));
    p.set = { ...defaultBookSet(), isbn: '978-7-01-026817-0', price: '300 元', currency: 'HKD', autoPrice: false };
    p.content.colophon.language = 'en';
    const set = bibRecords(p).find((r) => r.parts);
    expect(set).toMatchObject({ isbn: '9787010268170', price: 'HKD 300', currency: 'HKD', amount: 300 });
    expect(bibCsv([p]).trim().split('\r\n')).toHaveLength(4);
    const exported = onix([p], 'Publisher');
    expect(exported.match(/<Product>/g)).toHaveLength(1);
    expect(exported).toContain('<ProductComposition>10</ProductComposition>');
    expect(exported.match(/<ProductPart>/g)).toHaveLength(1);
    expect(exported).toContain('<NumberOfItemsOfThisForm>2</NumberOfItemsOfThisForm>');
    // 書籍語言取自正文（內容）語言，而非版權頁語言（規格：Book Language ≠ Colophon Language）。
    expect(exported).toContain('<LanguageCode>chi</LanguageCode>');
    expect(exported).not.toContain('<LanguageCode>eng</LanguageCode>');
    expect(onix([{ ...p, interior: { layout: { language: 'en' } } }], 'Publisher')).toContain('<LanguageCode>eng</LanguageCode>');
    expect(exported).toContain('<CurrencyCode>HKD</CurrencyCode>');
    p.volumes[1].isbn = '978-7-01-026816-3';
    expect(onix([p], 'Publisher').match(/<Product>/g)).toHaveLength(2);
    p.volumes[1].isbn = '978-7-01-026816-4';
    expect(onix([p], 'Publisher').match(/<Product>/g)).toHaveLength(1);
});
