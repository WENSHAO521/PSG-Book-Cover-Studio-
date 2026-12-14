/**
 * 書脊責任者署名排版（Spine Contributor Attribution）
 *
 * 書脊自動排版引擎（spineLayout）的作者區塊：輸入署名組（每組姓名＋責任方式）與書脊署名設定，
 * 依指定的排列方式算出每個姓名、責任方式的位置與字身（mm）。純函式、不量 DOM，
 * 編輯器、預覽、縮圖與 PDF 拿到同一份結果。
 *
 * 排列方式（規格 §五）：
 * - single 單列直排：姓名與責任方式接成一列；
 * - stack 上下單列直排：姓名一個接一個往下排，姓名之間留明顯間距，字數不同時撐成等長；
 * - columns 左右並列直排：每人一列，由右至左（或由左至右），列數放不下時自動換到下一層；
 * - matrix 多列矩陣：指定每層列數的左右並列；
 * - stackH 上下橫排：姓名橫寫、逐行往下堆疊，兩字名撐開與三字名同寬；
 * - 多組署名上下接續或左右並列（groupFlow）。
 *
 * 責任方式（規格 §六）：shared 同組共用一個責任方式，置中於整組姓名的實際範圍（不是第一位作者或單列寬度）；
 * each 每位姓名各帶責任方式；hidden 不印。多字責任方式完整排出，不截斷。
 *
 * 簡略署名（§5.7）只在使用者選定，或使用者允許自動簡略時才套用；引擎不會自己省略作者。
 */
import { creditLineText, SPINE_ARRANGEMENTS, type SpineAbbreviation, type SpineArrangement, type SpineCreditSettings } from '../../core/contributors';
import type { LanguageTag } from '../../core/languages';
import { advance, isCjkChar, isLatinMain } from './spineLayout';

/** 一組署名（由署名引擎的 CreditLine 轉來）。 */
export interface SpineCreditGroup {
  names: string[];
  /** 貢獻者 ID（與 names 同順序；自訂署名為空） */
  ids: string[];
  /** 責任方式字樣（著、主編、整理…）；空字串＝不印 */
  role: string;
  roleFirst?: boolean;
  primary?: boolean;
  /** 整行文字（西文側轉書脊沿用） */
  text: string;
  /** 每位姓名的字級縮放（貢獻者的 spineScale） */
  scales?: number[];
  /** 自訂署名（整行文字，不拆姓名與角色） */
  custom?: boolean;
  /** 署名語言（簡略後重組整行文字用） */
  lang?: LanguageTag;
}

export interface SpineCreditsInput {
  groups: SpineCreditGroup[];
  settings?: SpineCreditSettings;
  /**
   * 只有一組署名、沒有書脊署名設定：先用原來的作者排法（外觀與舊版相同），
   * 只有原排法要省略作者才改用多人署名排版（不自動省略、放不下就提示）。
   */
  preferLegacy?: boolean;
}

/** 署名區塊裡的一段文字。座標為書脊座標（mm），em 為字身（mm）。 */
export interface SpineCreditItem {
  kind: 'name' | 'role';
  text: string;
  x: number;
  y: number;
  w: number;
  h: number;
  em: number;
  /** 文字方向：vertical＝直排（中日韓直立、西文側轉）；horizontal＝橫排 */
  dir: 'vertical' | 'horizontal';
  /** 中日韓字均勻撐滿整段長度（姓名等長、責任方式加字距） */
  spread: boolean;
  /** 屬於第幾組署名 */
  group: number;
  /** 對應的貢獻者 ID；共用責任方式時是整組的 ID */
  ids: string[];
}

export interface SpineCredits {
  arrangement: Exclude<SpineArrangement, 'auto'>;
  x: number;
  y: number;
  w: number;
  h: number;
  /** 姓名字身（pt），供印前檢查與介面顯示 */
  pt: number;
  items: SpineCreditItem[];
  /** 實際套用的簡略署名（使用者選定或允許自動簡略） */
  abbreviated?: SpineAbbreviation['mode'];
}

/** 中日韓為主的姓名（可均勻撐開）。 */
export const cjkName = (s: string) => [...s].length > 0 && [...s].every((ch) => isCjkChar(ch) || ch === '・' || ch === '·');

/** 「等」：中日韓署名加在責任方式前（等著、等編、等譯）；西文加 et al.。 */
function etAl(g: SpineCreditGroup, keep: number[]): SpineCreditGroup {
  const names = keep.map((i) => g.names[i]!);
  const ids = keep.map((i) => g.ids[i]!).filter(Boolean);
  const scales = g.scales ? keep.map((i) => g.scales![i] ?? 1) : undefined;
  if (names.length >= g.names.length) return g;
  const latin = names.some((n) => isLatinMain(n));
  if (latin) return { ...g, names: names.map((n, i) => (i === names.length - 1 ? n + ' et al.' : n)), ids, ...(scales ? { scales } : {}) };
  const role = g.role && !/^等/.test(g.role) ? '等' + g.role : g.role || '等';
  return { ...g, names, ids, role, ...(scales ? { scales } : {}) };
}

/**
 * 套用簡略署名。不改動貢獻者資料，只產生書脊要印的署名組。
 * first：每組只留第一位（多人時加「等」）；selected：只留指定的人；primary：只印主要署名組；
 * namesOnly：不印責任方式；custom：使用者自訂的文字（一行一組）。
 */
export function abbreviateGroups(groups: SpineCreditGroup[], a: SpineAbbreviation | undefined): SpineCreditGroup[] {
  if (!a) return groups;
  // 姓名或責任方式變了就重組整行文字（側轉、橫排書脊印整行）
  return abbreviate(groups, a).map((g) => {
    if (g.custom || groups.includes(g)) return g;
    return { ...g, text: g.lang ? creditLineText(g.names, g.role, !!g.roleFirst, g.lang) : [g.roleFirst ? g.role : '', g.names.join(' '), g.roleFirst ? '' : g.role].filter(Boolean).join(' ') };
  });
}

function abbreviate(groups: SpineCreditGroup[], a: SpineAbbreviation): SpineCreditGroup[] {
  switch (a.mode) {
    case 'first':
      return groups.map((g) => (g.custom || g.names.length < 2 ? g : etAl(g, [0])));
    case 'selected': {
      const want = new Set(a.ids ?? []);
      if (!want.size) return groups;
      return groups
        .map((g) => {
          if (g.custom) return g;
          const keep = g.ids.map((id, i) => (want.has(id) ? i : -1)).filter((i) => i >= 0);
          return keep.length ? etAl(g, keep) : null;
        })
        .filter((g): g is SpineCreditGroup => g !== null);
    }
    case 'primary':
      return groups.filter((g, i) => g.primary ?? i === 0);
    case 'namesOnly':
      return groups.map((g) => ({ ...g, role: '' }));
    case 'custom': {
      const lines = (a.text ?? '').split(/\r?\n/).map((t) => t.trim()).filter(Boolean);
      if (!lines.length) return groups;
      return lines.map((t, i) => ({ names: [t], ids: [], role: '', text: t, primary: i === 0, custom: true }));
    }
  }
}

/** 署名組的總人數。 */
export const creditNameCount = (groups: SpineCreditGroup[]) => groups.reduce((n, g) => n + g.names.length, 0);

/** 自動排列的候選與偏好（寬度只是軟偏好，實際由放得下與字級決定）。 */
export function arrangementCandidates(groups: SpineCreditGroup[], s: SpineCreditSettings = {}, S = 20): { arr: Exclude<SpineArrangement, 'auto'>; pref: number; fallback?: boolean }[] {
  const chosen = s.arrangement && s.arrangement !== 'auto' ? s.arrangement : undefined;
  // 使用者選定的排列放不下時，才改用較窄的排列（偏好極低，只在選定的放不下時勝出，並記在 notes）
  if (chosen) return [{ arr: chosen, pref: 1 }, ...(['single', 'stack', 'columns'] as const).filter((a) => a !== chosen).map((arr) => ({ arr, pref: 0.001, fallback: true }))];
  const multi = groups.some((g) => g.names.length > 1);
  if (!multi) return [{ arr: 'single', pref: 1 }, { arr: 'stack', pref: 0.9 }];
  // 書脊寬度偏好（§8.2）：窄書脊先試單列，較寬時先試上下橫排與左右並列
  const narrow = S < 8;
  const list: { arr: Exclude<SpineArrangement, 'auto'>; pref: number; fallback?: boolean }[] = narrow
    ? [{ arr: 'single', pref: 1 }, { arr: 'stack', pref: 0.95 }, { arr: 'stackH', pref: 0.9 }, { arr: 'columns', pref: 0.85 }]
    : [{ arr: 'stackH', pref: 1 }, { arr: 'columns', pref: 0.92 }, { arr: 'stack', pref: 0.85 }, { arr: 'single', pref: 0.8 }];
  if (!narrow && creditNameCount(groups) >= 4) list.push({ arr: 'matrix', pref: 0.9 });
  return list;
}

export const isArrangement = (v: unknown): v is SpineArrangement => typeof v === 'string' && (SPINE_ARRANGEMENTS as readonly string[]).includes(v);

interface Box {
  w: number;
  h: number;
  items: SpineCreditItem[];
}

const NAME_TRK = 0.12;
/** 上下橫排的姓名字距：三字名約 3.6 em 寬 */
const NAME_TRK_H = 0.2;

/** 直排一段文字的長度與寬度（mm）。 */
function vLen(text: string, em: number, trk: number) {
  return advance(text, trk) * em;
}
const vWidth = (text: string, em: number) => em * (cjkName(text) ? 1.1 : 1.3);
const hWidth = (text: string, em: number, trk: number) => advance(text, trk) * em;

function shift(items: SpineCreditItem[], dx: number, dy: number): SpineCreditItem[] {
  return items.map((it) => ({ ...it, x: it.x + dx, y: it.y + dy }));
}

function bounds(items: SpineCreditItem[]) {
  const x0 = Math.min(...items.map((i) => i.x));
  const y0 = Math.min(...items.map((i) => i.y));
  const x1 = Math.max(...items.map((i) => i.x + i.w));
  const y1 = Math.max(...items.map((i) => i.y + i.h));
  return { x0, y0, x1, y1 };
}

/** 責任方式的字距：兩字以內加寬（例如兩字的「編著」字距加寬），較長的責任方式字距較小。 */
const roleTrk = (role: string) => ([...role].length <= 2 ? 0.5 : 0.15);

interface Ctx {
  em: number;
  roleEm: number;
  s: SpineCreditSettings;
  U: number;
  gap: number;
  /** 上下橫排姓名字距（緊湊時減小） */
  htrk: number;
}

/**
 * 跟在姓名後面的責任方式（單列直排、每人各自標示）：預設與姓名同大，
 * 使用者設了責任方式字級比例才照比例。
 */
function inlineRoleEm(c: Ctx) {
  return c.s.roleScale !== undefined ? c.roleEm : c.em;
}

function nameEm(c: Ctx, g: SpineCreditGroup, i: number) {
  return c.em * (g.scales?.[i] ?? 1);
}

/** 共用責任方式放在整組姓名的實際範圍上下（或前後），置中於姓名範圍。 */
function attachSharedRole(names: SpineCreditItem[], g: SpineCreditGroup, gi: number, c: Ctx, dir: 'vertical' | 'horizontal'): SpineCreditItem[] {
  const role = g.role.trim();
  const mode = c.s.roleMode ?? 'shared';
  if (!role || mode === 'hidden' || !names.length) return names;
  const b = bounds(names);
  const pos = c.s.rolePos ?? (g.roleFirst ? 'before' : 'below');
  const before = pos === 'above' || pos === 'before';
  const gap = c.em * (c.s.roleGap ?? 0.5) * c.gap;
  const re = c.roleEm;
  const cx = (b.x0 + b.x1) / 2;
  const ids = g.ids;
  if (dir === 'horizontal') {
    const w = hWidth(role, re, roleTrk(role));
    const h = re * 1.15;
    const y = before ? b.y0 - gap - h : b.y1 + gap;
    return [...names, { kind: 'role', text: role, x: cx - w / 2, y, w, h, em: re, dir, spread: cjkName(role) && [...role].length > 1, group: gi, ids }];
  }
  const len = vLen(role, re, roleTrk(role));
  const w = vWidth(role, re);
  const y = before ? b.y0 - gap - len : b.y1 + gap;
  return [...names, { kind: 'role', text: role, x: cx - w / 2, y, w, h: len, em: re, dir, spread: cjkName(role) && [...role].length > 1, group: gi, ids }];
}

/** 一組署名在單列（single／stack）裡的排法：姓名與責任方式沿同一軸往下排。 */
function columnGroup(g: SpineCreditGroup, gi: number, c: Ctx, stack: boolean): Box {
  const mode = c.s.roleMode ?? 'shared';
  const role = g.role.trim();
  const items: SpineCreditItem[] = [];
  const justify = stack && (c.s.justify ?? true) && g.names.every(cjkName);
  const L = justify ? Math.max(...g.names.map((n, i) => vLen(n, nameEm(c, g, i), NAME_TRK))) : 0;
  const gapN = c.em * (c.s.nameGap ?? (stack ? 0.9 : 0.7)) * c.gap;
  const gapR = c.em * (c.s.roleGap ?? 0.7) * c.gap;
  const roleEm = stack ? c.roleEm : inlineRoleEm(c);
  let y = 0;
  const roleItem = (y0: number, ids: string[]): SpineCreditItem => ({
    kind: 'role', text: role, x: 0, y: y0, w: vWidth(role, roleEm), h: vLen(role, roleEm, stack ? roleTrk(role) : NAME_TRK), em: roleEm, dir: 'vertical', spread: stack && cjkName(role) && [...role].length > 1, group: gi, ids,
  });
  const first = role && mode === 'shared' && (c.s.rolePos ? c.s.rolePos === 'above' || c.s.rolePos === 'before' : !!g.roleFirst);
  if (first) {
    const r = roleItem(y, g.ids);
    items.push(r);
    y += r.h + gapR;
  }
  g.names.forEach((n, i) => {
    const em = nameEm(c, g, i);
    const h = justify ? L : vLen(n, em, NAME_TRK);
    if (i > 0) y += gapN;
    items.push({ kind: 'name', text: n, x: 0, y, w: vWidth(n, em), h, em, dir: 'vertical', spread: justify && [...n].length > 1, group: gi, ids: g.ids[i] ? [g.ids[i]!] : [] });
    y += h;
    if (role && mode === 'each') {
      y += c.em * 0.4 * c.gap;
      const r = roleItem(y, g.ids[i] ? [g.ids[i]!] : []);
      items.push(r);
      y += r.h;
    }
  });
  if (role && mode === 'shared' && !first) {
    y += gapR;
    const r = roleItem(y, g.ids);
    items.push(r);
    y += r.h;
  }
  // 沿同一中軸
  const w = Math.max(...items.map((i) => i.w));
  return { w, h: y, items: items.map((it) => ({ ...it, x: (w - it.w) / 2 })) };
}

/** 左右並列（columns／matrix）：每人一列直排，放不下時換到下一層；共用責任方式置中於整組姓名範圍。 */
function columnsGroup(g: SpineCreditGroup, gi: number, c: Ctx, perTier?: number): Box {
  const mode = c.s.roleMode ?? 'shared';
  const role = g.role.trim();
  const justify = (c.s.justify ?? true) && g.names.every(cjkName);
  const colW = Math.max(...g.names.map((n, i) => vWidth(n, nameEm(c, g, i))));
  const gap = c.em * (c.s.colGap ?? 0.45) * c.gap;
  const each = role && mode === 'each';
  const nameLen = (n: string, i: number) => vLen(n, nameEm(c, g, i), NAME_TRK);
  const L = Math.max(...g.names.map(nameLen));
  const re = inlineRoleEm(c);
  const tail = each ? c.em * 0.4 * c.gap + vLen(role, re, NAME_TRK) : 0;
  const colH = L + tail;
  const fitCols = Math.max(1, Math.floor((c.U + gap + 1e-6) / (colW + gap)));
  const want = perTier ?? g.names.length;
  const tiers = Math.ceil(g.names.length / Math.max(1, Math.min(fitCols, want)));
  const per = Math.ceil(g.names.length / tiers);
  const tierGap = c.em * (c.s.nameGap ?? 0.9) * c.gap;
  const rtl = (c.s.order ?? 'rtl') === 'rtl';
  const align = c.s.align ?? 'start';
  const items: SpineCreditItem[] = [];
  for (let t = 0; t < tiers; t++) {
    const row = g.names.slice(t * per, (t + 1) * per);
    const k = row.length;
    const rowW = k * colW + (k - 1) * gap;
    const fullW = per * colW + (per - 1) * gap;
    const x0 = (fullW - rowW) / 2;
    const y0 = t * (colH + tierGap);
    row.forEach((n, j) => {
      const i = t * per + j;
      const em = nameEm(c, g, i);
      const slot = rtl ? k - 1 - j : j;
      const x = x0 + slot * (colW + gap);
      const h = justify ? L : nameLen(n, i);
      const dy = justify ? 0 : align === 'center' ? (L - h) / 2 : align === 'end' ? L - h : 0;
      const w = vWidth(n, em);
      items.push({ kind: 'name', text: n, x: x + (colW - w) / 2, y: y0 + dy, w, h, em, dir: 'vertical', spread: justify && [...n].length > 1, group: gi, ids: g.ids[i] ? [g.ids[i]!] : [] });
      if (each) {
        const rl = vLen(role, re, NAME_TRK);
        const rw = vWidth(role, re);
        items.push({ kind: 'role', text: role, x: x + (colW - rw) / 2, y: y0 + L + c.em * 0.4 * c.gap, w: rw, h: rl, em: re, dir: 'vertical', spread: false, group: gi, ids: g.ids[i] ? [g.ids[i]!] : [] });
      }
    });
  }
  const withRole = each ? items : attachSharedRole(items, g, gi, c, 'vertical');
  return normalize(withRole);
}

/** 上下橫排（stackH）：姓名橫寫逐行往下堆疊，中日韓姓名撐成同寬；共用責任方式置中於姓名下方。 */
function horizontalGroup(g: SpineCreditGroup, gi: number, c: Ctx): Box {
  const mode = c.s.roleMode ?? 'shared';
  const role = g.role.trim();
  const justify = (c.s.justify ?? true) && g.names.every(cjkName);
  const W = Math.max(...g.names.map((n, i) => hWidth(n, nameEm(c, g, i), cjkName(n) ? c.htrk : 0)));
  const gapN = c.em * (c.s.nameGap ?? 0.3) * c.gap;
  const each = role && mode === 'each';
  const align = c.s.align ?? 'center';
  const items: SpineCreditItem[] = [];
  let y = 0;
  g.names.forEach((n, i) => {
    const em = nameEm(c, g, i);
    const w = justify ? W : hWidth(n, em, cjkName(n) ? c.htrk : 0);
    const h = em * 1.15;
    if (i > 0) y += gapN;
    const x = justify ? 0 : align === 'start' ? 0 : align === 'end' ? W - w : (W - w) / 2;
    items.push({ kind: 'name', text: n, x, y, w, h, em, dir: 'horizontal', spread: justify && [...n].length > 1, group: gi, ids: g.ids[i] ? [g.ids[i]!] : [] });
    if (each) {
      const re = inlineRoleEm(c);
      const rw = hWidth(role, re, 0.1);
      items.push({ kind: 'role', text: role, x: W + c.em * 0.5, y: y + (h - re * 1.15) / 2, w: rw, h: re * 1.15, em: re, dir: 'horizontal', spread: false, group: gi, ids: g.ids[i] ? [g.ids[i]!] : [] });
    }
    y += h;
  });
  const withRole = each ? items : attachSharedRole(items, g, gi, c, 'horizontal');
  return normalize(withRole);
}

/** 自訂署名：整行文字直排一列。 */
function customGroup(g: SpineCreditGroup, gi: number, c: Ctx, horizontal: boolean): Box {
  const t = g.names[0] ?? g.text;
  if (horizontal) {
    const w = hWidth(t, c.em, cjkName(t) ? NAME_TRK_H : 0);
    return { w, h: c.em * 1.15, items: [{ kind: 'name', text: t, x: 0, y: 0, w, h: c.em * 1.15, em: c.em, dir: 'horizontal', spread: false, group: gi, ids: [] }] };
  }
  const h = vLen(t, c.em, NAME_TRK);
  const w = vWidth(t, c.em);
  return { w, h, items: [{ kind: 'name', text: t, x: 0, y: 0, w, h, em: c.em, dir: 'vertical', spread: false, group: gi, ids: [] }] };
}

function normalize(items: SpineCreditItem[]): Box {
  if (!items.length) return { w: 0, h: 0, items };
  const b = bounds(items);
  return { w: b.x1 - b.x0, h: b.y1 - b.y0, items: shift(items, -b.x0, -b.y0) };
}

export interface CreditPlanOptions {
  /** 姓名字身（mm） */
  em: number;
  /** 可用寬度（mm） */
  U: number;
  /** 間距係數（緊湊時 < 1） */
  gap?: number;
  /** 寬度不夠時先收緊上下橫排的字距，再縮字 */
  tight?: boolean;
}

/**
 * 依排列方式算出署名區塊（區塊座標，左上角為原點）。區塊寬度超過可用寬度時，呼叫端縮小字身或改排列方式。
 */
export function planCreditBlock(groups: SpineCreditGroup[], arr: Exclude<SpineArrangement, 'auto'>, s: SpineCreditSettings, o: CreditPlanOptions): Box {
  const em = o.em * (s.nameScale ?? 1);
  const c: Ctx = { em, roleEm: em * (s.roleScale ?? 0.8), s, U: o.U, gap: o.gap ?? 1, htrk: o.tight ? 0.04 : NAME_TRK_H };
  const horizontal = arr === 'stackH';
  const boxes = groups.map((g, gi) => {
    if (g.custom) return customGroup(g, gi, c, horizontal);
    switch (arr) {
      case 'single':
        return columnGroup(g, gi, c, false);
      case 'stack':
        return columnGroup(g, gi, c, true);
      case 'columns':
        return columnsGroup(g, gi, c);
      case 'matrix':
        return columnsGroup(g, gi, c, s.matrixCols ?? Math.max(2, Math.ceil(Math.sqrt(g.names.length))));
      case 'stackH':
        return horizontalGroup(g, gi, c);
    }
  });
  const groupGap = em * (s.groupGap ?? 1.1) * c.gap;
  // 多組並排：放得下才左右並列，否則上下接續
  if (s.groupFlow === 'side' && boxes.length > 1) {
    const gap = em * (s.colGap ?? 0.45) * 2 * c.gap;
    const total = boxes.reduce((n, b) => n + b.w, 0) + gap * (boxes.length - 1);
    if (total <= o.U + 1e-6) {
      const rtl = (s.order ?? 'rtl') === 'rtl';
      const order = rtl ? [...boxes].reverse() : boxes;
      let x = 0;
      const items: SpineCreditItem[] = [];
      for (const b of order) {
        items.push(...shift(b.items, x, 0));
        x += b.w + gap;
      }
      return { w: total, h: Math.max(...boxes.map((b) => b.h)), items };
    }
  }
  const w = Math.max(0, ...boxes.map((b) => b.w));
  let y = 0;
  const items: SpineCreditItem[] = [];
  boxes.forEach((b, i) => {
    if (i > 0) y += groupGap;
    items.push(...shift(b.items, (w - b.w) / 2, y));
    y += b.h;
  });
  return { w, h: y, items };
}

/** 檢查署名區塊內的元素互不重疊、每位貢獻者都有姓名、共用責任方式置中於姓名範圍（測試與印前檢查用）。 */
export function verifyCredits(c: SpineCredits, groups: SpineCreditGroup[]): string[] {
  const errs: string[] = [];
  const eps = 0.02;
  const it = c.items;
  for (let i = 0; i < it.length; i++) {
    for (let j = i + 1; j < it.length; j++) {
      const a = it[i]!;
      const b = it[j]!;
      if (a.x < b.x + b.w - eps && b.x < a.x + a.w - eps && a.y < b.y + b.h - eps && b.y < a.y + a.h - eps) errs.push(`署名「${a.text}」與「${b.text}」重疊`);
    }
  }
  groups.forEach((g, gi) => {
    for (const n of g.names) if (!it.some((x) => x.kind === 'name' && x.group === gi && x.text === n)) errs.push(`署名缺少「${n}」`);
  });
  for (const x of it) {
    if (x.x < c.x - eps || x.x + x.w > c.x + c.w + eps || x.y < c.y - eps || x.y + x.h > c.y + c.h + eps) errs.push(`署名「${x.text}」超出署名區塊`);
  }
  return errs;
}

/** 責任方式所屬的姓名範圍中線與責任方式中線的距離（mm）；共用責任方式應為 0。 */
export function roleCenterOffset(c: SpineCredits, group: number): number | undefined {
  const names = c.items.filter((i) => i.group === group && i.kind === 'name');
  const role = c.items.find((i) => i.group === group && i.kind === 'role' && i.ids.length === names.reduce((n, x) => n + x.ids.length, 0));
  if (!names.length || !role) return undefined;
  const b = bounds(names);
  return Math.abs((b.x0 + b.x1) / 2 - (role.x + role.w / 2));
}

/** 預設的西文字身寬度估算也給介面用。 */
export const creditTextWidth = (text: string, em: number) => (cjkName(text) ? advance(text, NAME_TRK_H) * em : advance(text, 0) * em);
