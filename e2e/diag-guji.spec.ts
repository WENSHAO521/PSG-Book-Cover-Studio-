import { test } from '@playwright/test';

test('diag guji vertical combo 1', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto('/');
  const KINDS = [['part', 'PART', 8], ['chapter', 'CH', 12], ['section', 'SEC', 10], ['subhead', 'SUB', 6], ['toc', 'TOC', 12], ['matter', 'FM', 6], ['running', 'RUN', 8], ['paragraph', 'PARA', 4], ['character', 'CHR', 4], ['object', 'OBJ', 4]] as const;
  for (const i of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) {
    const presets = KINDS.map(([kind, prefix, n]) => [kind, `${prefix}-${String(((i - 1) % n) + 1).padStart(2, '0')}`] as const);
    const r = await page.evaluate(async ({ presets, url, stylesUrl }) => {
      const { renderProof } = (await import(url)) as typeof import('./fixtures/styleProof');
      const { applyStyle } = (await import(stylesUrl)) as typeof import('../src/interior/styles');
      const out = await renderProof({ template: 'psg-cn-guji', patch: (l, it) => { l.direction = 'vertical'; for (const [k, id] of presets) applyStyle(it, { level: 'book' }, k, id); } });
      const pages = [...document.querySelectorAll<HTMLElement>('#proof .ip-page')];
      const info = out.overflowAt.map((at) => {
        const p = pages[Number(at.split(':')[0])]!;
        const frames = [...p.querySelectorAll<HTMLElement>('.ip-frame, .ip-body')].map((f) => ({ cls: f.className, cw: f.clientWidth, sw: f.scrollWidth, ch: f.clientHeight, sh: f.scrollHeight, kids: [...f.querySelectorAll<HTMLElement>('*')].slice(0, 30).map((k) => { const b = k.getBoundingClientRect(); const cs = getComputedStyle(k); return `${k.tagName}.${k.className}|${Math.round(b.width)}x${Math.round(b.height)}|fs=${cs.fontSize}|${(k.textContent ?? '').slice(0, 20)}`; }) }));
        return { at, cls: p.className, frames, html: p.outerHTML.slice(0, 2500) };
      });
      return { overflowAt: out.overflowAt, info };
    }, { presets, url: '/e2e/fixtures/styleProof.ts', stylesUrl: '/src/interior/styles/index.ts' });
    console.log('PSGDIAG ' + i + ' ' + JSON.stringify(r));
  }
});
