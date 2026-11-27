import { describe, expect, it } from 'vitest';
import { bibCsv, currencyOf, onix } from '../src/core/metadata';
import { createProject } from '../src/core/project';
import { isLineArtPixels } from '../src/ui/interiorFiles';
describe('書目匯出', () => {
    it('幣別', () => {
        expect(currencyOf('定价 98.00 元')).toBe('CNY');
        expect(currencyOf('HK$ 180')).toBe('HKD');
        expect(currencyOf('NT$ 450')).toBe('TWD');
    });
    it('CSV 每冊一行並加 BOM', () => {
        const p = createProject('sample');
        const csv = bibCsv([p]);
        expect(csv.startsWith('﻿ISBN,書名')).toBe(true);
        expect(csv.trim().split('\r\n')).toHaveLength(2);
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
