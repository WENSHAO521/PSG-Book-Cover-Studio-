import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { createChapter, defaultInterior, parseInterior, parsePresentation } from '../src/core/interior';
import { createProject } from '../src/core/project';
import type { PresentationPage } from '../src/core/types';
import { composeVolume } from '../src/interior/compose';
import type { Measurer } from '../src/interior/engine';
import { buildEpub } from '../src/interior/epub';
import { esc } from '../src/interior/render';
import { presentationActive, presentationBody, presentationLang, presentationPageHTML } from '../src/interior/presentation';

const blank: PresentationPage = { on: true, mode: 'blank', place: 'first' };
const printed: PresentationPage = { on: true, mode: 'printed', place: 'first', recipient: '王明遠先生', message: '願此書伴君\n共度長夜', giver: '李 華', date: '二〇二六年冬' };

describe('贈書頁設定', () => {
  it('只收認得的欄位，舊專案沒有時不排', () => {
    expect(parsePresentation(undefined)).toBeUndefined();
    expect(parsePresentation({ on: true, mode: 'weird', place: 'nowhere', recipient: '', giver: 3 })).toEqual({ on: true, mode: 'blank', place: 'first' });
    const it = defaultInterior('tc');
    it.front = { ...it.front, presentation: printed };
    expect(parseInterior(JSON.parse(JSON.stringify(it)), 'tc', 1)?.front.presentation).toEqual(printed);
    expect(parseInterior(JSON.parse(JSON.stringify(defaultInterior('tc'))), 'tc', 1)?.front.presentation).toBeUndefined();
  });

  it('手寫格線只進紙本；印好的贈言三種輸出都排，全空時不排', () => {
    expect(presentationActive(blank, 'print')).toBe(true);
    expect(presentationActive(blank, 'pdf')).toBe(false);
    expect(presentationActive(blank, 'epub')).toBe(false);
    expect(presentationActive(printed, 'epub')).toBe(true);
    expect(presentationActive({ ...printed, on: false }, 'print')).toBe(false);
    expect(presentationActive({ on: true, mode: 'printed', place: 'first', message: '  ' }, 'print')).toBe(false);
  });

  it('自訂模式獨立開關、留白、混合手寫與字體設定可往返', () => {
    const custom: PresentationPage = { on: true, mode: 'custom', place: 'first', recipientMode: 'none', presentationFont: 'auto' };
    expect(parsePresentation(custom)).toEqual(custom);
    expect(presentationActive(custom, 'print')).toBe(true);
    expect(presentationActive(custom, 'pdf')).toBe(true);
    expect(presentationActive(custom, 'epub')).toBe(false);
    expect(presentationActive({ ...custom, on: false }, 'print')).toBe(false);
    expect(presentationBody(custom, 'tc', esc)).toBe('');
    const mixed: PresentationPage = { ...custom, recipientMode: 'hand', handLength: 8, recipientHonorific: '雅正', giverHand: true, giverHonorific: '', dateHand: true, message: '謹呈拙編' };
    expect(parsePresentation(mixed)).toEqual(mixed);
    const html = presentationPageHTML(mixed, 'tc', esc);
    expect(html).toContain('Iansui');
    expect(html).toContain('LXGW WenKai TC');
    expect(html).toContain('<div class="ip-pr-main">');
    expect(html).toContain('<div class="ip-pr-signature">');
    expect(presentationPageHTML(custom, 'tc', esc)).not.toContain('ip-pr-main');
    expect(html).toContain('inline-size:8em');
    expect(html.match(/class="ip-pr-hand"/g)).toHaveLength(3);
    expect(html).toContain('雅正');
    expect(html).not.toContain('敬贈');
    expect(html).not.toContain('is-ruled');
    expect(presentationBody({...mixed, handGuide: true}, 'tc', esc)).toContain('is-ruled');
    expect(presentationBody(mixed, 'tc', esc, 'epub')).toBe('<div class="ip-pr-msg"><p>謹呈拙編</p></div>');
    expect(presentationActive(mixed, 'epub')).toBe(true);
    expect(presentationBody({...mixed, recipientMode:'print', recipient:'王教授雅正'}, 'tc', esc).match(/雅正/g)).toHaveLength(1);
    expect(presentationBody({...mixed, recipientMode:'none', recipient:'不可顯示'}, 'tc', esc)).not.toContain('不可顯示');
  });

  it('依書籍語言印落款，已自己寫了落款時不重複', () => {
    expect(presentationLang({ language: 'zh-Hant', script: 'tc' })).toBe('tc');
    expect(presentationLang({ language: 'zh-Hans', script: 'sc' })).toBe('sc');
    expect(presentationLang({ language: 'en', script: 'sc' })).toBe('en');
    const tc = presentationBody(printed, 'tc', esc);
    expect(tc).toContain('王明遠先生</span><span class="ip-pr-label">惠存');
    expect(tc).toContain('李 華</span><span class="ip-pr-label">敬贈');
    expect(tc).toContain('<p>願此書伴君</p><p>共度長夜</p>');
    expect(presentationBody({ ...printed, recipient: '王明遠先生雅正', giver: '李華謹贈' }, 'tc', esc)).not.toMatch(/惠存|ip-pr-label">敬贈/);
    expect(presentationBody(printed, 'sc', esc)).toContain('敬赠');
    expect(presentationBody({ ...printed, recipient: 'Ann' }, 'en', esc)).toContain('<span class="ip-pr-label">Presented to</span><span class="ip-pr-name">Ann');
    const hand = presentationBody(blank, 'tc', esc);
    expect(hand.match(/ip-pr-rule"/g)).toHaveLength(3);
    expect(hand).toContain('惠存');
    const lines = presentationBody({ ...blank, blankStyle: 'lines' }, 'tc', esc);
    expect(lines.match(/ip-pr-rule"/g)).toHaveLength(3);
    expect(lines).not.toMatch(/ip-pr-label|惠存|敬贈|年/);
    const nameOnly = presentationBody({ ...blank, blankStyle: 'name' }, 'tc', esc);
    expect(nameOnly).toBe('<p class="ip-pr-to"><span class="ip-pr-fill is-long"></span></p>');
    expect(presentationPageHTML({ ...blank, blankStyle: 'name' }, 'tc', esc)).toContain('is-blank is-name-only');
    expect(parsePresentation({ on: true, blankStyle: 'name' })?.blankStyle).toBe('name');
    expect(parsePresentation({ on: true, blankStyle: 'odd' })).not.toHaveProperty('blankStyle');
    expect(presentationBody({ ...printed, recipient: '<b>' }, 'tc', esc)).toContain('&lt;b&gt;');
  });
});

describe('贈書頁排進書前', () => {
  const measurer = { specialOverflow: () => false, fitTitle: (html: string) => ({ html, scale: 1, overflow: false }), openingOverflow: () => false } as unknown as Measurer;
  const compose = (presentation?: PresentationPage, medium: 'print' | 'pdf' = 'print') => {
    const project = createProject('blank');
    project.content.titleLine1 = '書名';
    const base = defaultInterior('tc');
    const interior = { ...base, front: { ...base.front, toc: false, colophon: false, halfTitle: true, ...(presentation ? { presentation } : {}) } };
    return composeVolume({ project, interior, volume: 0, chapters: [], layouts: new Map(), startPage: 1, measurer, medium });
  };
  const kinds = (v: ReturnType<typeof compose>) => v.pages.map((p) => (p.html?.includes('ip-title-presentation') ? 'gift' : p.html?.includes('ip-title-half') ? 'half' : p.kind));

  it('預設放全書第一張奇數頁，背面留白、不印頁碼；印刷版取代書前空白紙，頁數不變', () => {
    const before = compose();
    const after = compose(blank);
    expect(kinds(after).slice(0, 3)).toEqual(['gift', 'blank', 'half']);
    expect(after.pages[0]!.recto).toBe(true);
    expect(after.pages[0]!.showFolio).toBe(false);
    expect(after.pages.some((p) => p.frontLeaf)).toBe(false);
    expect(before.frontBlank).toBe(2);
    expect(after.frontBlank).toBe(0);
    expect(after.pages.length - before.pages.length).toBe(0);
  });

  it('可放在正扉頁與版權頁之後，仍在奇數頁', () => {
    const v = compose({ ...printed, place: 'after-title' });
    const k = kinds(v);
    const i = k.indexOf('gift');
    expect(k.slice(0, i)).toEqual(['half', 'blank', 'title', 'blank']);
    expect(i % 2).toBe(0);
    expect(k[i + 1]).toBe('blank');
  });

  it('自訂全空白頁計入紙本與固定 PDF 頁序，背面留白', () => {
    const custom: PresentationPage = { on: true, mode: 'custom', place: 'first', recipientMode:'none' };
    for (const medium of ['print','pdf'] as const) {
      const v = compose(custom, medium);
      expect(kinds(v).slice(0,2)).toEqual(['gift','blank']);
      expect(v.pages[0]!.showFolio).toBe(false);
      // 印刷版的贈書頁取代書前空白紙（兩頁），固定版式 PDF 沒有書前空白紙，多出兩頁
      expect(v.pages.length - compose(undefined, medium).pages.length).toBe(medium === 'print' ? 0 : 2);
    }
  });

  it('固定版式 PDF 不收手寫格線', () => {
    expect(kinds(compose(blank, 'pdf'))).not.toContain('gift');
    expect(kinds(compose(printed, 'pdf'))).toContain('gift');
  });
});

describe('贈書頁進 EPUB', () => {
  it('印好的贈言排在書名頁前，並列入閱讀順序', async () => {
    const p = createProject('sample');
    const it = defaultInterior('tc');
    it.chapters = [createChapter('# 第一章\n\n正文。', 0)];
    it.front = { ...it.front, presentation: printed };
    p.interior = it;
    const r = await buildEpub({ project: p, interior: it, volume: 0, uuid: '00000000-0000-4000-8000-000000000000', now: new Date('2026-01-01T00:00:00Z') });
    const zip = await JSZip.loadAsync(r.bytes);
    const opf = await zip.file('OEBPS/content.opf')!.async('string');
    const spine = [...opf.matchAll(/<itemref idref="([^"]+)"/g)].map((m) => m[1]);
    expect(spine.indexOf('presentation')).toBeLessThan(spine.indexOf('titlepage'));
    expect(await zip.file('OEBPS/text/presentation.xhtml')!.async('string')).toContain('惠存');

    it.front = { ...it.front, presentation: { ...printed, mode: 'blank' } };
    const hand = await JSZip.loadAsync((await buildEpub({ project: p, interior: it, volume: 0, uuid: '00000000-0000-4000-8000-000000000000', now: new Date('2026-01-01T00:00:00Z') })).bytes);
    expect(hand.file('OEBPS/text/presentation.xhtml')).toBeNull();
  });
});
