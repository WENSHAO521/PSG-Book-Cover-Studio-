export const SYNC_VERSION = 2;
export const hashPattern = /^[a-f0-9]{64}$/;
export const recordKey = (key: string) => /^(project|series|snap|imgorig|font|icc):.+$/.test(key) && key.length <= 512;
const object = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);

export function canonical(value: unknown): string {
  return JSON.stringify(value, (_, v: unknown) => object(v)
    ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]])) : v);
}

export async function digest(data: Blob | string): Promise<string> {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : await data.arrayBuffer();
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (n) => n.toString(16).padStart(2, '0')).join('');
}

export interface SyncFiles {
  names(area: 'revisions' | 'checkpoints'): Promise<string[]>;
  read(area: string, name: string): Promise<Blob | undefined>;
  write(area: string, name: string, data: Blob): Promise<void>;
  remove(area: 'checkpoints', name: string): Promise<void>;
}

export interface Revision {
  version: 2;
  key: string;
  device: string;
  parents: string[];
  /** null 表示明確刪除，從未見過或檔案暫時缺失不代表刪除。 */
  content: string | null;
  /** 刪除前尚未同步的內容，隨刪除紀錄一併發布，不會先變成可匯入的書稿。 */
  recover?: string;
  at: number;
}

export interface LocalRecord {
  value?: unknown;
  deleted?: unknown;
  base?: { id: string; content: string | null };
}

export interface SyncLocal {
  keys(): Promise<string[]>;
  read(key: string): Promise<LocalRecord>;
  /** 本機內容或刪除標記自讀取後改變時，這次操作不更新資料或基準。 */
  commit(key: string, before: LocalRecord, base: NonNullable<LocalRecord['base']>, update?: { value?: unknown }): Promise<boolean>;
}

export interface SyncIssue {
  key: string;
  kind: 'conflict' | 'waiting' | 'damaged';
  revisions: string[];
}
export type SyncResolution = { key: string; expected: string[] } & ({ local: true } | { revision: string });
export interface SyncCheckpoint {
  name: string;
  at: number;
  records: { key: string; revision: string }[];
}

interface Value {
  payload: Blob;
  objects: Map<string, Blob>;
}

type NodeValue = ['leaf', unknown] | ['object', [string, NodeValue][]] | ['array', NodeValue[]] | ['resource', string, string];

async function pack(value: unknown): Promise<Value> {
  const objects = new Map<string, Blob>();
  const walk = async (v: unknown): Promise<NodeValue> => {
    if (v instanceof Blob || (typeof v === 'string' && /^data:/i.test(v))) {
      const data = typeof v === 'string' ? new Blob([v]) : v;
      const id = await digest(data);
      objects.set(id, data);
      return ['resource', id, typeof v === 'string' ? 'text' : 'blob:' + v.type];
    }
    if (Array.isArray(v)) return ['array', await Promise.all(v.map(walk))];
    if (object(v)) {
      const entries = await Promise.all(Object.keys(v).filter((k) => v[k] !== undefined).sort().map(async (k): Promise<[string, NodeValue]> => [k, await walk(v[k])]));
      return ['object', entries];
    }
    return ['leaf', v ?? null];
  };
  return { payload: new Blob([canonical(await walk(value))]), objects };
}

/** Compare project content without treating the last-save timestamp as a manuscript edit. */
const withoutProjectTime = (value: unknown): unknown => {
  if (!object(value)) return value;
  const rest={...value};delete rest.updatedAt;
  return rest;
};
const valueHash = async (value: unknown) => digest((await pack(value)).payload);
const projectHash = (value: unknown) => valueHash(withoutProjectTime(value));

/** Read-only comparison of actual stored fields (including binary resources). */
export async function syncChangedFields(a: unknown, b: unknown, project = true): Promise<string[]> {
  if (!object(a) || !object(b)) return ['record'];
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  if (project) keys.delete('updatedAt');
  const changed: string[] = [];
  for (const key of keys) {
    if ((key in a) !== (key in b) || await valueHash(a[key]) !== await valueHash(b[key])) changed.push(key);
  }
  if (changed.includes('interior') && object(a.interior) && object(b.interior) && Array.isArray(a.interior.chapters) && Array.isArray(b.interior.chapters)) {
    const old = new Map(a.interior.chapters.filter(object).map(c => [c.id,c]));
    const next = new Map(b.interior.chapters.filter(object).map(c => [c.id,c]));
    for (const id of new Set([...old.keys(),...next.keys()])) {
      const x = old.get(id), y = next.get(id);
      if (await valueHash(x) !== await valueHash(y)) {
        const md = y?.md ?? x?.md;
        const title = typeof md === 'string' ? md.split(/\r\n|\r|\n/).find(l => l.trim())?.replace(/^#+\s*/, '').slice(0,80) : '';
        changed.push('chapter:' + (title || String(id)));
      }
    }
  }
  return changed;
}

/** Deliberately limited three-way merge: only the project display name and
 * independent chapter Markdown edits. Structural edits, publication data,
 * images, styles, deletions and overlapping edits require human review. */
export async function mergeIndependentProjectEdits(base: unknown, versions: unknown[]): Promise<unknown | undefined> {
  if (!object(base) || !object(base.interior) || !Array.isArray(base.interior.chapters)) return undefined;
  const skeleton = (value: unknown): unknown => {
    if (!object(value) || !object(value.interior) || !Array.isArray(value.interior.chapters)) return undefined;
    const rest={...value};delete rest.updatedAt;delete rest.name;
    return { ...rest, interior: { ...value.interior, chapters: value.interior.chapters.map((c: unknown) => {
      if (!object(c) || typeof c.id !== 'string' || typeof c.md !== 'string') return null;
      const metadata={...c};delete metadata.md;
      return metadata;
    }) } };
  };
  const shape = skeleton(base);
  if (!shape || !base.interior.chapters.every((c: unknown) => object(c) && typeof c.id === 'string' && typeof c.md === 'string')) return undefined;
  const hash = await valueHash(shape);
  const all = versions.filter(object);
  if (all.length !== versions.length || !all.length) return undefined;
  for (const v of all) {
    if (!object(v.interior) || !Array.isArray(v.interior.chapters) || await valueHash(skeleton(v)) !== hash) return undefined;
  }
  const choose = (original: unknown, edits: unknown[]) => {
    const changes = [...new Set(edits.filter((v) => v !== original))];
    return changes.length > 1 ? { conflict: true as const } : { conflict: false as const, value: changes.length ? changes[0] : original };
  };
  const name = choose(base.name, all.map((v) => v.name));
  if (name.conflict || typeof name.value !== 'string') return undefined;
  const chapters: unknown[] = [];
  for (let i = 0; i < base.interior.chapters.length; i++) {
    const original = base.interior.chapters[i] as Record<string, unknown>;
    const md = choose(original.md, all.map((v) => ((v.interior as Record<string, unknown>).chapters as Record<string, unknown>[])[i]?.md));
    if (md.conflict || typeof md.value !== 'string') return undefined;
    chapters.push({ ...original, md: md.value });
  }
  return { ...base, name: name.value, updatedAt: Math.max(...[base, ...all].map((v) => typeof v.updatedAt === 'number' ? v.updatedAt : 0)), interior: { ...base.interior, chapters } };
}

async function verified(files: SyncFiles, area: string, id: string): Promise<Blob> {
  if (!hashPattern.test(id)) throw new Error('無效的同步指紋');
  const data = await files.read(area, id);
  if (!data || await digest(data) !== id) throw new Error('同步檔案缺失或校驗失敗');
  return data;
}

async function put(files: SyncFiles, area: string, id: string, data: Blob) {
  const existing = await files.read(area, id);
  if (existing && await digest(existing) === id) return;
  await files.write(area, id, data);
  await verified(files, area, id);
}

async function unpack(files: SyncFiles, id: string): Promise<unknown> {
  const root: unknown = JSON.parse(await (await verified(files, 'objects', id)).text());
  const walk = async (node: unknown): Promise<unknown> => {
    if (!Array.isArray(node)) throw new Error('無效的同步資料');
    const [kind, data, type] = node as unknown[];
    if (kind === 'leaf' && (data === null || ['number', 'string', 'boolean'].includes(typeof data))) return data;
    if (kind === 'array' && Array.isArray(data)) return Promise.all(data.map(walk));
    if (kind === 'object' && Array.isArray(data)) {
      return Object.fromEntries(await Promise.all(data.map(async (entry: unknown) => {
        if (!Array.isArray(entry) || typeof entry[0] !== 'string') throw new Error('無效的同步欄位');
        return [entry[0], await walk(entry[1])];
      })));
    }
    if (kind === 'resource' && typeof data === 'string' && typeof type === 'string') {
      const blob = await verified(files, 'objects', data);
      if (type === 'text') {
        const text = await blob.text();
        if (!/^data:/i.test(text)) throw new Error('無效的內嵌資源');
        return text;
      }
      if (type.startsWith('blob:')) return blob.slice(0, blob.size, type.slice(5));
    }
    throw new Error('無法讀取同步物件');
  };
  return walk(root);
}

export function graphHeads(nodes: Map<string, Revision>): string[] {
  const parents = new Set([...nodes.values()].flatMap((rev) => rev.parents));
  return [...nodes.keys()].filter((id) => !parents.has(id)).sort();
}

function reaches(nodes: Map<string, Revision>, start: string, goal: string): boolean {
  const todo = [start];
  const visited = new Set<string>();
  while (todo.length) {
    const id = todo.pop()!;
    if (id === goal) return true;
    if (visited.has(id)) continue;
    visited.add(id);
    todo.push(...(nodes.get(id)?.parents ?? []));
  }
  return false;
}

function validRevision(v: unknown): v is Revision {
  return object(v) && v.version === SYNC_VERSION && typeof v.key === 'string' && recordKey(v.key)
    && typeof v.device === 'string' && /^[a-f0-9-]{36}$/.test(v.device)
    && (v.content === null || (typeof v.content === 'string' && hashPattern.test(v.content)))
    && (v.recover === undefined || (v.content === null && typeof v.recover === 'string' && hashPattern.test(v.recover)))
    && typeof v.at === 'number' && Number.isFinite(v.at) && Array.isArray(v.parents)
    && v.parents.every((p: unknown) => typeof p === 'string' && hashPattern.test(p));
}

export class CloudSync {
  private revisions = new Map<string, Revision>();

  constructor(private files: SyncFiles, private local: SyncLocal, private device: string,
    private validate: (key: string, value: unknown) => Promise<void> | void,
    private mayApply: (key: string, run: () => Promise<boolean>) => Promise<boolean> = (_, run) => run()) {}

  async graph(): Promise<Map<string, Map<string, Revision>>> {
    const all = new Map<string, Map<string, Revision>>();
    for (const id of (await this.files.names('revisions')).filter((name) => hashPattern.test(name))) {
      let v = this.revisions.get(id);
      if (!v) {
        const raw = await this.files.read('revisions', id);
        if (raw?.size === 0) continue; // 建立 handle 後、提交前中斷的空檔
        // 檔案可能正在由雲端接收。任何無法辨識的紀錄都禁止推斷遠端最新版。
        if (!raw || await digest(raw) !== id) throw new Error('同步版本檔尚未下載完整或已損壞');
        const parsed: unknown = JSON.parse(await raw.text());
        if (!validRevision(parsed)) throw new Error('資料夾包含無法讀取的同步版本');
        v = parsed;
        this.revisions.set(id, v);
      }
      const nodes = all.get(v.key) ?? new Map();
      nodes.set(id, v);
      all.set(v.key, nodes);
    }
    return all;
  }

  async readVersion(key: string, id: string, recoverDeleted = false): Promise<unknown> {
    const raw: unknown = JSON.parse(await (await verified(this.files, 'revisions', id)).text());
    if (!validRevision(raw) || raw.key !== key) throw new Error('版本不屬於這筆資料');
    const content = raw.content ?? raw.recover;
    if (!content) return undefined;
    const value = await unpack(this.files, content);
    await this.validate(key, value);
    return raw.content !== null || recoverDeleted ? value : undefined;
  }

  async checkpoints(): Promise<SyncCheckpoint[]> {
    const graph = await this.graph();
    const results: SyncCheckpoint[] = [];
    for (const name of await this.files.names('checkpoints')) {
      const checksum = /^(?:daily|weekly|monthly)-\d{4}-\d{2}-\d{2}-[a-f0-9-]{36}-([a-f0-9]{64})$/.exec(name)?.[1];
      if (!checksum) continue;
      const data = await this.files.read('checkpoints', name);
      if (!data || await digest(data) !== checksum) continue;
      const parsed: unknown = JSON.parse(await data.text());
      if (!object(parsed) || parsed.version !== SYNC_VERSION || typeof parsed.at !== 'number' || !Number.isFinite(parsed.at) || !object(parsed.records)) continue;
      const records = Object.entries(parsed.records).flatMap(([key, ids]) => {
        const nodes = graph.get(key);
        if (!nodes || !Array.isArray(ids)) return [];
        return ids.flatMap((revision: unknown) => typeof revision === 'string' && nodes.get(revision)?.content
          ? [{ key, revision }] : []);
      });
      results.push({ name, at: parsed.at, records });
    }
    return results.sort((a, b) => b.at - a.at);
  }

  /** 舊檔只補尚未見過的記錄，不以舊檔推斷刪除。 */
  async importLegacy(records: Map<string, { value: unknown; at: number }[]>) {
    const graph = await this.graph();
    for (const [key, versions] of records) {
      if (graph.has(key) || (await this.local.read(key)).base) continue;
      for (const { value, at } of versions) {
        await this.validate(key, value);
        const packed = await pack(value);
        await this.publish(key, [], await digest(packed.payload), packed, at, '00000000-0000-0000-0000-000000000000');
      }
    }
  }

  private async publish(key: string, parents: string[], content: string | null, packed: Value | undefined, at: number, device = this.device, recover?: string) {
    const payloadId = content ?? recover;
    if (packed && payloadId) {
      for (const [id, data] of packed.objects) await put(this.files, 'objects', id, data);
      await put(this.files, 'objects', payloadId, packed.payload);
    }
    const rev: Revision = { version: SYNC_VERSION, key, device, parents, content, at, ...(recover ? { recover } : {}) };
    const data = canonical(rev);
    const id = await digest(data);
    await put(this.files, 'revisions', id, new Blob([data]));
    this.revisions.set(id, rev);
    return { id, content };
  }

  async run(at = Date.now(), choose?: SyncResolution) {
    const graph = await this.graph();
    const issues: SyncIssue[] = [];
    const checkpoint: Record<string, string[]> = {};
    let changed = 0;
    let resolved = false;
    const keys = new Set([...await this.local.keys(), ...graph.keys()]);
    const resource = (key: string) => /^(imgorig|font|icc):/.test(key) ? 0 : 1;
    for (const key of [...keys].sort((a, b) => resource(a) - resource(b))) {
      const nodes = graph.get(key) ?? new Map<string, Revision>();
      const heads = graphHeads(nodes);
      const before = await this.local.read(key);
      const report = (kind: SyncIssue['kind']) => issues.push({ key, kind, revisions: heads });
      if ([...nodes.values()].some((r) => r.parents.some((id) => !nodes.has(id)))
        || (nodes.size && !heads.length) || (before.base && !nodes.has(before.base.id))) {
        report('waiting');
        continue;
      }
      const remote = heads[0] ? nodes.get(heads[0]) : undefined;
      const packed = before.value === undefined ? undefined : await pack(before.value);
      const present = packed !== undefined || before.deleted !== undefined;
      const localContent = packed ? await digest(packed.payload) : null;
      const unique = new Set(heads.map((id) => nodes.get(id)!.content));
      const dirty = present && (!before.base || localContent !== before.base.content);
      const divergent = unique.size > 1;
      const resolution = choose?.key === key ? choose : undefined;
      checkpoint[key] = heads;
      try {
        // Only live projects are candidates for automatic convergence.
        // Never infer a deletion, merge unrelated roots, or ignore real edits.
        if (!resolution && key.startsWith('project:') && heads.length &&
          heads.every((id) => nodes.get(id)!.content !== null) && before.deleted === undefined &&
          (divergent || (heads.length > 1) || (present && localContent !== remote?.content && dirty))) {
          const values = await Promise.all(heads.map((id) => this.readVersion(key, id)));
          const hashes = await Promise.all(values.map(projectHash));
          const localHash = before.value === undefined ? undefined : await projectHash(before.value);
          const localMatches = localHash === undefined ? !before.base : hashes.includes(localHash);
          let nextValue: unknown;
          if (localMatches && new Set(hashes).size === 1) {
            // Content is identical: keep the most recent saved timestamp only.
            const candidates = [...values, ...(before.value === undefined ? [] : [before.value])].filter(object);
            nextValue = candidates.sort((a,b) => Number(b.updatedAt ?? 0) - Number(a.updatedAt ?? 0))[0];
          } else if (divergent && localMatches) {
            const common = [...nodes.keys()].filter((id) => nodes.get(id)!.content !== null && heads.every((h) => reaches(nodes,h,id)));
            const bases = common.filter((id) => !common.some((other) => other !== id && reaches(nodes,other,id)));
            if (bases.length === 1) nextValue = await mergeIndependentProjectEdits(await this.readVersion(key,bases[0]!), values);
          }
          if (nextValue !== undefined) {
            await this.validate(key,nextValue);
            const data = await pack(nextValue);
            const content = await digest(data.payload);
            const ok = await this.mayApply(key, async () => {
              // Joining all current heads records the resolution without erasing history.
              const next = heads.length === 1 && content === remote?.content
                ? { id: heads[0]!, content }
                : await this.publish(key, heads, content, data, Math.max(at, ...heads.map((id) => nodes.get(id)!.at)));
              const published = this.revisions.get(next.id);
              if (published) nodes.set(next.id,published);
              graph.set(key,nodes);
              checkpoint[key] = [next.id];
              return this.local.commit(key,before,next,localContent === content ? undefined : { value: nextValue });
            });
            if (ok) changed++; else report('waiting');
            continue;
          }
        }
        if (resolution) {
          if (!heads.length || canonical(heads) !== canonical([...resolution.expected].sort())
            || ('revision' in resolution && !heads.includes(resolution.revision))) { report('waiting'); continue; }
          const value = 'local' in resolution ? before.value : await this.readVersion(key, resolution.revision);
          if ('local' in resolution && !present) { report('waiting'); continue; }
          const pick = value === undefined ? undefined : await pack(value);
          // 先保存尚未發布的本機修改，避免手動選遠端時失去本機版本。
          const ok = await this.mayApply(key, async () => {
            const saved = dirty && !heads.some((id) => nodes.get(id)!.content === localContent)
              ? await this.publish(key, before.base ? [before.base.id] : [], localContent, packed, at) : undefined;
            const next = await this.publish(key, [...new Set([...heads, ...(saved ? [saved.id] : [])])].sort(),
              pick ? await digest(pick.payload) : null, pick, at);
            checkpoint[key] = [next.id];
            return this.local.commit(key, before, next, { value });
          });
          if (ok) { changed++; resolved = true; } else report('waiting');
        } else if (remote && !divergent && present && localContent === remote.content) {
          if (!await this.local.commit(key, before, { id: heads[0]!, content: remote.content })) report('waiting');
        } else if (dirty) {
          const safe = !remote || (!divergent && !!before.base && heads.every((id) => reaches(nodes, before.base!.id, id) || nodes.get(id)!.content === before.base!.content));
          const matching = heads.find((id) => nodes.get(id)!.content === localContent);
          if (!safe && matching) {
            if (!await this.local.commit(key, before, { id: matching, content: localContent })) report('waiting');
            else report('conflict');
            continue;
          }
          const parents = safe ? heads : before.base ? [before.base.id] : [];
          let recovery: { id: string; data: Value } | undefined;
          if (!packed && before.deleted != null && !/^(font|icc):/.test(key)) {
            const removed = await pack(before.deleted);
            const removedId = await digest(removed.payload);
            if (!parents.some((id) => nodes.get(id)?.content === removedId)) {
              recovery = { id: removedId, data: removed };
            }
          }
          const next = await this.publish(key, parents, localContent, packed ?? recovery?.data, at, this.device, recovery?.id);
          for (const id of [...parents, next.id]) {
            const published = this.revisions.get(id);
            if (published) nodes.set(id, published);
          }
          graph.set(key, nodes);
          checkpoint[key] = safe ? [next.id] : [...heads.filter((id) => !parents.includes(id)), next.id];
          if (!await this.local.commit(key, before, next)) report('waiting');
          else if (!safe) issues.push({ key, kind: 'conflict', revisions: checkpoint[key]! });
        } else if (divergent) {
          report('conflict');
        } else if (remote) {
          const id = heads[0]!;
          if (before.base?.id === id && present) continue;
          if (before.base && !heads.some((head) => reaches(nodes, head, before.base!.id))) { report('waiting'); continue; }
          const value = await this.readVersion(key, id);
          if (await this.mayApply(key, () => this.local.commit(key, before, { id, content: remote.content }, { value }))) changed++;
          else report('waiting');
        }
      } catch (error) {
        if (error instanceof DOMException && ['NotAllowedError', 'SecurityError'].includes(error.name)) throw error;
        report('damaged');
      }
    }
    if (!issues.some((issue) => issue.kind !== 'conflict')) await this.checkpoint(checkpoint, at);
    return { issues, changed, resolved, trash: [...graph].flatMap(([key, nodes]) => {
      const heads = graphHeads(nodes);
      if (!heads.length || !heads.every((id) => nodes.get(id)?.content === null)) return [];
      const seen = new Set<string>();
      const candidates: string[] = [];
      const todo = [...heads];
      while (todo.length) {
        const id = todo.pop()!;
        if (seen.has(id)) continue;
        seen.add(id);
        const revision = nodes.get(id);
        if (!revision) continue;
        if (revision.content === null && !revision.recover) todo.push(...revision.parents);
        else candidates.push(id);
      }
      return candidates.map((revision) => ({ key, revision }));
    }) };
  }

  private async checkpoint(records: Record<string, string[]>, at: number) {
    if (!Object.values(records).some((heads) => heads.length)) return;
    const data = canonical({ version: SYNC_VERSION, at, device: this.device, records });
    const names = new Set(await this.files.names('checkpoints'));
    const checksum = await digest(data);
    const tiers = checkpointTiers(at, this.device);
    for (const prefix of tiers) {
      const savedToday = [...names].filter((name) => name.startsWith(prefix) && hashPattern.test(name.slice(prefix.length)));
      let valid = false;
      for (const name of savedToday) {
        const saved = await this.files.read('checkpoints', name);
        if (saved && await digest(saved) === name.slice(prefix.length)) { valid = true; break; }
      }
      if (!valid) {
        const name = prefix + checksum;
        await this.files.write('checkpoints', name, new Blob([data]));
        const saved = await this.files.read('checkpoints', name);
        if (!saved || await digest(saved) !== checksum) throw new Error('自動備份校驗失敗');
        names.add(name);
      }
    }
    for (const name of expiredCheckpoints([...names], at, this.device)) {
      const data = await this.files.read('checkpoints', name);
      if (data && await digest(data) === name.slice(-64)) await this.files.remove('checkpoints', name);
    }
  }
}

const DAY = 86_400_000;
const isoDay = (at: number) => new Date(at).toISOString().slice(0, 10);

export function checkpointTiers(at: number, device: string): string[] {
  const monday = at - ((new Date(at).getUTCDay() + 6) % 7) * DAY;
  return [`daily-${isoDay(at)}-${device}-`, `weekly-${isoDay(monday)}-${device}-`, `monthly-${isoDay(at).slice(0, 7)}-01-${device}-`];
}

export function expiredCheckpoints(names: string[], at: number, device: string): string[] {
  const limits = { daily: isoDay(at - 14 * DAY), weekly: isoDay(at - 84 * DAY), monthly: isoDay(Date.UTC(new Date(at).getUTCFullYear() - 1, new Date(at).getUTCMonth(), 1)) };
  return names.filter((name) => {
    const m = /^(daily|weekly|monthly)-(\d{4}-\d{2}-\d{2})-([a-f0-9-]{36})-[a-f0-9]{64}$/.exec(name);
    return m && m[3] === device && m[2]! < limits[m[1] as keyof typeof limits];
  });
}
