import { describe, expect, it } from 'vitest';
import { agoText, AUTO_GAP, autoBackupDay, autoBackupDue, autoBackupName, autoBackupsToPrune, librarySignature } from '../src/core/autoBackup';
import { readLibrary, restorePlan, serializeLibrary } from '../src/core/backup';
import { createProject } from '../src/core/project';

describe('自動備份規則', () => {
  it('每天一個檔名，讀得回日期；其他檔名不算', () => {
    const at = new Date(2026, 11, 7, 15, 30).getTime();
    const name = autoBackupName(at);
    expect(name).toBe('全景印務自動備份-20261207.qjyw-library.json');
    expect(autoBackupDay(name)).toBe(new Date(2026, 11, 7).getTime());
    expect(autoBackupName(at, 'k3x9')).toBe('全景印務自動備份-20261207-k3x9.qjyw-library.json');
    expect(autoBackupDay('全景印務自動備份-20261207-k3x9.qjyw-library.json')).toBe(new Date(2026, 11, 7).getTime());
    expect(autoBackupDay('全景印務書庫-20261207.qjyw-library.json')).toBeNull();
    expect(autoBackupDay('全景印務自動備份-20261340.qjyw-library.json')).toBeNull();
  });
  it('只刪本程式產生的舊檔，留最新幾天', () => {
    const names = ['全景印務自動備份-20261201.qjyw-library.json', '全景印務自動備份-20261203.qjyw-library.json', '全景印務自動備份-20261202.qjyw-library.json', '我的書庫.qjyw-library.json', 'notes.txt'];
    expect(autoBackupsToPrune(names, 2)).toEqual(['全景印務自動備份-20261201.qjyw-library.json']);
    expect(autoBackupsToPrune(names, 0)).toHaveLength(2);
    // 兩台電腦同一天的檔都留
    expect(autoBackupsToPrune(['全景印務自動備份-20261203-aaaa.qjyw-library.json', '全景印務自動備份-20261203-bbbb.qjyw-library.json', '全景印務自動備份-20261202-aaaa.qjyw-library.json'], 1)).toEqual(['全景印務自動備份-20261202-aaaa.qjyw-library.json']);
  });
  it('有修改且隔夠久才寫；離開頁面時有修改就寫；空書庫不寫', () => {
    const sig = librarySignature([{ id: 'a', updatedAt: 2 }]);
    expect(autoBackupDue(sig, null, 0)).toBe(true);
    expect(autoBackupDue(sig, { sig, at: 0 }, AUTO_GAP * 9)).toBe(false);
    expect(autoBackupDue(sig, { sig: 'old', at: 0 }, AUTO_GAP - 1)).toBe(false);
    expect(autoBackupDue(sig, { sig: 'old', at: 0 }, AUTO_GAP)).toBe(true);
    expect(autoBackupDue(sig, { sig: 'old', at: 0 }, 1, true)).toBe(true);
    expect(autoBackupDue('', null, 0, true)).toBe(false);
  });
  it('刪書也會改變指紋', () => {
    expect(librarySignature([{ id: 'a', updatedAt: 1 }, { id: 'b', updatedAt: 1 }])).not.toBe(librarySignature([{ id: 'a', updatedAt: 1 }]));
    expect(librarySignature([{ id: 'b', updatedAt: 1 }, { id: 'a', updatedAt: 1 }])).toBe(librarySignature([{ id: 'a', updatedAt: 1 }, { id: 'b', updatedAt: 1 }]));
  });
  it('書系範本改了也算書庫變了', () => {
    const books = [{ id: 'a', updatedAt: 1 }];
    expect(librarySignature(books, [{ id: 's', at: 1 }])).not.toBe(librarySignature(books, [{ id: 's', at: 2 }]));
    expect(librarySignature(books, [{ id: 's', at: 1 }])).not.toBe(librarySignature(books));
  });
  it('多久前', () => {
    expect(agoText(0, 30_000)).toBe('剛剛');
    expect(agoText(0, 5 * 60_000)).toBe('5 分鐘前');
    expect(agoText(0, 3 * 3600_000)).toBe('3 小時前');
    expect(agoText(0, 50 * 3600_000)).toBe('2 天前');
  });
});

describe('從備份還原', () => {
  it('還原保留原 id，書系範本一起回來', () => {
    const a = createProject('sample');
    const seed = createProject('blank');
    const back = readLibrary(serializeLibrary([a], 123, [{ id: 's1', name: '叢書', at: 1, seed }]), { keepIds: true })!;
    expect(back.exportedAt).toBe(123);
    expect(back.projects[0]!.id).toBe(a.id);
    expect(back.series).toHaveLength(1);
    expect(back.series[0]!.name).toBe('叢書');
  });
  it('分出書庫沒有的、不同的、相同的', () => {
    const plan = restorePlan([{ id: 'a', updatedAt: 1 }, { id: 'b', updatedAt: 1 }, { id: 'c', updatedAt: 5 }], [{ id: 'b', updatedAt: 2 }, { id: 'c', updatedAt: 5 }]);
    expect(plan).toEqual({ added: ['a'], changed: ['b'], same: ['c'] });
  });
});
