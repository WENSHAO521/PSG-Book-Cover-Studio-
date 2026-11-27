import { colophonText } from './colophon';
import type { Project } from './types';

/**
 * 版權頁的唯一排法。封面工作區的預覽與列印、內文排版的書頁、「版權頁」頁面與「全套」頁的預覽
 * 都用這裡產生的 HTML 與 src/styles/colophon.css，資料一律來自 colophonText()。
 */

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** 全景印務標誌（與 QjywMark 相同的圖形），版權頁裡提到全景印務的那一行前面用。 */
const MARK_SVG = '<svg class="cp-mark" viewBox="0 0 64 64" aria-hidden="true"><rect x="8" y="4" width="48" height="56" rx="5" fill="#c8102e"/><rect x="2" y="24" width="60" height="16" fill="#ffffff"/><path d="M2 36.5C10 36.5 13 30 19 30S26 34.5 32 34.5 40 27 46 27 55 33 62 33" fill="none" stroke="#16181d" stroke-width="3.2"/></svg>';

/** 版權聲明裡按的回車就是換行；空行略過。 */
export const noticeLines = (s: string) => s.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

const mentionsQjyw = (s: string) => /全景印[務务]/.test(s);

/** 版權頁內容（CIP、版權欄位、版權聲明），不含頁面框；放在哪一頁由呼叫端決定，內容貼齊下方。 */
export function colophonBlockHTML(project: Project, volume: number): string {
  const t = colophonText(project, volume);
  const mark = project.content.colophon.mark;
  return `<div class="cp">
<div class="cp-cip">${t.cip.map((l, i) => `<p${i === 0 ? ' class="cp-cip-head"' : ''}>${esc(l)}</p>`).join('')}</div>
<dl class="cp-rows">${t.rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${mark && mentionsQjyw(v) ? MARK_SVG : ''}${esc(v)}</dd></div>`).join('')}</dl>
${t.notice ? `<div class="cp-notice">${noticeLines(t.notice).map((l) => `<p>${esc(l)}</p>`).join('')}</div>` : ''}
</div>`;
}
