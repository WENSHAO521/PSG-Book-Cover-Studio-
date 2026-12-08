import { describe, expect, it } from 'vitest';
import { canonical, CloudSync, expiredCheckpoints, syncChangedFields, type LocalRecord, type SyncFiles, type SyncLocal } from '../src/core/cloudSync';

const A = '00000000-0000-4000-8000-000000000001';
const B = '00000000-0000-4000-8000-000000000002';
const KEY = 'project:book';
const NOW = Date.UTC(2026, 11, 8);

class Disk implements SyncFiles {
  files = new Map<string, Blob>();
  writes: string[] = [];
  failNext: string | undefined;
  delayed = new Set<string>();
  async names(area: 'revisions' | 'checkpoints') {
    return [...this.files.keys()].filter((key) => key.startsWith(area + '/') && !this.delayed.has(key)).map((key) => key.split('/')[1]!);
  }
  async read(area: string, name: string) {
    const key = area + '/' + name;
    return this.delayed.has(key) ? undefined : this.files.get(key);
  }
  async write(area: string, name: string, data: Blob) {
    const key = area + '/' + name;
    if (this.failNext === area) {
      this.failNext = undefined;
      this.files.set(key, new Blob());
      throw new DOMException('write interrupted', 'AbortError');
    }
    this.writes.push(key);
    this.files.set(key, data);
  }
  async remove(area: string, name: string) { this.files.delete(area + '/' + name); }
}

function client(disk: Disk, device: string, permitApply?: (key: string, run: () => Promise<boolean>) => Promise<boolean>) {
  const data = new Map<string, LocalRecord>();
  const local: SyncLocal = {
    async keys() { return [...data.keys()]; },
    async read(key) { return { ...data.get(key) }; },
    async commit(key, before, base, update) {
      if (canonical(data.get(key) ?? {}) !== canonical(before)) return false;
      data.set(key, update ? { base, ...(update.value === undefined
        ? { deleted: before.value ?? before.deleted ?? null } : { value: update.value }) } : { ...before, base });
      return true;
    },
  };
  const validate = (_: string, v: unknown) => { if (!v || typeof v !== 'object') throw new Error('invalid record'); };
  return {
    data, sync: new CloudSync(disk, local, device, validate, permitApply),
    edit: (value: unknown, key = KEY) => data.set(key, { value, base: data.get(key)?.base }),
    remove: () => data.set(KEY, { deleted: data.get(KEY)?.value, base: data.get(KEY)?.base }),
    value: () => data.get(KEY)?.value,
  };
}

describe('PSG Cloud Sync 2.0', () => {
  it('pulls on a fresh device, transfers only changed records and deduplicates resources', async () => {
    const disk = new Disk();
    const a = client(disk, A), b = client(disk, B);
    const src = 'data:image/png;base64,AAAA';
    a.edit({ title: '初版', src });
    a.edit({ label: '一校', project: { src }, round: { n: 1 } }, 'snap:book:one');
    await a.sync.run(NOW);
    await b.sync.run(NOW);
    expect(b.value()).toEqual({ title: '初版', src });
    expect(b.data.get('snap:book:one')?.value).toMatchObject({ round: { n: 1 } });
    disk.writes = [];
    await a.sync.run(NOW);
    expect(disk.writes).toEqual([]);
    a.edit({ title: '二版', src });
    await a.sync.run(NOW + 1);
    expect(disk.writes.filter((key) => key.startsWith('objects/'))).toHaveLength(1);
    expect(disk.writes.filter((key) => key.startsWith('revisions/'))).toHaveLength(1);
    await b.sync.run(NOW + 2);
    expect(b.value()).toEqual({ title: '二版', src });
  });

  it('reconciles duplicate legacy roots with identical content and different save times, preserving both histories', async () => {
    const disk = new Disk();
    const a = client(disk,A), b = client(disk,B);
    const first = { title: '相同', updatedAt: 100 };
    const second = { title: '相同', updatedAt: 200 };
    await a.sync.importLegacy(new Map([[KEY,[{value:first,at:NOW-2},{value:second,at:NOW-1}]]]));
    const originals = [...(await a.sync.graph()).get(KEY)!.keys()];
    a.edit(first);
    expect((await a.sync.run(NOW)).issues).toEqual([]);
    expect(a.value()).toEqual(second);
    expect((await b.sync.run(NOW+1)).issues).toEqual([]);
    expect(b.value()).toEqual(second);
    expect(await Promise.all(originals.map(id=>a.sync.readVersion(KEY,id)))).toEqual(expect.arrayContaining([first,second]));
  });

  it('automatically merges independent chapter edits from a common ancestor', async () => {
    const disk = new Disk(), a = client(disk,A), b = client(disk,B);
    const project = (one: string,two: string,updatedAt: number) => ({ name: '書', updatedAt, interior:{ chapters:[{id:'a',md:one},{id:'b',md:two}] } });
    a.edit(project('一','二',1));
    await a.sync.run(NOW); await b.sync.run(NOW);
    a.edit(project('甲','二',2)); b.edit(project('一','乙',3));
    await a.sync.run(NOW+1); await b.sync.run(NOW+2);
    expect((await a.sync.run(NOW+3)).issues).toEqual([]);
    await b.sync.run(NOW+4);
    expect(a.value()).toEqual(project('甲','乙',3));
    expect(b.value()).toEqual(a.value());
  });

  it('keeps competing edits to the same chapter unresolved', async () => {
    const disk = new Disk(), a = client(disk,A), b = client(disk,B);
    const project = (md:string) => ({name:'書',interior:{chapters:[{id:'a',md}]}});
    a.edit(project('原文')); await a.sync.run(NOW); await b.sync.run(NOW);
    a.edit(project('甲')); b.edit(project('乙'));
    await a.sync.run(NOW+1); await b.sync.run(NOW+2);
    expect((await a.sync.run(NOW+3)).issues[0]?.kind).toBe('conflict');
    expect(a.value()).toEqual(project('甲'));
    expect(b.value()).toEqual(project('乙'));
  });

  it('reports actual fields and chapter changes, ignoring only project timestamps', async () => {
    const a = {updatedAt:1,interior:{chapters:[{id:'a',md:'# 標題\n原文'}]}};
    const b = {updatedAt:2,interior:{chapters:[{id:'a',md:'# 標題\n修改'}]}};
    expect(await syncChangedFields(a,b)).toEqual(['interior','chapter:標題']);
    expect(await syncChangedFields(a,{...a,updatedAt:2})).toEqual([]);
    expect(await syncChangedFields(a,{...a,updatedAt:2},false)).toEqual(['updatedAt']);
  });

  it('detects simultaneous offline edits and keeps both before resolving explicitly', async () => {
    const disk = new Disk();
    const a = client(disk, A), b = client(disk, B);
    a.edit({ title: '基準' });
    await a.sync.run(NOW);
    await b.sync.run(NOW);
    a.edit({ title: '甲' });
    b.edit({ title: '乙' });
    await Promise.all([a.sync.run(NOW + 10), b.sync.run(NOW - 10)]);
    const issue = (await a.sync.run(NOW)).issues[0]!;
    expect(issue.kind).toBe('conflict');
    expect(a.value()).toEqual({ title: '甲' });
    expect(b.value()).toEqual({ title: '乙' });
    const versions = await Promise.all(issue.revisions.map((id) => a.sync.readVersion(KEY, id)));
    expect(versions).toContainEqual({ title: '甲' });
    expect(versions).toContainEqual({ title: '乙' });
    const choose = issue.revisions[versions.findIndex((value) => canonical(value) === canonical({ title: '乙' }))]!;
    await a.sync.run(NOW, { key: KEY, expected: issue.revisions, revision: choose });
    await b.sync.run(NOW);
    expect(a.value()).toEqual({ title: '乙' });
    expect(b.value()).toEqual({ title: '乙' });
    expect(await a.sync.readVersion(KEY, issue.revisions.find((id) => id !== choose)!)).toEqual({ title: '甲' });
  });

  it('does not infer deletion from missing files, propagates tombstones and recovers the prior version', async () => {
    const disk = new Disk();
    const a = client(disk, A), b = client(disk, B);
    a.edit({ title: '可復原' });
    a.edit({ title: '別冊' }, 'project:other');
    await a.sync.run(NOW);
    await b.sync.run(NOW);
    const first = a.data.get(KEY)!.base!.id;
    disk.delayed.add('revisions/' + first);
    expect((await b.sync.run(NOW)).issues).toContainEqual({ key: KEY, kind: 'waiting', revisions: [] });
    expect(b.value()).toEqual({ title: '可復原' });
    disk.delayed.clear();
    a.remove();
    await a.sync.run(NOW + 1);
    const result = await b.sync.run(NOW + 2);
    expect(b.value()).toBeUndefined();
    expect(b.data.get('project:other')?.value).toEqual({ title: '別冊' });
    expect(result.trash).toContainEqual({ key: KEY, revision: first });
    expect(await b.sync.readVersion(KEY, first)).toEqual({ title: '可復原' });
    const fresh = client(disk, crypto.randomUUID());
    await fresh.sync.run(NOW + 3);
    expect(fresh.value()).toBeUndefined();
  });

  it('does not delete an unsynced edit on another device', async () => {
    const disk = new Disk();
    const a = client(disk, A), b = client(disk, B);
    a.edit({ title: '舊' });
    await a.sync.run(NOW);
    await b.sync.run(NOW);
    a.remove();
    await a.sync.run(NOW + 1);
    b.edit({ title: '仍在修改' });
    expect((await b.sync.run(NOW + 2)).issues[0]?.kind).toBe('conflict');
    expect(b.value()).toEqual({ title: '仍在修改' });
  });

  it('never publishes a deleted unsynced book as a live head, even if writing is interrupted', async () => {
    const disk = new Disk();
    const a = client(disk, A), b = client(disk, B);
    a.edit({ title: '刪除前的本機版本' });
    a.remove();
    disk.failNext = 'revisions';
    expect((await a.sync.run(NOW)).issues[0]?.kind).toBe('damaged');
    await b.sync.run(NOW);
    expect(b.value()).toBeUndefined();
    await a.sync.run(NOW + 1);
    const report = await b.sync.run(NOW + 2);
    expect(b.value()).toBeUndefined();
    expect(await b.sync.readVersion(KEY, report.trash[0]!.revision, true)).toEqual({ title: '刪除前的本機版本' });
  });

  it('waits for revisions arriving out of order and refuses a stale conflict selection', async () => {
    const disk = new Disk();
    const a = client(disk, A), b = client(disk, B);
    a.edit({ title: '基準' });
    await a.sync.run(NOW);
    await b.sync.run(NOW);
    const root = a.data.get(KEY)!.base!.id;
    a.edit({ title: '甲' });
    await a.sync.run(NOW + 1);
    const latest = a.data.get(KEY)!.base!.id;
    const fresh = client(disk, crypto.randomUUID());
    disk.delayed.add('revisions/' + root);
    expect((await fresh.sync.run(NOW + 1)).issues[0]?.kind).toBe('waiting');
    expect(fresh.value()).toBeUndefined();
    disk.delayed.clear();
    b.edit({ title: '乙' });
    await b.sync.run(NOW + 2);
    const result = await a.sync.run(NOW + 3, { key: KEY, expected: [latest], revision: latest });
    expect(result.resolved).toBe(false);
    expect((await fresh.sync.run(NOW + 4)).issues[0]?.kind).toBe('conflict');
  });

  it('does not apply corrupt content, and retries interrupted publication', async () => {
    const disk = new Disk();
    const a = client(disk, A), b = client(disk, B);
    a.edit({ title: '安全' });
    disk.failNext = 'revisions';
    expect((await a.sync.run(NOW)).issues[0]?.kind).toBe('damaged');
    expect(b.value()).toBeUndefined();
    await a.sync.run(NOW + 1);
    const path = 'objects/' + a.data.get(KEY)!.base!.content;
    const correct = disk.files.get(path)!;
    disk.files.set(path, new Blob(['broken']));
    expect((await b.sync.run(NOW + 2)).issues[0]?.kind).toBe('damaged');
    expect(b.value()).toBeUndefined();
    disk.files.set(path, correct);
    await b.sync.run(NOW + 3);
    expect(b.value()).toEqual({ title: '安全' });
  });

  it('defers editing sessions, and handles permission loss without updating a local baseline', async () => {
    const disk = new Disk();
    const a = client(disk, A);
    let editing = true;
    const b = client(disk, B, async (_, run) => editing ? false : run());
    a.edit({ title: '新' });
    await a.sync.run(NOW);
    expect((await b.sync.run(NOW)).issues[0]?.kind).toBe('waiting');
    expect(b.value()).toBeUndefined();
    const read = disk.read.bind(disk);
    disk.read = async () => { throw new DOMException('permission revoked', 'NotAllowedError'); };
    await expect(b.sync.run(NOW)).rejects.toMatchObject({ name: 'NotAllowedError' });
    expect(b.value()).toBeUndefined();
    disk.read = read;
    editing = false;
    await b.sync.run(NOW);
    expect(b.value()).toEqual({ title: '新' });
  });

  it('imports old records once without reviving a deleted project, and retains protected history', async () => {
    const disk = new Disk();
    const a = client(disk, A);
    const legacy = new Map([[KEY, [{ value: { title: '舊備份' }, at: NOW - 100 }]]]);
    await a.sync.importLegacy(legacy);
    await a.sync.run(NOW);
    expect(a.value()).toEqual({ title: '舊備份' });
    const original = a.data.get(KEY)!.base!.id;
    a.remove();
    await a.sync.run(NOW + 1);
    await a.sync.importLegacy(legacy);
    expect(a.value()).toBeUndefined();
    expect(await a.sync.readVersion(KEY, original)).toEqual({ title: '舊備份' });
    expect((await a.sync.checkpoints()).map((entry) => entry.name.split('-')[0]).sort()).toEqual(['daily', 'monthly', 'weekly']);
    const old = 'daily-2025-01-01-' + A + '-' + '0'.repeat(64);
    const foreign = old.replace(A, B);
    expect(expiredCheckpoints([old, foreign, 'handmade.json', 'publication.json', 'proof.json'], NOW, A)).toEqual([old]);
  });
});
