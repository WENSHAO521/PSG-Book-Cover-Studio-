import { isbnDigits } from '../../core/isbn';
import { coverPriceItems } from '../../core/bookset';
import { appliesToVolume, bioOf, creditLines, displayName, rolesAt, spineShowsAll, type CreditLine, type Contributor, type CreditSettings } from '../../core/contributors';
import type { SpineCreditsInput } from './spineCredits';
import { LANGUAGES } from '../../core/languages';
import { bookLang, creditLang, fullTitle, spineTitle } from '../../core/project';
import type { Book } from '../../core/types';
import type { CoverText } from '../masters/types';

/**
 * 書脊責任者署名輸入。舊版書稿（只印主要署名、沒有其他書脊署名設定）回傳 undefined，書脊沿用單組署名的舊排法，外觀不變；
 * 全部署名有多組或多人、或使用者設定過書脊署名時，交給多人排版。
 */
export function spineCreditsInput(lines: CreditLine[], contributors: Contributor[], credits?: CreditSettings): SpineCreditsInput | undefined {
  const s = credits?.spine;
  const all = spineShowsAll(credits);
  const byId = new Map(contributors.map((x) => [x.id, x]));
  const groups = (all ? lines : lines.slice(0, 1)).map((l) => ({
    names: l.custom ? [l.text] : l.names,
    ids: l.contributorIds,
    role: l.custom ? '' : l.role,
    ...(l.roleFirst ? { roleFirst: true } : {}),
    primary: l.primary,
    text: l.text,
    ...(l.custom ? { custom: true } : {}),
    lang: l.lang,
    ...(l.contributorIds.some((id) => byId.get(id)?.spineScale) ? { scales: l.contributorIds.map((id) => byId.get(id)?.spineScale ?? 1) } : {}),
  }));
  if (!groups.length) return undefined;
  const explicit = Object.keys(s ?? {}).some((k) => k !== 'scope') || groups.some((g) => g.scales);
  if (!explicit && !(all && (groups.length > 1 || groups.some((g) => g.names.length > 1)))) return undefined;
  // 只有一組署名、沒有書脊署名設定：先沿用原來的作者排法（外觀與舊版相同）
  const preferLegacy = !explicit && groups.length === 1;
  return { groups, ...(s ? { settings: s } : {}), ...(preferLegacy ? { preferLegacy: true } : {}) };
}

/** 取第一句（到第一個句號、問號、驚嘆號為止），引言框沒有專屬欄位時使用。 */
export function firstSentence(s: string): string {
  const m = /^[\s\S]*?[。！？!?]/.exec(s.trim());
  return (m ? m[0] : s).trim();
}

/**
 * 正式書稿 → 母版文字。與文衡（Jacket）相同，封面上每一段出版文字都來自書稿，母版只決定位置與樣式：
 * - 主書名分第一行、連接字、第二行三段，另合成完整書名供自動縮字；
 * - titleEn 用書稿的拼音／外文行；
 * - 固定小標（內容提要、作者簡介、出版機構、著作簡介、研究價值、讀者對象）用書稿的 headings，跟著書稿繁簡；
 * - 叢書名取書稿 seriesName（沒填為空字串，B 系列色塊只留色）；沒有資料的欄位為空，母版據此隱藏，不填示例文字；
 * - 引言框沒有專屬欄位時，取內容提要第一句。
 */
export function coverTextFromBook(book: Book): CoverText {
  const c = book.content;
  const digits = isbnDigits(book.isbn);
  // 署名：全部來自貢獻者資料，經署名引擎依封面、書脊各自的語言與顯示設定產生
  const lang = bookLang(book);
  const coverLang = creditLang(c, lang, 'cover');
  const spineLang = creditLang(c, lang, 'spine');
  const volumeId = book.volumeId;
  const front = creditLines(c.contributors, { placement: 'cover', lang: coverLang, volumeId, settings: c.credits });
  const spine = creditLines(c.contributors, { placement: 'spine', lang: spineLang, volumeId, settings: c.credits });
  const main = front[0];
  // 書脊沒有署名（全部設為不顯示，或角色預設不上書脊）就保持空白，不拿封面署名補上
  const spineMain = spine[0];
  const lang2 = c.credits?.coverLang2;
  const second = lang2 && lang2 !== coverLang ? creditLines(c.contributors, { placement: 'cover', lang: lang2, volumeId, settings: c.credits }).map((l) => l.text) : [];
  const info = LANGUAGES[coverLang];
  // 封底條碼與定價：與文衡（Jacket）相同的全套規則
  const set = book.set;
  const label = (raw: string) => (/-/.test(raw) ? raw.trim() : isbnDigits(raw));
  const setOnlyIsbn = !!set?.usesSetIsbn;
  const volCode = !setOnlyIsbn && (!set || set.backBarcode !== 'set');
  const setCode = !!set && (set.backBarcode !== 'volume' || setOnlyIsbn);
  const volTag = book.volumeLabel.trim() || (book.style.script === 'tc' ? '本冊' : '本册');
  const codes = [
    ...(volCode ? [{ isbn: digits, isbnLabel: label(book.isbn), ...(setCode ? { tag: volTag } : {}) }] : []),
    ...(setCode ? [{ isbn: isbnDigits(set!.isbn), isbnLabel: label(set!.isbn), tag: '全套' }] : []),
  ];
  const prices = coverPriceItems(book).map((item) => item.text);
  const nonEmpty = (xs: string[]) => xs.map((x) => x.trim()).filter(Boolean);
  const qrUrl = c.qr.show ? c.qr.url.trim() : '';
  const h = c.headings;
  return {
    title: fullTitle(c),
    title1: c.titleLine1.trim(),
    connector: c.titleConnector.trim(),
    title2: c.titleLine2.trim(),
    spineTitle: spineTitle(c),
    subtitle: c.subtitle.trim(),
    titleEn: c.pinyin.trim(),
    authors: main ? (main.custom ? [main.text] : main.names) : [],
    role: main?.role ?? '',
    ...(main?.roleFirst ? { roleFirst: true } : {}),
    credits: front.slice(1).map((l) => ({ names: l.custom ? [l.text] : l.names, role: l.role, roleFirst: l.roleFirst, text: l.text })),
    spineAuthors: spineMain ? (spineMain.custom ? [spineMain.text] : spineMain.names) : [],
    spineRole: spineMain?.role ?? '',
    spineRoleFirst: spineMain?.roleFirst ?? false,
    ...(() => { const sc = spineCreditsInput(spine, c.contributors, c.credits); return sc ? { spineCredits: sc } : {}; })(),
    creditLang: coverLang,
    creditDir: info.dir,
    creditLatin: !['Hans', 'Hant', 'Jpan', 'Kore'].includes(info.script),
    ...(second.length ? { credits2: second } : {}),
    series: (c.seriesName ?? '').trim(),
    seriesNo: (c.seriesNo ?? '').trim(),
    publisher: c.publisherZh.trim(),
    publisherEn: c.publisherEn.trim(),
    abstract: nonEmpty(c.abstract),
    bios: c.contributors.filter((a) => rolesAt(a, 'bios').length && appliesToVolume(a, volumeId) && (a.name.trim() || bioOf(a, coverLang))).map((a) => ({ name: displayName(a, coverLang), bio: bioOf(a, coverLang) })),
    quote: firstSentence(c.abstract.find((p) => p.trim()) ?? ''),
    isbn: digits,
    isbnLabel: /-/.test(book.isbn) ? book.isbn.trim() : digits,
    price: book.price.trim(),
    codes,
    prices,
    volLabel: book.volumeLabel.trim(),
    years: [],
    watermark: c.watermark.trim(),
    keywords: nonEmpty(c.keywords),
    meta: nonEmpty(c.meta),
    heads: { abstract: h.abstract.trim(), authors: h.authors.trim(), publisher: h.publisher.trim(), intro: h.intro.trim(), values: h.values.trim(), readers: h.readers.trim() },
    intro: nonEmpty(c.intro),
    values: c.values.filter((v) => v.title.trim() || v.text.trim()).map((v) => ({ title: v.title.trim(), text: v.text.trim() })),
    readers: c.readers.trim(),
    publisherIntro: c.publisherIntro.trim(),
    publisherUrl: c.publisherUrl.trim(),
    ...(qrUrl ? { qr: { url: qrUrl, caption: c.qr.caption.trim() } } : {}),
    sc: book.style.script !== 'tc',
  };
}
