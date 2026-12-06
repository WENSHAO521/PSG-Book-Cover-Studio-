/**
 * 智能配置版權頁（PSG Smart Colophon 1.1）。
 *
 * 依出版類型、貢獻者角色、原著資訊、出版者、出版年份、司法管轄區及發行地區，
 * 建立並預填適用的權利紀錄。規則全部在本機 TypeScript 執行，不呼叫外部服務。
 *
 * 原則：
 * - 只建立有對應內容的範圍（沒有導讀作者就不建立導讀紀錄）。
 * - 預填的是「建議」：一律未確認；公有領域永遠不自動判定（原著狀態留「待確認」）。
 * - 重複執行不新增重複紀錄：以 auto.key 對應；已人工確認的紀錄完全不動。
 * - 人工改過的欄位會從 auto.fields 移除，之後自動同步不再覆蓋；「恢復自動」才會重新帶入。
 */
import { copyrightDefaults } from './colophon';
import { REGION_IDS } from './colophonTerms';
import { displayName, type Contributor } from './contributors';
import { colophonLang } from './project';
import { hasTypographicRight } from './jurisdictionLaw';
import { recommendPublicationType } from './colophonStyles';
import { marketsOf, parseRegions } from './rightsRegions';
import { emptyRightsRecord, type RightsRecord, type RightsScope } from './rights';
import type { CORE_LANGUAGES, LanguageTag } from './languages';
import type { RoleId } from './roles';
import type { Project } from './types';

/** 智能配置可以預填的欄位。 */
export const SMART_FIELDS = ['holder', 'year', 'contributorIds', 'status', 'jurisdiction', 'territory', 'medium', 'licence'] as const;
export type SmartField = (typeof SMART_FIELDS)[number];

export interface SmartAuto {
  /** 智能配置的槽位（每本書每個槽位最多一筆） */
  key: string;
  /** 仍是自動值的欄位；人工修改後移除 */
  fields: SmartField[];
}

export interface SmartProposal {
  key: string;
  scope: RightsScope;
  values: Partial<Pick<RightsRecord, SmartField>>;
}

/** 角色 → 權利範圍。只有這些角色會產生新增內容的權利紀錄。 */
const ROLE_SCOPE: Partial<Record<RoleId, RightsScope>> = {
  collator: 'editorial', 'textual-critic': 'editorial', punctuator: 'editorial', 'annotating-editor': 'editorial',
  editor: 'editorial', 'chief-editor': 'editorial', 'deputy-editor': 'editorial', 'executive-editor': 'editorial', compiler: 'editorial', selector: 'editorial',
  annotator: 'annotation', 'translator-annotator': 'annotation',
  translator: 'translation', 'co-translator': 'translation', 'translator-editor': 'translation',
  reviser: 'revision', 'translation-reviser': 'revision',
  introduction: 'introduction', commentary: 'introduction',
  foreword: 'preface', preface: 'preface', afterword: 'preface',
};
/** 原創著作的作者角色（本書新寫的內容）。 */
const AUTHOR_ROLES: RoleId[] = ['author', 'co-author', 'compiler-author', 'corporate-author', 'adapter'];
/** 有「原著」的出版類型：原著權利另行判斷，不由本書作者預填。 */
const HAS_ORIGINAL = ['translation', 'revised', 'reprint', 'critical-edition', 'annotated', 'facsimile'];
/** 可能涉及公有領域原著的類型：原著狀態只能人工判定。 */
const MAYBE_PD = ['reprint', 'critical-edition', 'annotated', 'facsimile'];

const YEAR = /([12]\d{3})/;

/** 依書稿資料產生智能配置建議。 */
export function smartRightsProposals(p: Project): SmartProposal[] {
  const c = p.content;
  const col = c.colophon;
  const rights = col.rights;
  const lang = colophonLang(p);
  const type = rights.publicationType ?? recommendPublicationType(p);
  const auto = copyrightDefaults(p);
  const year = auto.year;
  const publisher = rights.publisher.trim() || auto.publisher;
  const region = (REGION_IDS as readonly string[]).includes(col.jurisdiction) ? col.jurisdiction : '';
  const territory = col.distributionMarkets?.trim() ?? '';
  const people = c.contributors.filter((x) => x.name.trim() || Object.values(x.names ?? {}).some((n) => n?.display?.trim()));
  const roleIds = (x: Contributor) => x.roles.filter((r) => !r.review && r.role !== 'custom').map((r) => r.role as RoleId);
  const names = (list: Contributor[]) => [...new Set(list.map((x) => displayName(x, lang)).filter(Boolean))].join(lang.startsWith('zh') || lang === 'ja' ? '、' : ', ');
  const common = { jurisdiction: region, territory };
  const out: SmartProposal[] = [];

  // 原著
  const originalIds = c.original?.authorIds.length ? c.original.authorIds : people.filter((x) => roleIds(x).includes('original-author')).map((x) => x.id);
  // 只負責個別篇章的作者不是整書作者（篇章權利另行處理）
  const authors = people.filter((x) => !x.chapters?.length && roleIds(x).some((r) => AUTHOR_ROLES.includes(r)));
  if (HAS_ORIGINAL.includes(type) || originalIds.length) {
    const firstYear = YEAR.exec(c.original?.firstPublished ?? '')?.[1] ?? '';
    // 可能涉及公有領域的原著：每個發行地區各一筆（同一原著在不同法域狀態可能不同），逐一人工判定
    const markets = MAYBE_PD.includes(type) ? marketsOf(col) : [];
    // 有勾選發行地區就逐一建立（即使只有一個且不是出版法域）；沒有才用出版法域
    const regions = markets.length ? markets : [region];
    regions.forEach((r, i) => out.push({
      key: i === 0 ? 'original-work' : 'original-work@' + r, scope: 'original-work',
      // 公有領域與否只能人工判定：狀態留「待確認」，不預填權利人
      values: MAYBE_PD.includes(type)
        ? { status: 'pending', contributorIds: originalIds, ...common, jurisdiction: r }
        : { status: 'pending', contributorIds: originalIds, year: firstYear, ...common },
    }));
  } else if (authors.length) {
    out.push({
      key: 'original-work', scope: 'original-work',
      values: type === 'open-access'
        ? { status: 'cc', licence: rights.cc === 'CC0' ? 'BY' : rights.cc, holder: names(authors), year, contributorIds: authors.map((x) => x.id), ...common }
        : { status: 'copyright', holder: names(authors), year, contributorIds: authors.map((x) => x.id), ...common },
    });
  }

  // 新增內容：依角色歸到範圍，同一範圍的貢獻者合併成一筆
  const byScope = new Map<RightsScope, Contributor[]>();
  for (const x of people) {
    for (const role of new Set(roleIds(x))) {
      const scope = ROLE_SCOPE[role];
      if (!scope) continue;
      // 原創著作的主編、編者本身就是作者群的一部分，不另立「學術整理」
      if (scope === 'editorial' && type === 'original' && authors.length && !['collator', 'textual-critic', 'punctuator', 'annotating-editor'].includes(role)) continue;
      const list = byScope.get(scope) ?? [];
      if (!list.includes(x)) list.push(x);
      byScope.set(scope, list);
    }
  }
  const order: RightsScope[] = ['editorial', 'translation', 'revision', 'annotation', 'introduction', 'preface'];
  for (const scope of order) {
    const list = byScope.get(scope);
    if (!list?.length) continue;
    const open = type === 'open-access';
    out.push({
      key: scope, scope,
      // 本版新增內容的著作權不限於單一法域（適用地區留空＝未限定），發行地區另記
      values: { status: open ? 'cc' : 'copyright', ...(open ? { licence: rights.cc === 'CC0' ? 'BY' : rights.cc } : {}), holder: names(list), year, contributorIds: list.map((x) => x.id), ...common, jurisdiction: '' },
    });
  }

  // 封面原創美術：有封面設計者時建立待確認紀錄（委託作品的權利歸屬須依合約確認，不預設）
  const designers = people.filter((x) => roleIds(x).includes('cover-designer'));
  if (designers.length) out.push({ key: 'cover-art', scope: 'cover-art', values: { status: 'pending', contributorIds: designers.map((x) => x.id), ...common } });

  // 版式設計（排印編排）：歸出版者，只適用紙本；只有法律明定此項權利的法域才建立（香港、英國、中國內地）
  if (publisher && hasTypographicRight(region)) out.push({ key: 'typography', scope: 'typography', values: { status: 'copyright', holder: publisher, year, medium: 'print', ...common } });
  return out;
}

const empty = (v: unknown) => v === undefined || v === '' || (Array.isArray(v) && v.length === 0) || v === 'pending' || v === 'all';

export interface SmartResult {
  records: RightsRecord[];
  added: number;
  updated: number;
  /** 已人工確認、未改動的紀錄數 */
  kept: number;
}

/**
 * 套用建議。
 * - sync：新增缺少的紀錄；仍是自動值的欄位更新為最新建議；空白欄位補上。
 * - fill：只新增缺少的紀錄、補空白欄位，不改任何已有值。
 * 已確認的紀錄不動；不刪除任何紀錄。
 */
export function applySmartRights(records: RightsRecord[], proposals: SmartProposal[], mode: 'sync' | 'fill', newId: () => string): SmartResult {
  const next = records.map((r) => ({ ...r }));
  let added = 0, updated = 0, kept = 0;
  const claimed = new Set<string>();
  for (const prop of proposals) {
    let i = next.findIndex((r) => r.auto?.key === prop.key);
    // 沒有自動槽位時，接手同範圍、尚未被對應的手建紀錄（只補空白，不覆蓋）
    if (i < 0) i = next.findIndex((r) => !r.auto && r.scope === prop.scope && !claimed.has(r.id));
    if (i < 0) {
      const fields = (Object.keys(prop.values) as SmartField[]).filter((f) => !empty(prop.values[f]) || f === 'status');
      next.push({ ...emptyRightsRecord(newId(), prop.scope), ...prop.values, auto: { key: prop.key, fields } });
      claimed.add(next[next.length - 1]!.id);
      added++;
      continue;
    }
    const r = next[i]!;
    claimed.add(r.id);
    if (r.confirmed) { kept++; continue; }
    const fields = new Set<SmartField>(r.auto?.fields ?? []);
    let changed = false;
    for (const f of Object.keys(prop.values) as SmartField[]) {
      const v = prop.values[f];
      if (v === undefined) continue;
      const take = (mode === 'sync' && fields.has(f)) || (empty(r[f]) && !empty(v));
      if (take && JSON.stringify(r[f]) !== JSON.stringify(v)) {
        (r as unknown as Record<string, unknown>)[f] = Array.isArray(v) ? [...v] : v;
        changed = true;
      }
      if (take) fields.add(f);
    }
    r.auto = { key: prop.key, fields: [...fields] };
    if (changed) updated++;
  }
  return { records: next, added, updated, kept };
}

export interface StaleRecord {
  id: string;
  reason: string;
}

/**
 * 可能已不適用的舊紀錄（只提示，不刪除、不改動；已確認的紀錄同樣只提示）：
 * - 智能配置建立的紀錄，書稿資料已不再需要（例如相關貢獻者已移除、出版類型已改）；
 * - 排印編排紀錄所列法域沒有這項權利。
 */
export function staleRightsRecords(records: RightsRecord[], proposals: SmartProposal[], jurisdiction: string): StaleRecord[] {
  const keys = new Set(proposals.map((x) => x.key));
  const out: StaleRecord[] = [];
  for (const r of records) {
    if (r.auto && !keys.has(r.auto.key)) {
      out.push({ id: r.id, reason: '書稿資料已不再需要這筆自動建立的紀錄（例如相關貢獻者已移除或出版類型已更改）。' });
      continue;
    }
    if (r.scope === 'typography' && r.status !== 'not-applicable') {
      const g = parseRegions(r.jurisdiction);
      const regions = g.ids.length ? g.ids : [jurisdiction];
      if (regions.every((x) => !hasTypographicRight(x))) out.push({ id: r.id, reason: '所列法域的法律沒有排印編排（版式設計）權利，這筆紀錄不應出現在版權聲明中。' });
    }
  }
  return out;
}

/** 單筆「恢復自動」：把這筆紀錄的可預填欄位全部換回建議值（不改確認狀態以外的其他欄位）。 */
export function restoreSmartRecord(r: RightsRecord, proposals: SmartProposal[]): RightsRecord {
  const prop = proposals.find((x) => x.key === r.auto?.key) ?? proposals.find((x) => x.scope === r.scope);
  if (!prop) return r;
  return { ...r, ...prop.values, confirmed: false, auto: { key: prop.key, fields: Object.keys(prop.values) as SmartField[] } };
}

/** 人工修改某欄位：該欄位不再自動同步。 */
export function markManual(r: RightsRecord, field: string): RightsRecord {
  if (!r.auto || !(SMART_FIELDS as readonly string[]).includes(field)) return r;
  return { ...r, auto: { ...r.auto, fields: r.auto.fields.filter((f) => f !== field) } };
}

export function parseSmartAuto(v: unknown): SmartAuto | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  if (typeof o.key !== 'string' || !o.key) return undefined;
  const fields = Array.isArray(o.fields) ? o.fields.filter((f): f is SmartField => (SMART_FIELDS as readonly string[]).includes(f as string)) : [];
  return { key: o.key, fields };
}

// ---------- 介面文字（全部正式語言） ----------

export interface SmartRightsStrings {
  configure: string; fillOnly: string; hint: string; result: (added: number, updated: number, kept: number) => string;
  restore: string; auto: string; advanced: string; fillPublisher: string; nothing: string;
}

export const SMART_RIGHTS_STRINGS: Record<(typeof CORE_LANGUAGES)[number], SmartRightsStrings> = {
  'zh-Hant': {
    configure: '智能配置版權頁', fillOnly: '只補缺少的資料',
    hint: '依出版類型、貢獻者、原著、出版者、年份及地區建立並預填權利紀錄。權利狀態與歸屬仍須逐筆人工確認；公有領域不會自動判定，已確認的紀錄不會被改動。',
    result: (a, u, k) => `新增 ${a} 筆、更新 ${u} 筆${k ? `；${k} 筆已確認的紀錄未改動` : ''}。`,
    restore: '恢復自動', auto: '自動', advanced: '進階設定', fillPublisher: '填入出版者', nothing: '沒有可新增或更新的資料。',
  },
  'zh-Hans': {
    configure: '智能配置版权页', fillOnly: '只补缺少的数据',
    hint: '依出版类型、贡献者、原著、出版者、年份及地区建立并预填权利记录。权利状态与归属仍须逐条人工确认；公有领域不会自动判定，已确认的记录不会被改动。',
    result: (a, u, k) => `新增 ${a} 条、更新 ${u} 条${k ? `；${k} 条已确认的记录未改动` : ''}。`,
    restore: '恢复自动', auto: '自动', advanced: '高级设置', fillPublisher: '填入出版者', nothing: '没有可新增或更新的数据。',
  },
  en: {
    configure: 'Configure colophon automatically', fillOnly: 'Fill missing data only',
    hint: 'Creates and pre-fills rights records from the publication type, contributors, original work, publisher, year and region. Rights status and ownership must still be confirmed one by one; public domain is never decided automatically and confirmed records are never changed.',
    result: (a, u, k) => `${a} added, ${u} updated${k ? `; ${k} confirmed records left unchanged` : ''}.`,
    restore: 'Restore automatic values', auto: 'auto', advanced: 'Advanced', fillPublisher: 'Use publisher', nothing: 'Nothing to add or update.',
  },
  ja: {
    configure: '奥付を自動設定', fillOnly: '不足分のみ補完',
    hint: '出版種別・寄与者・原著・出版者・年・地域から権利レコードを作成し、入力候補を設定します。権利の状態と帰属は一件ずつ人の確認が必要です。パブリックドメインは自動判定せず、確認済みのレコードは変更しません。',
    result: (a, u, k) => `${a} 件追加、${u} 件更新${k ? `（確認済み ${k} 件は変更なし）` : ''}。`,
    restore: '自動値に戻す', auto: '自動', advanced: '詳細設定', fillPublisher: '出版者を入力', nothing: '追加・更新する内容はありません。',
  },
  ko: {
    configure: '판권면 자동 구성', fillOnly: '빠진 데이터만 채우기',
    hint: '출판 유형, 기여자, 원저작물, 출판사, 연도와 지역을 바탕으로 권리 기록을 만들고 미리 채웁니다. 권리 상태와 귀속은 하나씩 직접 확인해야 하며, 퍼블릭 도메인은 자동으로 판단하지 않고 확인된 기록은 변경하지 않습니다.',
    result: (a, u, k) => `${a}건 추가, ${u}건 갱신${k ? `; 확인된 ${k}건은 변경하지 않음` : ''}.`,
    restore: '자동 값으로 복원', auto: '자동', advanced: '고급 설정', fillPublisher: '출판사 입력', nothing: '추가하거나 갱신할 내용이 없습니다.',
  },
  de: {
    configure: 'Impressum automatisch einrichten', fillOnly: 'Nur fehlende Angaben ergänzen',
    hint: 'Legt Rechteeinträge anhand von Publikationsart, Beitragenden, Originalwerk, Verlag, Jahr und Region an und füllt sie vor. Rechtsstatus und Rechteinhaber müssen weiterhin einzeln bestätigt werden; Gemeinfreiheit wird nie automatisch festgestellt, bestätigte Einträge bleiben unverändert.',
    result: (a, u, k) => `${a} hinzugefügt, ${u} aktualisiert${k ? `; ${k} bestätigte Einträge unverändert` : ''}.`,
    restore: 'Automatische Werte wiederherstellen', auto: 'auto', advanced: 'Erweitert', fillPublisher: 'Verlag eintragen', nothing: 'Nichts hinzuzufügen oder zu aktualisieren.',
  },
  fr: {
    configure: 'Configurer l’achevé automatiquement', fillOnly: 'Compléter seulement les données manquantes',
    hint: 'Crée et préremplit les fiches de droits à partir du type de publication, des contributeurs, de l’œuvre originale, de l’éditeur, de l’année et de la région. Le statut et la titularité des droits doivent toujours être confirmés un par un ; le domaine public n’est jamais déterminé automatiquement et les fiches confirmées ne sont jamais modifiées.',
    result: (a, u, k) => `${a} ajoutée(s), ${u} mise(s) à jour${k ? ` ; ${k} fiche(s) confirmée(s) inchangée(s)` : ''}.`,
    restore: 'Rétablir les valeurs automatiques', auto: 'auto', advanced: 'Avancé', fillPublisher: 'Utiliser l’éditeur', nothing: 'Rien à ajouter ni à mettre à jour.',
  },
};

export function smartRightsStrings(lang: LanguageTag = 'zh-Hant'): SmartRightsStrings {
  return (SMART_RIGHTS_STRINGS as Partial<Record<LanguageTag, SmartRightsStrings>>)[lang] ?? SMART_RIGHTS_STRINGS['zh-Hant'];
}
