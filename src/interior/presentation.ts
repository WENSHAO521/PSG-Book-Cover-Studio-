/** 贈書頁：書前獨立奇數頁，留白手寫或印好贈言。排版、EPUB 與介面共用這裡的字樣與排法。 */
import type { InteriorLayout, PresentationPage } from '../core/types';
import { isEnglishLayout } from './engine';
import { bookLanguage, isCjkLanguage } from './language';

export type PresentationLang = 'tc' | 'sc' | 'ja' | 'ko' | 'en';

interface Labels {
  /** 頁名（介面、EPUB 文件標題、警告） */
  name: string;
  /** 受贈人後面的字（惠存）；西文放在名字前面（Presented to） */
  to: string;
  /** 贈書人後面的字（敬贈）；西文放在名字前面（From） */
  from: string;
  /** 日期：東亞文字是「年、月、日」三格，西文是一個標籤 */
  date: string[];
  /** 西文標籤放在名字前面 */
  labelFirst: boolean;
}

export const PRESENTATION_LABELS: Record<PresentationLang, Labels> = {
  tc: { name: '贈書頁', to: '惠存', from: '敬贈', date: ['年', '月', '日'], labelFirst: false },
  sc: { name: '赠书页', to: '惠存', from: '敬赠', date: ['年', '月', '日'], labelFirst: false },
  ja: { name: '献呈ページ', to: '様', from: '謹呈', date: ['年', '月', '日'], labelFirst: false },
  ko: { name: '증정 페이지', to: '님께', from: '드림', date: ['년', '월', '일'], labelFirst: false },
  en: { name: 'Presentation', to: 'Presented to', from: 'From', date: ['Date'], labelFirst: true },
};

export function presentationLang(layout: Pick<InteriorLayout, 'language' | 'script'> & Partial<Pick<InteriorLayout, 'template'>>): PresentationLang {
  const lang = bookLanguage(layout);
  if (!isCjkLanguage(lang) || (layout.template && isEnglishLayout({ ...layout, template: layout.template }))) return 'en';
  if (lang === 'ja') return 'ja';
  if (lang === 'ko') return 'ko';
  return lang === 'zh-Hans' || (lang !== 'zh-Hant' && layout.script === 'sc') ? 'sc' : 'tc';
}

/** 使用者自己已經寫了「惠存」「敬贈」之類的落款時，不再重複加。 */
const OWN_TO = /(惠存|存念|雅正|雅存|留念|指正|教正|清賞|清赏|惠鑒|惠鉴|惠览|惠覽|様|님께)\s*$/;
const OWN_FROM = /(敬贈|敬赠|謹贈|谨赠|敬呈|謹呈|谨呈|拜贈|拜赠|贈|赠|題|题|드림)\s*$/;

const filled = (p: PresentationPage) => !!(p.recipient?.trim() || p.message?.trim() || p.giver?.trim() || p.date?.trim());

/**
 * 這一份輸出要不要排贈書頁：手寫格線只進印刷版；印好的贈言三種輸出都排，但一個字都沒填時不排。
 */
export function presentationActive(p: PresentationPage | undefined, medium: 'print' | 'pdf' | 'epub'): p is PresentationPage {
  if (!p?.on) return false;
  if (p.mode === 'printed') return filled(p);
  return medium === 'print';
}

/** 贈書頁內文（不含外框）。text 負責跳脫，直排時轉成直排用的字元。 */
export function presentationBody(p: PresentationPage, lang: PresentationLang, text: (s: string) => string): string {
  const L = PRESENTATION_LABELS[lang];
  const label = (s: string) => `<span class="ip-pr-label">${text(s)}</span>`;
  const name = (s: string) => `<span class="ip-pr-name">${text(s.trim())}</span>`;
  const line = (cls: string, raw: string, word: string, own: RegExp) =>
    `<p class="${cls}">${L.labelFirst ? `${label(word)}${name(raw)}` : own.test(raw) ? name(raw) : `${name(raw)}${label(word)}`}</p>`;
  if (p.mode === 'blank') {
    const fill = (size = '') => `<span class="ip-pr-fill${size ? ` is-${size}` : ''}"></span>`;
    if (p.blankStyle === 'name') return `<p class="ip-pr-to">${fill('long')}</p>`;
    if (p.blankStyle === 'lines') {
      return [
        `<p class="ip-pr-to">${fill()}</p>`,
        `<div class="ip-pr-rules" aria-hidden="true">${'<span class="ip-pr-rule"></span>'.repeat(3)}</div>`,
        `<p class="ip-pr-from">${fill()}</p>`,
        `<p class="ip-pr-date">${fill('mid')}</p>`,
      ].join('');
    }
    const date = L.date.length > 1 ? L.date.map((d) => `${fill('short')}${label(d)}`).join('') : `${label(L.date[0]!)}${fill()}`;
    return [
      `<p class="ip-pr-to">${L.labelFirst ? label(L.to) + fill() : fill() + label(L.to)}</p>`,
      `<div class="ip-pr-rules" aria-hidden="true">${'<span class="ip-pr-rule"></span>'.repeat(3)}</div>`,
      `<p class="ip-pr-from">${L.labelFirst ? label(L.from) + fill() : fill() + label(L.from)}</p>`,
      `<p class="ip-pr-date">${date}</p>`,
    ].join('');
  }
  const out: string[] = [];
  if (p.recipient?.trim()) out.push(line('ip-pr-to', p.recipient, L.to, OWN_TO));
  const message = (p.message ?? '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  if (message.length) out.push(`<div class="ip-pr-msg">${message.map((s) => `<p>${text(s)}</p>`).join('')}</div>`);
  if (p.giver?.trim()) out.push(line('ip-pr-from', p.giver, L.from, OWN_FROM));
  if (p.date?.trim()) out.push(`<p class="ip-pr-date">${text(p.date.trim())}</p>`);
  return out.join('');
}

/** 印刷與固定版式 PDF 用的整頁 HTML（頁面種類沿用扉頁，不印頁碼與書眉）。 */
export const presentationPageHTML = (p: PresentationPage, lang: PresentationLang, text: (s: string) => string) =>
  `<div class="ip-title ip-title-presentation is-${p.mode}${p.mode === 'blank' && p.blankStyle && p.blankStyle !== 'labeled' ? ` is-${p.blankStyle}-only` : ''} ip-pr-${lang}">${presentationBody(p, lang, text)}</div>`;
