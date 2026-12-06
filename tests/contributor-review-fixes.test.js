import { describe, expect, it } from 'vitest';
import { bibCsv, onix } from '../src/core/metadata';
import { bookOf, createVolume } from '../src/core/project';
import { emptyRightsRecord, rightsStatements } from '../src/core/rights';
import { seriesSeed } from '../src/core/series';
import { coverTextFromBook } from '../src/cover/engine/text';
import { caseA } from './fixtures/contributor-cases';
describe('PR #101 審查修正', () => {
    it('CSV 關閉的貢獻者仍輸出到 ONIX', () => {
        const p = caseA();
        p.content.contributors[0].show = { csv: false };
        expect(onix([p], 'P')).toContain('陳立言');
        expect(onix([p], 'P')).toContain('<ContributorRole>A01</ContributorRole>');
    });
    it('ORCID／ISNI 校驗碼錯誤時不輸出到 ONIX', () => {
        const p = caseA();
        p.content.contributors[0].orcid = '0000-0002-1825-0097';
        expect(onix([p], 'P')).toContain('0000-0002-1825-0097');
        p.content.contributors[0].orcid = '0000-0002-1825-0098';
        expect(onix([p], 'P')).not.toContain('0000-0002-1825-0098');
        expect(bibCsv([p])).toContain('陳立言');
    });
    it('書脊署名關閉時書脊不退回封面署名', () => {
        const p = caseA();
        p.content.contributors[0].show = { spine: false };
        const t = coverTextFromBook(bookOf(p, 0));
        expect(t.spineAuthors).toEqual([]);
        expect(t.authors.join()).toContain('陳立言');
    });
    it('作者簡介依分冊範圍', () => {
        const p = caseA();
        const v2 = createVolume(p.volumes[0].spec);
        p.volumes.push(v2);
        p.content.contributors.push({ id: 'a2', kind: 'person', name: '第二冊作者', bio: '只寫第二冊。', roles: [{ role: 'author' }], volumes: [v2.id] });
        expect(coverTextFromBook(bookOf(p, 0)).bios.map((b) => b.name)).not.toContain('第二冊作者');
        expect(coverTextFromBook(bookOf(p, 1)).bios.map((b) => b.name)).toContain('第二冊作者');
    });
    it('著作權與 CC 紀錄的自訂公開文字取代自動聲明', () => {
        const r = { ...emptyRightsRecord('r1', 'original-work'), status: 'copyright', holder: '陳立言', year: '2027', confirmed: true, publicText: { 'zh-Hant': '本書文字版權歸作者所有。' } };
        const out = rightsStatements([r], { lang: 'zh-Hant', medium: 'print', draft: false });
        expect(out).toContain('本書文字版權歸作者所有。');
        expect(out.join('\n')).not.toContain('© 2027 陳立言');
    });
    it('書系範本不帶入自訂整段署名', () => {
        const p = caseA();
        p.content.credits = { layout: 'perPerson', custom: { cover: '陳立言　著' } };
        const seed = seriesSeed(p);
        expect(seed.content.credits?.layout).toBe('perPerson');
        expect(seed.content.credits?.custom).toBeUndefined();
    });
});
