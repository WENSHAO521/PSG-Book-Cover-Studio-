import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MasterCover } from '../src/cover/engine';
import { sampleBook } from '../src/cover/masters/content';
import { MASTERS } from '../src/cover/masters/registry';
import { FINISH_PRESETS, LOOK_LABEL, planPreset, presetFor } from '../src/finish/presets';
import { createProject } from '../src/core/project';
import { elTarget, plateCss, usedProcesses } from '../src/template/finishes';

/**
 * 母版工藝推薦表（Finish Preset Registry）：以母版註冊表為準逐款檢查，不寫死母版數量。
 * 推薦只是設計建議：每項推薦的候選元素必須真的畫在封面上（有加工鍵），否則套用時會變成空版。
 */

const keysOf = (html: string) => new Set([...html.matchAll(/data-(?:el|fx)="([^"]+)"/g)].map((m) => m[1]!));

/** 使用者指定的推薦工藝（依母版名稱）。 */
const EXPECTED: Record<string, string> = {
  文衡: '燙金、擊凸', 朱框: '擊凸、燙金', 素箋: '壓凹、啞金', 夜讀: '燙金、燙銀', 墨痕: '擊凸、壓凹',
  文庫: '局部 UV、擊凸', 經典: '燙金、局部 UV', 通識: '局部 UV、擊凸',
  題簽: '燙金、擊凸', 畫意: '擊凸、壓凹', 赭書: '壓凹、古銅金', 簡牘: '燙金、壓凹',
  窗景: '局部 UV、燙銀', 長天: '局部 UV、擊凸', 器物: '局部 UV、壓凹',
  色階: '局部 UV、壓凹', 字標: '擊凸、燙銀', 圖版: '局部 UV、擊凸', 期號: '壓凹、局部 UV', 小景: '擊凸、燙銀',
  題跋: '擊凸、燙金', 錯落: '擊凸、壓凹', 印字: '擊凸、局部 UV', 圓月: '啞金、擊凸', 中軸: '壓凹、燙銀', 冊頁: '壓凹、啞金', 月門: '擊凸、燙金', 卷軸: '啞金、擊凸',
  焚金: '古金、擊凸', 夜窗: '燙金、擊凸', 雪晴: '燙銀、局部 UV', 宋韻: '壓凹、啞金', 青瓷: '局部 UV、燙銀', 團扇: '擊凸、局部 UV',
  山居: '壓凹、啞金', 碧山: '燙金、擊凸', 赭編: '燙金、壓凹', 青編: '燙銀、壓凹', 墨編: '燙金、壓凹', 吉金: '古銅金、壓凹', 雲雷: '擊凸、局部 UV',
  蒼翠: '燙金、壓凹', 靛青: '燙金、壓凹', 丹赭: '啞金、壓凹', 雙璧: '燙銀、擊凸', 淡彩: '擊凸、局部 UV', 懸壺: '燙金、壓凹', 赤城: '局部 UV、壓凹', 雲帶: '燙金、局部 UV', 銘文: '古銅金、壓凹', 深林: '燙金、壓凹',
  青布: '壓凹、燙金', 輿圖: '燙金、局部 UV', 石刻: '燙金、壓凹', 海帆: '燙金、擊凸', 拓字: '局部 UV、擊凸', 裂帛: '燙金、壓凹', 篆印: '擊凸、古銅金',
};

describe('母版工藝推薦表', () => {
  it('註冊表裡每一款現行母版都有推薦方案，推薦表沒有多出退役母版', () => {
    const ids = MASTERS.map((m) => m.id);
    expect(ids.filter((id) => !presetFor(id === 'pcm-wenheng' ? 'classic' : id))).toEqual([]);
    expect(FINISH_PRESETS.map((p) => p.master).filter((id) => !ids.includes(id))).toEqual([]);
    expect(FINISH_PRESETS.length).toBe(MASTERS.length);
  });

  it('推薦工藝與指定的母版設計方向一致', () => {
    const wrong: string[] = [];
    for (const m of MASTERS) {
      const p = presetFor(m.id === 'pcm-wenheng' ? 'classic' : m.id)!;
      const got = p.looks.map((l) => LOOK_LABEL[l]).join('、');
      if (EXPECTED[m.zh] !== got) wrong.push(`${m.zh}: ${got} ≠ ${EXPECTED[m.zh]}`);
    }
    expect(wrong).toEqual([]);
  });

  it('每項推薦的元素都真的畫在封面上（含有效輪廓的圖像）', () => {
    const missing: string[] = [];
    for (const m of MASTERS) {
      const book = sampleBook({ masterId: m.id, preset: 'full', part: 'jacket', vols: 3, vol: 1 });
      const keys = keysOf(renderToStaticMarkup(<MasterCover book={book} palette="book" />));
      // 有效輪廓在瀏覽器裡非同步算出；靜態渲染時以原圖存在代替
      const avail = new Set([...keys, ...[...keys].filter((k) => k.startsWith('art.')).map((k) => `${k}.cut`)]);
      const preset = presetFor(m.id === 'pcm-wenheng' ? 'classic' : m.id)!;
      for (const it of preset.items) if (!it.keys.some((k) => avail.has(k))) missing.push(`${m.zh} ${it.process} ${it.keys.join('|')}`);
      const plan = planPreset(preset, avail);
      expect(plan.items.length, m.zh).toBeGreaterThan(0);
    }
    expect(missing).toEqual([]);
  });

  it('套用推薦方案產生逐元素鍵，分版只選指定元素，不整層加工', () => {
    for (const id of ['pcm-a-zhukuang', 'pcm-e-zibiao', 'pcm-c-tiqian', 'pcm-d-qiwu', 'pcm-g-tuanshan']) {
      const book = sampleBook({ masterId: id, preset: 'full', part: 'jacket' });
      const keys = keysOf(renderToStaticMarkup(<MasterCover book={book} palette="book" />));
      const avail = new Set([...keys, ...[...keys].filter((k) => k.startsWith('art.')).map((k) => `${k}.cut`)]);
      const plan = planPreset(presetFor(id)!, avail);
      const p = createProject('sample', id);
      p.style.finishes = Object.fromEntries(plan.items.map((i) => [elTarget(i.key), i.processes]));
      for (const proc of usedProcesses(p.style)) {
        const css = plateCss(p.style, proc);
        expect(css, `${id} ${proc}`).not.toMatch(/\.cm-(base|deco|svg|layer)\b/);
        expect(css).toContain('url(#psgfx-mask)');
      }
    }
  });

  it('推薦表不會自動寫進書稿：新書稿沒有任何工藝設定', () => {
    for (const m of MASTERS.slice(0, 5)) {
      const p = createProject('sample', m.id === 'pcm-wenheng' ? 'classic' : m.id);
      expect(usedProcesses(p.style)).toEqual([]);
    }
  });
});
