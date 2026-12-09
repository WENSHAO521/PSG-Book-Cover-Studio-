import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { colophonPlain, colophonText, dedupeNotice } from '../src/core/colophon';
import { clearColophonFitCache, colophonPages, fitColophon, fitDescending } from '../src/core/colophonPage';
import { presentation } from '../src/core/colophonFields';
import { COLOPHON_MASTERS, colophonMasterPreset, matchesColophonMasterPreset, applyColophonMasterPreset } from '../src/core/colophonMasters';
import { captureColophonPreset, parseSavedColophonPreset, applySavedColophonPreset, colophonPresetFits } from '../src/core/colophonPresets';
import { colophonAlignmentOf, justifyColophonText, colophonNoticeParagraphs } from '../src/core/colophonAlignment';
import { complianceReport } from '../src/core/compliance';
import { CORE_LANGUAGES } from '../src/core/languages';
import { parseProject, serializeProject } from '../src/core/project';
import { colophonTerms } from '../src/core/colophonTerms';
import type { Project } from '../src/core/types';
import { caseE } from './fixtures/contributor-cases';

/** 主要驗收案例：《中國官僚政治研究》校勘整理本，170×240 mm。權利設定只是測試資料。 */
function bureaucracy(): Project {
  const p = caseE();
  p.content.subtitle = '2027年校勘整理本';
  p.content.colophon.rights.publicationType = 'critical-edition';
  p.content.colophon.layout.typeTemplate = 'critical-edition';
  Object.assign(p.content.original!, {
    edition: '1948年初版', baseText: '1948年時代文化出版社初版', collated: '1981年中國社會科學出版社版',
    history: [{ year: '1948', label: '', publisher: '時代文化出版社' }, { year: '1981', label: '新版', publisher: '中國社會科學出版社' }],
  });
  Object.assign(p.content.colophon, { date: '2027.1', edition: '2027年1月第1版', printing: '2027年1月第1次印刷', editor: '陳編輯', printer: '全景印務有限公司' });
  const v = p.volumes[0]!;
  v.spec = { ...v.spec, trimWidth: 170, trimHeight: 240, pages: 416 };
  return p;
}
const rows = (p: Project) => Object.fromEntries(colophonText(p).rows);
const keys = (p: Project) => colophonText(p).keys ?? [];

describe('資訊輸出模式', () => {
  it('預設是標準版；舊書稿沒有設定也照標準版', () => {
    const p = bureaucracy();
    expect(p.content.colophon.layout.detail).toBeUndefined();
    expect(presentation(p).detail).toBe('standard');
    expect(parseProject(serializeProject(p)).content.colophon.layout.detail).toBeUndefined();
  });

  it('標準版：原著初版日期、出版地、出版者及版次合為一行；底本、參校、版本記錄合為一行', () => {
    const r = rows(bureaucracy());
    expect(r['原著初版']).toBe('上海：時代文化出版社，1948年');
    expect(r['原出版者']).toBeUndefined();
    expect(r['原出版地']).toBeUndefined();
    // 底本與原著初版相同 → 寫「原著初版本」；1981 年版本記錄與參校版本重複 → 省略
    expect(r['底本與版本']).toBe('底本：原著初版本；參校：1981年中國社會科學出版社版');
    expect(r['版次／印次']).toBe('2027年1月第1版　2027年1月第1次印刷');
    expect(r['成品尺寸／開本']).toBe('170 mm × 240 mm　1/16');
  });

  it('版次與初版年份不同時保留在合併行裡', () => {
    const p = bureaucracy();
    p.content.original!.edition = '修訂第二版';
    expect(rows(p)['原著初版']).toBe('上海：時代文化出版社，1948年修訂第二版');
    p.content.original!.edition = '1948年增訂本';
    expect(rows(p)['原著初版']).toBe('上海：時代文化出版社，1948年增訂本');
  });

  it('詳細版：每個項目獨立一行，不合併', () => {
    const p = bureaucracy();
    p.content.colophon.layout.detail = 'detailed';
    const r = rows(p);
    expect(r['原著初版']).toBe('1948');
    expect(r['原出版者']).toBe('時代文化出版社');
    expect(r['整理底本']).toBe('1948年時代文化出版社初版');
    expect(r['參校版本']).toBe('1981年中國社會科學出版社版');
    expect(r['版本記錄']).toBe('1981年中國社會科學出版社新版');
    expect(r['版次']).toBe('2027年1月第1版');
  });

  it('精簡版：只印公開必需項目；責任編輯、印刷、規格收起，書號定價保留，聲明完整', () => {
    const p = bureaucracy();
    const full = colophonText(p).notice;
    p.content.colophon.layout.detail = 'compact';
    const r = rows(p);
    for (const k of ['責任編輯', '印刷', '開本', '成品尺寸／開本', '網址', '出版地', '參校', '出版類型']) expect(r[k]).toBeUndefined();
    expect(r['書名']).toContain('中國官僚政治研究');
    expect(r['原著初版']).toBe('上海：時代文化出版社，1948年');
    expect(r['整理底本']).toBe('原著初版本');
    expect(r['書號']).toMatch(/^ISBN /);
    expect(r['版次／印次']).toBeTruthy();
    expect(colophonText(p).notice).toBe(full);
  });

  it('中國內地出版：精簡版仍印印刷者、開本、印張、字數（GB/T 12450 版本記錄常見項目）', () => {
    const p = bureaucracy();
    p.content.colophon.jurisdiction = 'CN';
    p.content.colophon.wordCount = '320 千字';
    p.content.colophon.layout.detail = 'compact';
    const k = keys(p);
    expect(k).toContain('printer');
    expect(k).toContain('sizeFormat');
    expect(k).toContain('sheets');
    expect(k).toContain('words');
  });
});

describe('審查修正', () => {
  it('底本是第二版時不改寫成「原著初版本」', () => {
    const p = bureaucracy();
    p.content.original!.baseText = '1948年時代文化出版社第二版';
    expect(rows(p)['底本與版本']).toContain('底本：1948年時代文化出版社第二版');
  });
  it('版本記錄只在與同一個來源版本重複時省略', () => {
    const p = bureaucracy();
    p.content.original!.history = [{ year: '1981', label: '重印', publisher: '時代文化出版社' }];
    expect(rows(p)['底本與版本']).toContain('版本記錄：1981年時代文化出版社重印');
  });
  it('帶地區限制的「版權所有」短句不被去重刪除', () => {
    const text = '插圖\n版權所有，僅限香港。\n\n正文\n版權所有，未經許可不得轉載或以任何形式使用。';
    expect(dedupeNotice(text, 'zh-Hant')).toBe(text);
  });
  it('以貢獻者角色登錄的責任編輯、封面設計同樣受逐欄隱藏與精簡版控制', () => {
    const p = bureaucracy();
    p.content.colophon.editor = '';
    p.content.contributors.push({ id: 'x1', kind: 'person', name: '林責編', bio: '', roles: [{ role: 'responsible-editor' }] });
    expect(colophonPlain(colophonText(p))).toContain('林責編');
    p.content.colophon.layout.fields = { editor: 'hide' };
    expect(colophonPlain(colophonText(p))).not.toContain('林責編');
    p.content.colophon.layout.fields = undefined;
    p.content.colophon.layout.detail = 'compact';
    expect(colophonPlain(colophonText(p))).not.toContain('林責編');
    expect(colophonPlain(colophonText(p))).toContain('宋成文');
  });
  it('版權頁字體角色寫在 .cp 上，正文書頁用同一份 HTML、interior.css 不再覆寫', async () => {
    const { ensureInterior } = await import('../src/core/interior');
    const { readFileSync } = await import('node:fs');
    const p = bureaucracy();
    ensureInterior(p).layout.fontSlots = { colophon: { font: 'chiron-hei-hk', weight: 350 } };
    const html = colophonPages(p, 0)[0]!;
    expect(html).toMatch(/font-family:&quot;Chiron Hei HK Variable&quot;,/);
    expect(html).toContain('font-weight:400');
    expect(readFileSync('src/interior/interior.css', 'utf8')).not.toMatch(/has-f-colophon[^{]*\{[^}]*font-family/);
  });
});

describe('逐欄顯示與隱藏', () => {
  it('隱藏只影響印出，資料完整保留；ONIX／EPUB 仍有', () => {
    const p = bureaucracy();
    p.content.colophon.layout.fields = { printer: 'hide', originalPlace: 'hide', website: 'hide' };
    const r = rows(p);
    expect(r['印刷']).toBeUndefined();
    expect(r['原著初版']).toBe('時代文化出版社，1948年');
    expect(p.content.colophon.printer).toBe('全景印務有限公司');
    expect(p.content.original!.place).toBe('上海');
    // Shared presentation hides the field from the electronic colophon as well,
    // without changing the bibliographic source record.
    expect(Object.fromEntries(colophonText(p, 0, 'epub').rows)['原出版地']).toBeUndefined();
    expect(p.content.original!.place).toBe('上海');
    const again = parseProject(serializeProject(p));
    expect(again.content.colophon.layout.fields).toEqual({ printer: 'hide', originalPlace: 'hide', website: 'hide' });
  });

  it('精簡版可逐項改回顯示', () => {
    const p = bureaucracy();
    p.content.colophon.layout.detail = 'compact';
    p.content.colophon.layout.fields = { editor: 'show' };
    expect(rows(p)['責任編輯']).toBe('陳編輯');
  });

  it('手動隱藏必要項目：品質檢查提示（不阻擋）', () => {
    const p = bureaucracy();
    p.content.colophon.layout.fields = { isbn: 'hide' };
    const item = complianceReport(p, 'print').find((x) => x.message.includes('隱藏必要項目'));
    expect(item).toMatchObject({ level: 'warn' });
    expect(item!.message).toContain('書號');
  });
});

describe('版權聲明去重', () => {
  it('完全相同或已被包含的段落省略；一般「版權所有」短句在保留權利句已出現時省略', () => {
    const reserved = colophonTerms('zh-Hant').sentences.reserved;
    const out = dedupeNotice(['© 2027 宋成文', reserved, '版權所有，侵權必究。', '© 2027 宋成文'].join('\n\n'), 'zh-Hant');
    expect(out.split('\n\n')).toEqual(['© 2027 宋成文', reserved]);
    // 只有一般短句時保留
    expect(dedupeNotice('© 2027 宋成文\n\n版權所有，侵權必究。', 'zh-Hant')).toBe('© 2027 宋成文\n\n版權所有，侵權必究。');
    // 英文同理
    const en = colophonTerms('en').sentences.reserved;
    expect(dedupeNotice(en + '\n\nAll rights reserved.', 'en')).toBe(en);
  });

  it('帶範圍、地區、授權限制的句子即使字面重複也不刪', () => {
    const t = colophonTerms('zh-Hant').sentences;
    const a = t.ccScoped('原創學術導讀', 'BY 4.0');
    const b = t.ccScoped('學術整理內容', 'BY-NC 4.0');
    const pd1 = t.pd('原著', '中國香港') + t.inRegions('中國香港');
    const pd2 = t.pd('原著', '中國內地') + t.inRegions('中國內地');
    const text = [a, b, pd1, pd2].join('\n\n');
    expect(dedupeNotice(text, 'zh-Hant')).toBe(text);
    expect(dedupeNotice(text, 'zh-Hant')).toContain('此授權不適用於本書其他部分');
  });

  it('自訂與補充聲明重複時只印一次，其餘權利句不受影響', () => {
    const p = bureaucracy();
    const before = colophonText(p).notice;
    p.content.colophon.rights.supplemental = [];
    const text = before + '\n\n' + before.split('\n\n')[0];
    expect(dedupeNotice(text, 'zh-Hant')).toBe(before);
  });
});

describe('多語言與雙語', () => {
  it('七種正式出版語言：標準版合併行都有本語言欄目名', () => {
    for (const lang of CORE_LANGUAGES) {
      const p = bureaucracy();
      p.content.colophon.followBook = false;
      p.content.colophon.language = lang;
      const t = colophonText(p);
      const terms = colophonTerms(lang);
      const k = t.keys ?? [];
      expect(k, lang).toContain('originalImprint');
      expect(k, lang).toContain('textualBasis');
      const row = t.rows[k.indexOf('textualBasis')]!;
      expect(row[0], lang).toBe(terms.labels.textualBasis);
      expect(row[1], lang).toContain(terms.merge.base);
      expect(t.rows[k.indexOf('originalImprint')]![1], lang).toContain('1948');
    }
  });

  it('英文：合併行用西文標點', () => {
    const p = bureaucracy();
    p.content.colophon.followBook = false;
    p.content.colophon.language = 'en';
    const r = rows(p);
    expect(r['First published']).toBe('上海: 時代文化出版社, 1948');
    expect(r['Edition / Printing']).toBe('2027年1月第1版; 2027年1月第1次印刷');
  });

  it('雙語版權頁：兩種語言各自精簡合併', () => {
    const p = bureaucracy();
    p.content.colophon.language2 = 'en';
    const t = colophonText(p);
    expect(t.keys).toContain('originalImprint');
    expect(t.second!.keys).toContain('originalImprint');
    expect(colophonPlain(t)).toContain('Text and editions');
  });
});

/* ---------------------------------------------------------------- */
/* 自動版面適配：用估算高度模擬瀏覽器量度，驗證處理次序               */
/* ---------------------------------------------------------------- */

let capacity = Infinity;
const MM = 96 / 25.4;
function estimate(el: HTMLElement): number {
  const html = el.innerHTML;
  const style = /style="([^"]*)"/.exec(html)?.[1] ?? '';
  const v = (name: string, d: number) => Number(new RegExp('--' + name + ':([\\d.]+)').exec(style)?.[1] ?? d);
  const size = v('cp-size', 9) * 96 / 72;
  const leading = v('cp-leading', 1.55);
  const gap = v('cp-block-gap', 2) * MM;
  const pgap = v('cp-gap', 2) * MM;
  const fgap = v('cp-field-gap', 0.15) * MM;
  const lines = (html.match(/<p/g) ?? []).length + (html.match(/<br>/g) ?? []).length;
  const rowsN = (html.match(/<dt>/g) ?? []).length;
  const blocks = (html.match(/class="cp-(cip|rows|notice)"/g) ?? []).length;
  // 長段落以每 40 字一行估算
  const text = html.replace(/<[^>]+>/g, '');
  const extra = Math.floor(text.length / 40);
  return (lines + rowsN + extra) * size * leading + Math.max(0, blocks - 1) * gap * 2 + lines * pgap * 0.3 + rowsN * fgap;
}

describe('自動版面適配（次序：合併 → 間距 → 字號 → 分頁）', () => {
  const desc = (name: string, get: (this: HTMLElement) => number) => Object.defineProperty(HTMLElement.prototype, name, { configurable: true, get });
  beforeEach(() => {
    clearColophonFitCache();
    desc('scrollHeight', function (this: HTMLElement) { return this.classList.contains('cp-page') ? estimate(this) : 0; });
    desc('clientHeight', function (this: HTMLElement) { return this.classList.contains('cp-page') ? capacity : 0; });
    desc('scrollWidth', () => 0);
    desc('clientWidth', () => 0);
  });
  afterEach(() => {
    for (const n of ['scrollHeight', 'clientHeight', 'scrollWidth', 'clientWidth']) delete (HTMLElement.prototype as unknown as Record<string, unknown>)[n];
    capacity = Infinity;
  });
  const detailed = () => { const p = bureaucracy(); p.content.colophon.layout.detail = 'detailed'; return p; };
  it('放得下：照設定排，不做任何處理', () => {
    const fit = fitColophon(detailed(), 0);
    expect(fit.steps).toEqual([]);
    expect(fit.pages).toHaveLength(1);
    expect(fit.fontSize).toBe(9);
  });

  it('先合併重複資訊：詳細版放不下時，合併後放得下就停在這一步', () => {
    const p = detailed();
    const el = document.createElement('div');
    el.className = 'cp-page';
    capacity = Infinity;
    const fullH = (() => { el.innerHTML = fitColophon(p, 0).pages[0]!; return estimate(el); })();
    clearColophonFitCache();
    const mergedP = bureaucracy();
    el.innerHTML = colophonPages(mergedP, 0)[0]!;
    const mergedH = estimate(el);
    expect(mergedH).toBeLessThan(fullH);
    clearColophonFitCache();
    capacity = (fullH + mergedH) / 2;
    const fit = fitColophon(p, 0);
    expect(fit.steps.map((s) => s.kind)).toEqual(['merge']);
    expect(fit.merged).toBe(true);
    expect(fit.fontSize).toBe(9);
    expect(fit.gapScale).toBe(1);
    expect(fit.pages[0]).toContain('底本與版本');
  });

  it('再縮間距，然後才縮字號，且不低於可讀下限；最後分頁，內容完整不截斷', () => {
    const p = bureaucracy();
    const el = document.createElement('div');
    el.className = 'cp-page';
    el.innerHTML = colophonPages(p, 0)[0]!;
    const h = estimate(el);
    // 只差一點：縮間距就夠
    clearColophonFitCache();
    capacity = h * 0.97;
    let fit = fitColophon(p, 0);
    expect(fit.steps.map((s) => s.kind)).toEqual(['spacing']);
    expect(fit.fontSize).toBe(9);
    expect(fit.gapScale).toBeLessThan(1);
    // 差得多一些：間距縮到下限後縮字號
    clearColophonFitCache();
    capacity = h * 0.8;
    fit = fitColophon(p, 0);
    expect(fit.steps.map((s) => s.kind)).toEqual(['spacing', 'font']);
    expect(fit.fontSize).toBeLessThan(9);
    expect(fit.fontSize).toBeGreaterThanOrEqual(6.5);
    expect(fit.pages).toHaveLength(1);
    // 差太多：字號到下限仍放不下 → 分兩頁，恢復設定字號
    clearColophonFitCache();
    capacity = h * 0.55;
    fit = fitColophon(p, 0);
    expect(fit.steps.map((s) => s.kind)).toEqual(['spacing', 'font', 'split']);
    expect(fit.pages.length).toBe(2);
    expect(fit.fontSize).toBe(9);
    expect(fit.overflow).toBe(false);
    const all = fit.pages.join('');
    const t = colophonText(p);
    for (const [k, v] of t.rows) { expect(all).toContain('<dt>' + k + '</dt>'); expect(all).toContain(v.replace(/&/g, '&amp;').slice(0, 8)); }
    for (const para of t.notice.split('\n\n')) expect(all).toContain(para.slice(0, 20));
    expect(fit.pages[1]).toContain('data-cp-page="2" data-cp-pages="2"');
  });

  it('使用者最小字號高於預設下限時照使用者設定', () => {
    const p = bureaucracy();
    p.content.colophon.layout.minFontSize = 8.5;
    const el = document.createElement('div');
    el.className = 'cp-page';
    el.innerHTML = colophonPages(p, 0)[0]!;
    const h = estimate(el);
    clearColophonFitCache();
    capacity = h * 0.8;
    const fit = fitColophon(p, 0);
    expect(fit.fontSize).toBeGreaterThanOrEqual(8.5);
    clearColophonFitCache();
    capacity = h * 0.7;
    const split = fitColophon(p, 0);
    expect(split.steps.at(-1)!.kind).toBe('split');
    expect(split.steps.find((s) => s.kind === 'font')!.message).toContain('8.5 pt');
  });

  it('關閉分頁：仍放不下時標記溢出（阻擋正式輸出），不靜默截斷', () => {
    const p = bureaucracy();
    p.content.colophon.layout.allowSplit = false;
    const el = document.createElement('div');
    el.className = 'cp-page';
    el.innerHTML = colophonPages(p, 0)[0]!;
    const h = estimate(el);
    clearColophonFitCache();
    capacity = h * 0.4;
    const fit = fitColophon(p, 0);
    expect(fit.overflow).toBe(true);
    expect(fit.pages).toHaveLength(1);
  });

  it('關閉自動適配：直接分頁，不縮字號', () => {
    const p = bureaucracy();
    p.content.colophon.layout.autoFit = false;
    const el = document.createElement('div');
    el.className = 'cp-page';
    el.innerHTML = colophonPages(p, 0)[0]!;
    const h = estimate(el);
    clearColophonFitCache();
    capacity = h * 0.9;
    const fit = fitColophon(p, 0);
    expect(fit.steps.map((s) => s.kind)).toEqual(['split']);
    expect(fit.fontSize).toBe(9);
  });

  it('雙語同頁放不下：先適配，仍不行則每種語言各自分頁', () => {
    const p = bureaucracy();
    p.content.colophon.language2 = 'en';
    const el = document.createElement('div');
    el.className = 'cp-page';
    el.innerHTML = colophonPages(p, 0)[0]!;
    const h = estimate(el);
    clearColophonFitCache();
    capacity = h * 0.5;
    const fit = fitColophon(p, 0);
    expect(fit.steps.at(-1)!.kind).toBe('split');
    expect(fit.pages.length).toBeGreaterThanOrEqual(2);
    expect(fit.pages.some((x) => x.includes('lang="en"'))).toBe(true);
    expect(fit.pages.some((x) => x.includes('lang="zh-Hant"'))).toBe(true);
  });
});

describe('professional colophon masters', () => {
  it('round-trips each master without changing publication content or order', () => {
    const p = bureaucracy();
    const baseline = colophonText(p);
    expect(colophonPages(p,0).join('')).toContain('cp-master-cp01');
    for (const master of COLOPHON_MASTERS) {
      p.content.colophon.layout.master = master.id;
      const restored = parseProject(serializeProject(p));
      expect(restored.content.colophon.layout.master).toBe(master.id);
      expect(colophonText(p)).toEqual(baseline);
      expect(colophonPages(restored,0).join('')).toContain('cp-master-' + master.id);
      expect(fitColophon(restored,0,false,'pdf').pages.join('')).toContain('cp-master-' + master.id);
    }
    delete p.content.colophon.layout.master;
    expect(colophonPages(p,0).join('')).toContain('cp-master-cp01');
    expect(parseProject(serializeProject(p)).content.colophon.layout.master).toBe('cp01');
  });
});

describe('master font selection', () => {
  it('selects default typography independently for each language', () => {
    const p = bureaucracy();
    p.content.colophon.language = 'en';
    p.content.colophon.followBook = false;
    p.content.colophon.language2 = 'zh-Hant';
    p.content.colophon.bilingual = 'stack';
    p.content.colophon.layout.master = 'cp05';
    const html = colophonPages(p,0).join('');
    expect(html).toContain('font-family:&quot;QJ Latin Sans&quot;,&quot;Noto Sans&quot;');
    expect(html).toContain('font-family:&quot;QJ Latin Sans&quot;,&quot;Noto Sans TC&quot;');
    p.content.colophon.layout.master = 'cp02';
    expect(colophonPages(p,0).join('')).toContain('font-family:&quot;QJ Latin Serif&quot;');
    p.content.colophon.layout.rules = false;
    expect(colophonPages(p,0).join('')).toContain('--cp-double-rule:0;--cp-rights-rule:0');
  });
});

describe('master publication matrix', () => {
  it('preserves the complete content contract in all 72 master/detail/medium combinations', () => {
    const p = bureaucracy();
    for (const medium of ['print','pdf','epub'] as const) {
      for (const detail of ['compact','standard','detailed'] as const) {
        p.content.colophon.layout.detail = detail;
        p.content.colophon.layout.master = 'cp01';
        const baseline = colophonText(p,0,medium);
        for (const master of COLOPHON_MASTERS) {
          p.content.colophon.layout.master = master.id;
          expect(colophonText(p,0,medium)).toEqual(baseline);
          expect(fitColophon(p,0,false,medium).pages.join('')).toContain('cp-master-' + master.id);
        }
      }
    }
  });
  it('does not replace a manually selected font when the master changes', async () => {
    const p = bureaucracy();
    const { ensureInterior } = await import('../src/core/interior');
    ensureInterior(p).layout.fontSlots = { colophon: { font: 'chiron-hei-hk', weight: 350 } };
    for (const master of COLOPHON_MASTERS) {
      p.content.colophon.layout.master = master.id;
      expect(colophonPages(p,0).join('')).toMatch(/font-family:&quot;Chiron Hei HK Variable&quot;,/);
    }
  });
});

describe('exact auto-fit limits', () => {
  it('includes the actual configured floor for non-aligned steps', () => {
    expect(fitDescending(9.1, 8.5, .25)).toEqual([8.85, 8.6, 8.5]);
    expect(fitDescending(1.53, 1.3, .05)).toEqual([1.48, 1.43, 1.38, 1.33, 1.3]);
    expect(fitDescending(7, 6.5, .25)).toEqual([6.75, 6.5]);
    expect(fitDescending(8.5, 8.5, .25)).toEqual([]);
  });
});

describe('1.1 master typography presets', () => {
  it('provides eight distinct reference presets and adapts margins to small formats', () => {
    const reference = COLOPHON_MASTERS.map(m => colophonMasterPreset(m.id));
    expect(new Set(reference.map(p => JSON.stringify(p))).size).toBe(8);
    for (const master of COLOPHON_MASTERS) {
      const full = colophonMasterPreset(master.id);
      const small = colophonMasterPreset(master.id, 100, 140);
      expect(small.marginSide).toBeLessThan(full.marginSide);
      expect(small.marginTop + small.marginBottom).toBeLessThan(full.marginTop + full.marginBottom);
      expect(small.fontSize).toBe(full.fontSize);
      expect(small.leading).toBe(full.leading);
      expect(small.marginSide * 2).toBeLessThan(100);
      expect(small.marginTop + small.marginBottom).toBeLessThan(140);
    }
  });
  it('master selection preserves manual numbers; applying the preset touches only typography', () => {
    const p = bureaucracy();
    p.content.colophon.layout.fontSize = 11;
    p.content.colophon.layout.marginSide = 22;
    p.content.colophon.layout.rules = false;
    p.content.colophon.layout.autoFit = false;
    p.content.colophon.layout.master = 'cp06';
    const layout = p.content.colophon.layout;
    expect(layout.fontSize).toBe(11);
    expect(layout.marginSide).toBe(22);
    const baseline = colophonText(p);
    const preset = colophonMasterPreset('cp06');
    expect(matchesColophonMasterPreset(layout,preset)).toBe(false);
    const applied = applyColophonMasterPreset(layout,preset);
    expect(applied).toEqual({ ...layout, ...preset });
    expect(layout.fontSize).toBe(11);
    p.content.colophon.layout = applied;
    expect(matchesColophonMasterPreset(applied,preset)).toBe(true);
    expect(colophonText(p)).toEqual(baseline);
    const restored = parseProject(serializeProject(p));
    expect(restored.content.colophon.layout).toEqual(applied);
    expect(colophonText(restored)).toEqual(baseline);
  });
});

describe('saved colophon typography presets', () => {
  it('stores only whitelisted typography and validates ranges and identity', () => {
    const p = bureaucracy();
    const layout = p.content.colophon.layout;
    layout.master = 'cp02';
    layout.fontSize = 11;
    const preset = captureColophonPreset(layout,'p1',' 校勘本 ',170,240,1);
    expect(preset.name).toBe('校勘本');
    expect(preset.values.fontSize).toBe(11);
    expect(parseSavedColophonPreset({...preset,rights:p.content.colophon.rights})).toEqual(preset);
    expect(parseSavedColophonPreset({...preset,master:'invalid'})).toBeUndefined();
    expect(parseSavedColophonPreset({...preset,values:{...preset.values,fontSize:99}})).toBeUndefined();
    expect(parseSavedColophonPreset({...preset,values:{...preset.values,marginSide:NaN}})).toBeUndefined();
    expect(colophonPresetFits(preset,170,240)).toBe(true);
    expect(colophonPresetFits({...preset,values:{...preset.values,marginSide:60}},100,140)).toBe(false);
    const target = bureaucracy();
    target.content.colophon.layout.detail = 'detailed';
    target.content.colophon.layout.autoFit = false;
    const baseline = colophonText(target);
    const original = target.content.colophon.layout;
    target.content.colophon.layout = applySavedColophonPreset(original,preset);
    expect(target.content.colophon.layout).toEqual({...original,...preset.values,master:preset.master,rules:preset.rules});
    expect(colophonText(target)).toEqual(baseline);
  });
});

describe('professional paragraph alignment', () => {
  it('justifies prose but never stretches short entries, URLs, ISBN or names', () => {
    const prose = '本書受版權保護的內容，未經權利人書面許可，不得複製、發行、改編或傳播。';
    expect(colophonAlignmentOf(undefined)).toBe('smart');
    expect(colophonAlignmentOf('invalid')).toBe('smart');
    expect(justifyColophonText(prose,'rights',undefined)).toBe(true);
    expect(justifyColophonText(prose,'rights','start')).toBe(false);
    expect(justifyColophonText(prose,'rights','master')).toBe(false);
    expect(justifyColophonText('原版整理與版本補充說明，供讀者參考。','rights','justify')).toBe(true);
    for (const value of ['宋成文','ISBN 978-988-72442-9-5','HKD 168','https://books.panorama-sg.com/policies/copyright/','books@panorama-sg.com','中國官僚政治研究——中國官僚政治之經濟的歷史的解析']) {
      expect(justifyColophonText(value,'value','justify')).toBe(false);
    }
    expect(justifyColophonText('版權與授權：https://books.panorama-sg.com/policies/copyright/','rights','justify')).toBe(false);
  });
  it('preserves optional alignment through project save and saved presets without changing content', () => {
    const p = bureaucracy();
    const before = colophonText(p);
    p.content.colophon.layout.alignment = 'justify';
    const restored = parseProject(serializeProject(p));
    expect(restored.content.colophon.layout.alignment).toBe('justify');
    expect(colophonText(restored)).toEqual(before);
    const saved = captureColophonPreset(restored.content.colophon.layout,'a','對齊',170,240,1);
    expect(saved.alignment).toBe('justify');
    expect(applySavedColophonPreset({...restored.content.colophon.layout,alignment:'start'},saved).alignment).toBe('justify');
    const {alignment: _alignment,...old} = saved;
    void _alignment;
    expect(applySavedColophonPreset({...restored.content.colophon.layout,alignment:'start'},old).alignment).toBe('start');
  });
});

it('uses field identity instead of initials or punctuation to classify contributor rows', () => {
  const names = 'Alice B. Smith, Robert C. Jones, Carol D. Brown, David E. Wilson, Emma F. Davis, Frank G. Miller';
  for (const mode of ['smart','justify'] as const) {
    for (const key of ['credits','editor','designer','originalAuthor','editor+designer',undefined]) {
      expect(justifyColophonText(names,'value',mode,key)).toBe(false);
    }
    expect(justifyColophonText('原版整理與版本補充說明，供讀者參考；本次校勘內容保留原著所有重要論述。','value',mode,'textualBasis')).toBe(true);
  }
  const paragraph = '本書內容僅供學術研究使用，相關權利依法保留。\n未經權利人事先書面許可，不得複製或公開傳播。';
  expect(colophonNoticeParagraphs(paragraph+'\n\n短句')).toEqual([paragraph,'短句']);
  expect(justifyColophonText(paragraph,'rights','smart')).toBe(true);
});
