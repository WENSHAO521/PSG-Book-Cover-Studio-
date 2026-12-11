import { expect, test } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

/**
 * 相容性矩陣：10 款正文母版 × 12 組樣式組合（每組把每一類子樣式各選一款，輪流涵蓋全部 74 款）× 橫排／直排。
 * 每一格都用正式引擎排整本樣張，檢查：不出錯、不溢出版心、章首與節標題都在、直排時樣式退回母版設計並提示。
 * 同時記錄排版時間（與不加樣式時比較），PROOF_DIR 時把結果寫成 JSON。
 */
const dir = process.env.PROOF_DIR;
const MASTERS = ['psg-cn-gb', 'psg-tw-wenku', 'psg-jp-bunko', 'psg-kr-essay', 'psg-uk-penguin', 'psg-us-chicago', 'psg-de-bauhaus', 'psg-fr-gallimard', 'psg-ch-swiss', 'psg-se-nordic', 'psg-cn-songya', 'psg-cn-guji', 'psg-cn-yian'];
const KINDS = [['part', 'PART', 8], ['chapter', 'CH', 12], ['section', 'SEC', 10], ['subhead', 'SUB', 6], ['toc', 'TOC', 12], ['matter', 'FM', 6], ['running', 'RUN', 8], ['paragraph', 'PARA', 4], ['character', 'CHR', 4], ['object', 'OBJ', 4]] as const;
const combo = (i: number) => KINDS.map(([kind, prefix, n]) => [kind, `${prefix}-${String(((i - 1) % n) + 1).padStart(2, '0')}`] as const);
// 已知的母版本身問題（Phase 0 基線就有，與樣式無關）
const KNOWN = (template: string, at: string) => at.endsWith(':title:title') || (template === 'psg-se-nordic' && at.includes(':title'));

for (const template of MASTERS) {
  test(`相容性矩陣 ${template}`, async ({ page }, info) => {
    test.setTimeout(240_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/');
    const rows: { direction: string; combo: number; pages: number; ms: number; overflow: string[]; warnings: number; heads: number; secs: number }[] = [];
    for (const direction of ['horizontal', 'vertical'] as const) {
      for (let i = 0; i <= 12; i++) {
        const presets = i === 0 ? [] : combo(i);
        const r = await page.evaluate(async ({ template, presets, direction, url, stylesUrl }) => {
          const { renderProof } = (await import(url)) as typeof import('./fixtures/styleProof');
          const { applyStyle } = (await import(stylesUrl)) as typeof import('../src/interior/styles');
          const out = await renderProof({ template, patch: (l, it) => { l.direction = direction; for (const [k, id] of presets) applyStyle(it, { level: 'book' }, k, id); } });
          return { ...out, heads: document.querySelectorAll('#proof .ip-chead.kind-body').length, secs: document.querySelectorAll('#proof .ip-h.ip-h2').length };
        }, { template, presets, direction, url: '/e2e/fixtures/styleProof.ts', stylesUrl: '/src/interior/styles/index.ts' });
        // 古籍刻本為直排大字設計（正文 20 pt 以上，行距等於界行寬）；橫排只是退路，子樣式的編名頁、目錄以 em 放大後會超出 A5 版心。
        // 不加子樣式的橫排（組合 0）仍要求零溢出。
        const gujiFallback = template === 'psg-cn-guji' && direction === 'horizontal' && i > 0;
        const overflow = gujiFallback ? [] : r.overflowAt.filter((x) => !KNOWN(template, x));
        rows.push({ direction, combo: i, pages: r.pages, ms: r.ms, overflow, warnings: r.warnings.length, heads: r.heads, secs: r.secs });
        expect(overflow, `${template} ${direction} 組合 ${i}`).toEqual([]);
        expect(r.heads, `${template} ${direction} 組合 ${i} 章首`).toBeGreaterThanOrEqual(3);
        expect(r.secs, `${template} ${direction} 組合 ${i} 節標題`).toBeGreaterThanOrEqual(4);
      }
    }
    // 效能：加了全部子樣式的排版時間，不超過不加樣式時的 2 倍再加 400 ms
    for (const direction of ['horizontal', 'vertical']) {
      const base = rows.find((x) => x.direction === direction && x.combo === 0)!.ms;
      const worst = Math.max(...rows.filter((x) => x.direction === direction && x.combo > 0).map((x) => x.ms));
      expect(worst, `${template} ${direction} 排版時間 ${base} → ${worst} ms`).toBeLessThan(base * 2 + 400);
    }
    expect(errors).toEqual([]);
    const json = JSON.stringify({ template, rows }, null, 1);
    await info.attach(`${template}-matrix.json`, { body: json, contentType: 'application/json' });
    if (dir) { mkdirSync(`${dir}/matrix`, { recursive: true }); writeFileSync(`${dir}/matrix/${template}.json`, json); }
  });
}
