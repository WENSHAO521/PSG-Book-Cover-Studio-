/**
 * 舊版權利欄位（CopyrightSettings 的作品權利人／年份、版本權利人／年份）與新版權利紀錄的相容層。
 *
 * - 版權聲明方式為「依權利紀錄生成」時，權利紀錄是唯一權威資料；舊欄位不產生聲明，也不參與輸出檢查。
 * - 舊欄位仍有值時要人工處理：核對後遷移成權利紀錄、停用（原值保留）或清除（原值存入備份，可恢復）。
 * - 任何處理都不動貢獻者與既有權利紀錄；遷移出的紀錄一律「未確認」，須逐筆人工核對。
 */
import type { CORE_LANGUAGES, LanguageTag } from './languages';
import { emptyRightsRecord, type RightsRecord, type RightsScope } from './rights';
import type { CopyrightSettings } from './types';

export interface LegacyRightsValues {
  workYear: string;
  workHolder: string;
  editionYear: string;
  editionHolder: string;
  editionUsesPublisher: boolean;
}

export interface LegacyRightsBackup extends LegacyRightsValues {
  /** 備份時間（ISO 8601） */
  savedAt: string;
  action: 'migrated' | 'cleared';
}

type Rights = Pick<CopyrightSettings, 'mode' | 'workYear' | 'workHolder' | 'editionYear' | 'editionHolder' | 'editionUsesPublisher' | 'editionPdfConfirmed' | 'records' | 'legacyDisabled' | 'legacyBackup'>;

const EMPTY: LegacyRightsValues = { workYear: '', workHolder: '', editionYear: '', editionHolder: '', editionUsesPublisher: false };

/** 舊欄位有沒有實際內容（只看權利人與年份；「出版社持有排印編排」本身不構成權利資料）。 */
export const hasLegacyRights = (r: Rights) => [r.workYear, r.workHolder, r.editionYear, r.editionHolder].some((v) => v.trim());

/**
 * none 沒有舊資料；pending 有值且未處理；disabled 已停用（原值保留）；cleared 已清除或遷移（有備份可恢復）。
 */
export type LegacyRightsState = 'none' | 'pending' | 'disabled' | 'cleared';

export function legacyRightsState(r: Rights): LegacyRightsState {
  if (hasLegacyRights(r)) return r.legacyDisabled ? 'disabled' : 'pending';
  return r.legacyBackup ? 'cleared' : 'none';
}

/**
 * 實際參與聲明與輸出檢查的舊欄位。依權利紀錄生成或已停用時一律為空：
 * 版權頁預覽、PDF、EPUB 與品質檢查都經由這裡取值，來源一致。
 */
export function activeLegacyRights(r: Rights): LegacyRightsValues {
  if (r.mode === 'records' || r.legacyDisabled) return { ...EMPTY };
  return { workYear: r.workYear, workHolder: r.workHolder, editionYear: r.editionYear, editionHolder: r.editionHolder, editionUsesPublisher: r.editionUsesPublisher };
}

const pdOriginal = (records: RightsRecord[]) => records.some((x) => x.scope === 'original-work' && x.status === 'public-domain');

/** 原著已標公有領域，但舊版「作品權利人」仍有值且未處理：須遷移、停用或清除。 */
export const legacyPdConflict = (r: Rights) =>
  r.mode === 'records' && legacyRightsState(r) === 'pending' && r.workHolder.trim() !== '' && pdOriginal(r.records ?? []);

export const disableLegacyRights = <T extends Rights>(r: T): T => ({ ...r, legacyDisabled: true });

export function enableLegacyRights<T extends Rights>(r: T): T {
  const next = { ...r };
  delete next.legacyDisabled;
  return next;
}

/** 清空舊欄位，原值存入備份（覆蓋舊備份前，舊備份已無法對應現有資料）。 */
export function clearLegacyRights<T extends Rights>(r: T, now: string, action: LegacyRightsBackup['action'] = 'cleared'): T {
  if (!hasLegacyRights(r)) return r;
  const next: T = {
    ...r, ...EMPTY, editionPdfConfirmed: false,
    legacyBackup: { workYear: r.workYear, workHolder: r.workHolder, editionYear: r.editionYear, editionHolder: r.editionHolder, editionUsesPublisher: r.editionUsesPublisher, savedAt: now, action },
  };
  delete next.legacyDisabled;
  return next;
}

/**
 * 從備份恢復舊欄位。遷移時建立的權利紀錄不會被刪除（可能已人工修改），
 * 恢復後舊欄位為「待處理」，需要時再停用。
 */
export function restoreLegacyRights<T extends Rights>(r: T): T {
  const b = r.legacyBackup;
  if (!b) return r;
  const next: T = { ...r, workYear: b.workYear, workHolder: b.workHolder, editionYear: b.editionYear, editionHolder: b.editionHolder, editionUsesPublisher: b.editionUsesPublisher, editionPdfConfirmed: false };
  delete next.legacyBackup;
  return next;
}

/** 作品權利人可遷移到的範圍：原著為公有領域時不可再遷移成原著著作權。 */
export function legacyWorkScopes(records: RightsRecord[]): RightsScope[] {
  const scopes: RightsScope[] = ['original-work', 'editorial', 'translation', 'revision', 'annotation', 'introduction', 'other'];
  return pdOriginal(records) ? scopes.filter((s) => s !== 'original-work') : scopes;
}

/**
 * 把舊欄位遷移成權利紀錄（狀態「受著作權保護」、未確認），再清空舊欄位並保留備份。
 * - workScope：作品權利人要記在哪個範圍；原著為公有領域時不接受 original-work。
 * - years：舊欄位留空時沿用的自動年份。
 */
export function migrateLegacyRights<T extends Rights>(r: T, o: { workScope: RightsScope; years: { work: string; edition: string }; now: string; newId: () => string }): T {
  const records = r.records ?? [];
  if (o.workScope === 'original-work' && pdOriginal(records)) throw new Error('原著已標為公有領域，不可遷移成原著著作權紀錄。');
  const add: RightsRecord[] = [];
  if (r.workHolder.trim()) add.push({ ...emptyRightsRecord(o.newId(), o.workScope), status: 'copyright', holder: r.workHolder.trim(), year: r.workYear.trim() || o.years.work, evidence: 'legacy:work' });
  if (r.editionHolder.trim()) add.push({ ...emptyRightsRecord(o.newId(), 'typography'), status: 'copyright', holder: r.editionHolder.trim(), year: r.editionYear.trim() || o.years.edition, medium: 'print', evidence: 'legacy:edition' });
  return clearLegacyRights({ ...r, records: [...records, ...add] }, o.now, 'migrated');
}

// ---------- 介面文字（全部正式語言） ----------

export interface LegacyRightsStrings {
  title: string;
  pending: string;
  pdConflict: string;
  disabled: string;
  cleared: string;
  migrated: string;
  workHolder: string;
  workYear: string;
  editionHolder: string;
  editionYear: string;
  migrateTo: string;
  migrate: string;
  disable: string;
  enable: string;
  clear: string;
  restore: string;
  untouched: string;
}

export const LEGACY_RIGHTS_STRINGS: Record<(typeof CORE_LANGUAGES)[number], LegacyRightsStrings> = {
  'zh-Hant': {
    title: '舊版權利資料',
    pending: '已改用權利紀錄，以下舊欄位不再產生版權聲明。請核對後遷移、停用或清除。',
    pdConflict: '原著已標為公有領域，但舊版「作品權利人」仍有值。不得以新版名義重新主張原著著作權，請遷移到其他範圍、停用或清除。',
    disabled: '舊版權利欄位已停用，原值保留，不參與聲明與檢查。',
    cleared: '舊版權利欄位已清除，原值保存在備份中。',
    migrated: '舊版權利欄位已遷移成權利紀錄，原值保存在備份中。',
    workHolder: '作品著作權人', workYear: '作品著作權年份', editionHolder: '版本權利人', editionYear: '版本首次出版年份',
    migrateTo: '作品權利人遷移到', migrate: '遷移成權利紀錄', disable: '停用', enable: '重新啟用', clear: '清除（保留備份）', restore: '從備份恢復',
    untouched: '這些操作不會改動貢獻者或其他權利紀錄；遷移出的紀錄需逐筆確認。',
  },
  'zh-Hans': {
    title: '旧版权利数据',
    pending: '已改用权利记录，以下旧字段不再生成版权声明。请核对后迁移、停用或清除。',
    pdConflict: '原著已标为公有领域，但旧版“作品权利人”仍有值。不得以新版名义重新主张原著著作权，请迁移到其他范围、停用或清除。',
    disabled: '旧版权利字段已停用，原值保留，不参与声明与检查。',
    cleared: '旧版权利字段已清除，原值保存在备份中。',
    migrated: '旧版权利字段已迁移为权利记录，原值保存在备份中。',
    workHolder: '作品著作权人', workYear: '作品著作权年份', editionHolder: '版本权利人', editionYear: '版本首次出版年份',
    migrateTo: '作品权利人迁移到', migrate: '迁移为权利记录', disable: '停用', enable: '重新启用', clear: '清除（保留备份）', restore: '从备份恢复',
    untouched: '这些操作不会改动贡献者或其他权利记录；迁移出的记录需逐条确认。',
  },
  en: {
    title: 'Legacy rights data',
    pending: 'Rights records are now in use, so the legacy fields below no longer generate a copyright statement. Review them, then migrate, disable or clear them.',
    pdConflict: 'The original work is marked public domain, but the legacy “work copyright holder” still has a value. The new edition must not reclaim copyright in the original work: migrate it to another scope, disable it or clear it.',
    disabled: 'Legacy rights fields are disabled. Their values are kept but not used in statements or checks.',
    cleared: 'Legacy rights fields were cleared. The original values are kept in a backup.',
    migrated: 'Legacy rights fields were migrated to rights records. The original values are kept in a backup.',
    workHolder: 'Work copyright holder', workYear: 'Work copyright year', editionHolder: 'Edition rights holder', editionYear: 'Edition first published',
    migrateTo: 'Migrate work holder to', migrate: 'Migrate to rights records', disable: 'Disable', enable: 'Enable again', clear: 'Clear (keep backup)', restore: 'Restore from backup',
    untouched: 'These actions never change contributors or other rights records. Migrated records must be confirmed one by one.',
  },
  ja: {
    title: '旧版の権利データ',
    pending: '権利レコードに切り替えたため、以下の旧項目は著作権表示を生成しません。確認のうえ、移行・無効化・消去してください。',
    pdConflict: '原著はパブリックドメインに設定されていますが、旧版の「著作権者」に値が残っています。新版の名義で原著の著作権を主張することはできません。別の範囲へ移行するか、無効化または消去してください。',
    disabled: '旧版の権利項目は無効です。値は保持され、表示とチェックには使われません。',
    cleared: '旧版の権利項目を消去しました。元の値はバックアップに保存されています。',
    migrated: '旧版の権利項目を権利レコードに移行しました。元の値はバックアップに保存されています。',
    workHolder: '著作権者', workYear: '著作権年', editionHolder: '版の権利者', editionYear: '版の初版年',
    migrateTo: '著作権者の移行先', migrate: '権利レコードに移行', disable: '無効化', enable: '再び有効化', clear: '消去（バックアップを保持）', restore: 'バックアップから復元',
    untouched: 'これらの操作は寄与者や他の権利レコードを変更しません。移行したレコードは一件ずつ確認が必要です。',
  },
  ko: {
    title: '이전 버전 권리 데이터',
    pending: '권리 기록으로 전환되어 아래의 이전 항목은 더 이상 저작권 표시를 생성하지 않습니다. 확인한 뒤 이전, 비활성화 또는 삭제하십시오.',
    pdConflict: '원저작물이 퍼블릭 도메인으로 표시되었지만 이전 버전의 ‘저작권자’에 값이 남아 있습니다. 새 판의 명의로 원저작물의 저작권을 주장할 수 없으니 다른 범위로 이전하거나 비활성화 또는 삭제하십시오.',
    disabled: '이전 버전 권리 항목이 비활성화되었습니다. 값은 보존되며 표시와 검사에 사용되지 않습니다.',
    cleared: '이전 버전 권리 항목을 삭제했습니다. 원래 값은 백업에 보관되어 있습니다.',
    migrated: '이전 버전 권리 항목을 권리 기록으로 이전했습니다. 원래 값은 백업에 보관되어 있습니다.',
    workHolder: '저작권자', workYear: '저작권 연도', editionHolder: '판 권리자', editionYear: '판 초판 연도',
    migrateTo: '저작권자 이전 범위', migrate: '권리 기록으로 이전', disable: '비활성화', enable: '다시 활성화', clear: '삭제(백업 유지)', restore: '백업에서 복원',
    untouched: '이 작업은 기여자나 다른 권리 기록을 변경하지 않습니다. 이전된 기록은 하나씩 확인해야 합니다.',
  },
  de: {
    title: 'Alte Rechteangaben',
    pending: 'Es werden jetzt Rechteeinträge verwendet; die alten Felder unten erzeugen keinen Urheberrechtsvermerk mehr. Bitte prüfen und dann übernehmen, deaktivieren oder löschen.',
    pdConflict: 'Das Originalwerk ist als gemeinfrei markiert, aber das alte Feld „Urheberrechtsinhaber“ enthält noch einen Wert. Die neue Ausgabe darf kein Urheberrecht am Originalwerk beanspruchen: in einen anderen Bereich übernehmen, deaktivieren oder löschen.',
    disabled: 'Die alten Rechtefelder sind deaktiviert. Die Werte bleiben erhalten, werden aber weder im Vermerk noch in Prüfungen verwendet.',
    cleared: 'Die alten Rechtefelder wurden gelöscht. Die ursprünglichen Werte sind in einer Sicherung gespeichert.',
    migrated: 'Die alten Rechtefelder wurden in Rechteeinträge übernommen. Die ursprünglichen Werte sind in einer Sicherung gespeichert.',
    workHolder: 'Urheberrechtsinhaber', workYear: 'Urheberrechtsjahr', editionHolder: 'Rechteinhaber der Ausgabe', editionYear: 'Erstveröffentlichung der Ausgabe',
    migrateTo: 'Rechteinhaber übernehmen nach', migrate: 'In Rechteeinträge übernehmen', disable: 'Deaktivieren', enable: 'Wieder aktivieren', clear: 'Löschen (Sicherung behalten)', restore: 'Aus Sicherung wiederherstellen',
    untouched: 'Diese Aktionen ändern weder Beitragende noch andere Rechteeinträge. Übernommene Einträge müssen einzeln bestätigt werden.',
  },
  fr: {
    title: 'Anciennes données de droits',
    pending: 'Les fiches de droits sont désormais utilisées : les anciens champs ci-dessous ne génèrent plus de mention de copyright. Vérifiez-les, puis migrez-les, désactivez-les ou effacez-les.',
    pdConflict: 'L’œuvre originale est marquée comme relevant du domaine public, mais l’ancien champ « titulaire du droit d’auteur » contient encore une valeur. La nouvelle édition ne peut pas revendiquer de droit sur l’œuvre originale : migrez-la vers une autre portée, désactivez-la ou effacez-la.',
    disabled: 'Les anciens champs de droits sont désactivés. Leurs valeurs sont conservées mais ne servent ni aux mentions ni aux contrôles.',
    cleared: 'Les anciens champs de droits ont été effacés. Les valeurs d’origine sont conservées dans une sauvegarde.',
    migrated: 'Les anciens champs de droits ont été migrés vers des fiches de droits. Les valeurs d’origine sont conservées dans une sauvegarde.',
    workHolder: 'Titulaire du droit d’auteur', workYear: 'Année du droit d’auteur', editionHolder: 'Titulaire des droits de l’édition', editionYear: 'Première publication de l’édition',
    migrateTo: 'Migrer le titulaire vers', migrate: 'Migrer vers les fiches de droits', disable: 'Désactiver', enable: 'Réactiver', clear: 'Effacer (garder la sauvegarde)', restore: 'Restaurer la sauvegarde',
    untouched: 'Ces actions ne modifient jamais les contributeurs ni les autres fiches de droits. Les fiches migrées doivent être confirmées une par une.',
  },
};

/** 站內介面語言（目前全站為繁體中文；字典已備齊全部正式語言）。 */
export const UI_LANG: (typeof CORE_LANGUAGES)[number] = 'zh-Hant';

export function legacyRightsStrings(lang: LanguageTag = UI_LANG): LegacyRightsStrings {
  return (LEGACY_RIGHTS_STRINGS as Partial<Record<LanguageTag, LegacyRightsStrings>>)[lang] ?? LEGACY_RIGHTS_STRINGS['zh-Hant'];
}

/** 讀取專案檔中的舊欄位備份；格式不符時丟棄（不影響其他資料）。 */
export function parseLegacyBackup(v: unknown): LegacyRightsBackup | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  const s = (k: string) => (typeof o[k] === 'string' ? (o[k] as string) : '');
  const b: LegacyRightsBackup = {
    workYear: s('workYear'), workHolder: s('workHolder'), editionYear: s('editionYear'), editionHolder: s('editionHolder'),
    editionUsesPublisher: o.editionUsesPublisher === true, savedAt: s('savedAt'), action: o.action === 'migrated' ? 'migrated' : 'cleared',
  };
  return [b.workYear, b.workHolder, b.editionYear, b.editionHolder].some((x) => x.trim()) ? b : undefined;
}
