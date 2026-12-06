import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { defaultInterior, parseInterior } from '../src/core/interior';
import { createProject } from '../src/core/project';
import { buildEpub } from '../src/interior/epub';
import { tocTitleHTML } from '../src/interior/compose';
import { applyBookLanguage } from '../src/interior/language';
import { convertTocName, spacedTitleHTML, TOC_NAMES, tocNamesFor } from '../src/interior/tocNames';
import { SAMPLE_CHAPTERS } from '../src/interior/sample';
import { createChapter } from '../src/core/interior';

describe('目錄名稱（含古籍用法）', () => {
  it('中文書有常用名稱，繁簡各自字形；其他語言不提供', () => {
    expect(tocNamesFor('toc', 'zh-Hant')).toEqual(['目錄', '目次', '卷目', '篇目', '細目']);
    expect(tocNamesFor('toc', 'zh-Hans')).toEqual(['目录', '目次', '卷目', '篇目', '细目']);
    expect(tocNamesFor('setToc', 'zh-Hant')).toContain('總目');
    expect(tocNamesFor('setToc', 'zh-Hans')).toContain('全书总目');
    expect(tocNamesFor('toc', 'en')).toEqual([]);
    // 每個清單第一個就是語言預設字樣
    for (const k of Object.keys(TOC_NAMES) as (keyof typeof TOC_NAMES)[]) expect(new Set(TOC_NAMES[k].map((n) => n.tc)).size).toBe(TOC_NAMES[k].length);
  });

  it('繁簡切換：常用名稱換字形，自訂名稱不動', () => {
    expect(convertTocName('setToc', '總目', 'zh-Hans')).toBe('总目');
    expect(convertTocName('toc', '细目', 'zh-Hant')).toBe('細目');
    expect(convertTocName('toc', '卷之目', 'zh-Hans')).toBeUndefined();
    const it = defaultInterior('tc');
    it.front.tocTitle = '細目';
    it.front.setTocTitle = '全書總目';
    it.front.lofTitle = '圖版目錄';
    applyBookLanguage(it, 'zh-Hans');
    expect([it.front.tocTitle, it.front.setTocTitle, it.front.lofTitle]).toEqual(['细目', '全书总目', '图版目录']);
    it.front.tocTitle = '我的目錄';
    applyBookLanguage(it, 'zh-Hant');
    expect(it.front.tocTitle).toBe('我的目錄');
    // 換到英文：預設字樣照舊替換，古籍名稱保留
    it.front.tocTitle = '目錄';
    it.front.setTocTitle = '總目';
    applyBookLanguage(it, 'en');
    expect(it.front.tocTitle).toBe('Contents');
    expect(it.front.setTocTitle).toBe('總目');
  });

  it('標題疏排只處理兩、三字漢字標題', () => {
    const esc = (s: string) => s;
    expect(spacedTitleHTML('目次', esc)).toBe('<span class="ip-tsp is-sp2">目</span>次');
    expect(spacedTitleHTML('總目錄', esc)).toBe('<span class="ip-tsp is-sp3">總</span><span class="ip-tsp is-sp3">目</span>錄');
    expect(spacedTitleHTML('全書總目', esc)).toBeNull();
    expect(spacedTitleHTML('Contents', esc)).toBeNull();
    expect(tocTitleHTML('目次', false, false)).toBe('目次');
    expect(tocTitleHTML('目次', false, true)).toContain('ip-tsp');
  });

  it('疏排設定存檔後保留，舊書稿沒有此欄位', () => {
    const it = defaultInterior('tc');
    expect(parseInterior(JSON.parse(JSON.stringify(it)), 'tc', 1)!.front.tocTitleSpaced).toBeUndefined();
    it.front.tocTitleSpaced = true;
    expect(parseInterior(JSON.parse(JSON.stringify(it)), 'tc', 1)!.front.tocTitleSpaced).toBe(true);
  });

  it('EPUB 目錄標題用使用者改過的名稱', async () => {
    const p = createProject('sample');
    const it = defaultInterior('tc');
    it.front.tocTitle = '目次';
    it.chapters = SAMPLE_CHAPTERS.slice(0, 2).map((md) => createChapter(md, 0));
    p.interior = it;
    const r = await buildEpub({ project: p, interior: it, volume: 0, cover: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), uuid: '00000000-0000-4000-8000-000000000000', now: new Date('2026-01-01T00:00:00Z') });
    const zip = await JSZip.loadAsync(r.bytes);
    expect(await zip.file('OEBPS/nav.xhtml')!.async('string')).toContain('<h1>目次</h1>');
  });
});
