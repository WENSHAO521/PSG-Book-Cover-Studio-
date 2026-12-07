import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { computeSpineLayout } from '../src/cover/engine/spineLayout';
import { spineInputOfBook } from '../src/cover/engine/spineInput';
import { MasterCover } from '../src/cover/engine/MasterCover';
import { sampleBook, sampleProject } from '../src/cover/masters/content';
import { MASTERS } from '../src/cover/masters/registry';
import { bookOf, parseProject } from '../src/core/project';
import { checkContent } from '../src/core/preflight';
import { CoverBody, CoverFace } from '../src/template/CoverBody';
import { Jacket } from '../src/template/Jacket';
import { Sheet } from '../src/template/Sheet';

const title = '國家治理：制度、政策與公共實踐';
const prefix = '國家治理：';
const node = (html: string) => new DOMParser().parseFromString(html, 'text/html').querySelector<HTMLElement>('[data-el="spine.spineTitle"] .cm-fit-in')!;

describe('書脊書名分列設定的資料流', () => {
  it('全部母版的單列與自訂分列都保留相同完整書名', () => {
    for (const master of MASTERS) {
      for (const strategy of ['single', 'custom'] as const) {
        const book = sampleBook({ masterId: master.id, preset: 'std', part: 'flapped', trim: { W: 170, H: 240, S: 28 } });
        book.content.spineTitle = title;
        book.style.spineTitleLayout = { strategy, ...(strategy === 'custom' ? { splitAfter: prefix } : {}) };
        const layout = computeSpineLayout(spineInputOfBook(book));
        const el = node(renderToStaticMarkup(<MasterCover book={book} palette="book" />));
        expect(el, master.id).toBeTruthy();
        expect(el.textContent, `${master.id} ${strategy}`).toBe(layout.title!.rows.join('\n'));
        expect(el.textContent!.replace(/\n/g, ''), master.id).toBe(title);
        expect(el.style.whiteSpace, master.id).toBe(strategy === 'custom' ? 'pre' : 'nowrap');
      }
    }
  });

  it('畫布、縮圖及印張使用相同的自訂斷點', () => {
    for (const id of ['pcm-wenheng', 'pcm-a-sujian']) {
      const book = sampleBook({ masterId: id, templateId: id === 'pcm-wenheng' ? 'classic' : id, preset: 'std', part: 'flapped', trim: { W: 170, H: 240, S: 28 } });
      book.content.spineTitle = title;
      book.style.spineTitleLayout = { strategy: 'custom', splitAfter: prefix };
      const html = [
        renderToStaticMarkup(<CoverBody book={book} screen />),
        renderToStaticMarkup(<CoverBody book={book} thumb />),
        renderToStaticMarkup(<CoverFace book={book} face="spine" />),
        ...(['print', 'proof', 'digital'] as const).map((mode) => renderToStaticMarkup(<Sheet book={book} mode={mode} />)),
      ];
      for (const h of html) {
        const el = node(h);
        expect(el.textContent, id).toBe(prefix + '\n' + title.slice(prefix.length));
        expect(el.style.whiteSpace, id).toBe('pre');
      }
      if (id === 'pcm-wenheng') {
        const legacy = new DOMParser().parseFromString(renderToStaticMarkup(<Jacket book={book} />), 'text/html');
        expect(legacy.querySelector('.cm-s-title .cm-fit-in')!.textContent).toBe(prefix + '\n' + title.slice(prefix.length));
      }
    }
  });

  it('存檔、讀檔與印前檢查保留策略，斷點失效時回報', () => {
    const p = sampleProject('std', 'classic');
    p.content.spineTitle = title;
    p.volumes[0]!.spec.spine = 28;
    p.style.spineTitleLayout = { strategy: 'custom', splitAfter: prefix };
    const restored = parseProject(JSON.stringify(p));
    expect(restored.style.spineTitleLayout).toEqual({ strategy: 'custom', splitAfter: prefix });
    const l = computeSpineLayout(spineInputOfBook(bookOf(restored)));
    expect(l.title!.rows).toEqual([prefix, title.slice(prefix.length)]);
    expect(checkContent(restored, 'print').find((f) => f.id === 'spine-layout')?.detail).toContain('自訂位置');
    restored.content.spineTitle = '新' + title;
    const issue = checkContent(restored, 'print').find((f) => f.id === 'spine-layout');
    expect(issue?.severity).toBe('warning');
    expect(issue?.detail).toContain('重新選擇斷點');
    expect(computeSpineLayout(spineInputOfBook(bookOf(restored))).title!.rows).toEqual(['新' + title]);
    expect(parseProject({ ...p, style: { ...p.style, spineTitleLayout: { strategy: 'unknown' } } }).style.spineTitleLayout).toBeUndefined();
  });
});
