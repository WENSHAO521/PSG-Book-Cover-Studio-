import { describe, expect, it } from 'vitest';
import { checkContributors } from '../src/core/contributorChecks';
import { colophonText } from '../src/core/colophon';
import { colophonTerms } from '../src/core/colophonTerms';
import { creditLines } from '../src/core/contributors';
import { ALL_LANGUAGES, CORE_LANGUAGES, EXTENDED_LANGUAGES, LANGUAGES } from '../src/core/languages';
import { bibCsv, onix } from '../src/core/metadata';
import { bookOf, parseProject, serializeProject } from '../src/core/project';
import { publishingOutputErrors } from '../src/core/publishingRules';
import { coverTextFromBook } from '../src/cover/engine/text';
import { caseA, caseB, caseC, caseD, caseE, caseF, caseG, caseH, caseI, caseJLegacy } from './fixtures/contributor-cases';
const cover = (p, v = 0) => creditLines(p.content.contributors, { placement: 'cover', lang: 'zh-Hant', volumeId: bookOf(p, v).volumeId, settings: p.content.credits }).map((l) => l.text);
const rowsOf = (p) => Object.fromEntries(colophonText(p).rows);
describe('案例 A：單作者專著', () => {
    it('封面「著」、標準保留權利聲明', () => {
        const p = caseA();
        expect(cover(p)).toEqual(['陳立言　著']);
        expect(colophonText(p).notice).toContain('© 2027 陳立言');
        expect(onix([p], 'P')).toContain('<ContributorRole>A01</ContributorRole>');
    });
});
describe('案例 B：多人編著', () => {
    it('相同角色合併為一行', () => {
        // 封面姓名之間用全形空格（沿用既有封面排法），版權頁用逗號
        expect(cover(caseB())).toEqual(['甲一　乙二　丙三　編著']);
        expect(rowsOf(caseB())['編著者']).toBe('甲一，乙二，丙三');
    });
});
describe('案例 C：主編論文集', () => {
    it('主編、副主編分行；篇章作者不進封面，但收錄在 CSV', () => {
        const p = caseC();
        expect(cover(p)).toEqual(['林主編　主編', '何副編　副主編']);
        expect(cover(p).join()).not.toContain('章作者');
        expect(bibCsv([p])).toContain('章作者');
    });
});
describe('案例 D：翻譯著作', () => {
    it('原著作者用中文譯名、譯者與譯註者分行；ONIX 角色與原著語言', () => {
        const p = caseD();
        expect(cover(p)).toEqual(['詹姆斯・斯科特　著', '王譯者　譯', '李註者　譯註']);
        const x = onix([p], 'P');
        expect(x).toContain('<ContributorRole>B06</ContributorRole>');
        expect(x).toContain('<KeyNames>Scott</KeyNames>');
        expect(x).toMatch(/<LanguageRole>02<\/LanguageRole><LanguageCode>eng<\/LanguageCode>/);
        expect(x).toContain('Seeing Like a State');
    });
    it('原著授權與翻譯著作權分開聲明，譯者不被列為原著權利人', () => {
        const n = colophonText(caseD()).notice;
        expect(n).toContain('Yale University Press');
        expect(n).toContain('王譯者');
        expect(publishingOutputErrors(caseD().content.colophon)).toEqual([]);
    });
});
describe('案例 E：學術經典整理重刊', () => {
    it('封面「王亞南　著／宋成文　整理、導讀」，書脊可只印王亞南', () => {
        const p = caseE();
        expect(cover(p)).toEqual(['王亞南　著', '宋成文　整理、導讀']);
        const t = coverTextFromBook(bookOf(p));
        expect(t.spineAuthors).toEqual(['王亞南']);
        expect(t.authors).toContain('王亞南');
    });
    it('宋成文不被當作原著共同作者；ONIX 原著作者 A01，整理 B18、導讀 A24', () => {
        const x = onix([caseE()], 'P');
        const song = x.split('<Contributor>').find((s) => s.includes('宋成文'));
        expect(song).not.toContain('<ContributorRole>A01</ContributorRole>');
        expect(song).toContain('<ContributorRole>A24</ContributorRole>');
        expect(song).toContain('<ContributorRole>B18</ContributorRole>');
    });
    it('版權頁分列原著、整理導讀與各項權利；不以新版名義主張原著著作權', () => {
        const p = caseE();
        const rows = rowsOf(p);
        expect(rows['原著作者']).toBe('王亞南');
        expect(rows['原著初版']).toBe('1948');
        expect(Object.entries(rows).some(([k, v]) => k.includes('整理') && v === '宋成文')).toBe(true);
        const n = colophonText(p).notice;
        expect(n).toContain('公有領域');
        expect(n).toContain('© 2027 宋成文');
        expect(n).toContain('全景學術集團有限公司');
        expect(n).toContain('不對公有領域原著主張');
        expect(n).not.toMatch(/©[^\n]*王亞南/);
        expect(publishingOutputErrors(p.content.colophon)).toEqual([]);
    });
    it('未確認的公有領域紀錄阻止正式輸出，草稿標示待核查', () => {
        const p = caseE();
        p.content.colophon.rights.records[0].confirmed = false;
        expect(publishingOutputErrors(p.content.colophon).join()).toContain('權利紀錄');
        expect(checkContributors(p).some((f) => f.id === 'rights-unconfirmed' && f.severity === 'error')).toBe(true);
        expect(colophonText(p, 0, 'print', true).notice).toContain('待核查');
        expect(colophonText(p).notice).not.toContain('原著在');
    });
    it('公有領域缺地區或依據不能確認', () => {
        const p = caseE();
        p.content.colophon.rights.records[0].jurisdiction = '';
        expect(checkContributors(p).find((f) => f.id === 'rights-unconfirmed')?.detail).toContain('地區');
    });
});
describe('案例 F：開放獲取', () => {
    it('CC 授權只適用正文，第三方材料保留權利', () => {
        const n = colophonText(caseF()).notice;
        expect(n).toContain('本書正文採用 Creative Commons BY 4.0');
        expect(n).toContain('https://creativecommons.org/licenses/by/4.0/');
        expect(n).toContain('權利由某博物館保留');
        // 沒有未開放授權的內容，就不加整體「保留權利」聲明
        expect(n).not.toContain('不得複製');
        expect(n).toMatch(/第五章圖 5\.1/);
    });
});
describe('案例 G：多語言', () => {
    it('七種核心語言都有完整角色詞與版權頁詞典', () => {
        for (const lang of CORE_LANGUAGES) {
            expect(colophonTerms(lang).missing, lang).toEqual([]);
            const lines = creditLines(caseG().content.contributors, { placement: 'cover', lang });
            expect(lines.length, lang).toBe(2);
            expect(lines.every((l) => l.text.trim()), lang).toBe(true);
        }
    });
    it('規格示例署名', () => {
        const c = caseG().content.contributors;
        const at = (lang) => creditLines(c, { placement: 'cover', lang }).map((l) => l.text);
        expect(at('zh-Hans')).toEqual(['王亚南　著', '宋成文　整理、导读']);
        expect(at('en')).toEqual(['Wang Yanan', 'Edited and introduced by Song Chengwen']);
        expect(at('ja')).toEqual(['王亜南 著', '宋成文 整理・解説']);
        expect(at('ko')).toEqual(['왕야난 지음', '쑹청원 정리·해제']);
        expect(at('de')).toEqual(['Wang Yanan', 'Textredaktion und Einführung von Song Chengwen']);
        expect(at('fr')).toEqual(['Wang Yanan', 'Texte établi et présenté par Song Chengwen']);
    });
    it('擴展語言標為實驗性，缺字詞會列出；RTL 語言方向正確', () => {
        for (const lang of EXTENDED_LANGUAGES)
            expect(LANGUAGES[lang].support.colophon, lang).toBe('experimental');
        for (const lang of ['ar', 'fa', 'he']) {
            expect(LANGUAGES[lang].dir).toBe('rtl');
            const l = creditLines(caseG().content.contributors, { placement: 'cover', lang });
            expect(l.every((x) => x.dir === 'rtl'), lang).toBe(true);
        }
        expect(ALL_LANGUAGES).toHaveLength(20);
    });
    it('雙語版權頁：第二語言段落獨立，自訂聲明不翻譯', () => {
        const p = caseG();
        p.content.colophon.language2 = 'en';
        const t = colophonText(p);
        expect(t.second?.lang).toBe('en');
        expect(t.second?.notice).toContain('public domain');
        expect(t.second?.rows.some(([k]) => k === 'Original author')).toBe(true);
    });
    it('ONIX 書籍語言取自正文語言', () => {
        const p = caseG();
        p.content.colophon.followBook = false;
        p.content.colophon.language = 'en';
        expect(onix([p], 'P')).toMatch(/<LanguageRole>01<\/LanguageRole><LanguageCode>chi<\/LanguageCode>/);
    });
});
describe('案例 H：機構著作', () => {
    it('機構在前，ONIX 用 CorporateName', () => {
        const p = caseH();
        expect(cover(p)[0]).toBe('全景發展研究院　著');
        expect(onix([p], 'P')).toContain('<CorporateName>全景發展研究院</CorporateName>');
    });
});
describe('案例 I：多卷本', () => {
    it('各冊封面只列自己的作者；總主編（叢書主編）每冊版權頁都有', () => {
        const p = caseI();
        const up = cover(p, 0).join('|');
        const down = cover(p, 1).join('|');
        expect(up).toContain('上冊作者');
        expect(up).not.toContain('下冊作者');
        expect(down).toContain('下冊作者');
        expect(down).not.toContain('上冊作者');
        for (const v of [0, 1])
            expect(Object.fromEntries(colophonText(p, v).rows)['叢書主編']).toBe('總主編');
    });
});
describe('案例 J：舊資料遷移', () => {
    it('保留 ID、姓名、簡介、順序；「等编著」印出不變；權利未自動確認', () => {
        const legacy = caseJLegacy();
        const p = parseProject(legacy);
        expect(p.dataVersion).toBe(2);
        expect(p.content.contributors.map((c) => [c.id, c.name, c.bio])).toEqual([
            ['old-1', '宋成文', '宋成文，学者。'], ['old-2', '吴梦舟', ''], ['old-3', '王昕萌', '简介三'],
        ]);
        expect(creditLines(p.content.contributors, { placement: 'cover', lang: 'zh-Hans' }).map((l) => l.text)).toEqual(['宋成文　吴梦舟　王昕萌　等编著']);
        expect(p.content.colophon.rights.workConfirmed).toBe(false);
        expect(p.content.colophon.rights.workHolder).toBe('宋成文');
    });
    it('認不出的著作方式保留原文並標為待確認，阻擋品質檢查', () => {
        const legacy = caseJLegacy();
        legacy.content.authorRole = '口述';
        const p = parseProject(legacy);
        expect(p.content.contributors[0].roles[0]).toMatchObject({ role: 'custom', legacy: '口述', review: true });
        expect(checkContributors(p).some((f) => f.id === 'ctb-review' && f.severity === 'error')).toBe(true);
    });
    it('遷移可重複執行：存檔再讀不改變資料', () => {
        const once = parseProject(caseJLegacy());
        const twice = parseProject(serializeProject(once));
        expect(twice.content.contributors).toEqual(once.content.contributors);
        expect(twice.content.credits).toEqual(once.content.credits);
    });
});
