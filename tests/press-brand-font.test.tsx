import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MasterCover } from '../src/cover/engine';
import { coverTextFromBook } from '../src/cover/engine/text';
import { ctxOf, geo } from '../src/cover/masters/Flat';
import { sampleBook } from '../src/cover/masters/content';
import { EditCtx, PanelCtx, Press, PRESS_FONTS, StdBack } from '../src/cover/masters/kit';
import { MASTERS } from '../src/cover/masters/registry';
import { Jacket } from '../src/template/Jacket';
import type { Book } from '../src/core/types';
import {pinnedBookFamily} from '../src/core/onlineFontReference';

const doc = (html: string) => new DOMParser().parseFromString(html, 'text/html');
const family = (el: Element) => (el as HTMLElement).style.fontFamily.replace(/["']/g, '').replace(/\s+/g, ' ').trim();
const norm = (s: string) => s.replace(/["']/g, '').replace(/\s+/g, ' ').trim();
const zhSelector = '.cm-press-zh, .name-zh';
const enSelector = '.cm-press-en text, .name-en text';

function brand(panel: Element, label: string) {
  const zh = panel.querySelector(zhSelector);
  const en = panel.querySelector(enSelector);
  expect(zh, `${label} 中文社名`).not.toBeNull();
  expect(en, `${label} 英文社名`).not.toBeNull();
  expect(family(zh!), `${label} 中文字族`).toBe(norm(PRESS_FONTS.zh));
  expect(family(en!), `${label} 英文字族`).toBe(norm(PRESS_FONTS.en));
  expect((zh as HTMLElement).style.fontWeight, label).toBe('700');
  expect((en as SVGElement).style.fontWeight, label).toBe('600');
  expect(en!.getAttribute('lengthAdjust'), label).toBe('spacingAndGlyphs');
  expect(en!.getAttribute('textLength'), label).toBeTruthy();
}

function render(book: Book) {
  return doc(renderToStaticMarkup(<MasterCover book={book} palette="book" showAll />));
}

describe('出版社品牌字體', () => {
  it('文衡原有中文字族與英文字族是固定的品牌預設', () => {
    expect(PRESS_FONTS.zh).toMatch(/^'Noto Serif TC', 'Noto Serif SC'/);
    expect(PRESS_FONTS.en).toMatch(/^'Noto Serif', 'Noto Serif TC'/);
    expect(PRESS_FONTS.zh + PRESS_FONTS.en).not.toMatch(/--(?:cm|psg)-/);
  });

  it('全部母版的封面與書脊不跟隨書名、正文語言或正文字體', () => {
    for (const master of MASTERS) {
      for (const variant of [
        { title: 'serif', language: 'zh-Hant', script: 'tc', cjk: 'Noto Serif TC', latin: 'Noto Serif' },
        { title: 'serif', language: 'zh-Hant', script: 'tc', cjk: 'LXGW WenKai TC', latin: 'EB Garamond' },
        { title: 'serif', language: 'zh-Hans', script: 'sc', cjk: 'Noto Serif SC', latin: 'Noto Serif' },
        { title: 'kai', language: 'ja', script: 'tc', cjk: 'Noto Serif JP', latin: 'EB Garamond' },
        { title: 'masa', language: 'en', script: 'sc', cjk: 'Noto Serif SC', latin: 'Source Serif 4' },
      ] as const) {
        const book = sampleBook({ masterId: master.id, preset: 'std', part: 'jacket' });
        book.style.coverType = { titleFont: variant.title };
        book.style.script = variant.script;
        book.lang = { language: variant.language, fontFaces: { serif: variant.cjk, serifLatin: variant.latin } };
        const d = render(book);
        for (const name of ['front', 'spine']) {
          const panel = d.querySelector(`[data-panel="${name}"]`);
          expect(panel, `${master.id} ${name}`).not.toBeNull();
          brand(panel!, `${master.id} ${name} ${variant.language}/${variant.title}`);
        }
        // 其他面板若有出版社標誌組合，也使用同一套字族。
        for (const name of ['back', 'frontFlap', 'backFlap']) {
          const panel = d.querySelector(`[data-panel="${name}"]`);
          if (panel?.querySelector(zhSelector) || panel?.querySelector(enSelector)) brand(panel, `${master.id} ${name}`);
        }
      }
    }
  }, 15_000);

  it('更換書脊書名字體不覆蓋中英文社名的獨立編輯', () => {
    for (const id of ['pcm-wenheng', 'pcm-a-sujian']) {
      const book = sampleBook({ masterId: id, preset: 'std', part: 'jacket' });
      const baseline = render(book);
      const baseZh = baseline.querySelector<HTMLElement>('[data-el="spine.publisher"]')!;
      const baseEn = baseline.querySelector<HTMLElement>('[data-el="spine.publisherEn"] svg')!;
      book.style.coverEdits = { [id]: {
        'spine.spineTitle': { font: 'sans' },
        'spine.publisher': { font: 'kai', weight: 500, size: 130 },
        'spine.publisherEn': { font: 'eb-garamond', weight: 700, size: 120 },
      } };
      const d = render(book);
      const zh = d.querySelector<HTMLElement>('[data-el="spine.publisher"]')!;
      const en = d.querySelector<SVGElement>('[data-el="spine.publisherEn"] text')!;
      const enSvg = d.querySelector<SVGElement>('[data-el="spine.publisherEn"] svg')!;
      expect(family(zh), id).toContain('--cm-kai');
      expect(family(en), id).toContain('EB Garamond');
      expect(zh.style.fontWeight, id).toBe('500');
      expect(en.style.fontWeight, id).toBe('700');
      expect(parseFloat(zh.style.fontSize), id).toBeCloseTo(parseFloat(baseZh.style.fontSize) * 1.3, 2);
      expect(parseFloat(enSvg.getAttribute('width')!), id).toBeCloseTo(parseFloat(baseEn.getAttribute('width')!) * 1.2, 2);
      expect(d.querySelector<HTMLElement>('[data-el="spine.spineTitle"] .cm-fit-in')!.style.fontFamily, id).toContain('--cm-sans');
    }
  });

  it('封面中英文社名可分別指定字體', () => {
    for (const id of ['pcm-wenheng', 'pcm-a-sujian']) {
      const book = sampleBook({ masterId: id, preset: 'std', part: 'jacket' });
      book.style.coverEdits = { [id]: { 'front.publisher': { font: 'kai' }, 'front.publisherEn': { font: 'eb-garamond', weight: 700 } } };
      const front = render(book).querySelector('[data-panel="front"]')!;
      expect(family(front.querySelector(zhSelector)!), id).toContain('--cm-kai');
      expect(family(front.querySelector(enSelector)!), id).toContain('EB Garamond');
      expect(front.querySelector<SVGElement>(enSelector)!.style.fontWeight, id).toBe('700');
    }
  });

  it('封底與勒口共用的出版社組件不繼承正文或模板字體', () => {
    const book = sampleBook({ masterId: 'pcm-a-sujian', preset: 'std', part: 'jacket' });
    book.lang = { language: 'en', fontFaces: { serifLatin: 'EB Garamond' } };
    const c = ctxOf(MASTERS.find((m) => m.id === 'pcm-a-sujian')!, geo('jacket'), coverTextFromBook(book), { uid: 'press-test', book });
    for (const panel of ['back', 'frontFlap', 'backFlap']) {
      const node = panel === 'back' ? <StdBack c={c} o={{ logo: true, font: 'sans' }} /> : <Press c={c} x={5} y={5} w={60} />;
      const d = doc(renderToStaticMarkup(<EditCtx.Provider value={{ t: c.t, edits: {}, showAll: true }}><PanelCtx.Provider value={panel}>{node}</PanelCtx.Provider></EditCtx.Provider>));
      brand(d.body, panel);
      const edits = { [`${panel}.publisher`]: { font: 'kai' }, [`${panel}.publisherEn`]: { font: 'eb-garamond', weight: 700 } };
      const edited = doc(renderToStaticMarkup(<EditCtx.Provider value={{ t: c.t, edits, showAll: true }}><PanelCtx.Provider value={panel}>{node}</PanelCtx.Provider></EditCtx.Provider>));
      expect(family(edited.querySelector(zhSelector)!), panel).toContain('--cm-kai');
      expect(family(edited.querySelector(enSelector)!), panel).toContain('EB Garamond');
      expect(edited.querySelector<SVGElement>(enSelector)!.style.fontWeight, panel).toBe('700');
    }
  });

  it('舊 Jacket 渲染也使用同一品牌字體；書脊字級仍隨寬度自動變化', () => {
    const sizes: number[] = [];
    for (const S of [6, 10, 28]) {
      const book = sampleBook({ masterId: 'pcm-wenheng', templateId: 'classic', preset: 'std', part: 'jacket', trim: { W: 170, H: 240, S } });
      book.lang = { language: 'ja', fontFaces: { serifLatin: 'EB Garamond' } };
      const d = doc(renderToStaticMarkup(<Jacket book={book} />));
      brand(d.querySelector('[data-panel="front"]')!, `Jacket ${S} front`);
      const spine = d.querySelector('[data-panel="spine"]')!;
      brand(spine, `Jacket ${S} spine`);
      sizes.push(parseFloat(spine.querySelector<HTMLElement>('.cm-press-zh')!.style.fontSize));
    }
    expect(sizes[2]!).toBeGreaterThan(sizes[0]!);
  });
});

it('pinned preview fonts reach classic and layout covers without changing publisher identity',()=>{
  const id='online:v:test-serif:5.3.1';
  const pin={integrity:'sha512-'+'A'.repeat(86)+'==',manifestSha256:'a'.repeat(64)};
  const alias=pinnedBookFamily(id,pin)!;
  const slot={font:id,onlinePin:pin,weight:700};
  for(const masterId of ['pcm-wenheng','pcm-a-sujian']){
    const book=sampleBook({masterId,preset:'std',part:'jacket'});
    book.style.coverType={fonts:{title:slot,spine:slot,flap:slot}};
    book.style.coverEdits={[masterId]:{'back.abstract':{font:alias}}};
    const d=render(book);
    const front=d.querySelector('[data-panel="front"]')!;
    const spine=d.querySelector('[data-panel="spine"]')!;
    const back=d.querySelector('[data-el="back.abstract"]')!;
    expect(front.innerHTML,masterId).toContain(alias);
    expect(family(spine.querySelector('[data-el="spine.spineTitle"] .cm-fit-in')!),masterId).toContain(alias);
    expect(family(back),masterId).toContain(alias);
    brand(front,masterId+' front');brand(spine,masterId+' spine');
  }
});
