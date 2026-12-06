import { describe, expect, it } from 'vitest';
import { bookOf, createProject, parseProject, serializeProject, styleFor } from '../src/core/project';
import { coverTextFromBook } from '../src/cover/engine';
import { masterById } from '../src/cover/masters/registry';
import { coverTemplateDef, isEngineTemplate, PICKABLE, PICKABLE_BY_SERIES, paletteOf, pickableOf } from '../src/template/coverTemplates';
import { usedProcesses } from '../src/template/finishes';
import { coverMaster, RETIRED_TEMPLATE_IDS } from '../src/template/masters';
describe('Cover-06 新母版接入正式編輯器', () => {
    it('選擇器 28 款依編號、依書系分組；文衡存 classic，其餘存母版 ID', () => {
        expect(PICKABLE.map((p) => p.master.no)).toEqual([1, 101, 102, 103, 104, 111, 112, 113, 121, 122, 123, 124, 131, 132, 133, 141, 142, 143, 144, 145, 151, 152, 153, 154, 155, 156, 157, 158]);
        expect(PICKABLE[0].templateId).toBe('classic');
        expect(PICKABLE.slice(1).every((p) => p.templateId === p.master.id && p.templateId.startsWith('pcm-'))).toBe(true);
        expect(PICKABLE_BY_SERIES.flatMap((g) => g.items)).toHaveLength(28);
        expect(PICKABLE_BY_SERIES.map((g) => g.series.id)).not.toContain('legacy');
        for (const id of RETIRED_TEMPLATE_IDS)
            expect(pickableOf(id)).toBeUndefined();
    });
    it('新母版的預設配色等於母版定義的四色', () => {
        for (const { master } of PICKABLE.slice(1)) {
            const pal = paletteOf(master);
            const def = masterById(master.id);
            expect({ paper: pal.paper, ink: pal.ink, accent: pal.accent, mute: pal.band }, master.id).toEqual(def.pal);
            expect(coverTemplateDef(master.id)).toMatchObject({ id: master.id, name: master.name.zh, watermark: false, spineBand: false });
        }
    });
    it('只有 pcm- 新母版走母版引擎；文衡與退役模板仍交給 Jacket', () => {
        expect(isEngineTemplate('pcm-c-huayi')).toBe(true);
        expect(isEngineTemplate('classic')).toBe(false);
        expect(isEngineTemplate('pcm-wenheng')).toBe(false);
        for (const id of RETIRED_TEMPLATE_IDS)
            expect(isEngineTemplate(id)).toBe(false);
        expect(coverTemplateDef('pcm-wenheng').id).toBe('classic');
        expect(coverTemplateDef('nonsense').id).toBe('classic');
    });
    it('套用新母版：書稿存母版 ID 與母版配色，水印預設關閉；存檔再開啟不變', () => {
        const p = createProject('sample', 'pcm-e-qihao');
        expect(p.style.template).toBe('pcm-e-qihao');
        expect(p.style.palette).toEqual(paletteOf(coverMaster('pcm-e-qihao')));
        expect(p.style.wm.show).toBe(false);
        p.style.palette.accent = '#123456';
        const back = parseProject(serializeProject(p));
        expect(back.style.template).toBe('pcm-e-qihao');
        expect(back.style.palette.accent).toBe('#123456');
        expect(styleFor('pcm-c-tiqian').palette).toEqual(paletteOf(coverMaster('pcm-c-tiqian')));
    });
    it('已刪除的舊模板書稿開啟時換成對應的 A–E 新款', () => {
        const raw = JSON.parse(serializeProject(createProject('sample', 'classic')));
        raw.project.style.template = 'grid';
        expect(parseProject(raw).style.template).toBe('pcm-e-zibiao');
    });
    it('新母版也輸出工藝版；母版沒有的加工元素（書法水印）不算', () => {
        const p = createProject('sample', 'classic');
        p.style.finishes = { title: ['gold'], watermark: ['uv'] };
        expect(usedProcesses(p.style)).toEqual(['gold', 'uv']);
        expect(usedProcesses({ ...p.style, template: 'pcm-c-tiqian' })).toEqual(['gold']);
    });
    it('分冊名稱帶進母版文字', () => {
        const p = createProject('sample', 'pcm-c-zheshu');
        p.volumes.push({ ...p.volumes[0], id: 'v2', label: '下册' });
        p.volumes[0].label = '上册';
        expect(coverTextFromBook(bookOf(p, 1)).volLabel).toBe('下册');
    });
});
describe('Cover-09 印前檢查與配對', () => {
    it('工藝設定的檢查、正文配對建議', async () => {
        const { checkFinishes } = await import('../src/core/preflight');
        const { interiorPairings } = await import('../src/template/coverPairing');
        const p = createProject('sample', 'pcm-b-jingdian');
        p.style.finishes = { spineTitle: ['emboss'], watermark: ['gold'] };
        expect(checkFinishes(p).map((f) => f.id)).toEqual(['finish-spine', 'finish-orphan']);
        p.style.template = 'classic';
        expect(checkFinishes(p).map((f) => f.id)).toEqual(['finish-spine']);
        expect(interiorPairings('pcm-b-jingdian').map((x) => x.id)).toEqual(['psg-cn-gb', 'psg-us-chicago', 'psg-tw-wenku']);
        expect(interiorPairings('classic')[0].id).toBe('psg-cn-gb');
        expect(interiorPairings('pcm-e-sejie').map((x) => x.id)).toEqual(['psg-ch-swiss', 'psg-de-bauhaus', 'psg-se-nordic']);
        expect(interiorPairings('pcm-e-qihao').every((x) => x.id.startsWith('psg-'))).toBe(true);
    });
});
