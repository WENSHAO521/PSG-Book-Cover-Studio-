import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { labBook } from '../cover-masters/SpineLab';
import { MasterCover } from '../src/cover/engine/MasterCover';
import { spineInputOfBook } from '../src/cover/engine/spineInput';
import { computeSpineLayout, verifySpine } from '../src/cover/engine/spineLayout';
import { MASTERS } from '../src/cover/masters/registry';

/**
 * 多組／多人書脊署名在 58 款母版上：引擎結果無重疊、不越界、不漏人，
 * 實際輸出的書脊標記也有每一位責任者，責任方式跟著自己的姓名。
 */

const doc = (html: string) => new DOMParser().parseFromString(html, 'text/html');
const SPINES = [8, 12, 20, 32];

function credits(html: string) {
  const d = doc(html);
  const wrap = d.querySelector('[data-panel="spine"] .cm-s-credits');
  const items = [...(wrap?.querySelectorAll<HTMLElement>('[data-credit-item]') ?? [])].map((e) => ({ kind: e.dataset.creditItem!, group: e.dataset.creditGroup!, text: e.textContent ?? '' }));
  return { wrap, items, arrangement: wrap?.getAttribute('data-credit-arrangement') };
}

describe(`書脊多人署名：全部 ${MASTERS.length} 款母版`, () => {
  it('原著＋整理導讀：兩組都印出，「整理、导读」跟著宋成文，沒有「整理著」', () => {
    const bad: string[] = [];
    for (const m of MASTERS) for (const S of SPINES) {
      const book = labBook(m.id, 'credits', S);
      const L = computeSpineLayout(spineInputOfBook(book));
      const errs = verifySpine(L, { bottom: L.H });
      if (L.mode === 'vertical' && errs.length) bad.push(`${m.id} ${S}mm ${errs.join('；')}`);
      const html = renderToStaticMarkup(<MasterCover book={book} masterId={m.id} />);
      const spine = doc(html).querySelector('[data-panel="spine"]')?.textContent ?? '';
      if (/整理著/.test(spine)) bad.push(`${m.id} ${S}mm 出現「整理著」`);
      if (L.mode !== 'vertical') continue;
      const { items } = credits(html);
      const names = items.filter((i) => i.kind === 'name');
      const roles = items.filter((i) => i.kind === 'role');
      const wang = names.find((n) => n.text.includes('王亚南'));
      const song = names.find((n) => n.text.includes('宋成文'));
      if (!wang || !song) { bad.push(`${m.id} ${S}mm 漏印責任者`); continue; }
      const songRoles = roles.filter((r) => r.group === song.group).map((r) => r.text).join('');
      if (!/整理/.test(songRoles) || !/导读/.test(songRoles)) bad.push(`${m.id} ${S}mm 「整理、导读」沒跟著宋成文：${songRoles}`);
      if (roles.some((r) => r.group === wang.group && /整理|导读/.test(r.text))) bad.push(`${m.id} ${S}mm 整理者的角色跑到原作者`);
    }
    expect(bad).toEqual([]);
  }, 60_000);

  it('上下橫排編著：三人姓名橫寫一人一行，「编著」只印一次、在姓名下方並置中', () => {
    const bad: string[] = [];
    for (const m of MASTERS) for (const S of [12, 20, 32]) {
      const book = labBook(m.id, 'stackh', S);
      const L = computeSpineLayout(spineInputOfBook(book));
      if (L.mode !== 'vertical') continue;
      const C = L.credits;
      if (!C) { bad.push(`${m.id} ${S}mm 沒有署名區塊`); continue; }
      if (C.arrangement !== 'stackH') { bad.push(`${m.id} ${S}mm 排法是 ${C.arrangement}`); continue; }
      const names = C.items.filter((i) => i.kind === 'name');
      const roles = C.items.filter((i) => i.kind === 'role');
      if (names.map((n) => n.text).join('') !== '刘洋陈晓东王明') bad.push(`${m.id} ${S}mm 姓名順序 ${names.map((n) => n.text)}`);
      if (names.some((n) => n.dir !== 'horizontal')) bad.push(`${m.id} ${S}mm 姓名不是橫寫`);
      if (roles.length !== 1 || roles[0]!.text !== '编著') { bad.push(`${m.id} ${S}mm 責任方式 ${roles.map((r) => r.text)}`); continue; }
      const r = roles[0]!;
      const bottom = Math.max(...names.map((n) => n.y + n.h));
      const left = Math.min(...names.map((n) => n.x));
      const right = Math.max(...names.map((n) => n.x + n.w));
      if (r.y < bottom - 0.01) bad.push(`${m.id} ${S}mm 编著不在姓名下方`);
      if (Math.abs(r.x + r.w / 2 - (left + right) / 2) > 0.1) bad.push(`${m.id} ${S}mm 编著沒有置中`);
      if (r.em >= names[0]!.em) bad.push(`${m.id} ${S}mm 编著沒有比姓名小`);
      const ws = names.map((n) => n.w);
      if (Math.max(...ws) - Math.min(...ws) > 0.01) bad.push(`${m.id} ${S}mm 兩字名沒有撐成三字名寬`);
      const errs = verifySpine(L, { bottom: L.H });
      if (errs.length) bad.push(`${m.id} ${S}mm ${errs.join('；')}`);
      const { arrangement, items } = credits(renderToStaticMarkup(<MasterCover book={book} masterId={m.id} />));
      if (arrangement !== 'stackH' || items.length !== 4) bad.push(`${m.id} ${S}mm 輸出標記與引擎不一致`);
    }
    expect(bad).toEqual([]);
  }, 60_000);

  it('五位主編＋副主編：沒有人被悄悄省略；放不下時改排法或提示，不自動加「等」', () => {
    const bad: string[] = [];
    for (const m of MASTERS) for (const S of SPINES) {
      const L = computeSpineLayout(spineInputOfBook(labBook(m.id, 'many', S)));
      if (L.mode !== 'vertical') continue;
      const C = L.credits;
      if (!C) { bad.push(`${m.id} ${S}mm 沒有署名區塊`); continue; }
      const names = C.items.filter((i) => i.kind === 'name').map((i) => i.text).join('');
      if (names !== '刘洋陈晓东王明赵子龙孙丽周平') bad.push(`${m.id} ${S}mm 姓名不完整：${names}`);
      if (C.abbreviated) bad.push(`${m.id} ${S}mm 未經同意自動簡略`);
      const errs = verifySpine(L, { bottom: L.H });
      if (errs.length) bad.push(`${m.id} ${S}mm ${errs.join('；')}`);
    }
    expect(bad).toEqual([]);
  }, 60_000);

  it('左右並列：四人由右至左，「著」只印一次；舊版書稿仍走原來的多列作者排法', () => {
    const bad: string[] = [];
    for (const m of MASTERS) {
      const L = computeSpineLayout(spineInputOfBook(labBook(m.id, 'cols', 28)));
      if (L.mode === 'vertical') {
        const C = L.credits;
        if (C?.arrangement !== 'columns') bad.push(`${m.id} 排法是 ${C?.arrangement}`);
        const names = C?.items.filter((i) => i.kind === 'name') ?? [];
        if (names.map((n) => n.text).join('') !== '刘洋陈晓东王明赵子龙') bad.push(`${m.id} 姓名 ${names.map((n) => n.text)}`);
        const top = names.filter((n) => Math.abs(n.y - names[0]!.y) < 0.01);
        if (top.some((n, i) => i > 0 && n.x >= top[i - 1]!.x)) bad.push(`${m.id} 不是由右至左`);
        if ((C?.items.filter((i) => i.kind === 'role') ?? []).map((r) => r.text).join() !== '著') bad.push(`${m.id} 責任方式不只一次`);
      }
      const old = computeSpineLayout(spineInputOfBook(labBook(m.id, 'legacy', 40)));
      if (old.credits) bad.push(`${m.id} 舊版書稿改走新的署名排法`);
    }
    expect(bad).toEqual([]);
  }, 60_000);

  it('只有一組署名、沒有書脊署名設定的新書稿：沿用原來的作者排法（外觀與修改前相同）', () => {
    for (const m of MASTERS.slice(0, 6)) {
      for (const kase of ['long', 'multi', 'full'] as const) {
        const L = computeSpineLayout(spineInputOfBook(labBook(m.id, kase, 20)));
        expect(L.credits, `${m.id} ${kase}`).toBeUndefined();
      }
    }
  });
});
