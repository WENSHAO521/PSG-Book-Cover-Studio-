/**
 * 書稿字體檢查：列出書稿用到的字體（封面各元素、書名字體、正文字體角色、扉頁與版權頁），
 * 檢查自訂字體是否已安裝在本機、授權是否允許 PDF 內嵌，以及繁體書是否選了只有簡體字形的書法字。
 *
 * 缺少的自訂字體不會被悄悄換掉：畫面以後備字體顯示，同時在面板與印前檢查列為錯誤，請使用者重新匯入或替換。
 */
import type { FontRef, Project } from './types';
import { inlineFontFamilies } from '../interior/inlineFormat';
import { FONT_USES, familyOf, isCustomFontId, isFontId, libraryFont, libraryFontByFamily, licenseOk, type FontUse } from './fontLibrary';
import { customFontMeta, embedding } from './customFonts';
import { isOnlineFontId } from './onlineFontIdentity';
import {parsePinnedBookFamily} from './onlineFontReference';
import { libIdOf, type TypeFont } from '../cover/engine/titleFonts';
import { bookLanguage } from '../interior/language';
import type { Finding } from './preflight';

export interface FontUsage {
  id: string;
  /** 用在哪裡（面板顯示用） */
  where: string;
  use: FontUse;
}

const nameOfUse = (u: FontUse) => FONT_USES.find((x) => x.id === u)?.name ?? u;

/** 書稿用到的字體（字體庫 ID 或自訂字體 ID）。 */
export function fontUsages(p: Project): FontUsage[] {
  const out: FontUsage[] = [];
  const ct = p.style.coverType;
  if (ct?.titleFont) {
    const lib = libIdOf(ct.titleFont as TypeFont);
    if (lib) out.push({ id: lib, where: '封面．主書名', use: 'title' });
  }
  for (const [slot, f] of Object.entries(ct?.fonts ?? {})) if (f) out.push({ id: f.font, where: `封面．${nameOfUse(slot as FontUse)}`, use: slot as FontUse });
  for (const edits of Object.values(p.style.coverEdits ?? {})) {
    for (const [key, e] of Object.entries(edits)) {
      const id=parsePinnedBookFamily(e.font)?.font??(e.font&&isFontId(e.font)?e.font:undefined);
      if(id)out.push({id,where:`專業編輯．${key}`,use:'title'});
    }
  }
  const l = p.interior?.layout;
  if (l) {
    for (const [role, v] of Object.entries(l.fontFaces ?? {})) {
      if (!v) continue;
      const id = parsePinnedBookFamily(v)?.font ?? (isCustomFontId(v) ? v : libraryFontIdOfFamily(v));
      if (id) out.push({ id, where: `正文．${ROLE[role.replace('Latin', '')] ?? role}${role.endsWith('Latin') ? '（西文）' : ''}`, use: 'body' });
    }
    for (const [slot, f] of Object.entries(l.fontSlots ?? {})) if (f) out.push({ id: f.font, where: `正文．${nameOfUse(slot as FontUse)}`, use: slot as FontUse });
  }
  for (const chapter of p.interior?.chapters ?? []) {
    for (const family of inlineFontFamilies(chapter.md)) {
      const id = libraryFontIdOfFamily(family);
      if (id) out.push({ id, where: '正文．局部格式（' + chapter.id + '）', use: 'body' });
    }
  }
  return out;
}

const ROLE: Record<string, string> = { serif: '宋體角色', sans: '黑體角色', kai: '楷體角色' };

const libraryFontIdOfFamily = (fam: string) => libraryFontByFamily(fam)?.id;

/** 本機缺少的自訂字體（書稿有用到、IndexedDB 沒有）。 */
export function missingCustomFonts(p: Project): { id: string; name: string; where: string[] }[] {
  const map = new Map<string, string[]>();
  for (const u of fontUsages(p)) {
    if (!isCustomFontId(u.id) || customFontMeta(u.id)) continue;
    map.set(u.id, [...(map.get(u.id) ?? []), u.where]);
  }
  return [...map].map(([id, where]) => ({ id, name: p.style.fontRefs?.[id]?.name ?? familyOf(id) ?? id, where }));
}

/** 字體顯示名稱（字體庫、本機自訂字體或書稿紀錄）。 */
export function fontLabel(id: string, refs?: Record<string, FontRef>): string {
  const lib = libraryFont(id);
  if (lib) return lib.label;
  return customFontMeta(id)?.name ?? refs?.[id]?.name ?? '未知字體';
}

/** Publication is not enabled for pinned online references yet. Inspect project
 * data BEFORE layout can substitute a template font. Independent of colophon.
 * A project-wide gate is intentionally conservative until every output supports
 * pinned fonts, including volume and cover scope resolution. */
export function onlineFontOutputErrors(p: Project): string[] {
  return [...new Set(fontUsages(p).filter(u=>isOnlineFontId(u.id)).map(u=>u.id))]
    .map(id=>'固定版本線上字體尚未完成正式輸出驗收：'+id);
}
export function assertOnlineFontOutputAllowed(p: Project): void {
  const errors=onlineFontOutputErrors(p);
  if(errors.length)throw new Error(errors.join('；'));
}

/** 印前檢查：字體。 */
export function checkFonts(p: Project): Finding[] {
  const out: Finding[] = [];
  const uses = fontUsages(p);
  for(const u of uses.filter(u=>isOnlineFontId(u.id)))out.push({id:'font-online-pending-'+u.id+'-'+u.where,severity:'error',title:'固定版本線上字體尚未完成出版驗收',detail:u.where+'：'+u.id+'。保留書稿引用；正式輸出暫停，請完成驗收或改選可出版字體。',field:'coverType'});
  for (const m of missingCustomFonts(p)) {
    out.push({ id: `font-missing-${m.id}`, severity: 'error', title: `缺少自訂字體「${m.name}」`, detail: `用在 ${m.where.join('、')}。這台電腦沒有這款字，畫面暫以後備字體顯示，成品版式會不同。請在字體庫重新匯入同一個字檔，或改選其他字體。`, field: 'coverType' });
  }
  const seen = new Set<string>();
  let libCount = 0;
  for (const u of uses) {
    if (seen.has(u.id)) continue;
    seen.add(u.id);
    const lib = libraryFont(u.id);
    if (lib) {
      libCount++;
      if (lib.axes?.length) out.push({ id: `font-variable-${u.id}`, severity: 'warning', title: `「${lib.label}」是可變字體`, detail: '瀏覽器「列印為 PDF」會把可變字體以 Type 3 外框內嵌（字形正確、可印刷），少數印廠的 RIP 或 PDF/X 檢查會提示 Type 3 字型。交印前請與印廠確認，或改用固定字重的字體。' });
      if (!licenseOk(lib.license)) out.push({ id: `font-license-${u.id}`, severity: 'error', title: `「${lib.label}」授權不足`, detail: `${lib.license.name} 不允許網頁部署或 PDF 內嵌。` });
      continue;
    }
    const meta = customFontMeta(u.id);
    if (!meta) continue;
    const em = embedding(meta.fsType);
    if (meta.axes?.length) out.push({ id: `font-variable-${u.id}`, severity: 'warning', title: `「${meta.name}」是可變字體`, detail: '瀏覽器「列印為 PDF」會把可變字體以 Type 3 外框內嵌，交印前請與印廠確認。' });
    if (em.restricted) out.push({ id: `font-embed-${u.id}`, severity: 'error', title: `「${meta.name}」不允許內嵌 PDF`, detail: `字型的 OS/2 內嵌權限為「受限」（fsType ${meta.fsType}），印刷 PDF 不可使用。請改用其他字體。` });
    else if (!meta.licenseConfirmed) out.push({ id: `font-license-${u.id}`, severity: 'warning', title: `「${meta.name}」尚未確認授權`, detail: '自訂字體請確認擁有商業出版與 PDF 內嵌授權（字體庫 → 自訂字體 → 授權）。' });
  }
  // 志莽、龍藏、劉建只有簡體字形：繁體書選用會缺字或出現簡體字
  const lang = p.interior ? bookLanguage(p.interior.layout) : p.style.script === 'tc' ? 'zh-Hant' : 'zh-Hans';
  if (lang === 'zh-Hant') {
    for (const u of uses) {
      const lib = libraryFont(u.id);
      if (lib && lib.scripts.length === 1 && lib.scripts[0] === 'hans') out.push({ id: `font-script-${u.id}-${u.where}`, severity: 'warning', title: `「${lib.label}」只有簡體字形`, detail: `${u.where} 用了簡體字體，繁體書名會缺字或出現簡體字形。` });
    }
  }
  if (libCount && !out.some((f) => f.id.startsWith('font-license-') && f.severity === 'error')) {
    out.push({ id: 'font-license', severity: 'pass', title: `字體授權：${libCount} 款字體庫字體`, detail: '皆為 SIL OFL 1.1 或 IPA 字型授權：可商用、網頁部署、子集化，可內嵌於 PDF。' });
  }
  return out;
}

/** 讀檔：自訂字體紀錄。 */
export function parseFontRefs(raw: unknown): Record<string, FontRef> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: Record<string, FontRef> = {};
  for (const [id, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!isCustomFontId(id) || !v || typeof v !== 'object') continue;
    const r = v as Record<string, unknown>;
    if (typeof r.name !== 'string' || !r.name.trim()) continue;
    out[id] = { name: r.name.slice(0, 120), ...(typeof r.family === 'string' ? { family: r.family.slice(0, 120) } : {}), ...(typeof r.version === 'string' ? { version: r.version.slice(0, 60) } : {}) };
  }
  return Object.keys(out).length ? out : undefined;
}
