import { colophonText, type ColophonText } from './colophon';
import { LANGUAGES, type LanguageTag } from './languages';
import type { ColophonTemplate } from './publishingRules';
import { bookOf } from './project';
import type { Project } from './types';

/**
 * 版權頁的唯一排法。封面工作區的預覽與列印、內文排版的書頁、「版權頁」頁面與「全套」頁的預覽
 * 都用這裡產生的 HTML 與 src/styles/colophon.css，資料一律來自 colophonText()。
 */

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** 全景印務標誌（與 QjywMark 相同的圖形），版權頁裡提到全景印務的那一行前面用。 */
const MARK_SVG = '<svg class="cp-mark" viewBox="0 0 64 64" aria-hidden="true"><rect x="8" y="4" width="48" height="56" rx="5" fill="#c8102e"/><rect x="2" y="24" width="60" height="16" fill="#ffffff"/><path d="M2 36.5C10 36.5 13 30 19 30S26 34.5 32 34.5 40 27 46 27 55 33 62 33" fill="none" stroke="#16181d" stroke-width="3.2"/></svg>';

/** 兼容需要逐行讀取舊版聲明的呼叫端。 */
export const noticeLines = (s: string) => s.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

const mentionsQjyw = (s: string) => /全景印[務务]/.test(s);

type Section = 'catalog' | 'rows' | 'rights';
const TEMPLATE_ORDER: Record<ColophonTemplate, Section[]> = {
  'hong-kong': ['catalog', 'rows', 'rights'],
  international: ['rights', 'rows', 'catalog'],
  chinese: ['catalog', 'rows', 'rights'],
  'open-access': ['rights', 'catalog', 'rows'],
  edited: ['catalog', 'rights', 'rows'],
  minimal: ['rows', 'rights', 'catalog'],
};

/** 依語言登記表的字體回退設定字族（中文沿用 colophon.css 的預設，外觀不變）。 */
function fontStyle(lang: LanguageTag): string {
  if (lang === 'zh-Hans' || lang === 'zh-Hant') return '';
  return 'font-family:' + ['QJ Latin Serif', ...LANGUAGES[lang].fonts.serif].map((f) => '&quot;' + f + '&quot;').join(',') + ',serif';
}

/** 一種語言的版權頁段落（CIP、欄位、聲明），依模板排序。 */
function sectionHTML(t: ColophonText, template: ColophonTemplate, mark: boolean): string {
  const notice = t.notice.split(/\r?\n(?:[ \t]*\r?\n)+/).map((p) => '<p>' + esc(p).replace(/\r?\n/g, '<br>') + '</p>').join('');
  const catalog = t.cip.map((line, i) => '<p' + (i === 0 ? ' class="cp-cip-head"' : '') + '>' + (line ? esc(line) : '<br>') + '</p>').join('');
  const rows = t.rows.map(([key, value]) => '<div><dt>' + esc(key) + '</dt><dd>' + (mark && mentionsQjyw(value) ? MARK_SVG : '') + esc(value) + '</dd></div>').join('');
  const sections: Record<Section, string> = {
    catalog: catalog ? '<div class="cp-cip">' + catalog + '</div>' : '',
    rows: rows ? '<dl class="cp-rows">' + rows + '</dl>' : '',
    rights: t.notice ? '<div class="cp-notice">' + notice + '</div>' : '',
  };
  return TEMPLATE_ORDER[template].map((section) => sections[section]).join('');
}

/**
 * 版權頁內容（CIP、版權欄位、版權聲明），不含頁面框；放在哪一頁由呼叫端決定，內容貼齊下方。
 * 雙語版權頁：stack＝上下排列，columns＝左右兩欄；pages＝第二語言另起一頁（由 colophonSecondHTML 輸出）。
 */
export function colophonBlockHTML(project: Project, volume: number, draftPreview = false): string {
  const t = colophonText(project, volume, 'print', draftPreview);
  const { layout, mark, bilingual } = project.content.colophon;
  const style = [
    '--cp-size:' + layout.fontSize + 'pt', '--cp-leading:' + layout.leading,
    '--cp-gap:' + layout.paragraphGap + 'mm', '--cp-top:' + layout.marginTop + 'mm',
    '--cp-side:' + layout.marginSide + 'mm', '--cp-bottom:' + layout.marginBottom + 'mm',
    '--cp-rule:' + (layout.rules ? '0.4pt solid currentColor' : '0'),
  ].join(';');
  const template = layout.template ?? 'hong-kong';
  const mode = t.second ? bilingual ?? 'stack' : null;
  const part = (x: ColophonText, cls: string) => '<div class="cp-lang ' + cls + '" lang="' + x.lang + '" dir="' + x.dir + '" style="' + fontStyle(x.lang) + '">' + sectionHTML(x, template, mark) + '</div>';
  const body = t.second && mode !== 'pages'
    ? part(t, 'cp-lang-1') + part(t.second, 'cp-lang-2')
    : sectionHTML(t, template, mark);
  return '<div class="cp' + (layout.markTone === 'mono' ? ' cp-mono' : '') + ' cp-template-' + template
    + (mode && mode !== 'pages' ? ' cp-bilingual cp-bilingual-' + mode : '')
    + '" lang="' + t.lang + '" dir="' + t.dir + '" style="' + style + ';' + fontStyle(t.lang) + '">' + body + '</div>';
}

/** 雙語版權頁設為「分頁」時，第二語言那一頁的內容；其他情況回傳空字串。 */
export function colophonSecondHTML(project: Project, volume: number, draftPreview = false): string {
  const t = colophonText(project, volume, 'print', draftPreview);
  const { layout, mark, bilingual } = project.content.colophon;
  if (!t.second || bilingual !== 'pages') return '';
  const template = layout.template ?? 'hong-kong';
  return '<div class="cp' + (layout.markTone === 'mono' ? ' cp-mono' : '') + ' cp-template-' + template + '" lang="' + t.second.lang + '" dir="' + t.second.dir
    + '" style="--cp-size:' + layout.fontSize + 'pt;--cp-leading:' + layout.leading + ';--cp-gap:' + layout.paragraphGap + 'mm;--cp-top:' + layout.marginTop + 'mm;--cp-side:'
    + layout.marginSide + 'mm;--cp-bottom:' + layout.marginBottom + 'mm;--cp-rule:' + (layout.rules ? '0.4pt solid currentColor' : '0') + ';' + fontStyle(t.second.lang) + '">' + sectionHTML(t.second, template, mark) + '</div>';
}

/** 等實際出版語言所需的字型切片到位，再量度或輸出。 */
export async function loadColophonFonts(project: Project, volume: number, draftPreview = false): Promise<void> {
  if (!document.fonts) return;
  const text = colophonText(project, volume, 'print', draftPreview);
  await import('../styles/fonts.css');
  const parts = text.second ? [text, text.second] : [text];
  const loads = parts.flatMap((t) => {
    const sample = [...t.cip, ...t.rows.flat(), t.notice].join('\n');
    const families = [...new Set([LANGUAGES[t.lang].fonts.serif[0]!, 'QJ Latin Serif'])];
    return ['400', '700'].flatMap((weight) => families.map((font) => document.fonts.load(weight + ' 12px "' + font + '"', sample).catch(() => [])));
  });
  await Promise.all(loads);
}

/** 用同一份實際排印 HTML 量度成品尺寸，含頁邊距及換行。 */
export function colophonOverflows(project: Project, volume: number, draftPreview = false): boolean {
  if (typeof document === 'undefined' || !document.body) return false;
  const { trimWidth, trimHeight } = bookOf(project, volume).block;
  const sheet = document.createElement('div');
  sheet.className = 'cp-page';
  Object.assign(sheet.style, {
    position: 'absolute', visibility: 'hidden', pointerEvents: 'none',
    inset: '0 auto auto 0', width: trimWidth + 'mm', height: trimHeight + 'mm',
  });
  document.body.append(sheet);
  try {
    // 雙語分兩頁時第二頁也要量
    return [colophonBlockHTML(project, volume, draftPreview), colophonSecondHTML(project, volume, draftPreview)].filter(Boolean).some((html) => {
      sheet.innerHTML = html;
      return sheet.scrollHeight - sheet.clientHeight > 1 || sheet.scrollWidth - sheet.clientWidth > 1;
    });
  } finally {
    sheet.remove();
  }
}
