import { describe, expect, it } from 'vitest';
import { colophonText } from '../src/core/colophon';
import { checkContributors } from '../src/core/contributorChecks';
import { CORE_LANGUAGES } from '../src/core/languages';
import { activeLegacyRights, clearLegacyRights, disableLegacyRights, enableLegacyRights, LEGACY_RIGHTS_STRINGS, legacyPdConflict, legacyRightsState, legacyWorkScopes, migrateLegacyRights, restoreLegacyRights, } from '../src/core/legacyRights';
import { parseProject, serializeProject } from '../src/core/project';
import { publishingIssues, publishingOutputErrors } from '../src/core/publishingRules';
import { emptyRightsRecord, rightsConflicts, rightsStatements } from '../src/core/rights';
import { applySmartRights, markManual, restoreSmartRecord, SMART_RIGHTS_STRINGS, smartRightsProposals } from '../src/core/smartRights';
import { caseA, caseB, caseC, caseD, caseE, caseF, caseJLegacy } from './fixtures/contributor-cases';
let n = 0;
const id = () => 'smart-' + ++n;
const smart = (p, mode = 'sync') => {
    const out = applySmartRights(p.content.colophon.rights.records ?? [], smartRightsProposals(p), mode, id);
    p.content.colophon.rights.records = out.records;
    return out;
};
const byKey = (p, key) => p.content.colophon.rights.records.find((r) => r.auto?.key === key);
const confirmAll = (p) => { p.content.colophon.rights.records = p.content.colophon.rights.records.map((r) => ({ ...r, confirmed: true })); };
/** 《中國官僚政治研究》2027 年校勘整理本，未建立任何權利紀錄。 */
function bureaucracy() {
    const p = caseE();
    p.content.colophon.rights.records = [];
    p.content.colophon.rights.publicationType = 'critical-edition';
    p.content.colophon.date = '2027.1';
    return p;
}
describe('智能配置：《中國官僚政治研究》校勘整理本（主要驗收案例）', () => {
    it('依貢獻者與出版者建立原著、學術整理、學術導讀、版式設計四筆紀錄並預填', () => {
        const p = bureaucracy();
        const out = smart(p);
        expect(out.added).toBe(4);
        const recs = p.content.colophon.rights.records;
        expect(recs.map((r) => r.scope)).toEqual(['original-work', 'editorial', 'introduction', 'typography']);
        const original = byKey(p, 'original-work');
        expect(original.contributorIds).toEqual(['e1']);
        // 公有領域永不自動判定；權利人不預填
        expect(original.status).toBe('pending');
        expect(original.holder).toBe('');
        expect(original.jurisdiction).toBe('HK');
        expect(byKey(p, 'editorial')).toMatchObject({ status: 'copyright', holder: '宋成文', year: '2027', contributorIds: ['e2'] });
        expect(byKey(p, 'introduction')).toMatchObject({ status: 'copyright', holder: '宋成文', year: '2027' });
        expect(byKey(p, 'typography')).toMatchObject({ holder: '全景學術集團有限公司', year: '2027', medium: 'print' });
        // 一律未確認
        expect(recs.every((r) => !r.confirmed)).toBe(true);
    });
    it('使用者只需確認原著狀態：填地區依據並勾選後，生成多語言版權頁', () => {
        const p = bureaucracy();
        smart(p);
        const recs = p.content.colophon.rights.records;
        const o = recs.find((r) => r.scope === 'original-work');
        Object.assign(o, { status: 'public-domain', basis: '測試資料：作者 1969 年逝世' });
        confirmAll(p);
        expect(publishingOutputErrors(p.content.colophon)).toEqual([]);
        const zh = colophonText(p).notice;
        expect(zh).toContain('© 2027 宋成文');
        expect(zh).toContain('全景學術集團有限公司');
        expect(zh).not.toMatch(/王亞南[^\n]*©|©[^\n]*王亞南/);
        for (const lang of CORE_LANGUAGES) {
            p.content.colophon.language = lang;
            const t = colophonText(p, 0, 'print');
            expect(t.notice.length, lang).toBeGreaterThan(20);
            expect(t.notice, lang).toContain('2027');
        }
    });
    it('草稿預覽、PDF、EPUB 使用同一份權利資料', () => {
        const p = bureaucracy();
        smart(p);
        const draft = colophonText(p, 0, 'print', true).notice;
        expect(draft).toContain('宋成文');
        expect(publishingOutputErrors(p.content.colophon, 'print').join()).toContain('逐筆確認');
        expect(publishingOutputErrors(p.content.colophon, 'epub').join()).toContain('逐筆確認');
        p.content.colophon.rights.records.find((r) => r.scope === 'original-work').status = 'not-applicable';
        confirmAll(p);
        const print = colophonText(p, 0, 'print').notice;
        const epub = colophonText(p, 0, 'epub').notice;
        expect(print).toContain('© 2027 宋成文');
        expect(epub).toContain('© 2027 宋成文');
        // 版式設計只適用紙本
        expect(print).toContain('全景學術集團有限公司');
        expect(epub).not.toContain('全景學術集團有限公司');
    });
});
describe('智能配置：重複執行與人工覆寫', () => {
    it('重複執行不新增重複紀錄', () => {
        const p = bureaucracy();
        smart(p);
        const again = smart(p);
        expect(again.added).toBe(0);
        expect(p.content.colophon.rights.records).toHaveLength(4);
    });
    it('不覆蓋已人工確認的紀錄', () => {
        const p = bureaucracy();
        smart(p);
        const ed = byKey(p, 'editorial');
        Object.assign(ed, { holder: '宋成文及合作者', confirmed: true });
        p.content.colophon.date = '2028.1';
        const out = smart(p);
        expect(out.kept).toBeGreaterThan(0);
        expect(byKey(p, 'editorial')).toMatchObject({ holder: '宋成文及合作者', year: '2027', confirmed: true });
        // 未確認且仍是自動值的欄位隨書稿同步
        expect(byKey(p, 'introduction').year).toBe('2028');
    });
    it('人工改過的欄位不再自動同步；恢復自動才重新帶入', () => {
        const p = bureaucracy();
        smart(p);
        const recs = p.content.colophon.rights.records;
        const i = recs.findIndex((r) => r.auto?.key === 'introduction');
        recs[i] = { ...markManual(recs[i], 'holder'), holder: '另一位導讀者' };
        p.content.contributors[1].name = '宋成文（修訂）';
        smart(p);
        expect(byKey(p, 'introduction').holder).toBe('另一位導讀者');
        const restored = restoreSmartRecord(byKey(p, 'introduction'), smartRightsProposals(p));
        expect(restored.holder).toContain('宋成文');
        expect(restored.confirmed).toBe(false);
    });
    it('只補缺少的資料：不改已有值，只填空白、只新增缺少的紀錄', () => {
        const p = bureaucracy();
        p.content.colophon.rights.records = [{ ...emptyRightsRecord('m1', 'editorial'), status: 'copyright', holder: '手填整理者', year: '' }];
        smart(p, 'fill');
        const recs = p.content.colophon.rights.records;
        expect(recs).toHaveLength(4);
        const ed = recs.find((r) => r.id === 'm1');
        expect(ed.holder).toBe('手填整理者');
        expect(ed.year).toBe('2027');
    });
    it('沒有對應內容的範圍不建立紀錄', () => {
        const p = bureaucracy();
        p.content.contributors = p.content.contributors.map((c) => (c.id === 'e2' ? { ...c, roles: [{ role: 'collator' }] } : c));
        smart(p);
        expect(byKey(p, 'introduction')).toBeUndefined();
    });
    it('專案檔保存並還原自動欄位標記', () => {
        const p = bureaucracy();
        smart(p);
        const back = parseProject(serializeProject(p));
        expect(back.content.colophon.rights.records.find((r) => r.auto?.key === 'editorial').auto.fields).toContain('holder');
    });
});
describe('智能配置：其他出版類型', () => {
    it('普通原創著作：作者原創內容＋版式設計', () => {
        const p = caseA();
        p.content.colophon.rights.mode = 'records';
        smart(p);
        expect(byKey(p, 'original-work')).toMatchObject({ status: 'copyright', holder: '陳立言' });
        expect(byKey(p, 'typography')).toBeDefined();
    });
    it('翻譯著作：原著待確認（不預填權利人）、翻譯歸譯者、譯註歸註者', () => {
        const p = caseD();
        p.content.colophon.rights.records = [];
        smart(p);
        expect(byKey(p, 'original-work')).toMatchObject({ status: 'pending', holder: '', year: '1998', contributorIds: ['d1'] });
        expect(byKey(p, 'translation').holder).toContain('王譯者');
        expect(byKey(p, 'annotation').holder).toBe('李註者');
    });
    it('多人編著：同一範圍合併權利人', () => {
        const p = caseB();
        p.content.colophon.rights.mode = 'records';
        smart(p);
        expect(byKey(p, 'original-work').holder).toBe('甲一、乙二、丙三');
    });
    it('主編論文集：沒有作者時，主編建立學術整理紀錄', () => {
        const p = caseC();
        p.content.colophon.rights.mode = 'records';
        smart(p);
        expect(byKey(p, 'editorial')).toBeDefined();
    });
    it('開放獲取：作者內容預填 CC 授權', () => {
        const p = caseF();
        p.content.colophon.rights.records = [];
        smart(p);
        expect(byKey(p, 'original-work')).toMatchObject({ status: 'cc', holder: '周開放' });
    });
});
describe('聲明合併條件', () => {
    const rec = (id, scope, extra = {}) => ({ ...emptyRightsRecord(id, scope), status: 'copyright', holder: '宋成文', year: '2027', confirmed: true, ...extra });
    const ctx = { lang: 'zh-Hant', medium: 'print', draft: false };
    it('權利人、年份、地區、媒介都相同才合併成一行', () => {
        expect(rightsStatements([rec('a', 'editorial'), rec('b', 'introduction')], ctx).filter((l) => l.includes('©'))).toHaveLength(1);
    });
    it('適用地區不同時分開聲明', () => {
        expect(rightsStatements([rec('a', 'editorial', { jurisdiction: 'HK' }), rec('b', 'introduction', { jurisdiction: 'CN' })], ctx).filter((l) => l.includes('©'))).toHaveLength(2);
    });
    it('媒介或發行地區不同時分開聲明', () => {
        expect(rightsStatements([rec('a', 'editorial', { territory: '香港' }), rec('b', 'introduction', { territory: '全球' })], ctx).filter((l) => l.includes('©'))).toHaveLength(2);
    });
    it('公有領域原著不產生原著著作權聲明', () => {
        const out = rightsStatements([
            { ...emptyRightsRecord('pd', 'original-work'), status: 'public-domain', jurisdiction: 'HK', basis: 'x', confirmed: true },
            rec('bad', 'original-work', { holder: '王亞南', year: '1948' }),
        ], { ...ctx, draft: true });
        expect(out.join('\n')).not.toContain('王亞南');
    });
});
describe('新舊權利資料衝突', () => {
    /** 使用者情境：原著已設為公有領域，但舊版作品權利人仍有值。 */
    function conflicted() {
        const p = caseE();
        Object.assign(p.content.colophon.rights, { workHolder: '王亞南', workYear: '1948' });
        return p;
    }
    it('有衝突時阻擋輸出，舊欄位不出現在聲明中', () => {
        const p = conflicted();
        const rights = p.content.colophon.rights;
        expect(legacyPdConflict(rights)).toBe(true);
        expect(rightsConflicts(rights.records, rights)).toHaveLength(1);
        expect(publishingOutputErrors(p.content.colophon).join()).toContain('衝突');
        expect(checkContributors(p).some((f) => f.id === 'rights-conflict')).toBe(true);
        expect(colophonText(p).notice).not.toContain('© 1948');
        expect(colophonText(p).notice).not.toMatch(/©[^\n]*王亞南/);
        expect(colophonText(p, 0, 'epub').notice).not.toContain('© 1948');
    });
    it('停用：衝突解除，原值保留，貢獻者與新版紀錄不變', () => {
        const p = conflicted();
        const before = JSON.stringify({ c: p.content.contributors, r: p.content.colophon.rights.records });
        p.content.colophon.rights = disableLegacyRights(p.content.colophon.rights);
        const rights = p.content.colophon.rights;
        expect(legacyRightsState(rights)).toBe('disabled');
        expect(rights.workHolder).toBe('王亞南');
        expect(rightsConflicts(rights.records, rights)).toEqual([]);
        expect(publishingOutputErrors(p.content.colophon)).toEqual([]);
        expect(JSON.stringify({ c: p.content.contributors, r: rights.records })).toBe(before);
        p.content.colophon.rights = enableLegacyRights(rights);
        expect(legacyPdConflict(p.content.colophon.rights)).toBe(true);
    });
    it('清除：舊欄位清空並保留備份，可恢復；存檔後備份仍在', () => {
        const p = conflicted();
        p.content.colophon.rights = clearLegacyRights(p.content.colophon.rights, '2026-12-06T00:00:00Z');
        expect(p.content.colophon.rights.workHolder).toBe('');
        expect(legacyRightsState(p.content.colophon.rights)).toBe('cleared');
        const back = parseProject(serializeProject(p));
        expect(back.content.colophon.rights.legacyBackup).toMatchObject({ workHolder: '王亞南', workYear: '1948', action: 'cleared' });
        back.content.colophon.rights = restoreLegacyRights(back.content.colophon.rights);
        expect(back.content.colophon.rights.workHolder).toBe('王亞南');
    });
    it('遷移：原著為公有領域時不可遷移成原著著作權；遷移到其他範圍且未確認', () => {
        const p = conflicted();
        const rights = p.content.colophon.rights;
        expect(legacyWorkScopes(rights.records)).not.toContain('original-work');
        expect(() => migrateLegacyRights(rights, { workScope: 'original-work', years: { work: '2027', edition: '2027' }, now: 'x', newId: id })).toThrow();
        const next = migrateLegacyRights(rights, { workScope: 'editorial', years: { work: '2027', edition: '2027' }, now: 'x', newId: id });
        expect(next.records).toHaveLength(rights.records.length + 1);
        expect(next.records.at(-1)).toMatchObject({ scope: 'editorial', holder: '王亞南', confirmed: false });
        expect(next.workHolder).toBe('');
        expect(next.legacyBackup?.action).toBe('migrated');
    });
    it('未衝突的舊資料：不阻擋輸出，但列為待處理', () => {
        const p = caseE();
        p.content.colophon.rights.records = p.content.colophon.rights.records.filter((r) => r.scope !== 'original-work');
        Object.assign(p.content.colophon.rights, { workHolder: '宋成文' });
        expect(publishingOutputErrors(p.content.colophon)).toEqual([]);
        expect(publishingIssues(p.content.colophon).join()).toContain('權利紀錄');
        expect(checkContributors(p).some((f) => f.id === 'rights-legacy')).toBe(true);
    });
    it('歷史項目（標準保留權利）：舊欄位照舊印出，遷移不改變成品', () => {
        const p = parseProject(JSON.stringify(caseJLegacy()));
        expect(p.content.colophon.rights.workHolder).toBe('宋成文');
        expect(activeLegacyRights(p.content.colophon.rights).workHolder).toBe('宋成文');
        expect(colophonText(p).notice).toContain('宋成文');
        // 停用後即使在標準模式也不再印出
        p.content.colophon.rights = disableLegacyRights(p.content.colophon.rights);
        expect(colophonText(p).notice).not.toContain('© 2026 宋成文');
    });
});
describe('介面文字支援全部正式語言', () => {
    it('舊版權利與智能配置字典齊全', () => {
        for (const lang of CORE_LANGUAGES) {
            for (const [k, v] of Object.entries(LEGACY_RIGHTS_STRINGS[lang]))
                expect(v, `${lang}.${k}`).toBeTruthy();
            for (const [k, v] of Object.entries(SMART_RIGHTS_STRINGS[lang]))
                expect(typeof v === 'function' ? v(1, 1, 1) : v, `${lang}.${k}`).toBeTruthy();
        }
    });
});
