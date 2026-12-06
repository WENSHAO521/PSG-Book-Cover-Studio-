import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MASTERS } from '../src/cover/masters/registry';
import { upgradeMasterId } from '../src/template/masters/registry';
import { createProject, parseProject, serializeProject } from '../src/core/project';
import { TEMPLATES } from '../src/template/templates';
import { COVER_ASSETS, COVER_MASTERS, COVER_SERIES, coverAsset, coverMaster, masterForTemplate, resolveStoredTemplate, RETIRED_TEMPLATE_IDS, selectableMasters, WENHENG, } from '../src/template/masters';
const SEMVER = /^\d+\.\d+\.\d+$/;
describe('Cover-04 封面母版註冊表', () => {
    it('文衡＋A–F 27 款現行，19 款舊模板退役，ID 唯一', () => {
        const numbered = COVER_MASTERS.filter((m) => m.no !== null);
        expect(numbered.filter((m) => m.status === 'active').map((m) => m.no)).toEqual([1, 101, 102, 103, 104, 111, 112, 113, 121, 122, 123, 124, 131, 132, 133, 141, 142, 143, 144, 145, 151, 152, 153, 154, 155, 156, 157, 158]);
        expect(numbered.filter((m) => m.status === 'retired')).toEqual([]);
        expect(COVER_MASTERS.filter((m) => m.status === 'retired')).toEqual([]);
        expect(RETIRED_TEMPLATE_IDS).toHaveLength(19);
        expect(new Set(COVER_MASTERS.map((m) => m.id)).size).toBe(COVER_MASTERS.length);
        for (const m of numbered)
            expect(m.id).toMatch(/^pcm-[a-z-]+$/);
    });
    it('每款都有語意化版本、合法書系、可對應的渲染方式', () => {
        for (const m of COVER_MASTERS) {
            expect(m.version, m.id).toMatch(SEMVER);
            expect(COVER_SERIES.some((s) => s.id === m.series), m.id).toBe(true);
            if (m.renderer === 'jacket' || m.id === 'pcm-wenheng')
                expect(TEMPLATES.some((t) => t.id === m.templateId), m.id).toBe(true);
            else
                expect(m.templateId, m.id).toBeUndefined();
        }
    });
    it('註冊表與 /cover-masters/ 樣張庫逐項一致', () => {
        expect(MASTERS.map((s) => s.id)).toEqual(selectableMasters().map((m) => m.id));
        for (const s of MASTERS.slice(1)) {
            const m = coverMaster(s.id);
            expect(m, s.id).toBeDefined();
            expect([m.no, m.name.zh, m.name.en, m.series]).toEqual([s.no, s.zh, s.en, s.series]);
            expect(m.swatch).toEqual(s.pal);
            expect(m.refs).toEqual(s.refs);
            expect(m.assets.filter((a) => a.startsWith('met-'))).toEqual((s.art ?? []).filter((a) => a.startsWith('met-')));
            expect(m.status).toBe('active');
            expect(m.renderer).toBe('engine');
        }
    });
    it('選擇器列出文衡與 A–F，文衡由引擎渲染並存 classic', () => {
        expect(selectableMasters().map((m) => m.no)).toEqual([1, 101, 102, 103, 104, 111, 112, 113, 121, 122, 123, 124, 131, 132, 133, 141, 142, 143, 144, 145, 151, 152, 153, 154, 155, 156, 157, 158]);
        expect(selectableMasters()[0]).toBe(WENHENG);
        expect(WENHENG).toMatchObject({ id: 'pcm-wenheng', no: 1, renderer: 'engine', templateId: 'classic', status: 'active' });
        const pal = TEMPLATES.find((t) => t.id === 'classic').palette;
        expect(WENHENG.swatch).toEqual({ paper: pal.paper.toLowerCase(), ink: pal.ink.toLowerCase(), accent: pal.accent.toLowerCase(), mute: pal.band.toLowerCase() });
    });
});
describe('Cover-04 素材登記', () => {
    it('母版引用的素材都有登記（其餘館藏圖供編輯器換畫）', () => {
        const used = new Set(COVER_MASTERS.flatMap((m) => m.assets));
        for (const id of used)
            expect(coverAsset(id), id).toBeDefined();
        expect(new Set(COVER_ASSETS.map((a) => a.id)).size).toBe(COVER_ASSETS.length);
    });
    it('每件素材有授權、來源與倉庫內檔案；圖像雜湊相符', () => {
        for (const a of COVER_ASSETS) {
            expect(a.license, a.id).toMatch(/^CC0-1\.0$/);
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
});
describe('Cover-04 舊 ID 映射', () => {
    it('classic 對應文衡，19 款舊模板對應同名退役母版', () => {
        expect(masterForTemplate('classic')?.id).toBe('pcm-wenheng');
        for (const id of RETIRED_TEMPLATE_IDS)
            expect(masterForTemplate(id)).toBeUndefined();
        expect(masterForTemplate('nope')).toBeUndefined();
    });
    it('讀檔：舊 ID 原樣保留，pcm-wenheng 換回 classic，其他退回文衡並標示', () => {
        expect(resolveStoredTemplate('classic')).toEqual({ template: 'classic', known: true });
        for (const id of RETIRED_TEMPLATE_IDS) {
            const r = resolveStoredTemplate(id);
            expect(r.known, id).toBe(true);
            expect(coverMaster(r.template)?.status, id).toBe('active');
        }
        expect(resolveStoredTemplate('pcm-wenheng')).toEqual({ template: 'classic', known: true });
        expect(resolveStoredTemplate('pcm-e-qihao')).toEqual({ template: 'pcm-e-qihao', known: true });
        // 退役的 02–50 依書系換成 A–E 對應款（有館藏圖的對到用圖的款）
        expect(resolveStoredTemplate('pcm-moyun')).toEqual({ template: 'pcm-d-chuangjing', known: true });
        expect(resolveStoredTemplate('pcm-yazheng')).toEqual({ template: 'pcm-a-sujian', known: true });
        const OLD = 'yazheng hongwen boguan chongli mingfan shuyuan zhiben jingshi zhidao hengce dingxin honggui shouzheng hongce chunqiu shijian shanhe wenmai jinshi changjuan yiyun xuansi wendao chenghuai jingguan mingxin zongyuan konggu huanyu jingjie huiliu huantu yuanjian tongdao xiangdu xingtu zhiyuan shuyu guangpu yunju suanheng qianyan moyun qingge liuguang yaji jiyue jinshu cangzhen'.split(' ');
        expect(OLD).toHaveLength(49);
        for (const o of OLD) {
            const id = 'pcm-' + o;
            expect(coverMaster(id), id).toBeUndefined();
            expect(coverMaster(upgradeMasterId(id))?.status, id).toBe('active');
            expect(resolveStoredTemplate(id).known, id).toBe(true);
        }
        expect(upgradeMasterId('pcm-a-sujian')).toBeUndefined();
        expect(resolveStoredTemplate('whatever')).toEqual({ template: 'classic', known: false });
        expect(resolveStoredTemplate(undefined)).toEqual({ template: 'classic', known: false });
    });
    it('舊書稿存檔後重新開啟，模板與配色不變', () => {
        for (const id of ['classic', 'pcm-e-qihao']) {
            const p = createProject('sample', id);
            const back = parseProject(serializeProject(p));
            expect(back.style.template, id).toBe(id);
            expect(back.style.palette).toEqual(p.style.palette);
        }
    });
    it('退役母版的舊書稿換成新款，配色一併換成新款預設色', () => {
        const p = createProject('sample', 'classic');
        const raw = JSON.parse(serializeProject(p));
        raw.project.style.template = 'pcm-shanhe';
        raw.project.style.palette.accent = '#123456';
        const back = parseProject(JSON.stringify(raw));
        expect(back.style.template).toBe('pcm-c-huayi');
        expect(back.style.palette.accent).toBe(coverMaster('pcm-c-huayi').swatch.accent);
    });
    it('以 pcm-wenheng 存的書稿以文衡開啟', () => {
        const p = createProject('sample', 'classic');
        const raw = JSON.parse(serializeProject(p));
        raw.project.style.template = 'pcm-wenheng';
        expect(parseProject(JSON.stringify(raw)).style.template).toBe('classic');
    });
});
