import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MasterCover } from '../src/cover/engine';
import type { ElemEdit } from '../src/cover/engine/edits';
import { LAYOUT_MASTER_SPECS } from '../src/cover/layout/catalog';
import { sampleBook } from '../src/cover/masters/content';

/**
 * 版式引擎每一款母版畫的裝飾（deco:*）都要接上專業編輯：隱藏、移動、透明度按了要有作用。
 * 2026-12-15 之前只有 J 典藏特裝接上，H 古典書衣、I 全景經典學術與 E 期號的裝飾列在專業編輯裡卻按了沒反應。
 */
const render = (id: string, edits?: Record<string, ElemEdit>) => {
  const book = sampleBook({ masterId: id, preset: 'full', part: 'jacket', own: false });
  if (edits) book.style = { ...book.style, coverEdits: { [id]: edits } };
  return renderToStaticMarkup(<MasterCover book={book} palette="book" />);
};

/** 帶這個鍵的每一個開頭標籤（一個裝飾可能畫成好幾塊） */
const tags = (html: string, key: string): string[] => {
  const out: string[] = [];
  const needle = `data-el="${key}"`;
  for (let i = html.indexOf(needle); i >= 0; i = html.indexOf(needle, i + needle.length)) {
    out.push(html.slice(html.lastIndexOf('<', i), html.indexOf('>', i) + 1));
  }
  return out;
};

const decoKeys = (html: string) => [...new Set(Array.from(html.matchAll(/data-el="(deco:[^"]+)"/g), (x) => x[1]!))];

describe('裝飾接上專業編輯（所有版式母版）', () => {
  const all = LAYOUT_MASTER_SPECS.map((m) => ({ id: m.id, keys: decoKeys(render(m.id)) })).filter((m) => m.keys.length);

  it('H、I、E、J 各系列有裝飾的母版都在檢查範圍內', () => {
    const has = (id: string, k: string) => all.find((m) => m.id === id)?.keys.includes(k);
    expect(has('pcm-h-shanju', 'deco:landscape')).toBe(true);
    expect(has('pcm-h-bishan', 'deco:goldline')).toBe(true);
    expect(has('pcm-i-cangcui', 'deco:print')).toBe(true);
    expect(has('pcm-i-mingwen', 'deco:bronze')).toBe(true);
    expect(has('pcm-e-qihao', 'deco:contents')).toBe(true);
    expect(has('pcm-j-yutu', 'deco:map')).toBe(true);
  });

  it('隱藏：每個裝飾都標成隱藏、不顯示', () => {
    for (const { id, keys } of all) {
      for (const k of keys) {
        const ts = tags(render(id, { [k]: { hidden: true } }), k);
        expect(ts.length, `${id} ${k}`).toBeGreaterThan(0);
        for (const t of ts) {
          expect(t, `${id} ${k}`).toContain('data-hidden=""');
          expect(t, `${id} ${k}`).toContain('visibility:hidden');
        }
      }
    }
  });

  it('母版預設隱藏的裝飾，使用者可以打開', () => {
    for (const { id, keys } of all) {
      for (const k of keys) {
        if (!tags(render(id), k).some((t) => t.includes('data-default-hidden'))) continue;
        for (const t of tags(render(id, { [k]: { hidden: false } }), k)) {
          expect(t, `${id} ${k}`).not.toContain('data-hidden=""');
          expect(t, `${id} ${k}`).not.toContain('visibility:hidden');
        }
      }
    }
  });

  it('移動與透明度：位移（毫米）與不透明度照設定畫出', () => {
    for (const { id, keys } of all) {
      for (const k of keys) {
        const ts = tags(render(id, { [k]: { dx: 5, dy: -3, opacity: 40 } }), k);
        expect(ts.length, `${id} ${k}`).toBeGreaterThan(0);
        for (const t of ts) {
          expect(t, `${id} ${k}`).toContain('translate:5mm -3mm');
          expect(t, `${id} ${k}`).toContain('opacity:0.4');
          expect(t, `${id} ${k}`).toContain('data-edited=""');
        }
      }
    }
  });

  it('沒有調整時照母版原樣：沒有位移，也不標成已編輯', () => {
    for (const { id, keys } of all) {
      const html = render(id);
      for (const k of keys) for (const t of tags(html, k)) {
        expect(t, `${id} ${k}`).not.toContain('translate:');
        expect(t, `${id} ${k}`).not.toContain('data-edited');
      }
    }
  });
});
