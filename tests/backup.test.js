import { describe, expect, it } from 'vitest';
import { backupOverdue, BACKUP_INTERVAL, parseLibrary, saveErrorText, serializeLibrary } from '../src/core/backup';
import { createProject } from '../src/core/project';
describe('書庫備份', () => {
    it('匯出再匯入，每本書都回來且換了新 id', () => {
        const a = createProject('sample');
        const b = createProject('blank');
        const back = parseLibrary(serializeLibrary([a, b]));
        expect(back).toHaveLength(2);
        expect(back[0].content.titleLine1).toBe(a.content.titleLine1);
        expect(back[0].id).not.toBe(a.id);
    });
    it('單本專案檔不當成書庫備份', () => {
        expect(parseLibrary(JSON.stringify({ app: 'psg-book-cover-studio', schema: 2 }))).toBeNull();
        expect(parseLibrary('not json')).toBeNull();
    });
    it('有修改且超過七天才提醒', () => {
        const now = 10 * BACKUP_INTERVAL;
        const b = (updatedAt, createdAt = 0, id = 'a') => ({ id, createdAt, updatedAt });
        expect(backupOverdue([b(now - 1)], now - BACKUP_INTERVAL - 1, now)).toBe(true);
        expect(backupOverdue([b(now - 1)], now - 1000, now)).toBe(false);
        expect(backupOverdue([b(5)], 10, now)).toBe(false);
        expect(backupOverdue([b(now - 10, now - 1000)], 0, now)).toBe(false);
    });
    it('單本下載只算那一本', () => {
        const now = 10 * BACKUP_INTERVAL;
        const books = [{ id: 'a', createdAt: 0, updatedAt: 100 }, { id: 'b', createdAt: 0, updatedAt: 100 }];
        expect(backupOverdue(books, 0, now, { a: now - 10 })).toBe(true);
        expect(backupOverdue(books, 0, now, { a: now - 10, b: now - 10 })).toBe(false);
    });
    it('空間不足有明確說明', () => {
        expect(saveErrorText(new DOMException('x', 'QuotaExceededError'))).toContain('空間已滿');
    });
});
