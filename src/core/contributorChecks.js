import { COMPLIANCE_AREAS, isbnCompliance, rightsCompliance } from './compliance';
import { mod112Ok } from './identifiers';
import { displayName, needsLocalName, onixCodes, rolesAt } from './contributors';
import { LANGUAGES, languageLabel } from './languages';
import { bookLang, bookOf, colophonLang, creditLang } from './project';
import { highRisk, recordIssues, rightsConflicts, SCOPE_LABELS } from './rights';
import { legacyPdConflict, legacyRightsState, legacyRightsStrings } from './legacyRights';
/**
 * 貢獻者與權利的出版品質閘門（PSG Contributor & Rights 1.0 §十九）。
 * error：正式出版前必須處理；warning：請人工核對；pass：檢查通過。
 * 這裡只檢查資料，不自動確認任何權利或姓名。
 */
export { mod112Ok } from './identifiers';
const ORCID = /^(https:\/\/orcid\.org\/)?\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/i;
const ISNI = /^\d{15}[\dX]$/i;
const nameOf = (c, lang) => displayName(c, lang) || '（未命名）';
export function checkContributors(p, volume = 0) {
    const out = [];
    const book = bookOf(p, volume);
    const c = p.content;
    const list = c.contributors;
    const bl = bookLang(book);
    if (!list.length)
        return out;
    const unnamed = list.filter((x) => !x.name.trim());
    if (unnamed.length)
        out.push({ id: 'ctb-name', severity: 'error', title: `${unnamed.length} 位貢獻者沒有姓名`, detail: '請填寫姓名或刪除空白的貢獻者。', field: 'authors' });
    const review = list.filter((x) => x.roles.some((r) => r.review));
    if (review.length)
        out.push({
            id: 'ctb-review', severity: 'error', title: '有角色來自舊資料、尚未確認',
            detail: `${review.map((x) => `${nameOf(x, bl)}（原「${x.roles.find((r) => r.review)?.legacy ?? ''}」）`).join('、')}：請在「作者與貢獻者」選擇正確角色或按「確認」。`, field: 'authors',
        });
    const customEmpty = list.filter((x) => x.roles.some((r) => r.role === 'custom' && !Object.values(r.labels ?? {}).some((t) => t?.trim()) && !r.legacy));
    if (customEmpty.length)
        out.push({ id: 'ctb-custom', severity: 'warning', title: '自訂角色沒有名稱', detail: `${customEmpty.map((x) => nameOf(x, bl)).join('、')}的自訂角色沒有名稱，署名裡不會出現角色。`, field: 'authors' });
    // 印刷位置的署名語言需要對應語言的姓名（不自動翻譯）
    const langs = new Set([creditLang(c, bl, 'cover'), creditLang(c, bl, 'spine'), creditLang(c, bl, 'titlePage'), colophonLang(p)]);
    if (c.credits?.coverLang2)
        langs.add(c.credits.coverLang2);
    if (c.colophon.language2)
        langs.add(c.colophon.language2);
    for (const lang of langs) {
        const missing = list.filter((x) => x.name.trim() && needsLocalName(x, lang) && (rolesAt(x, 'cover').length || rolesAt(x, 'colophon').length));
        if (missing.length)
            out.push({
                id: 'ctb-local-' + lang, severity: 'warning', title: `${languageLabel(lang)}署名缺少對應姓名`,
                detail: `${missing.map((x) => x.name.trim()).join('、')}沒有${LANGUAGES[lang].name}寫法，會照原始姓名印出。請在「多語言姓名」填寫或確認。`, field: 'authors',
            });
        if (LANGUAGES[lang].support.cover === 'experimental' || LANGUAGES[lang].support.colophon === 'experimental')
            out.push({
                id: 'ctb-exp-' + lang, severity: 'warning', title: `${languageLabel(lang)}為實驗性支援`,
                detail: '角色詞與版權頁用語可能以英文補足，正式出版前請由熟悉該語言的人員核對。', field: 'authors',
            });
    }
    const badIds = list.filter((x) => (x.orcid?.trim() && !(ORCID.test(x.orcid.trim()) && mod112Ok(x.orcid.trim()))) || (x.isni?.trim() && !(ISNI.test(x.isni.replace(/\s/g, '')) && mod112Ok(x.isni))));
    if (badIds.length)
        out.push({ id: 'ctb-ids', severity: 'warning', title: 'ORCID 或 ISNI 格式有誤', detail: `${badIds.map((x) => nameOf(x, bl)).join('、')}：識別碼格式或校驗位不正確，ONIX 不會輸出。`, field: 'authors' });
    const noOnix = list.filter((x) => x.name.trim() && rolesAt(x, 'onix').length && !rolesAt(x, 'onix').some((r) => onixCodes(r).length));
    if (noOnix.length)
        out.push({ id: 'ctb-onix', severity: 'warning', title: '部分貢獻者沒有 ONIX 角色代碼', detail: `${noOnix.map((x) => nameOf(x, bl)).join('、')}的角色在 ONIX List 17 沒有精確對應，ONIX 書目不會收錄（不虛構代碼）。`, field: 'authors' });
    const rights = c.colophon.rights;
    if (rights.mode === 'records' && c.colophon.jurisdiction !== 'legacy') {
        const records = rights.records ?? [];
        if (!records.length)
            out.push({ id: 'rights-empty', severity: 'error', title: '尚未建立權利紀錄', detail: '版權聲明方式為「依權利紀錄生成」，但沒有任何紀錄。', field: 'colophon.rights.mode' });
        const risky = records.filter(highRisk);
        if (risky.length)
            out.push({
                id: 'rights-unconfirmed', severity: 'error', title: `${risky.length} 筆權利紀錄未確認或資料不全`,
                detail: risky.map((r) => recordIssues(r)[0] ?? `${SCOPE_LABELS[r.scope]}：尚未人工確認。`).join(' '), field: 'colophon.rights.mode',
            });
        const conflicts = rightsConflicts(records, rights);
        if (conflicts.length)
            out.push({ id: 'rights-conflict', severity: 'error', title: '權利紀錄互相矛盾', detail: conflicts.join(' '), field: 'colophon.rights.mode' });
        if (legacyRightsState(rights) === 'pending' && !legacyPdConflict(rights))
            out.push({
                id: 'rights-legacy', severity: 'warning', title: legacyRightsStrings().title, detail: legacyRightsStrings().pending, field: 'colophon.rights.mode',
            });
        // 出版類型、發行地區、公有領域依據等交叉驗證（與版權頁「出版合規檢查」同一份規則）
        rightsCompliance(p, 'print').filter((x) => x.level !== 'info').forEach((x, i) => out.push({
            id: 'rights-compliance-' + i, severity: x.level === 'error' ? 'error' : 'warning', title: '版權頁合規：' + COMPLIANCE_AREAS[x.area], detail: x.message, field: 'colophon',
        }));
        if (!risky.length && !conflicts.length && records.length)
            out.push({ id: 'rights-records', severity: 'pass', title: '權利紀錄已逐筆確認', detail: `${records.length} 筆紀錄都已人工確認。`, field: 'colophon.rights.mode' });
    }
    isbnCompliance(p, undefined, volume).filter((x) => x.level !== 'info' && !/格式或校驗碼有誤|同時用於/.test(x.message)).forEach((x, i) => out.push({
        // 封面品質檢查只提示；版權頁、正文 PDF 與 EPUB 的正式輸出由 formalOutputErrors 阻擋
        id: 'isbn-assignment-' + i, severity: 'warning', title: x.level === 'error' ? 'ISBN 尚未確認正式獲配' : 'ISBN 書目歸屬待核對', detail: x.message, field: 'colophon',
    }));
    if (c.original?.firstPublished.trim() && !c.original.firstPublishedConfirmed)
        out.push({
            id: 'original-year', severity: 'warning', title: '原著首次出版年份未核對', detail: '請核對原始文獻後在「原著與版本歷史」勾選確認。', field: 'colophon',
        });
    if (!out.some((f) => f.severity !== 'pass'))
        out.unshift({ id: 'ctb-ok', severity: 'pass', title: '貢獻者資料完整', detail: `${list.length} 位貢獻者都有姓名與確定的角色。`, field: 'authors' });
    return out;
}
