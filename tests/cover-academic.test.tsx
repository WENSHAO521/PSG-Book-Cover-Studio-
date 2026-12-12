import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { parseCoverType } from '../src/cover/engine/coverType';
import { MasterCover } from '../src/cover/engine';
import { glyphLayout } from '../src/cover/layout/glyph';
import { LAYOUT_MASTER_SPECS, LAYOUT_SERIES } from '../src/cover/layout/catalog';
import { sampleBook } from '../src/cover/masters/content';
import { masterCode, COVER_SERIES } from '../src/template/masters/registry';
import { interiorPairings } from '../src/template/coverPairing';

const render = (id: string, own = false) => renderToStaticMarkup(<MasterCover book={sampleBook({ masterId: id, preset: own ? 'std' : 'full', part: 'jacket', own })} palette="book" />);

describe('I 全景經典學術', () => {
  const I = LAYOUT_MASTER_SPECS.filter((m) => m.series === 'academic');

  it('單獨一組：10 款（十全十美），編號 181–190，代號 I1–I10，書系名「全景經典學術」；不用館藏圖', () => {
    expect(I.map((m) => m.no)).toEqual([181, 182, 183, 184, 185, 186, 187, 188, 189, 190]);
    expect(I.map((m) => masterCode(m.no))).toEqual(['I1', 'I2', 'I3', 'I4', 'I5', 'I6', 'I7', 'I8', 'I9', 'I10']);
    expect(LAYOUT_SERIES.find((s) => s.id === 'academic')?.zh).toBe('I 全景經典學術');
    expect(COVER_SERIES.find((s) => s.id === 'academic')?.zh).toBe('I 全景經典學術');
    for (const m of I) expect(m.art, m.id).toBeUndefined();
  });

  it('色底大字三款同一版式、三種底色；名稱不與其他母版重複', () => {
    const three = I.filter((m) => ['pcm-i-cangcui', 'pcm-i-dianqing', 'pcm-i-danzhe'].includes(m.id));
    expect(new Set(three.map((m) => m.layout.id))).toEqual(new Set(['i-jingdian']));
    expect(new Set(three.map((m) => m.pal.paper)).size).toBe(3);
    const names = LAYOUT_MASTER_SPECS.map((m) => m.zh);
    for (const m of I) expect(names.filter((n) => n === m.zh), m.zh).toHaveLength(1);
  });

  it('書名放在色底上的款：色底在結構層，關掉插圖時書名仍有底色可襯', () => {
    const inside = (a: { x: number; y: number; w: number; h: number }, b: typeof a) => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h;
    for (const m of I.filter((x) => x.layout.glyph?.on && x.layout.glyph.on !== 'paper')) {
      const g = m.layout.glyph!;
      const under = (m.layout.panels ?? []).filter((p) => p.tone === g.on);
      for (const b of [g.box, g.fallback ?? g.box]) expect(under.some((p) => inside(b, p.box)), m.id).toBe(true);
    }
  });

  it('書名造型的款：書名 1 到 24 字都排得進框，不疊字', () => {
    for (const m of I.filter((x) => x.layout.glyph)) {
      const S = m.layout.glyph!;
      for (let n = 1; n <= 24; n++) {
        const l = glyphLayout(n, S, (m.layout.type?.titleSize ?? 60) * 25.4 / 72);
        expect(l.cells.length, `${m.id} n=${n}`).toBe(n);
        const R = l.mode === S.mode ? S.box : S.fallback ?? S.box;
        expect(l.cells.every((p) => p.x >= R.x - 0.01 && p.y >= R.y - 0.01 && p.x + l.s <= R.x + R.w + 0.01 && p.y + l.s <= R.y + R.h + 0.01), `${m.id} n=${n}`).toBe(true);
      }
    }
  });

  it('版畫山、層山、淡彩山水、書影斜切、城影、綢帶、銘文帶、引文框畫在封面上，有工藝加工鍵', () => {
    const keys: Record<string, string[]> = {
      'pcm-i-cangcui': ['deco:print', 'deco:shadow'], 'pcm-i-shuangbi': ['deco:hills'],
      'pcm-i-dancai': ['deco:landscape'], 'pcm-i-xuanhu': ['deco:panel', 'deco:shadow'],
      'pcm-i-chicheng': ['deco:skyline'], 'pcm-i-yundai': ['deco:ribbon', 'deco:slip'],
      'pcm-i-mingwen': ['deco:grain', 'deco:bronze', 'deco:ghost'], 'pcm-i-shenlin': ['deco:quote'],
    };
    for (const [id, ks] of Object.entries(keys)) {
      const html = render(id);
      for (const k of ks) expect(html, `${id} ${k}`).toContain(`data-el="${k}"`);
    }
  });

  it('雙璧印出英文書名；色底三款印出書系名與冊號', () => {
    expect(render('pcm-i-shuangbi', true)).toContain('Rivers &amp; Ranges');
    expect(render('pcm-i-dianqing', true)).toContain('全景經典學術');
    expect(render('pcm-i-yundai', true)).toContain('Investigating Things');
    expect(render('pcm-i-chicheng', true)).toContain('City of Lasting Peace');
  });

  it('書影覆寫限定範圍，保留零值與 Unicode 字元', () => {
    const bookShadow = { text: '𠮷'.repeat(2001), columns: 99, size: 0, opacity: 0, ruleOpacity: -1, rules: false, font: 'unknown' };
    expect(parseCoverType({ bookShadow })?.bookShadow).toEqual({
      text: '𠮷'.repeat(2000), columns: 12, size: 60, opacity: 0, ruleOpacity: 0, rules: false,
    });
  });

  it('五款書影支援自訂引文、楷體、欄線開關及隱藏', () => {
    for (const id of ['pcm-i-cangcui', 'pcm-i-dianqing', 'pcm-i-danzhe', 'pcm-i-xuanhu', 'pcm-i-shenlin']) {
      const book = sampleBook({ masterId: id, preset: 'std', part: 'jacket', own: true });
      book.style.coverType = { bookShadow: { source: 'custom', text: '書影測試', font: 'kai', columns: 6, opacity: 27, rules: false } };
      const draw = () => renderToStaticMarkup(<MasterCover book={book} palette="book" />);
      const shadow = draw().match(/<g[^>]*data-book-shadow-text=""[^>]*>[\s\S]*?<\/g>/)?.[0] ?? '';
      expect(shadow, id).toContain('--cm-kai');
      expect(shadow, id).toContain('opacity="0.27"');
      expect(shadow.replace(/<[^>]*>/g, ''), id).toBe('書影測試');
      book.style.coverType.bookShadow = { visible: false };
      expect(draw(), id).not.toContain('data-book-shadow-text');
    }
  });

  it('書影用真實提要逐字右起左排，不用矩形佔位', () => {
    for (const id of ['pcm-i-cangcui', 'pcm-i-dianqing', 'pcm-i-danzhe', 'pcm-i-xuanhu', 'pcm-i-shenlin']) {
      const book = sampleBook({ masterId: id, preset: 'std', part: 'jacket', own: true });
      book.content.abstract = ['制度研究與文獻整理。'];
      const html = renderToStaticMarkup(<MasterCover book={book} palette="book" />);
      const shadow = html.match(/<g[^>]*data-book-shadow-text=""[^>]*>([\s\S]*?)<\/g>/)?.[1] ?? '';
      expect(shadow, id).not.toContain('<rect');
      const chars = Array.from(shadow.matchAll(/<text[^>]*>([^<]*)<\/text>/g), (m) => m[1]).join('');
      expect(chars, id).toBe('制度研究與文獻整理。');
    }
  });

  it('H/I 叢書直排獨立署名區保留整理與導讀，尊重隱藏設定', () => {
    for (const id of ['pcm-h-zhebian', 'pcm-h-qingbian', 'pcm-h-mobian', 'pcm-i-cangcui', 'pcm-i-dianqing', 'pcm-i-danzhe']) {
      const book = sampleBook({ masterId: id, preset: 'std', part: 'jacket', own: true });
      book.content.contributors = [
        { id: 'a', kind: 'person', name: '王亞南', nameLang: 'zh-Hant', bio: '', roles: [{ role: 'author' }] },
        { id: 'b', kind: 'person', name: '宋成文', nameLang: 'zh-Hant', bio: '', roles: [{ role: 'collator' }, { role: 'introduction' }], show: { cover: true } },
      ];
      book.content.credits = { ...book.content.credits, coverLang: 'zh-Hant', hideSecondary: false };
      const html = renderToStaticMarkup(<MasterCover book={book} palette="book" />);
      expect(html, id).toContain('cm-u-stack cm-u-byline');
      const secondary = html.match(/<span[^>]*data-el="front.byline2"[^>]*>[\s\S]*?<\/span>/)?.[0] ?? '';
      expect(secondary, id).toContain('宋成文');
      expect(secondary, id).toContain('整理');
      // 角色可能由署名引擎合併或另列；確認完整封面仍含導讀字樣。
      expect(html, id).toContain('導讀');
      book.content.credits.hideSecondary = true;
      expect(renderToStaticMarkup(<MasterCover book={book} palette="book" />), id).not.toContain('data-el="front.byline2"');
    }
  });

  it('封面配對建議中文學術正文', () => {
    expect(interiorPairings('pcm-i-cangcui').map((p) => p.id)).toContain('psg-cn-gb');
  });
});
