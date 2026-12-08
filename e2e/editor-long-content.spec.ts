import { expect, test, type Page } from '@playwright/test';

// Real project content, not synthetic HTML or forced wrapping on the measured text.
const bookTitle = '中國高等教育制度與公共治理的跨國比較研究';
const subtitle = '제도변화와공공관리연구'.repeat(4);
const institution = 'InternationalAssociationForPublicAdministrationResearch'.repeat(2);
const bio = '한국과중국의공공정책및행정제도비교연구'.repeat(5);
const chapter = '組織溝通與制度改革：' + 'InternationalComparativeAdministrativeResearch'.repeat(2);
const volumeLabel = '跨國公共治理與制度改革研究'.repeat(4);
const tocTitle = '跨國制度改革與公共治理研究總目錄'.repeat(3);
const widths = [280, 320, 360, 400, 480];

async function fixture(page: Page) {
  await page.goto('/');
  return page.evaluate(async (data) => {
    const projects = '/src/core/project.ts';
    const storage = '/src/core/storage.ts';
    const interiors = '/src/core/interior.ts';
    const { createProject, createVolume } = await import(projects) as typeof import('../src/core/project');
    const { saveProject } = await import(storage) as typeof import('../src/core/storage');
    const { createChapter, ensureInterior } = await import(interiors) as typeof import('../src/core/interior');
    const p = createProject('sample', undefined, undefined, 'tc');
    Object.assign(p.content, { titleLine1: data.bookTitle, titleLine2: '', titleConnector: '', subtitle: data.subtitle });
    p.content.contributors = [{
      id: 'responsive-contributor', kind: 'organization', name: data.institution,
      bio: data.bio, roles: [{ role: 'corporate-author' }],
    }];
    p.volumes[0]!.label = data.volumeLabel;
    p.volumes.push(createVolume(p.volumes[0]!.spec, '下冊'));
    const it = ensureInterior(p);
    it.chapters = [createChapter('# ' + data.chapter + '\n\n研究正文。', 0, 'chapter')];
    it.front.toc = true;
    it.front.tocTitle = data.tocTitle;
    await saveProject(p);
    return p.id;
  }, { bookTitle, subtitle, institution, bio, chapter, volumeLabel, tocTitle });
}

type Target = { selector: string; contains: string };
async function checkPanel(page: Page, panelSelector: string, targets: Target[], width: number) {
  const panel = page.locator(panelSelector);
  await expect(panel).toBeVisible();
  // Change only the available outer-panel width; preserve component CSS.
  await panel.evaluate((el, w) => {
    const node = el as HTMLElement;
    node.style.width = w + 'px';
    node.style.maxWidth = 'none';
    node.style.boxSizing = 'border-box';
    node.style.justifySelf = 'start';
  }, width);
  await expect.poll(() => panel.evaluate(el => Math.round(el.getBoundingClientRect().width))).toBe(width);
  for (const target of targets) {
    const element = panel.locator(target.selector).filter({ hasText: target.contains }).first();
    await expect(element, panelSelector + ' ' + target.selector).toBeVisible();
    await expect(element).toContainText(target.contains);
    await expect.poll(() => element.evaluate((el, selector) => {
      const p = el.closest(selector)!;
      const box = el.getBoundingClientRect(), outer = p.getBoundingClientRect();
      const css = getComputedStyle(el);
      const left = outer.left + p.clientLeft;
      const right = left + p.clientWidth;
      return {
        horizontal: el.scrollWidth > el.clientWidth + 2,
        vertical: el.scrollHeight > el.clientHeight + 2,
        outsidePanel: box.left < left - 2 || box.right > right + 2,
        forcedSingleLine: css.whiteSpace === 'nowrap',
      };
    }, panelSelector), { message: panelSelector + ' ' + target.selector + ' @ ' + width }).toEqual({
      horizontal: false, vertical: false, outsidePanel: false, forcedSingleLine: false,
    });
  }
}

// Filename intentionally avoids "responsive": desktop Playwright ignores that pattern.
for (const theme of ['light', 'dark'] as const) {
  test('long-content editor panels at five widths: ' + theme, async ({ page }, info) => {
    test.setTimeout(180_000);
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
    const id = await fixture(page);
    const routes: { route: string; panels: { selector: string; targets: Target[] }[] }[] = [
      { route: 'info/book', panels: [
        { selector: '.info-form', targets: [
          { selector: '.ctb-row-name', contains: institution },
          { selector: '.ctb-row-bio', contains: bio },
        ] },
        { selector: '.bib-card', targets: [
          { selector: '.bib-card-title', contains: bookTitle },
          { selector: '.bib-card-sub', contains: subtitle },
        ] },
      ] },
      { route: 'manuscript/text', panels: [
        { selector: '.ms-chap-col', targets: [{ selector: '.ch-title', contains: chapter }] },
      ] },
      { route: 'layout/design', panels: [
        { selector: '.lo-panel', targets: [{ selector: '.lo-row-value', contains: tocTitle }] },
      ] },
      { route: 'check/overview', panels: [
        { selector: '.q-list-col', targets: [{ selector: '.q-row-title', contains: volumeLabel }] },
        { selector: '.q-detail', targets: [{ selector: '.q-area-name', contains: volumeLabel }] },
      ] },
      { route: 'deliver/all', panels: [
        { selector: '.dl-sheet', targets: [{ selector: '.dl-sheet-title', contains: bookTitle }] },
      ] },
    ];
    for (const { route, panels } of routes) {
      await page.goto('/#/p/' + encodeURIComponent(id) + '/' + route);
      await expect(page.locator('.topbar-ws').first()).toBeVisible();
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      for (const { selector, targets } of panels) {
        for (const width of widths) {
          await checkPanel(page, selector, targets, width);
          await page.locator(selector).screenshot({
            path: info.outputPath('ui-proof-long-' + theme + '-' + route.replace('/', '-') + '-' + selector.slice(1) + '-' + width + '.png'),
            animations: 'disabled',
          });
        }
        // Restore the production width before exercising a sibling panel.
        await page.locator(selector).evaluate(el => {
          const s = (el as HTMLElement).style;
          for (const key of ['width', 'max-width', 'box-sizing', 'justify-self']) s.removeProperty(key);
        });
      }
    }
  });
}
