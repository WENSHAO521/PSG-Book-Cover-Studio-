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

export const PRESENTATION_FONTS: [NonNullable<PresentationPage['presentationFont']>, string][] = [
  ['auto', '依書籍語言選擇書法字體'], ['inherit', '沿用正文／母版'],
  ['iansui', '芫荽（手寫楷體）'], ['wenkai', '霞鶩文楷'], ['mashanzheng', '馬善政楷（毛筆）'],
  ['longcang', '龍藏（行書・簡體）'], ['nanumbrush', '나눔붓（韓文毛筆）'],
  ['yujisyuku', '佑字肅（日文書法）'], ['cormorant', 'Cormorant Garamond（西文）'],
];
const FONT_FAMILIES = { iansui: 'Iansui', wenkai: 'LXGW WenKai TC', mashanzheng: 'Ma Shan Zheng', longcang: 'Long Cang', nanumbrush: 'Nanum Brush Script', yujisyuku: 'Yuji Syuku', cormorant: 'Cormorant Garamond' } as const;
export function presentationFontFamilies(p: PresentationPage, lang: PresentationLang): string[] {
  const selected = p.presentationFont ?? (p.mode === 'custom' ? 'auto' : 'inherit');
  if (selected === 'inherit') return [];
  const key = selected === 'auto' ? ({ tc: 'iansui', sc: 'mashanzheng', ja: 'yujisyuku', ko: 'nanumbrush', en: 'cormorant' } as const)[lang] : selected;
  const family = FONT_FAMILIES[key];
  if (!family) return [];
  const fallback = ({tc:'Noto Serif TC',sc:'Noto Serif SC',ja:'Noto Serif JP',ko:'Noto Serif KR',en:'Noto Serif'} as const)[lang];
  return [...new Set([family, ...(lang === 'tc' ? ['LXGW WenKai TC'] : []), fallback])];
}
/** Only vetted built-in family names are interpolated; EPUB collector recognizes the same explicit scope. */
export function presentationFontAttrs(p: PresentationPage, lang: PresentationLang): string {
  const families = presentationFontFamilies(p, lang);
  return families.length ? ` style="font-family:${families.map(f => `'${f}'`).join(',')},serif;font-weight:400"` : '';
}
const customPrinted = (p: PresentationPage) => !!(((p.recipientMode ?? 'print') === 'print' && p.recipient?.trim()) || p.message?.trim() || (!p.giverHand && p.giver?.trim()) || (!p.dateHand && p.date?.trim()));
const filled = (p: PresentationPage) => !!(p.recipient?.trim() || p.message?.trim() || p.giver?.trim() || p.date?.trim());

/**
 * 這一份輸出要不要排贈書頁：手寫格線只進印刷版；印好的贈言三種輸出都排，但一個字都沒填時不排。
 */
export function presentationActive(p: PresentationPage | undefined, medium: 'print' | 'pdf' | 'epub'): p is PresentationPage {
  if (!p?.on) return false;
  if (p.mode === 'custom') return medium !== 'epub' || customPrinted(p);
  if (p.mode === 'printed') return filled(p);
  return medium === 'print';
}

/** 贈書頁內文（不含外框）。text 負責跳脫，直排時轉成直排用的字元。 */
export function presentationBody(p: PresentationPage, lang: PresentationLang, text: (s: string) => string, medium: 'print' | 'pdf' | 'epub' = 'print', grouped = false): string {
  const L = PRESENTATION_LABELS[lang];
  const label = (s: string) => `<span class="ip-pr-label">${text(s)}</span>`;
  const name = (s: string) => `<span class="ip-pr-name">${text(s.trim())}</span>`;
  const line = (cls: string, raw: string, word: string, own: RegExp) =>
    `<p class="${cls}">${!word || own.test(raw) || (L.labelFirst ? raw.trim().toLowerCase().startsWith(word.toLowerCase() + ' ') || raw.trim().toLowerCase() === word.toLowerCase() : raw.trim().endsWith(word)) ? name(raw) : L.labelFirst ? label(word) + name(raw) : name(raw) + label(word)}</p>`;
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
  const custom = p.mode === 'custom';
  const to = custom ? (p.recipientHonorific ?? L.to).trim() : L.to;
  const from = custom ? (p.giverHonorific ?? L.from).trim() : L.from;
  const hand = (cls: string, word = '') => {
    const length = p.handLength ?? 8;
    const space = `<span aria-hidden="true" class="ip-pr-hand${p.handGuide ? ' is-ruled' : ''}" style="inline-size:${[4,6,8,12].includes(length) ? length : 8}em"></span>`;
    const honorific = word ? label(word) : '';
    return `<p class="${cls}">${L.labelFirst ? honorific + space : space + honorific}</p>`;
  };
  const recipientMode = custom ? p.recipientMode ?? 'print' : 'print';
  if (recipientMode === 'hand' && medium !== 'epub') out.push(hand('ip-pr-to', to));
  if (recipientMode === 'print' && p.recipient?.trim()) out.push(line('ip-pr-to', p.recipient, to, OWN_TO));
  const message = (p.message ?? '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  if (message.length) out.push(`<div class="ip-pr-msg">${message.map((s) => `<p>${text(s)}</p>`).join('')}</div>`);
  const signature: string[] = [];
  if (custom && p.giverHand) {
    if (medium !== 'epub') signature.push(hand('ip-pr-from', from));
  } else if (p.giver?.trim()) signature.push(line('ip-pr-from', p.giver, from, OWN_FROM));
  if (custom && p.dateHand) {
    if (medium !== 'epub') signature.push(hand('ip-pr-date'));
  } else if (p.date?.trim()) signature.push(`<p class="ip-pr-date">${text(p.date.trim())}</p>`);
  if (custom && grouped && medium !== 'epub') {
    const group = (cls: string, rows: string[]) => rows.length ? `<div class="${cls}">${rows.join('')}</div>` : '';
    return group('ip-pr-main', out) + group('ip-pr-signature', signature);
  }
  return [...out, ...signature].join('');
}

/** 印刷與固定版式 PDF 用的整頁 HTML（頁面種類沿用扉頁，不印頁碼與書眉）。 */
export const presentationPageHTML = (p: PresentationPage, lang: PresentationLang, text: (s: string) => string) =>
  `<div class="ip-title ip-title-presentation is-${p.mode}${p.mode === 'blank' && p.blankStyle && p.blankStyle !== 'labeled' ? ` is-${p.blankStyle}-only` : ''} ip-pr-${lang}${presentationFontFamilies(p, lang).length ? ' ip-inline-format' : ''}"${presentationFontAttrs(p, lang)}>${presentationBody(p, lang, text, 'print', true)}</div>`;
