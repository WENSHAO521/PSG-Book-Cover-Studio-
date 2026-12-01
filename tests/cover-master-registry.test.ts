import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MASTERS } from '../src/cover/masters/registry';
import { createProject, parseProject, serializeProject } from '../src/core/project';
import { TEMPLATES } from '../src/template/templates';
import {
  COVER_ASSETS, COVER_MASTERS, COVER_SERIES, coverAsset, coverMaster, masterForTemplate, resolveStoredTemplate, RETIRED_TEMPLATE_IDS, selectableMasters, WENHENG,
} from '../src/template/masters';

const SEMVER = /^\d+\.\d+\.\d+$/;

describe('Cover-04 封面母版註冊表', () => {
  it('50 款編號母版＋19 款退役模板，ID 唯一', () => {
    const numbered = COVER_MASTERS.filter((m) => m.no !== null);
    expect(numbered.map((m) => m.no)).toEqual(Array.from({ length: 50 }, (_, i) => i + 1));
    expect(COVER_MASTERS.filter((m) => m.status === 'retired').map((m) => m.id)).toEqual([...RETIRED_TEMPLATE_IDS]);
    expect(new Set(COVER_MASTERS.map((m) => m.id)).size).toBe(COVER_MASTERS.length);
    for (const m of numbered) expect(m.id).toMatch(/^pcm-[a-z]+$/);
  });

  it('每款都有語意化版本、合法書系、可對應的渲染方式', () => {
    for (const m of COVER_MASTERS) {
      expect(m.version, m.id).toMatch(SEMVER);
      expect(COVER_SERIES.some((s) => s.id === m.series), m.id).toBe(true);
      if (m.renderer === 'jacket' || m.id === 'pcm-wenheng') expect(TEMPLATES.some((t) => t.id === m.templateId), m.id).toBe(true);
      else expect(m.templateId, m.id).toBeUndefined();
    }
  });

  it('02–50 與 /cover-masters/ 樣張庫逐項一致', () => {
    for (const s of MASTERS.slice(1)) {
      const m = coverMaster(s.id)!;
      expect(m, s.id).toBeDefined();
      expect([m.no, m.name.zh, m.name.en, m.series]).toEqual([s.no, s.zh, s.en, s.series]);
      expect(m.swatch).toEqual(s.pal);
      expect(m.refs).toEqual(s.refs);
      expect(m.assets.filter((a) => a.startsWith('met-'))).toEqual((s.art ?? []).filter((a) => a.startsWith('met-')));
      expect(m.status).toBe('active');
      expect(m.renderer).toBe('engine');
    }
  });

  it('選擇器列出 01–50，文衡由引擎渲染並存 classic', () => {
    expect(selectableMasters().map((m) => m.no)).toEqual(Array.from({ length: 50 }, (_, i) => i + 1));
    expect(selectableMasters()[0]).toBe(WENHENG);
    expect(WENHENG).toMatchObject({ id: 'pcm-wenheng', no: 1, renderer: 'engine', templateId: 'classic', status: 'active' });
    const pal = TEMPLATES.find((t) => t.id === 'classic')!.palette;
    expect(WENHENG.swatch).toEqual({ paper: pal.paper.toLowerCase(), ink: pal.ink.toLowerCase(), accent: pal.accent.toLowerCase(), mute: pal.band.toLowerCase() });
  });
});

describe('Cover-04 素材登記', () => {
  it('母版引用的素材都有登記，登記的素材都有母版使用', () => {
    const used = new Set(COVER_MASTERS.flatMap((m) => m.assets));
    for (const id of used) expect(coverAsset(id), id).toBeDefined();
    for (const a of COVER_ASSETS) expect(used.has(a.id), a.id).toBe(true);
    expect(new Set(COVER_ASSETS.map((a) => a.id)).size).toBe(COVER_ASSETS.length);
  });

  it('每件素材有授權、來源與倉庫內檔案；圖像雜湊相符', () => {
    for (const a of COVER_ASSETS) {
      expect(a.license, a.id).toMatch(/^(CC0-1\.0|BSD-3-Clause|ISC)$/);
      expect(a.sourcePage, a.id).toMatch(/^https:\/\//);
      const url = new URL('../src/' + a.file, import.meta.url);
      expect(existsSync(url), a.file).toBe(true);
      if (a.kind === 'artwork') {
        expect(createHash('sha256').update(readFileSync(url)).digest('hex')).toBe(a.sha256);
        expect(typeof a.printReady).toBe('boolean');
        expect(a.reviewed).toBe(false);
      }
    }
  });

  it('星表與地圖資料只用在星圖、寰圖', () => {
    expect(COVER_MASTERS.filter((m) => m.assets.includes('data-bright-stars')).map((m) => m.id)).toEqual(['pcm-xingtu']);
    expect(COVER_MASTERS.filter((m) => m.assets.includes('data-natural-earth-land')).map((m) => m.id)).toEqual(['pcm-huantu']);
  });
});

describe('Cover-04 舊 ID 映射', () => {
  it('classic 對應文衡，19 款舊模板對應同名退役母版', () => {
    expect(masterForTemplate('classic')?.id).toBe('pcm-wenheng');
    for (const id of RETIRED_TEMPLATE_IDS) expect(masterForTemplate(id)).toMatchObject({ id, status: 'retired', templateId: id });
    expect(masterForTemplate('nope')).toBeUndefined();
  });

  it('讀檔：舊 ID 原樣保留，pcm-wenheng 換回 classic，其他退回文衡並標示', () => {
    expect(resolveStoredTemplate('classic')).toEqual({ template: 'classic', known: true });
    for (const id of RETIRED_TEMPLATE_IDS) expect(resolveStoredTemplate(id)).toEqual({ template: id, known: true });
    expect(resolveStoredTemplate('pcm-wenheng')).toEqual({ template: 'classic', known: true });
    expect(resolveStoredTemplate('pcm-moyun')).toEqual({ template: 'pcm-moyun', known: true });
    expect(resolveStoredTemplate('whatever')).toEqual({ template: 'classic', known: false });
    expect(resolveStoredTemplate(undefined)).toEqual({ template: 'classic', known: false });
  });

  it('舊書稿存檔後重新開啟，模板與配色不變', () => {
    for (const id of ['classic', ...RETIRED_TEMPLATE_IDS]) {
      const p = createProject('sample', id);
      const back = parseProject(serializeProject(p));
      expect(back.style.template, id).toBe(id);
      expect(back.style.palette).toEqual(p.style.palette);
    }
  });

  it('以 pcm-wenheng 存的書稿以文衡開啟', () => {
    const p = createProject('sample', 'classic');
    const raw = JSON.parse(serializeProject(p));
    raw.project.style.template = 'pcm-wenheng';
    expect(parseProject(JSON.stringify(raw)).style.template).toBe('classic');
  });
});
