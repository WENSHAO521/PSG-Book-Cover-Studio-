import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MasterCover } from '../src/cover/engine';
import { DECO_LABEL } from '../src/cover/engine/edits';
import { glyphLayout } from '../src/cover/layout/glyph';
import { LAYOUT_MASTER_SPECS, LAYOUT_SERIES } from '../src/cover/layout/catalog';
import { ARTWORKS } from '../src/cover/masters/artworks';
import { OWN_BOOKS } from '../src/cover/masters/books';
import { sampleBook } from '../src/cover/masters/content';
import { presetFor } from '../src/finish/presets';
import { interiorPairings } from '../src/template/coverPairing';
import { COVER_SERIES, masterCode } from '../src/template/masters/registry';

const render = (id: string, own = true, rtl = false) => {
  const book = sampleBook({ masterId: id, preset: own ? 'std' : 'full', part: 'flapped', own });
  if (rtl) book.spec = { ...book.spec, bindingSide: 'right' };
  return renderToStaticMarkup(<MasterCover book={book} palette="book" />);
};

/** 每款畫在封面上的裝飾鍵（程式畫成，不用參考照片的圖） */
const DECO: Record<string, string[]> = {
  'pcm-j-qingbu': ['deco:cloth', 'deco:ghost', 'deco:vine'],
  'pcm-j-yutu': ['deco:map'],
  'pcm-j-shike': ['deco:brush', 'deco:stone', 'deco:pearl'],
  'pcm-j-haifan': ['deco:landscape', 'deco:ships', 'deco:gate', 'deco:caravan', 'deco:pavilion', 'deco:vine'],
  'pcm-j-tazi': ['deco:cloth', 'deco:rubbing'],
  'pcm-j-liebo': ['deco:torn', 'deco:tear'],
  'pcm-j-zhuanyin': ['deco:cloth', 'deco:stamp'],
};

describe('J 典藏特裝', () => {
  const J = LAYOUT_MASTER_SPECS.filter((m) => m.series === 'deluxe');

  it('一張參考一款：7 款，編號 191–197，代號 J1–J7；四款配已登錄的館藏古畫', () => {
    expect(J.map((m) => m.id)).toEqual(Object.keys(DECO));
    expect(J.map((m) => m.no)).toEqual([191, 192, 193, 194, 195, 196, 197]);
    expect(J.map((m) => masterCode(m.no))).toEqual(['J1', 'J2', 'J3', 'J4', 'J5', 'J6', 'J7']);
    expect(LAYOUT_SERIES.find((s) => s.id === 'deluxe')?.zh).toBe('J 典藏特裝');
    expect(COVER_SERIES.find((s) => s.id === 'deluxe')?.zh).toBe('J 典藏特裝');
    // 參考封面上有畫的四款配館藏古畫（青布、石刻、海帆、裂帛），其餘三款只用紋樣與巨字
    expect(J.filter((m) => m.art).map((m) => m.id)).toEqual(['pcm-j-qingbu', 'pcm-j-shike', 'pcm-j-haifan', 'pcm-j-liebo']);
    for (const m of J) {
      for (const a of m.art ?? []) expect(ARTWORKS.some((r) => r.objectId === a.met), `${m.id} met-${a.met}`).toBe(true);
      expect(m.layout.art?.length ?? 0, m.id).toBe(m.art?.length ?? 0);
    }
    // 七款各用自己的版式，名稱不與其他母版重複
    expect(new Set(J.map((m) => m.layout.id)).size).toBe(7);
    const names = LAYOUT_MASTER_SPECS.map((m) => m.zh);
    for (const m of J) expect(names.filter((n) => n === m.zh), m.zh).toHaveLength(1);
  });

  it('書名造型的款：書名 1 到 24 字都排得進框，不疊字', () => {
    for (const m of J.filter((x) => x.layout.glyph)) {
      const S = m.layout.glyph!;
      for (let n = 1; n <= 24; n++) {
        const l = glyphLayout(n, S, (m.layout.type?.titleSize ?? 60) * 25.4 / 72);
        expect(l.cells.length, `${m.id} n=${n}`).toBe(n);
        const R = l.mode === S.mode ? S.box : S.fallback ?? S.box;
        expect(l.cells.every((p) => p.x >= R.x - 0.01 && p.y >= R.y - 0.01 && p.x + l.s <= R.x + R.w + 0.01 && p.y + l.s <= R.y + R.h + 0.01), `${m.id} n=${n}`).toBe(true);
      }
    }
  });

  it('布紋、古地圖、刷痕、石刻、帆船、拓字、裂帛、印框畫在封面上，都有中文名稱與工藝推薦', () => {
    for (const [id, keys] of Object.entries(DECO)) {
      for (const own of [true, false]) {
        const html = render(id, own);
        for (const k of keys) expect(html, `${id} ${k}`).toContain(`data-el="${k}"`);
      }
      for (const k of keys) expect(DECO_LABEL[k.slice(5)], k).toBeTruthy();
      expect(presetFor(id), id).toBeTruthy();
    }
  });

  it('石刻上的刻字取自書名、副書名與關鍵詞，換書就跟著換', () => {
    const book = sampleBook({ masterId: 'pcm-j-shike', preset: 'std', part: 'jacket', own: true });
    book.content.titleLine1 = '敦煌遺書考';
    book.content.titleLine2 = '';
    book.content.subtitle = '';
    book.content.keywords = [];
    const html = renderToStaticMarkup(<MasterCover book={book} palette="book" />);
    const svg = html.split('data-el="deco:stone"')[1]!.split('</svg>')[0]!;
    const chars = new Set(Array.from(svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g), (x) => x[1]));
    expect([...chars].sort()).toEqual([...'敦煌遺書考'].sort());
  });

  it('海帆變局下方圖案可換：帆船、城樓、駝隊、亭台都在，只顯示一種，隨書名與關鍵詞挑；燙金擊凸跟著顯示的那一種', () => {
    const MOTIFS = ['deco:ships', 'deco:gate', 'deco:caravan', 'deco:pavilion'];
    const shown = (title: string, keywords: string[]) => {
      const book = sampleBook({ masterId: 'pcm-j-haifan', preset: 'std', part: 'jacket', own: true });
      book.content.titleLine1 = title;
      book.content.titleLine2 = '';
      book.content.subtitle = '';
      book.content.keywords = keywords;
      const html = renderToStaticMarkup(<MasterCover book={book} palette="book" />);
      return MOTIFS.filter((k) => {
        const tag = html.split(`data-el="${k}"`)[0]!;
        const open = tag.slice(tag.lastIndexOf('<div'));
        const rest = html.split(`data-el="${k}"`)[1]!.split('>')[0]!;
        expect(open + rest, k).toContain('cm-l-svg');
        return !(open + rest).includes('data-hidden');
      });
    };
    expect(shown('宋元之變', [])).toEqual(['deco:ships']);
    expect(shown('長安城志', [])).toEqual(['deco:gate']);
    expect(shown('西域商道', ['絲路'])).toEqual(['deco:caravan']);
    expect(shown('園林小記', [])).toEqual(['deco:pavilion']);
    for (const k of MOTIFS) expect(DECO_LABEL[k.slice(5)], k).toBeTruthy();
    const gold = presetFor('pcm-j-haifan')!.items.find((i) => i.process === 'gold')!;
    expect(MOTIFS.every((k) => gold.keys.includes(k))).toBe(true);
  });

  it('裂帛的壓凹只做裂口線：deco:tear 只有線條，面紙與底紙的填色留在 deco:torn', () => {
    const html = render('pcm-j-liebo', true);
    const tear = html.split('data-el="deco:tear"')[1]!.split('</svg>')[0]!;
    expect(tear).toContain('<path');
    expect(tear).not.toMatch(/<(rect|text)/);
    expect(Array.from(tear.matchAll(/fill="([^"]*)"/g), (x) => x[1])).toEqual(['none']);
    const deboss = presetFor('pcm-j-liebo')!.items.find((i) => i.process === 'deboss')!;
    expect(deboss.keys).toEqual(['deco:tear']);
  });

  it('拓字、印框、影字巨字取自書名欄位，換書名就跟著換', () => {
    for (const id of ['pcm-j-qingbu', 'pcm-j-tazi', 'pcm-j-zhuanyin']) {
      const book = sampleBook({ masterId: id, preset: 'std', part: 'jacket', own: true });
      book.content.titleLine1 = '測試題名';
      book.content.titleLine2 = '';
      const html = renderToStaticMarkup(<MasterCover book={book} palette="book" />);
      const key = DECO[id]!.find((k) => k !== 'deco:cloth')!;
      const svg = html.split(`data-el="${key}"`)[1]!.split('</svg>')[0]!;
      const chars = Array.from(svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g), (x) => x[1]).join('');
      expect(chars.startsWith('測試題名'), id).toBe(true);
    }
  });

  it('右翻：七款都能排，面板由左到右是前勒口、封面、書脊、封底、後勒口，裝飾照畫', () => {
    for (const [id, keys] of Object.entries(DECO)) {
      const html = render(id, true, true);
      expect(html, id).toContain('data-rtl=""');
      const order = Array.from(html.matchAll(/class="cm-panel" data-panel="(\w+)"/g), (x) => x[1]);
      expect(order, id).toEqual(['backFlap', 'back', 'spine', 'front', 'frontFlap']);
      for (const k of keys) expect(html, `${id} ${k}`).toContain(`data-el="${k}"`);
    }
  });

  it('範例書都是示意資料，各款有自己的一本；封面配對建議古籍或學術正文', () => {
    for (const m of J) expect(OWN_BOOKS[m.id], m.id).toBeTruthy();
    expect(interiorPairings('pcm-j-tazi').map((p) => p.id)).toContain('psg-cn-yian');
  });
});
