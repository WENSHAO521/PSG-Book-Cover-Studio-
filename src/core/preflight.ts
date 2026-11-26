import { suggestedSpine } from './geometry';
import { validateIsbn } from './isbn';
import { authorNames, bookOf, fontName, fullTitle, volumeName, watermarkStyle } from './project';
import type { OutputMode, Project } from './types';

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
export function checkContent(p: Project, mode: OutputMode, volume = 0): Finding[] {
  const out: Finding[] = [];
  const book = bookOf(p, volume);
  const { content: c, spec } = book;

  const isbn = validateIsbn(book.isbn);
  if (isbn.status === 'empty') {
    out.push({ id: 'isbn', severity: 'warning', title: 'ISBN 尚未填寫', detail: '封底不會顯示條碼。取得書號後再輸出印刷版。', field: 'isbn' });
  } else if (isbn.status === 'format') {
    out.push({ id: 'isbn', severity: 'error', title: 'ISBN 格式錯誤', detail: 'ISBN-13 應為 978 或 979 開頭的 13 位數字。', field: 'isbn' });
  } else if (isbn.status === 'checksum') {
    out.push({ id: 'isbn', severity: 'error', title: 'ISBN 校驗位錯誤', detail: `依前 12 位計算，校驗位應為 ${isbn.expected}。`, field: 'isbn' });
  } else {
    out.push({ id: 'isbn', severity: 'pass', title: 'ISBN 校驗通過', detail: '條碼含左 11、右 7 模組靜區。只檢查數字結構，書號是否已獲配請自行核對。', field: 'isbn' });
  }

  if (!fullTitle(c)) out.push({ id: 'title', severity: 'error', title: '書名是空的', detail: '封面與書脊都需要書名。', field: 'titleLine1' });
  if (authorNames(c).length === 0) out.push({ id: 'authors', severity: 'warning', title: '沒有作者', detail: '封面、書脊和後勒口的作者欄會是空的。', field: 'authors' });
  if (!book.price.trim()) out.push({ id: 'price', severity: 'warning', title: '定價尚未填寫', detail: '封底定價欄會是空的。', field: 'price' });

  if (mode !== 'digital') {
    if (spec.bleed < 3) {
      out.push({ id: 'bleed', severity: 'warning', title: `出血只有 ${spec.bleed} mm`, detail: '商業印刷一般需要四邊至少 3 mm 出血，以免裁切露白。', field: 'bleed' });
    } else {
      out.push({ id: 'bleed', severity: 'pass', title: `出血 ${spec.bleed} mm`, detail: '書脊底部色帶會延伸到出血邊緣。', field: 'bleed' });
    }
  }

  const suggested = suggestedSpine(spec);
  if (suggested !== null && Math.abs(suggested - spec.spine) > 1) {
    out.push({
      id: 'spine-calc',
      severity: 'warning',
      title: `書脊與頁數不符`,
      detail: `依 ${spec.pages} 頁、紙厚 ${spec.paperThickness} mm 試算約 ${suggested} mm，目前設定 ${spec.spine} mm。`,
      field: 'spine',
    });
  }
  if (spec.spine < 12) {
    out.push({ id: 'spine-narrow', severity: 'warning', title: `書脊只有 ${spec.spine} mm`, detail: '書脊文字會自動縮小，請確認仍清晰可讀，並與印廠確認書脊安全區。', field: 'spine' });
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
  return out;
}

const PANEL_LABEL: Record<string, string> = { backFlap: '後勒口', back: '封底', spine: '書脊', front: '封面', frontFlap: '前勒口' };

/** 需要實際排版結果的檢查：文字溢出與字型載入。傳入畫布上的展開封面節點。 */
export function checkLayout(p: Project, jacket: HTMLElement | null, fonts?: FontFaceSet): Finding[] {
  const out: Finding[] = [];
  if (!jacket) return out;
  const overflow: Finding[] = [];
  jacket.querySelectorAll<HTMLElement>('[data-panel]').forEach((panel) => {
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
    if (panel.scrollHeight > panel.clientHeight + 2) {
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
  jacket.querySelectorAll<HTMLElement>('[data-fit]').forEach((el) => {
    const vertical = getComputedStyle(el).writingMode.startsWith('vertical');
    if (vertical ? el.scrollHeight > el.clientHeight + 2 : el.scrollWidth > el.clientWidth + 2) {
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
    const wm = watermarkStyle(p.style.wm.show ? p.style.watermark : 'none');
    const c = p.content;
    // 中文網路字型依字元切片載入，所以用版面上實際出現的文字檢查
    const required: [string, string][] = [
      ['Noto Sans SC', `${c.titleLine1}${c.titleLine2}`.trim() || '书'],
      ['Noto Serif TC', c.publisherZh.trim() || '書'],
      ['Noto Serif', c.publisherEn.trim() || 'A'],
      ['IBM Plex Mono', '0123456789'],
    ];
    if (wm.family && c.watermark.trim()) required.push([wm.family, c.watermark.trim()]);
    const missing = required.filter(([f, text]) => !fonts.check(`16px "${f}"`, text)).map(([f]) => fontName(f));
    out.push(
      missing.length
        ? { id: 'fonts', severity: 'warning', title: '部分字型未載入', detail: `${missing.join('、')} 尚未載入，輸出時可能以系統字型代替。請連上網路後重新檢查。` }
        : { id: 'fonts', severity: 'pass', title: '字型已載入', detail: '輸出 PDF 時字型會以向量嵌入。' },
    );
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
    if (!host || host.closest('[aria-hidden="true"], .wm, svg')) continue;
    range.selectNodeContents(node);
    if (typeof range.getBoundingClientRect !== 'function') return null;
    const r = range.getBoundingClientRect();
    if (r.width === 0) continue;
    if (r.left < box.left - 2 || r.right > box.right + 2) return text;
  }
  return null;
}
