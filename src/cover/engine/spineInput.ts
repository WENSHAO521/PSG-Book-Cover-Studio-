import { bookLang, spineTitle } from '../../core/project';
import type { Book } from '../../core/types';
import { volumeMarkDef, volumeNumber } from '../../template/templates';
import type { SpineInput } from './spineLayout';
import { coverTextFromBook } from './text';

/** 書脊底部色帶高度（mm）：版式母版的 SPINE_BAND 與文衡的 40 px 色帶相同。 */
export const SPINE_BAND_MM = 16;

/** 書脊冊次字樣：多冊時依書稿的冊次樣式（第一冊、卷一、上冊…），再接分冊名稱。 */
export function spineVolumeText(book: Book): string {
  const mark = volumeMarkDef(book.style.volumeMark);
  const num = book.volumeCount > 1 ? volumeNumber(mark, book.volumeIndex) : '';
  return [num, book.volumeLabel.trim()].filter(Boolean).join(' ');
}

/**
 * 書稿 → 自動書脊排版引擎的輸入。所有母版（文衡、A–F、舊 Jacket 模板）與印前檢查都用這一份，
 * 所以編輯器、預覽、縮圖、PDF 輸出與檢查報告看到的是同一個版面。
 * band：母版有底部色帶時，出版社組合排在色帶之上。
 */
export function spineInputOfBook(book: Book, o: { band?: boolean; top?: number; bottom?: number; logo?: boolean; volume?: string | false } = {}): SpineInput {
  const { content: c, spec } = book;
  const credit = coverTextFromBook(book);
  const ty = book.style.coverType;
  const H = spec.trimHeight;
  return {
    S: spec.spine, H,
    title: spineTitle(c),
    authors: credit.spineAuthors ?? credit.authors,
    role: credit.spineRole ?? credit.role,
    roleFirst: credit.spineRoleFirst ?? credit.roleFirst,
    volume: o.volume === false ? '' : (o.volume ?? spineVolumeText(book)),
    publisher: c.publisherZh,
    publisherEn: c.publisherEn,
    logo: o.logo !== false,
    lang: bookLang(book),
    top: o.top,
    bottom: o.bottom ?? H - (o.band === false ? 0 : SPINE_BAND_MM) - 1,
    titleLayout: book.style.spineTitleLayout,
    adjust: { title: ty?.spineTitleScale, author: ty?.spineAuthorScale, tracking: ty?.spineTrackingAdj },
    ...(credit.spineCredits ? { credits: credit.spineCredits } : {}),
  };
}
