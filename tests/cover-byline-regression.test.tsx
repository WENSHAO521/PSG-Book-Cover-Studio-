import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MasterCover } from '../src/cover/engine';
import { sampleBook } from '../src/cover/masters/content';
import { MASTERS } from '../src/cover/masters/registry';
import type { Contributor, CreditSettings } from '../src/core/contributors';
import type { Book } from '../src/core/types';
import { caseE } from './fixtures/contributor-cases';

/**
 * 全部現行封面母版（文衡＋A–F）的署名回歸驗收（規格 §二十三）：
 * 同一份貢獻者資料套進每一款，封面要有主署名與次要署名，書脊不擠入整理者，
 * 拉丁姓名不逐字母直排，RTL 署名帶方向。
 */

const doc = (html: string) => new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
const text = (d: Document, sel: string) => [...d.querySelectorAll(sel)].map((e) => e.textContent ?? '').join('|');

function withContributors(id: string, contributors: Contributor[], lang?: Book['lang'], credits?: CreditSettings): Book {
  const book = sampleBook({ masterId: id, preset: 'std', part: 'jacket' });
  book.content = { ...book.content, contributors, credits };
  if (lang) book.lang = lang;
  return book;
}

describe(`封面署名回歸：全部 ${MASTERS.length} 款母版`, () => {
  const e = caseE().content.contributors;

  it('案例 E（v3 以前的書稿，只印主要署名）：封面主署名＋次要署名，書脊只印主作者', () => {
    const bad: string[] = [];
    for (const m of MASTERS) {
      const d = doc(renderToStaticMarkup(<MasterCover book={withContributors(m.id, e, undefined, { spine: { scope: 'primary' } })} palette="book" />));
      const front = text(d, '[data-el="front.authors"], [data-el="front.byline2"], [data-el="front.role"]');
      const spine = text(d, '[data-el^="spine.authors"]');
      // 範例書是簡體：姓名用貢獻者的簡體寫法（不自動轉換，由多語言姓名提供）
      if (!front.includes('王亚南')) bad.push(`${m.id} 封面缺主作者`);
      if (!front.includes('宋成文')) bad.push(`${m.id} 封面缺整理者`);
      if (!/整理/.test(front) || !/导读/.test(front)) bad.push(`${m.id} 封面缺「整理、导读」`);
      if (spine.includes('宋成文')) bad.push(`${m.id} 整理者擠入書脊`);
    }
    expect(bad).toEqual([]);
  });

  it('案例 E（新書稿，全部署名）：每款母版的書脊都有原作者、整理者與導讀，責任方式跟著各自的姓名', () => {
    const bad: string[] = [];
    for (const m of MASTERS) {
      const d = doc(renderToStaticMarkup(<MasterCover book={withContributors(m.id, e)} palette="book" />));
      const items = [...d.querySelectorAll('[data-el="spine.authors"] [data-credit-item]')].map((x) => ({
        kind: x.getAttribute('data-credit-item'), group: x.getAttribute('data-credit-group'), ids: x.getAttribute('data-credit-ids') ?? '', text: (x.textContent ?? '').trim(),
      }));
      const spine = items.map((x) => x.text).join('|');
      if (!items.length) { bad.push(`${m.id} 書脊沒有多組署名`); continue; }
      for (const n of ['王亚南', '宋成文']) if (!items.some((x) => x.kind === 'name' && x.text === n)) bad.push(`${m.id} 書脊缺 ${n}`);
      if (!/整理/.test(spine) || !/导读/.test(spine)) bad.push(`${m.id} 書脊缺「整理、导读」`);
      if (/整理著|导读著/.test(spine)) bad.push(`${m.id} 出現「整理著」`);
      const wang = items.find((x) => x.text === '王亚南')!;
      const song = items.find((x) => x.text === '宋成文')!;
      const roleOf = (g: string | null) => items.filter((x) => x.kind === 'role' && x.group === g).map((x) => x.text).join('');
      if (!/著/.test(roleOf(wang.group)) || /整理/.test(roleOf(wang.group))) bad.push(`${m.id} 原作者的責任方式錯置：${roleOf(wang.group)}`);
      if (!/整理/.test(roleOf(song.group))) bad.push(`${m.id} 整理者的責任方式錯置：${roleOf(song.group)}`);
    }
    expect(bad).toEqual([]);
  });

  it('西文姓名在直排書脊不逐字母直排（mixed 方向）', () => {
    const latin: Contributor[] = [{ id: 'x', kind: 'person', name: 'James C. Scott', nameLang: 'en', bio: '', roles: [{ role: 'author' }] }];
    const bad: string[] = [];
    for (const m of MASTERS) {
      const d = doc(renderToStaticMarkup(<MasterCover book={withContributors(m.id, latin)} palette="book" />));
      for (const el of d.querySelectorAll('[data-el^="spine.authors"] span, [data-el^="spine.authors"]')) {
        const s = (el as HTMLElement).getAttribute('style') ?? '';
        if (el.textContent?.includes('Scott') && /text-orientation:\s*upright/.test(s)) bad.push(m.id);
      }
    }
    expect(bad).toEqual([]);
  });

  it('RTL 姓名帶 dir="rtl"', () => {
    const ar: Contributor[] = [{ id: 'a', kind: 'person', name: 'نجيب محفوظ', nameLang: 'ar', bio: '', roles: [{ role: 'author' }] }];
    const missing: string[] = [];
    for (const m of MASTERS) {
      const html = renderToStaticMarkup(<MasterCover book={withContributors(m.id, ar)} palette="book" />);
      if (!html.includes('نجيب محفوظ')) missing.push(`${m.id} 沒有姓名`);
      else if (!/dir="(auto|rtl)"[^>]*>نجيب محفوظ</.test(html)) missing.push(`${m.id} 姓名沒有隔離書寫方向`);
    }
    expect(missing).toEqual([]);
  });
});
