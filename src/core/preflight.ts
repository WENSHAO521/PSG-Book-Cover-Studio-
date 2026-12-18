import { bookSetOf, currencyOf, parsePrice, resolvedBarcode, resolvePricing, setActive, setIsbnClashes, volumeUsesSetIsbn } from './bookset';
import { overflows } from '../adaptive';
import { flaps, suggestedSpine } from './geometry';
import { outdatedPaper } from './papers';
import { checkTextFonts, unquote } from './fonts';
import { validateIsbn } from './isbn';
import { checkInk, checkOverlap, checkSafety, type SafetyIssue } from '../cover/engine/safety';
import { authorNames, bookOf, fontName, fullTitle, volumeName } from './project';
import type { FinishTarget, OutputMode, Project, Spec } from './types';
import { finishTargets, isElTarget } from '../template/finishes';
import { finishLabel, finishTargetLabel } from '../finish/elements';
import { isEngineTemplate } from '../template/coverTemplates';
import { LAYOUT_MASTER_SPECS } from '../cover/layout/catalog';
import { ARTWORKS } from '../cover/masters/artworks';
import { checkContributors } from './contributorChecks';
import { computeSpineLayout } from '../cover/engine/spineLayout';
import { spineInputOfBook } from '../cover/engine/spineInput';
import { checkFonts } from './fontChecks';

export type Severity = 'error' | 'warning' | 'pass';

export interface Finding {
  id: string;
  severity: Severity;
  title: string;
  detail: string;
  /** 對應到編輯面板中的欄位，點選後可直接跳過去修改 */
  field?: string;
}

/** 只看資料本身的檢查，不需要畫面。 */
export function checkContent(p: Project, mode: OutputMode, volume = 0, typeset: Record<string, number> = {}): Finding[] {
  const out: Finding[] = [];
  const book = bookOf(p, volume);
  const pricing = resolvePricing(p, volume);
  const { content: c, spec } = book;
  // 頁數與書脊試算看書芯；精裝時排版開本的書脊另含灰板
  const block = book.block;

  out.push(...checkImages(book, mode));
  out.push(...checkFonts(p));

  const isbn = validateIsbn(book.isbn);
  if (isbn.status === 'empty' && volumeUsesSetIsbn(p, volume)) {
    out.push({ id: 'isbn', severity: 'pass', title: '本冊沿用全套產品條碼', detail: '封底標示全套 ISBN。本冊沒有獨立書號。', field: 'set.isbn' });
  } else if (isbn.status === 'empty' && pricing.requiresVolume) {
    out.push({ id: 'isbn', severity: 'warning', title: 'ISBN 尚未填寫', detail: '封底不會顯示條碼。取得書號後再輸出印刷版。', field: 'isbn' });
  } else if (isbn.status === 'format') {
    out.push({ id: 'isbn', severity: 'error', title: 'ISBN 格式錯誤', detail: 'ISBN-13 應為 978 或 979 開頭的 13 位數字。', field: 'isbn' });
  } else if (isbn.status === 'checksum') {
    out.push({ id: 'isbn', severity: 'error', title: 'ISBN 校驗位錯誤', detail: `依前 12 位計算，校驗位應為 ${isbn.expected}。`, field: 'isbn' });
  } else if (isbn.status === 'valid') {
    out.push({ id: 'isbn', severity: 'pass', title: 'ISBN 校驗通過', detail: '條碼含左 11、右 7 模組靜區。只檢查數字結構，書號是否已獲配請自行核對。', field: 'isbn' });
  }

  if (!fullTitle(c)) out.push({ id: 'title', severity: 'error', title: '書名是空的', detail: '封面與書脊都需要書名。', field: 'titleLine1' });
  if (authorNames(c).length === 0) out.push({ id: 'authors', severity: 'warning', title: '沒有作者', detail: '封面、書脊和後勒口的作者欄會是空的。', field: 'authors' });
  if (pricing.requiresVolume && !book.price.trim()) out.push({ id: 'price', severity: 'warning', title: '本冊定價尚未填寫', detail: '各冊獨立發行需要本冊定價。', field: 'price' });
  else if (pricing.requiresVolume && !parsePrice(book.price)) out.push({ id: 'price', severity: 'warning', title: '本冊定價無法辨識', detail: '請填寫可辨識的金額。', field: 'price' });

  if (book.price.trim() && !currencyOf(book.price)) out.push({ id: 'price-currency', severity: 'warning', title: '定價幣別未標明', detail: '請在版權頁指定幣別，或在定價內填入 HKD、CNY、USD 等代碼。', field: 'price' });

  if (mode !== 'digital') {
    if (spec.bleed < 3) {
      out.push({ id: 'bleed', severity: 'warning', title: `出血只有 ${spec.bleed} mm`, detail: '商業印刷一般需要四邊至少 3 mm 出血，以免裁切露白。', field: 'bleed' });
    } else {
      out.push({ id: 'bleed', severity: 'pass', title: `出血 ${spec.bleed} mm`, detail: '書脊底部色帶會延伸到出血邊緣。', field: 'bleed' });
    }
  }

  const typesetPages = typeset[p.volumes[volume]?.id ?? ''];
  if (typesetPages !== undefined) {
    const f = checkTypesetPages(block, typesetPages, mode);
    if (f) out.push(f);
  }

  const suggested = suggestedSpine(block);
  if (suggested !== null && Math.abs(suggested - block.spine) > 1) {
    out.push({
      id: 'spine-calc',
      severity: 'warning',
      title: `書脊與頁數不符`,
      detail: `依 ${block.pages} 頁、紙厚 ${block.paperThickness} mm 試算約 ${suggested} mm，目前設定 ${block.spine} mm${book.part ? '（書芯厚）' : ''}。`,
      field: 'spine',
    });
  }
  const stale = outdatedPaper(block);
  if (stale) {
    const next = suggestedSpine({ ...block, paperThickness: stale.current });
    out.push({
      id: 'paper-data',
      severity: 'warning',
      title: '內文紙厚是更正前的舊數據',
      detail: `「${stale.paper.label}」每張厚度已依紙廠資料更正為 ${stale.current} mm，這本書仍用 ${stale.old} mm` +
        (next !== null ? `；依 ${block.pages} 頁試算書脊約 ${next} mm，目前設定 ${block.spine} mm` : '') + '。請在開本的書脊厚度試算改用新數據，或依印廠打樣填寫。',
      field: 'paper',
    });
  }
  if (spec.spine < 12) {
    out.push({ id: 'spine-narrow', severity: 'warning', title: `書脊只有 ${spec.spine} mm`, detail: '書脊已自動改用精簡版式，請確認仍清晰可讀，並與印廠確認書脊安全區。', field: 'spine' });
  }
  // 自動書脊排版：與畫面、PDF 同一份計算；做過的取捨列為通過，修不好的列為警告
  const spineL = computeSpineLayout(spineInputOfBook(book));
  if (spineL.warnings.length) {
    out.push({ id: 'spine-layout', severity: 'warning', title: '書脊排版需要檢查', detail: spineL.warnings.join('；') + '。請檢查「書脊」的書名與排版設定。', field: 'spineTitle' });
  } else if (spineL.title) {
    out.push({ id: 'spine-layout', severity: 'pass', title: `書脊自動排版：書名 ${spineL.title.pt.toFixed(1)} pt`, detail: spineL.notes.length ? '已自動調整：' + spineL.notes.join('；') + '。' : '書名、作者與出版社都已按書脊寬度排好。', field: 'spineTitle' });
  }
  if (p.volumes.length > 1) {
    const digits = p.volumes.map((v) => validateIsbn(v.isbn)).map((v) => (v.status === 'valid' ? v.digits : ''));
    const mine = digits[book.volumeIndex];
    const dup = mine ? digits.findIndex((d, i) => d === mine && i !== book.volumeIndex) : -1;
    if (dup >= 0) {
      out.push({ id: 'isbn-dup', severity: 'error', title: 'ISBN 與其他分冊重複', detail: `與「${volumeName(p, dup)}」使用同一個書號，每一冊都需要獨立的 ISBN。`, field: 'isbn' });
    }
    if (!book.volumeLabel) {
      out.push({ id: 'vol-label', severity: 'warning', title: '分冊名稱是空的', detail: '多冊出版時，封面與書脊需要標示冊次，例如「上册」。', field: 'volumeLabel' });
    }
  }
  out.push(...checkContributors(p, volume));
  out.push(...checkSet(p));
  if (mode !== 'digital') out.push(...checkFinishes(p));
  return out;
}

/** 特殊工藝的設定：擊凸與壓凹避開書脊；換母版後對不上的加工元素不會出版。 */
export function checkFinishes(p: Project): Finding[] {
  const f = p.style.finishes ?? {};
  const out: Finding[] = [];
  const targets = finishTargets(p.style.template);
  const relief = (t: FinishTarget) => f[t]?.some((x) => x === 'emboss' || x === 'deboss');
  const spinePress = [
    ...(['spineTitle', 'spineAuthor', 'spinePress'] as const).filter(relief),
    ...(Object.keys(f) as FinishTarget[]).filter((t) => isElTarget(t) && t.startsWith('el:spine.') && relief(t)),
  ];
  const labelOf = (t: FinishTarget) => (isElTarget(t) ? finishLabel(t.slice(3)) : targets.find((x) => x.id === t)?.label ?? finishTargetLabel(t));
  if (spinePress.length) out.push({ id: 'finish-spine', severity: 'warning', title: '書脊設定了擊凸或壓凹', detail: `${spinePress.map(labelOf).join('、')}在書脊上；書脊會彎折，擊凸、壓凹容易破紙或走位，請和印廠確認。`, field: 'style.finishes' });
  // 逐元素設定（el:）由畫面上的工藝預檢對照實際元素；這裡只管舊版分類
  const orphan = (Object.keys(f) as FinishTarget[]).filter((t) => f[t]?.length && !isElTarget(t) && !targets.some((x) => x.id === t));
  if (orphan.length) out.push({ id: 'finish-orphan', severity: 'warning', title: '部分工藝設定在這款母版沒有對應元素', detail: `${orphan.map((t) => finishTargetLabel(t)).join('、')}是原母版的元素，目前的母版不會為它們出工藝版。請在「特殊工藝」重新勾選。`, field: 'style.finishes' });
  return out;
}

/** 全套書號與定價。每一冊都會印上，所以每一冊都列出。 */
export function checkSet(p: Project): Finding[] {
  if (!setActive(p)) return [];
  const s = bookSetOf(p);
  const pricing = resolvePricing(p);
  const out: Finding[] = [];
  const isbn = validateIsbn(s.isbn);
  const usesSetBarcode = pricing.requiresSet && resolvedBarcode(p) !== 'volume';
  if (isbn.status === 'empty') {
    if (usesSetBarcode || s.distribution || s.colophon) out.push({
      id: 'set-isbn', severity: usesSetBarcode ? 'error' : 'warning', title: '全套書號尚未填寫',
      detail: usesSetBarcode ? '封底設定印全套條碼，但還沒有全套書號。' : '多卷作品的全套 ISBN 尚未填寫，請核對編配紀錄。', field: 'set.isbn',
    });
  } else if (isbn.status === 'format') {
    out.push({ id: 'set-isbn', severity: 'error', title: '全套書號格式錯誤', detail: 'ISBN-13 應為 978 或 979 開頭的 13 位數字。', field: 'set.isbn' });
  } else if (isbn.status === 'checksum') {
    out.push({ id: 'set-isbn', severity: 'error', title: '全套書號校驗位錯誤', detail: `依前 12 位計算，校驗位應為 ${isbn.expected}。`, field: 'set.isbn' });
  } else {
    const clash = setIsbnClashes(p);
    if (clash.length) {
      out.push({ id: 'set-isbn', severity: 'error', title: '全套書號與分冊書號相同', detail: `與「${clash.map((i) => volumeName(p, i)).join('」「')}」相同。全套書號必須另外申請，不能沿用任何一冊的書號。`, field: 'set.isbn' });
    } else {
      out.push({ id: 'set-isbn', severity: 'pass', title: '全套書號校驗通過', detail: '與各冊書號都不相同。校驗結果僅確認數字結構，正式分配請以編配紀錄為準。', field: 'set.isbn' });
    }
  }
  if (!pricing.requiresSet) return out;
  if (pricing.autoSet) {
    const sum = pricing.sum;
    if (sum.mixed) {
      out.push({ id: 'set-price', severity: 'warning', title: '各冊定價的幣別不一致', detail: '請統一各冊的幣別，或手動填寫全套定價。', field: 'set.price' });
    } else if (sum.total === null) {
      out.push({ id: 'set-price', severity: 'warning', title: '全套定價無法加總', detail: `${sum.missing.map((i) => volumeName(p, i)).join('、')}沒有填定價或看不出金額。可補上各冊定價，或改成手動填寫全套定價。`, field: 'set.price' });
    }
  } else if (!pricing.set.trim()) {
    out.push({ id: 'set-price', severity: 'warning', title: '全套定價尚未填寫', detail: '整套發行需要全套定價。', field: 'set.price' });
  } else if (!parsePrice(pricing.set)) {
    out.push({ id: 'set-price', severity: 'warning', title: '全套定價無法辨識', detail: '請填寫可辨識的金額。', field: 'set.price' });
  }
  if (pricing.set && parsePrice(pricing.set) && !currencyOf(pricing.set)) out.push({ id: 'set-price-currency', severity: 'warning', title: '全套定價幣別未標明', detail: '請指定幣別，或在全套定價內填入 HKD、CNY、USD 等代碼。', field: 'set.currency' });
  return out;
}

const GENERIC = new Set(['serif', 'sans-serif', 'monospace', 'cursive', 'fantasy', 'system-ui']);

const PANEL_LABEL: Record<string, string> = { backFlap: '後勒口', back: '封底', spine: '書脊', front: '封面', frontFlap: '前勒口' };

function safetyFinding(i: SafetyIssue, n: number): Finding {
  const where = PANEL_LABEL[i.panel] ?? '版面';
  if (i.byline) return {
    id: `safety-over-${i.panel}-${n}`, severity: 'error', title: `${where}署名超出排版區`,
    detail: '請檢查作者、整理者與導讀者的姓名及角色，調小署名字級或縮短署名後再輸出。', field: `panel:${i.panel}`,
  };
  return i.kind === 'overflow'
    ? { id: `safety-over-${i.panel}-${n}`, severity: 'error', title: `${where}「${i.what}」放不下`, detail: '縮到最小字級仍超出欄位。請縮短文字，或加寬開本與書脊。', field: `panel:${i.panel}` }
    : { id: `safety-${i.panel}-${n}`, severity: 'error', title: `${where}「${i.what}」超出安全區 ${i.by} mm`, detail: i.edited ? '這個元素在專業編輯裡移動或放大過，離裁切線、折線或書槽太近。請在專業編輯把它移回來或還原。' : '離裁切線、折線或書槽太近，裁切時可能被切到。請縮短文字或調整開本。', field: `panel:${i.panel}` };
}

/** 需要實際排版結果的檢查：文字溢出與字型載入。傳入畫布上的展開封面節點。 */
export function checkLayout(jacket: HTMLElement | null, fonts?: FontFaceSet): Finding[] {
  const out: Finding[] = [];
  if (!jacket) return out;
  const overflow: Finding[] = [];
  // 新母版（母版引擎）：量測每段文字、條碼與標誌是否在安全區內、自動縮字是否放得下
  const engine = jacket.classList.contains('cm-flat');
  if (engine) {
    overflow.push(...checkSafety(jacket).map(safetyFinding));
    checkOverlap(jacket).forEach((o, n) => overflow.push({
      id: `overlap-${o.panel}-${n}`, severity: 'warning', title: `${PANEL_LABEL[o.panel] ?? '版面'}「${o.a}」與「${o.b}」重疊`,
      detail: '專業編輯移動或放大後壓到其他文字。若不是刻意的疊排，請在專業編輯調整位置。', field: `panel:${o.panel}`,
    }));
    const ink = checkInk(jacket);
    if (ink.length) out.push({
      id: 'ink-black', severity: 'warning', title: `${ink.length} 處小字用近黑色而非中性黑`,
      detail: `例如${ink.slice(0, 3).map((i) => `${PANEL_LABEL[i.panel] ?? ''}「${i.what}」${i.pt} pt ${i.color}`).join('、')}。CMYK 交印只把中性灰轉成單色黑版，這些字會四色疊印，套印不準時有彩色毛邊；可在專業編輯把顏色改成中性黑（例如 #1a1a1a）。`,
    });
  }
  if (!engine) jacket.querySelectorAll<HTMLElement>('[data-panel]').forEach((panel) => {
    const clipped = clippedText(panel);
    if (clipped) {
      const key = panel.dataset.panel ?? '';
      overflow.push({
        id: `overflow-x-${key}`,
        severity: 'error',
        title: `${PANEL_LABEL[key] ?? '版面'}有文字被左右裁掉`,
        detail: `「${clipped.slice(0, 16)}」超出這一面的寬度，例如過長的關鍵詞或不換行的單行。請縮短文字或加寬開本。`,
        field: `panel:${key}`,
      });
    }
    if (overflows(panel, 'y', 2)) {
      const key = panel.dataset.panel ?? '';
      overflow.push({
        id: `overflow-${key}`,
        severity: 'error',
        title: `${PANEL_LABEL[key] ?? '版面'}文字超出版面`,
        detail: '內容高度超出這一面的版心。請精簡文字，或調整開本與書脊。',
        field: `panel:${key}`,
      });
    }
  });
  if (!engine) jacket.querySelectorAll<HTMLElement>('[data-fit]').forEach((el) => {
    if (overflows(el, 'inline', 2)) {
      overflow.push({
        id: `overflow-${el.dataset.field}`,
        severity: 'error',
        title: `「${(el.textContent ?? '').trim().slice(0, 12)}」超出寬度`,
        detail: '這一行在目前尺寸下放不下，會被裁掉。',
        field: el.dataset.field,
      });
    }
  });
  out.push(...overflow);
  if (overflow.length === 0) {
    out.push({ id: 'overflow', severity: 'pass', title: '沒有文字溢出', detail: '五個版面的文字都在版心內。' });
  }

  if (fonts) {
    // 中文網路字型依字元切片載入，所以按版面上實際的字族堆疊、字重與文字逐字檢查
    const groups = new Map<string, { families: string[]; weight: number; style: string; text: string }>();
    const view = jacket.ownerDocument.defaultView;
    jacket.querySelectorAll<HTMLElement>('*').forEach((el) => {
      const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent ?? '').join('').trim();
      if (!own || !view) return;
      const cs = view.getComputedStyle(el);
      const families = cs.fontFamily.split(',').map(unquote).filter((f) => f && !GENERIC.has(f));
      if (!families.length) return;
      const style = cs.fontStyle || 'normal';
      const weight = Number(cs.fontWeight) || 400;
      const key = `${families.join(',')}|${weight}|${style}`;
      const g = groups.get(key) ?? { families, weight, style, text: '' };
      g.text += own;
      groups.set(key, g);
    });
    const faces = [...fonts];
    const report = { notLoaded: new Set<string>(), uncovered: new Set<string>() };
    for (const g of groups.values()) checkTextFonts(faces, g.families, g.weight, g.style, g.text, report);
    const missing = [...new Set([...report.notLoaded].map(fontName))];
    out.push(
      missing.length
        ? { id: 'fonts', severity: 'warning', title: '部分字型未載入', detail: `${missing.join('、')} 尚未載入，輸出時可能以系統字型代替。請確認網路連線後重新檢查。` }
        : { id: 'fonts', severity: 'pass', title: '字型已載入', detail: '字型由本站提供，輸出 PDF 時會以向量嵌入。' },
    );
    if (report.uncovered.size) {
      const chars = [...report.uncovered];
      out.push({
        id: 'glyphs',
        severity: 'warning',
        title: `有 ${chars.length} 個字沒有對應字型`,
        detail: `「${chars.slice(0, 12).join(' ')}${chars.length > 12 ? ' …' : ''}」不在本站提供的字型裡，畫面與 PDF 會改用系統字型，換電腦可能顯示成方塊。請改用常見寫法，或告訴我們需要加入哪種文字的字型。`,
      });
    }
  }
  return out;
}

export function summarizeFindings(list: Finding[]) {
  const errors = list.filter((f) => f.severity === 'error').length;
  const warnings = list.filter((f) => f.severity === 'warning').length;
  return { errors, warnings, ok: errors === 0 };
}

export const SEVERITY_ORDER: Record<Severity, number> = { error: 0, warning: 1, pass: 2 };

/** 找出超出版面左右邊界的文字（裝飾元素除外），回傳第一段被裁掉的文字。 */
function clippedText(panel: HTMLElement): string | null {
  const doc = panel.ownerDocument;
  if (typeof doc.createRange !== 'function') return null;
  const box = panel.getBoundingClientRect();
  if (box.width === 0) return null;
  const walker = doc.createTreeWalker(panel, NodeFilter.SHOW_TEXT);
  const range = doc.createRange();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent?.trim();
    if (!text) continue;
    const host = node.parentElement;
    // 只看版面內的裝飾標記；版面外層（例如背景量測容器）的 aria-hidden 不算
    const deco = host?.closest('[aria-hidden="true"], .wm, svg');
    if (!host || (deco && panel.contains(deco))) continue;
    range.selectNodeContents(node);
    if (typeof range.getBoundingClientRect !== 'function') return null;
    const r = range.getBoundingClientRect();
    if (r.width === 0) continue;
    if (r.left < box.left - 2 || r.right > box.right + 2) return text;
  }
  return null;
}

/** 圖片在成品尺寸上的有效解析度：300 ppi 以上適合印刷，150 ppi 以下會明顯模糊。 */
export function effectivePpi(imgW: number, imgH: number, boxWmm: number, boxHmm: number) {
  return Math.round(Math.min(imgW / (boxWmm / 25.4), imgH / (boxHmm / 25.4)));
}

function checkImages(book: ReturnType<typeof bookOf>, mode: OutputMode): Finding[] {
  if (mode === 'digital') return [];
  const out: Finding[] = [];
  const { spec, style } = book;
  const bleed = spec.bleed;
  const f = flaps(spec);
  const rate = (id: string, label: string, ppi: number, field: string) => {
    if (ppi < 150) out.push({ id, severity: 'error', title: `${label}解析度太低（約 ${ppi} ppi）`, detail: '印刷會明顯模糊。請換成更大的原圖，至少 300 ppi。', field });
    else if (ppi < 300) out.push({ id, severity: 'warning', title: `${label}解析度偏低（約 ${ppi} ppi）`, detail: '印刷建議 300 ppi 以上，近看可能略顯模糊。', field });
    else out.push({ id, severity: 'pass', title: `${label}解析度足夠（約 ${ppi} ppi）`, detail: '以成品尺寸加出血計算。', field });
  };
  // 新母版不畫舊版的封面圖片與書脊連圖（留在書稿裡但不輸出），改檢查母版內建的館藏圖
  if (isEngineTemplate(style.template)) return checkBuiltinArt(book);
  const img = style.art.image;
  if (img) {
    const h = spec.trimHeight + bleed * 2;
    const w = style.art.placement === 'spread' ? f.back + spec.trimWidth * 2 + spec.spine + f.front + bleed * 2 : spec.trimWidth + bleed;
    const boxH = style.art.placement === 'frontTop' ? spec.trimHeight / 2 + bleed : style.art.placement === 'frontBottom' ? spec.trimHeight * 0.45 + bleed : h;
    rate('img-cover', '封面圖片', effectivePpi(img.width, img.height, w, boxH), 'art.image');
  }
  const sp = style.spineArt;
  if (sp.source === 'image' && sp.image) {
    rate('img-spine', '書脊連圖', effectivePpi(sp.image.width, sp.image.height, Math.max(book.spineTotal, spec.spine), spec.trimHeight + bleed * 2), 'spineArt');
  }
  return out;
}

/**
 * 版式母版內建的館藏圖（或從館藏圖庫換上的作品）：以實際輸出的檔案（倉庫內的預覽檔）和版式裡的放置尺寸計算有效解析度。
 * 放置框以 B5 176×250 mm 為基準，依開本等比換算，出血邊延伸到出血線，並計入專業編輯的圖框大小與裁切放大。
 * 關閉或隱藏圖像層、隱藏這張圖、或換成自己上傳的圖時不檢查。
 */
function checkBuiltinArt(book: ReturnType<typeof bookOf>): Finding[] {
  if (book.style.coverNoArt) return [];
  const M = LAYOUT_MASTER_SPECS.find((x) => x.id === book.style.template);
  if (!M?.layout.art?.length) return [];
  const { trimWidth: W, trimHeight: H } = book.spec;
  const bleed = book.spec.bleed;
  const kx = W / 176;
  const ky = H / 250;
  const edits = book.style.coverEdits?.[M.id] ?? {};
  const uses = M.layout.art.flatMap((z, i) => {
    const key = i === 0 ? 'main' : 'art' + (i + 1);
    const e = edits['art.' + key];
    // 換成自己上傳的圖、或圖片／整個圖像層被隱藏時不印這張館藏圖
    if (e?.src || e?.hidden || edits['art.illus']?.hidden) return [];
    const met = e?.met ?? M.art?.[z.n ?? 0]?.met;
    const a = met ? ARTWORKS.find((x) => x.objectId === met) : undefined;
    if (!a) return [];
    const bl = z.bleed ?? {};
    const w = z.box.w * kx + (bl.l ? z.box.x * kx : 0) + (bl.r ? W - (z.box.x + z.box.w) * kx + bleed : 0);
    const h = z.box.h * ky + (bl.t ? z.box.y * ky + bleed : 0) + (bl.b ? H - (z.box.y + z.box.h) * ky + bleed : 0);
    // 與 artGeometry 相同：圖框大小（scale）與裁切放大（zoom）都會把圖放大印
    const k = (e?.scale ?? 100) / 100;
    const mmPerPx = Math.max((w * k) / a.preview.width, (h * k) / a.preview.height) * ((e?.zoom ?? 100) / 100);
    return [{ title: a.title, use: i === 0 ? '封面主圖' : `封面第 ${i + 1} 幅圖`, ppi: Math.round(25.4 / mmPerPx) }];
  });
  if (!uses.length) return [];
  const worst = uses.reduce((a, b) => (b.ppi < a.ppi ? b : a));
  const where = `${worst.use}（${worst.title}）`;
  const tail = '這張圖是母版內建的大都會博物館公有領域作品，尚未逐張人工審閱；正式印刷前請換用博物館原圖並核對，或在專業編輯關閉圖像層。';
  if (worst.ppi < 150) return [{ id: 'img-builtin', severity: 'error', title: `母版內建圖像解析度太低（約 ${worst.ppi} ppi）`, detail: `${where}印刷會明顯模糊。${tail}`, field: 'template' }];
  if (worst.ppi < 300) return [{ id: 'img-builtin', severity: 'warning', title: `母版內建圖像解析度偏低（約 ${worst.ppi} ppi）`, detail: `${where}。${tail}`, field: 'template' }];
  return [{ id: 'img-builtin', severity: 'warning', title: '母版內建圖像尚未人工審閱', detail: `解析度約 ${worst.ppi} ppi 以上。${tail}` , field: 'template' }];
}

const PAGES_FIX = '開本頁數是手動填的。到出版資訊的「開本與裝幀」勾選「頁數跟著正文排版自動更新」，或到正文排版的「書前與頁碼」按「把頁數寫入開本」。';

/** 內文實際排出的頁數與開本記錄的頁數不同時，書脊與印張都會算錯。 */
export function checkTypesetPages(spec: Spec, typesetPages: number, mode: OutputMode): Finding | null {
  if (!(typesetPages > 0)) return null;
  const even = typesetPages + (typesetPages % 2);
  if (even === spec.pages) return null;
  const spine = suggestedSpine({ ...spec, pages: even });
  const before = suggestedSpine(spec);
  // 只看頁數差異對書脊的影響；書脊本身是否與頁數相符由 spine-calc 檢查
  const off = spine === null || before === null || Math.abs(spine - before) > 0.5;
  return {
    id: 'typeset-pages',
    // 開本還沒填過頁數時（書脊多半是手動設定）只提醒，不擋輸出
    severity: off && mode !== 'digital' && spec.pages > 0 ? 'error' : 'warning',
    title: `內文排出 ${even} 頁，開本記錄 ${spec.pages || 0} 頁`,
    detail: off
      ? `${spine === null ? '' : `依內文頁數試算書脊約 ${spine} mm，目前 ${spec.spine} mm。`}${PAGES_FIX}`
      : `書脊寬度影響不大，但版權頁的頁數與印張會不對。${PAGES_FIX}`,
    field: 'pages',
  };
}
