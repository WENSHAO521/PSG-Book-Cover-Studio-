import { fieldLabel, hiddenEssentials } from './colophonFields';
import { PUBLICATION_TYPE_LABELS, PD_BASES, recordCovers, recordRegions, rightsRecordsForPdf, SCOPE_LABELS, type PublicationType, type RightsScope } from './rights';
import { assignmentReady, isbnAssignmentFor, isbnAssignmentStatus, isbnDigits, isbnGroup, isbnUses, validateIsbn, type IsbnUse } from './isbn';
import { publishingOutputErrors } from './publishingRules';
import { legalProfile } from './jurisdictionLaw';
import { coversMedium, marketsOf } from './rightsRegions';
import { smartRightsProposals, staleRightsRecords } from './smartRights';
import { copyrightDefaults } from './colophon';
import { bibliographicTitle, volumeName } from './project';
import { colophonTerms, regionName } from './colophonTerms';
import type { RoleId } from './roles';
import type { Project } from './types';
import { fontUsages } from './fontChecks';
import { isOnlineFontId } from './onlineFontIdentity';

/**
 * 出版合規檢查（PSG Smart Colophon 2.0）。
 *
 * 一份報告同時供「出版合規檢查」面板、版權頁複製與列印、正文 PDF、EPUB 使用：
 * error 會阻擋正式輸出；warn 與 info 只提示。檢查只依使用者填寫的資料，不替使用者判定任何權利。
 */

export type ComplianceLevel = 'error' | 'warn' | 'info';
export type ComplianceArea = 'type' | 'rights' | 'market' | 'public-domain' | 'isbn' | 'output';

export interface ComplianceItem {
  level: ComplianceLevel;
  area: ComplianceArea;
  message: string;
  recordId?: string;
  isbn?: string;
}

export const COMPLIANCE_AREAS: Record<ComplianceArea, string> = {
  type: '出版類型', rights: '權利紀錄', market: '發行地區', 'public-domain': '公有領域', isbn: 'ISBN', output: '輸出設定',
};

/** 有「原著」的出版類型：原著與新增內容的權利必須分範圍記錄。 */
export const TYPES_WITH_ORIGINAL: PublicationType[] = ['translation', 'revised', 'reprint', 'critical-edition', 'annotated', 'facsimile'];

/** 各出版類型必須有的權利範圍。 */
export const REQUIRED_SCOPES: Record<PublicationType, RightsScope[]> = {
  original: ['original-work'], translation: ['original-work', 'translation'], revised: ['original-work', 'revision'],
  reprint: ['original-work'], 'critical-edition': ['original-work', 'editorial'], annotated: ['original-work', 'annotation'],
  facsimile: ['original-work'], composite: [], 'open-access': ['original-work'],
};

/** 貢獻者角色 → 必須記錄權利的範圍（error：翻譯；其餘 warn）。 */
const ROLE_SCOPES: { roles: RoleId[]; scope: RightsScope; level: ComplianceLevel }[] = [
  { roles: ['translator', 'co-translator', 'translator-editor'], scope: 'translation', level: 'error' },
  { roles: ['collator', 'textual-critic', 'punctuator', 'annotating-editor'], scope: 'editorial', level: 'warn' },
  { roles: ['annotator', 'translator-annotator'], scope: 'annotation', level: 'warn' },
  { roles: ['introduction', 'commentary'], scope: 'introduction', level: 'warn' },
  { roles: ['reviser', 'translation-reviser'], scope: 'revision', level: 'warn' },
];

const norm = (s: string) => s.replace(/[\s\u3000·・.,，、()（）]/g, '').toLowerCase();

function isbnUseLabel(p: Project, use: IsbnUse): string {
  const vol = use.volumeIndex !== undefined && p.volumes.length > 1 ? volumeName(p, use.volumeIndex) + ' ' : '';
  return use.product === 'set' ? '全套' : vol + (use.product === 'epub' ? 'EPUB' : use.product === 'pdf' ? 'PDF' : '印刷版');
}

/** ISBN：格式、重複、正式獲配、書目歸屬。 */
export function isbnCompliance(p: Project, medium?: 'print' | 'epub' | 'pdf', volume?: number): ComplianceItem[] {
  const col = p.content.colophon;
  const legacy = col.jurisdiction === 'legacy';
  const records = col.isbnRecords;
  const all = isbnUses(p);
  const uses = all
    .filter((u) => !medium || (medium === 'print' ? u.product === 'print' || u.product === 'set' : u.product === medium))
    // 只輸出某一冊時，只檢查該冊（與全套）書號
    .filter((u) => volume === undefined || u.volumeIndex === undefined || u.volumeIndex === volume);
  const out: ComplianceItem[] = [];
  const publisher = col.rights.publisher.trim() || copyrightDefaults(p).publisher;
  for (const use of uses) {
    const label = isbnUseLabel(p, use);
    const v = validateIsbn(use.raw);
    if (v.status !== 'valid') {
      out.push({ level: 'error', area: 'isbn', isbn: use.digits, message: `${label}書號 ${use.raw.trim()} 格式或校驗碼有誤。` });
      continue;
    }
    if (all.some((o) => o !== use && o.digits === use.digits)) {
      out.push({ level: 'error', area: 'isbn', isbn: use.digits, message: `書號 ${use.raw.trim()} 同時用於多個出版形式或分冊；每個出版形式須獨立編配。` });
    }
    const status = isbnAssignmentStatus(records, use);
    const a = isbnAssignmentFor(records, use);
    if (status === 'format-valid') {
      out.push({ level: legacy ? 'warn' : 'error', area: 'isbn', isbn: use.digits, message: `${label}書號 ${use.raw.trim()} 格式有效，但尚未確認正式獲配（請記錄編配機構與獲配資料並確認）。` });
    } else if (status === 'mismatch' && a) {
      out.push({ level: 'error', area: 'isbn', isbn: use.digits, message: `書號 ${use.raw.trim()} 登記的出版形式或分冊與現在的用途（${label}）不符。` });
    }
    if (a?.confirmed && assignmentReady(a)) {
      if (publisher && norm(a.registrant) !== norm(publisher)) {
        out.push({ level: 'warn', area: 'isbn', isbn: use.digits, message: `書號 ${use.raw.trim()} 登記的出版者「${a.registrant}」與版權頁出版者「${publisher}」不同，請核對書目歸屬。` });
      }
      const title = bibliographicTitle(p.content, p.name);
      if (a.title.trim() && !norm(title).includes(norm(a.title)) && !norm(a.title).includes(norm(title))) {
        out.push({ level: 'warn', area: 'isbn', isbn: use.digits, message: `書號 ${use.raw.trim()} 登記書名「${a.title}」與目前書名「${title}」不同，請確認書號仍屬本書。` });
      }
    }
    const group = isbnGroup(use.digits);
    if (!legacy && group?.region && legalProfile(col.jurisdiction) && group.region !== col.jurisdiction) {
      out.push({ level: 'info', area: 'isbn', isbn: use.digits, message: `書號 ${use.raw.trim()} 屬「${group.label}」組區，與出版法域不同；請確認編配機構。` });
    }
  }
  return out;
}

/** 權利紀錄的完整性、出版類型、發行地區與公有領域交叉驗證。 */
export function rightsCompliance(p: Project, medium: 'print' | 'epub' | 'pdf' = 'print', today = new Date().toISOString().slice(0, 10)): ComplianceItem[] {
  const col = p.content.colophon;
  const rights = col.rights;
  const legacy = col.jurisdiction === 'legacy';
  const type = rights.publicationType;
  const out: ComplianceItem[] = [];
  const terms = colophonTerms('zh-Hant');
  const name = (region: string) => regionName(terms, region) || region;
  if (type && !legacy) {
    if (TYPES_WITH_ORIGINAL.includes(type) && rights.mode !== 'records') {
      out.push({ level: 'error', area: 'type', message: `「${PUBLICATION_TYPE_LABELS[type]}」須分範圍聲明原著與新增內容的權利：版權聲明方式請選「依權利紀錄生成」。` });
    }
    if (type === 'open-access' && rights.mode !== 'records' && rights.mode !== 'cc') {
      out.push({ level: 'error', area: 'type', message: '開放獲取出版物須採用 Creative Commons 授權或依權利紀錄生成。' });
    }
  }
  if (rights.mode !== 'records') return out;
  const rightsMedium = medium === 'pdf' ? 'epub' : medium;
  const source = rights.records ?? [];
  const records = (medium === 'pdf' ? rightsRecordsForPdf(source) : source).filter((r) => coversMedium(r.medium, rightsMedium));
  const active = records.filter((r) => r.status !== 'not-applicable');
  const has = (scope: RightsScope) => active.some((r) => r.scope === scope);
  const media = medium === 'print' ? '' : medium === 'pdf' ? '（PDF 電子版）' : '（EPUB 電子版）';
  if (type) {
    for (const scope of REQUIRED_SCOPES[type]) {
      if (!has(scope)) out.push({ level: 'error', area: 'type', message: `「${PUBLICATION_TYPE_LABELS[type]}」缺少「${SCOPE_LABELS[scope]}」的權利紀錄${media}。` });
    }
  }
  const roles = new Set(p.content.contributors.flatMap((c) => c.roles.filter((r) => !r.review && r.role !== 'custom').map((r) => r.role as RoleId)));
  for (const rule of ROLE_SCOPES) {
    if (rule.roles.some((r) => roles.has(r)) && !has(rule.scope) && !(type && REQUIRED_SCOPES[type].includes(rule.scope))) {
      out.push({ level: rule.level, area: 'rights', message: `貢獻者名單有相關角色，但沒有「${SCOPE_LABELS[rule.scope]}」的權利紀錄${media}。` });
    }
  }
  const originals = active.filter((r) => r.scope === 'original-work');
  if (type === 'original' && originals.some((r) => r.status === 'public-domain')) {
    out.push({ level: 'error', area: 'type', message: '原創著作的正文不應標為公有領域；如屬舊作重刊或整理，請更改出版類型。' });
  }
  if (type && TYPES_WITH_ORIGINAL.includes(type)) {
    for (const r of originals.filter((x) => x.status === 'copyright' || x.status === 'cc')) {
      out.push({ level: 'warn', area: 'rights', recordId: r.id, message: `「${PUBLICATION_TYPE_LABELS[type]}」的原著標為受著作權保護：請確認已取得授權（改為「經授權使用」並記錄授權依據），或原著在該地區屬公有領域。` });
    }
  }
  if (type === 'open-access' && !active.some((r) => r.status === 'cc' || r.status === 'cc0')) {
    out.push({ level: 'error', area: 'type', message: '開放獲取出版物至少須有一筆 Creative Commons 授權或 CC0 紀錄。' });
  }
  // 發行地區 × 原著權利：每個發行地區都要有涵蓋它的原著紀錄
  const markets = marketsOf(col);
  if (type && TYPES_WITH_ORIGINAL.includes(type)) {
    for (const m of markets) {
      if (!originals.some((r) => recordCovers(r, m))) {
        out.push({ level: 'error', area: 'market', message: `原著在發行地區「${name(m)}」的權利狀態沒有紀錄${media}；同一原著在不同法域可能狀態不同，請逐一記錄。` });
      }
    }
  }
  for (const r of active) {
    if (r.status === 'licensed' && r.end && r.end < today) {
      out.push({ level: 'error', area: 'rights', recordId: r.id, message: `「${SCOPE_LABELS[r.scope]}」的授權已於 ${r.end} 屆滿。` });
    } else if (r.status === 'licensed' && r.start && r.start > today) {
      out.push({ level: 'warn', area: 'rights', recordId: r.id, message: `「${SCOPE_LABELS[r.scope]}」的授權自 ${r.start} 起生效。` });
    }
    const regions = recordRegions(r);
    if (regions.other.length) {
      out.push({ level: 'warn', area: 'rights', recordId: r.id, message: `「${SCOPE_LABELS[r.scope]}」的適用地區「${regions.other.join('、')}」無法辨識為法域，請改用法域代碼（例如 HK、CN、US）。` });
    }
    if (r.status === 'public-domain') {
      if (!r.pdBasis) out.push({ level: 'warn', area: 'public-domain', recordId: r.id, message: `「${SCOPE_LABELS[r.scope]}」的公有領域依據類別未選（${PD_BASES.map((b) => b.label.replace(/（.*/, '')).join('／')}）。` });
      if (!r.verified) out.push({ level: 'warn', area: 'public-domain', recordId: r.id, message: `「${SCOPE_LABELS[r.scope]}」的公有領域認定未記錄核查日期。` });
      for (const id of regions.ids) {
        if (markets.length && !markets.includes(id)) out.push({ level: 'info', area: 'public-domain', recordId: r.id, message: `公有領域紀錄的地區「${name(id)}」不在發行地區內，不影響本版發行。` });
      }
    }
  }
  const stale = staleRightsRecords(rights.records ?? [], smartRightsProposals(p), col.jurisdiction);
  for (const x of stale) {
    const r = (rights.records ?? []).find((y) => y.id === x.id)!;
    const typography = r.scope === 'typography';
    // 會印在版權頁上的排印編排權利屬於自創法律概念：阻擋輸出
    out.push({ level: typography && r.status !== 'pending' && r.status !== 'not-applicable' && records.some(x=>x.id===r.id) ? 'error' : 'warn', area: 'rights', recordId: x.id, message: `「${SCOPE_LABELS[r.scope]}」：${x.reason}` });
  }
  if (type === 'critical-edition' && (col.jurisdiction === 'DE' || markets.includes('DE'))) {
    const se = legalProfile('DE')!.scholarlyEdition!;
    out.push({ level: 'info', area: 'market', message: `德國對公有領域文本的學術整理版本另設保護（${se.source.name} ${se.source.provision}，${se.years} 年）；如適用，請另立權利紀錄並寫明依據。` });
  }
  return out;
}

/** 完整報告（版權頁頁面用）：印刷版與 EPUB 的檢查合併，重複訊息只列一次。 */
export function complianceReport(p: Project, medium?: 'print' | 'epub' | 'pdf', volume?: number): ComplianceItem[] {
  const media: ('print' | 'epub' | 'pdf')[] = medium ? [medium] : ['print', 'epub', 'pdf'];
  const items: ComplianceItem[] = [];
  const hasEpub = p.volumes.some((v) => v.epubIsbn?.trim());
  const hasPdf = p.volumes.some((v) => v.pdfIsbn?.trim() || v.pdfPrice?.trim()) || p.content.colophon.rights.editionPdfConfirmed === true || (p.content.colophon.rights.records ?? []).some(r=>r.scope==='typography' && r.medium==='print' && r.includePdf===true);
  for (const m of media) {
    if (m === 'epub' && !medium && !hasEpub && !(p.content.colophon.rights.records ?? []).some((r) => r.medium === 'epub')) continue;
    if (m === 'pdf' && !medium && !hasPdf) continue;
    items.push(...publishingOutputErrors(p.content.colophon, m).map((message): ComplianceItem => ({ level: 'error', area: 'output', message: m !== 'print' && !medium ? message + '（' + m.toUpperCase() + '）' : message })));
    items.push(...rightsCompliance(p, m));
  }
  items.push(...isbnCompliance(p, medium, volume));
  // 版權頁智能精簡：手動隱藏必要項目只提示，不阻擋
  const hidden = hiddenEssentials(p);
  if (hidden.length && (!medium || medium === 'print')) items.push({ level: 'warn', area: 'output', message: '版權頁已手動隱藏必要項目：' + hidden.map(fieldLabel).join('、') + '（資料仍保存，只是不印出）。' });
  const seen = new Set<string>();
  return items.filter((x) => (seen.has(x.message) ? false : (seen.add(x.message), true)));
}

/** 正式輸出（複製、列印版權頁、正文 PDF、EPUB）的阻擋原因。 */
export function formalOutputErrors(p: Project, medium: 'print' | 'epub' | 'pdf' = 'print', volume?: number): string[] {
  const errors=complianceReport(p, medium, volume).filter((x) => x.level === 'error').map((x) => x.message);
  for(const id of new Set(fontUsages(p).filter(u=>isOnlineFontId(u.id)).map(u=>u.id)))errors.push('固定版本線上字體尚未完成正式輸出驗收：'+id);
  return errors;
}

/** ISBN 欄位附近顯示的簡短狀態。 */
export function isbnStateLabel(p: Project, raw: string, product: 'print' | 'epub' | 'pdf' | 'set', volumeId?: string): { state: 'empty' | 'invalid' | 'format-valid' | 'assigned' | 'mismatch'; label: string } {
  if (!raw.trim()) return { state: 'empty', label: '未填' };
  const status = isbnAssignmentStatus(p.content.colophon.isbnRecords, { digits: isbnDigits(raw), raw, product, ...(volumeId ? { volumeId } : {}) });
  return { state: status, label: { invalid: '格式有誤', 'format-valid': '格式有效・未確認獲配', assigned: '已正式獲配', mismatch: '登記用途不符' }[status] };
}

