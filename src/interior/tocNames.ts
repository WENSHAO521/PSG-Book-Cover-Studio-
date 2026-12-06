import type { BookLanguage } from './language';

/**
 * 目錄類標題的常用名稱（含古籍用法）：分冊目錄、總目錄、圖目錄、表目錄。
 * 每個名稱有繁、簡兩種字形；只在中文書提供，其他語言仍可自由輸入。
 */
export type TocNameKey = 'toc' | 'setToc' | 'lof' | 'lot';

export interface TocName {
  tc: string;
  sc: string;
  /** 選單上的說明 */
  hint: string;
}

export const TOC_NAMES: Record<TocNameKey, TocName[]> = {
  toc: [
    { tc: '目錄', sc: '目录', hint: '現代通用' },
    { tc: '目次', sc: '目次', hint: '古籍、學術書常用' },
    { tc: '卷目', sc: '卷目', hint: '分卷的古籍' },
    { tc: '篇目', sc: '篇目', hint: '分篇的文集' },
    { tc: '細目', sc: '细目', hint: '列到節、小節的詳細目錄' },
  ],
  setToc: [
    { tc: '總目錄', sc: '总目录', hint: '現代通用' },
    { tc: '總目', sc: '总目', hint: '古籍、叢書常用' },
    { tc: '總目次', sc: '总目次', hint: '與分冊「目次」相配' },
    { tc: '全書總目', sc: '全书总目', hint: '多卷本全書' },
  ],
  lof: [
    { tc: '圖目錄', sc: '图目录', hint: '現代通用' },
    { tc: '圖目', sc: '图目', hint: '簡稱' },
    { tc: '插圖目錄', sc: '插图目录', hint: '插圖為主' },
    { tc: '圖版目錄', sc: '图版目录', hint: '圖版、書影' },
  ],
  lot: [
    { tc: '表目錄', sc: '表目录', hint: '現代通用' },
    { tc: '表目', sc: '表目', hint: '簡稱' },
    { tc: '表格目錄', sc: '表格目录', hint: '表格為主' },
  ],
};

/** 這本書可選的名稱（只有中文書才有）。 */
export function tocNamesFor(key: TocNameKey, lang: BookLanguage): string[] {
  if (lang !== 'zh-Hant' && lang !== 'zh-Hans') return [];
  const s = lang === 'zh-Hant' ? 'tc' : 'sc';
  return TOC_NAMES[key].map((n) => n[s]);
}

/** 換繁簡時把常用名稱換成對應字形；自訂名稱原樣保留（回傳 undefined）。 */
export function convertTocName(key: TocNameKey, title: string, lang: BookLanguage): string | undefined {
  if (lang !== 'zh-Hant' && lang !== 'zh-Hans') return undefined;
  const t = title.trim();
  const hit = TOC_NAMES[key].find((n) => n.tc === t || n.sc === t);
  return hit ? hit[lang === 'zh-Hant' ? 'tc' : 'sc'] : undefined;
}

const CJK = /^[㐀-䶿一-鿿豈-﫿]+$/u;

/**
 * 標題疏排：兩字標題字間空一字（如「目次」中間空一字），三字空半字。
 * 只改版面字距，書籤與 EPUB 仍是原字；四字以上或含非漢字的標題不變。
 * 傳入的是純文字（未轉義），回傳 HTML 片段。
 */
export function spacedTitleHTML(title: string, esc: (s: string) => string): string | null {
  const chars = [...title.trim()];
  if (chars.length < 2 || chars.length > 3 || !CJK.test(chars.join(''))) return null;
  const gap = chars.length === 2 ? 'is-sp2' : 'is-sp3';
  return chars.map((c, i) => (i < chars.length - 1 ? `<span class="ip-tsp ${gap}">${esc(c)}</span>` : esc(c))).join('');
}
