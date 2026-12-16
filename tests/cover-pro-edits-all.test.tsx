import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MasterCover } from '../src/cover/engine';
import type { ElemEdit } from '../src/cover/engine/edits';
import { sampleBook } from '../src/cover/masters/content';
import { MASTERS } from '../src/cover/masters/registry';

/**
 * 專業編輯的圖層清單列出畫布上每一個帶 data-el 的元素；列出來的元素，隱藏、移動、透明度按了都要有作用。
 * 逐款母版、逐個元素檢查（同一個鍵畫成好幾塊時每一塊都要跟著變）。
 */
const render = (id: string, edits?: Record<string, ElemEdit>) => {
  const book = sampleBook({ masterId: id, preset: 'full', part: 'flapped', own: false });
  // 填上叢書名，B 書系色碼的色塊裡才會排出叢書名（front.series）
  book.content.seriesName = '全景學術叢書';
  book.content.seriesNo = '3';
  if (edits) book.style = { ...book.style, coverEdits: { [id]: edits } };
  return renderToStaticMarkup(<MasterCover book={book} palette="book" />);
};

const tagsOf = (html: string) => {
  const out = new Map<string, string[]>();
  for (const m of html.matchAll(/<[a-zA-Z][^>]*\sdata-el="([^"]+)"[^>]*>/g)) {
    const list = out.get(m[1]!) ?? [];
    list.push(m[0]);
    out.set(m[1]!, list);
  }
  return out;
};

const opacityOf = (tag: string) => {
  const m = /style="[^"]*\bopacity:([\d.]+)/.exec(tag);
  return m ? Number(m[1]) : undefined;
};

const all = (keys: string[], e: ElemEdit) => Object.fromEntries(keys.map((k) => [k, e]));

describe('專業編輯：每款母版列出的元素都能隱藏、移動、調透明度', () => {
  const masters = MASTERS.map((m) => m.id);

  it('隱藏', () => {
    const bad: string[] = [];
    for (const id of masters) {
      const keys = [...tagsOf(render(id)).keys()];
      for (const [k, ts] of tagsOf(render(id, all(keys, { hidden: true })))) {
        if (!keys.includes(k)) continue;
        if (ts.some((t) => !/visibility:hidden|display:none/.test(t))) bad.push(`${id} ${k}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('移動', () => {
    const bad: string[] = [];
    for (const id of masters) {
      const keys = [...tagsOf(render(id)).keys()];
      for (const [k, ts] of tagsOf(render(id, all(keys, { dx: 5, dy: -3 })))) {
        if (!keys.includes(k)) continue;
        // 文衡的封面在 px 設計比例裡排，位移換成 px；其他母版用 mm
        if (ts.some((t) => !/translate:[\d.]*[1-9][\d.]*(mm|px) -[\d.]*[1-9][\d.]*(mm|px)/.test(t))) bad.push(`${id} ${k}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('透明度', () => {
    const bad: string[] = [];
    for (const id of masters) {
      const before = tagsOf(render(id));
      const keys = [...before.keys()];
      for (const [k, ts] of tagsOf(render(id, all(keys, { opacity: 40 })))) {
        if (!keys.includes(k)) continue;
        // 不透明度設成 40%：原本沒有透明度的元素變成 0.4；書法水印本來就淡，照原濃淡乘上 40%
        const base = opacityOf(before.get(k)![0]!) ?? 1;
        if (ts.some((t) => { const v = opacityOf(t); return v === undefined || (Math.abs(v - 0.4) > 1e-3 && Math.abs(v - base * 0.4) > 1e-3); })) bad.push(`${id} ${k}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('每款都有元素可以編輯（檢查不是空的）；書系色塊裡的叢書名也在其中', () => {
    for (const id of masters) expect(tagsOf(render(id)).size, id).toBeGreaterThan(5);
    expect(tagsOf(render('pcm-b-wenku')).has('front.series')).toBe(true);
  });
});
