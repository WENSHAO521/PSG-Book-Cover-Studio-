import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MasterCover } from '../src/cover/engine';
import { DECO_LABEL, elemLabel } from '../src/cover/engine/edits';
import { sampleBook } from '../src/cover/masters/content';
import { MASTERS } from '../src/cover/masters/registry';
import { finishLabel, finishTargetLabel } from '../src/finish/elements';
import { FINISH_TARGETS, elTarget } from '../src/template/finishes';

/**
 * 元素名稱不能把程式代碼原樣顯示給使用者（例如「deco:shadow・」）。
 * 專業編輯的元素清單、特殊工藝面板、工藝預檢與工藝說明都用同一份名稱表；
 * 這裡以母版註冊表逐款渲染，讀出封面上實際出現的每個元素鍵，逐一檢查名稱。
 */

/** 名稱裡允許出現的英文：通用縮寫與產品名稱。其他英文字串視為漏翻。 */
const ALLOWED_LATIN = new Set(['ISBN', 'QR', 'Code', 'UV']);
/** 不認得的鍵會退成這些統稱：真實母版元素不該落到這裡。 */
const FALLBACK = /・(元素|圖案)$|裝飾字樣$|^加工對象$/;

function problems(key: string, label: string): string[] {
  const out: string[] = [];
  if (label.includes(':') || label.includes(key)) out.push('顯示了代碼');
  if (/・$/.test(label) || /^・/.test(label)) out.push('名稱是空的');
  const latin = (label.match(/[A-Za-z][A-Za-z0-9]*/g) ?? []).filter((w) => !ALLOWED_LATIN.has(w));
  if (latin.length) out.push(`有英文 ${latin.join(' ')}`);
  if (FALLBACK.test(label)) out.push('沒有登記名稱');
  return out;
}

function renderedKeys(): Map<string, string> {
  const keys = new Map<string, string>();
  for (const m of MASTERS) {
    for (const part of ['jacket', 'paperback'] as const) for (const preset of ['full', 'mixed', 'long'] as const) for (const noArt of [false, true]) {
      const book = sampleBook({ masterId: m.id, preset, part, vols: 3, vol: 1, noArt });
      const html = renderToStaticMarkup(<MasterCover book={book} palette="book" showAll />);
      for (const x of html.matchAll(/data-(?:el|fx)="([^"]+)"/g)) if (!keys.has(x[1]!)) keys.set(x[1]!, m.zh);
    }
  }
  return keys;
}

/** 原始碼裡寫死的 deco: 元素鍵（包括只在特定內容下才畫出的裝飾）。 */
function decoNamesInSource(dir: string, out = new Set<string>()): Set<string> {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) decoNamesInSource(p, out);
    else if (/\.tsx?$/.test(name)) for (const m of readFileSync(p, 'utf8').matchAll(/['"`]deco:([A-Za-z0-9_-]+)['"`]/g)) out.add(m[1]!);
  }
  return out;
}

describe('元素名稱沒有漏翻', () => {
  it('每款母版封面上出現的元素，在專業編輯與特殊工藝裡都有中文名稱', () => {
    const keys = renderedKeys();
    expect(keys.size).toBeGreaterThan(60);
    const bad: string[] = [];
    for (const [key, master] of keys) {
      for (const [where, label] of [['專業編輯', elemLabel(key)], ['特殊工藝', finishLabel(key)]] as const) {
        const p = problems(key, label);
        if (p.length) bad.push(`${master} ${key} → ${where}「${label}」：${p.join('、')}`);
      }
    }
    expect(bad).toEqual([]);
  }, 120_000);

  it('原始碼裡用到的每個裝飾圖案（deco:）都登記了名稱', () => {
    const names = [...decoNamesInSource('src')];
    expect(names.length).toBeGreaterThan(10);
    expect(names.filter((n) => !DECO_LABEL[n])).toEqual([]);
  });

  it('使用者回報的書影格線與版畫山顯示中文名稱', () => {
    expect(elemLabel('deco:shadow')).toBe('裝飾・書影格線');
    expect(elemLabel('deco:print')).toBe('裝飾・版畫山');
    expect(finishLabel('deco:print')).toBe('裝飾・版畫山');
    expect(finishTargetLabel(elTarget('deco:shadow'))).toBe('裝飾・書影格線');
  });

  it('結構元素在專業編輯與特殊工藝裡名稱一致', () => {
    for (const key of ['base.frame', 'base.rule2', 'art.main.frame', 'art.main.cut', 'front.title.hi', 'front.slip', 'front.orn1', 'front.seal', 'front.bigChar', 'back.isbnSet']) {
      expect(elemLabel(key), key).toBe(finishLabel(key));
      expect(problems(key, elemLabel(key)), key).toEqual([]);
    }
  });

  it('不認得的鍵退成統稱，不把代碼顯示出來', () => {
    for (const key of ['deco:unknownThing', 'front.mystery', 'nowhere.thing', 'front.deco:mystery']) {
      const label = elemLabel(key);
      expect(label, key).not.toMatch(/[A-Za-z:]/);
      expect(label, key).not.toMatch(/・$/);
    }
    expect(elemLabel('front.title3')).toBe('封面・主書名 3');
  });

  it('舊版工藝分類顯示分類名稱，不顯示 title、ornament 等代碼', () => {
    for (const t of FINISH_TARGETS) expect(finishTargetLabel(t.id)).toBe(t.label);
    expect(finishTargetLabel('somethingRetired')).toBe('加工對象');
  });
});
