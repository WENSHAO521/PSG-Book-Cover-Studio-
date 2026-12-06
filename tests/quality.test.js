import { describe, expect, it } from 'vitest';
import { createChapter, ensureInterior } from '../src/core/interior';
import { createProject } from '../src/core/project';
import { levelOf, qualityAreas } from '../src/ui/Quality';
import { typesetSignature } from '../src/interior/signature';
describe('品質檢查中心', () => {
    it('等級依序為需修正、提醒、建議、通過', () => {
        expect(levelOf(1, 3, 5)).toBe('error');
        expect(levelOf(0, 3, 5)).toBe('warning');
        expect(levelOf(0, 0, 5)).toBe('suggestion');
        expect(levelOf(0, 0, 0)).toBe('pass');
    });
    it('沒有稿件時正文標為未執行；封面版面量測完成前未執行，量完照結果分級', () => {
        const p = createProject('blank');
        const areas = qualityAreas(p, {}, {});
        expect(areas.find((a) => a.id === 'interior-0')?.level).toBe('not-run');
        expect(areas.find((a) => a.id === 'cover-layout-0')?.level).toBe('not-run');
        expect(areas.find((a) => a.id === 'cover-0')?.route).toMatchObject({ ws: 'check', panel: 'cover' });
        const measured = qualityAreas(p, {}, {}, [], { 0: [{ id: 'overflow-front', severity: 'error', title: '封面文字超出版面', detail: '' }] });
        expect(measured.find((a) => a.id === 'cover-layout-0')).toMatchObject({ level: 'error', errors: 1 });
    });
    it('缺圖算需修正，校對可疑處算建議', () => {
        const p = createProject('blank');
        const it = ensureInterior(p);
        it.chapters = [createChapter('# 第一章\n\n![](missing.png)\n\n他說說說了。')];
        const areas = qualityAreas(p, {}, {});
        const interior = areas.find((a) => a.id === 'interior-0');
        expect(interior.level).toBe('error');
        expect(interior.errors).toBeGreaterThan(0);
        expect(areas.find((a) => a.id === 'interior-pages-0')?.level).toBe('not-run');
        const proof = areas.find((a) => a.id === 'proof-0');
        expect(proof.errors).toBe(0);
        if (proof.suggestions)
            expect(proof.level).toBe('suggestion');
    });
    it('有上次排版的分頁檢查摘要時，正文分頁不再是未執行', () => {
        const p = createProject('blank');
        const it = ensureInterior(p);
        it.chapters = [createChapter('# 第一章\n\n正文。')];
        const vid = p.volumes[0].id;
        const ok = qualityAreas(p, { [vid]: 17 }, { [vid]: { pages: 17, errors: 0, warnings: 0, at: Date.now() } });
        expect(ok.find((a) => a.id === 'interior-pages-0')?.level).toBe('pass');
        const bad = qualityAreas(p, { [vid]: 17 }, { [vid]: { pages: 17, errors: 1, warnings: 2, at: Date.now() } });
        const area = bad.find((a) => a.id === 'interior-pages-0');
        expect(area.level).toBe('error');
        expect(area.summary).toContain('17 頁');
    });
    it('稿件在排版後改過時，正文分頁標為已過期並導去重新排版', () => {
        const p = createProject('blank');
        const it = ensureInterior(p);
        it.chapters = [createChapter('# 第一章\n\n正文。')];
        const vid = p.volumes[0].id;
        const sig = typesetSignature(p, 0);
        const fresh = qualityAreas(p, {}, { [vid]: { pages: 3, errors: 0, warnings: 0, at: Date.now(), sig } }).find((a) => a.id === 'interior-pages-0');
        expect(fresh.stale).toBe(false);
        it.chapters[0].md += '\n\n新增一段。';
        expect(typesetSignature(p, 0)).not.toBe(sig);
        // 扉頁、版權頁用到的出版資訊改了也算過期
        const sig2 = typesetSignature(p, 0);
        p.content.publisherZh = '另一家出版社';
        expect(typesetSignature(p, 0)).not.toBe(sig2);
        p.content.publisherZh = '';
        const stale = qualityAreas(p, {}, { [vid]: { pages: 3, errors: 0, warnings: 0, at: Date.now(), sig } }).find((a) => a.id === 'interior-pages-0');
        expect(stale.stale).toBe(true);
        expect(stale.summary).toContain('過期');
        expect(stale.route).toMatchObject({ ws: 'layout', panel: 'design' });
        // 舊紀錄沒有指紋，不判斷過期
        expect(qualityAreas(p, {}, { [vid]: { pages: 3, errors: 0, warnings: 0, at: Date.now() } }).find((a) => a.id === 'interior-pages-0').stale).toBe(false);
    });
});
