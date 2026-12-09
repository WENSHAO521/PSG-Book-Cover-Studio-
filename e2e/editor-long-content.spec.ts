import { expect, test, type Page } from '@playwright/test';

// Browser channel is worker-scoped: configure it at file level, not in a describe.
// Run all long-content layout checks in the same full Chromium browser as native backup.
test.use({channel:'chromium'});

// Real project content, not synthetic HTML or forced wrapping on the measured text.
const bookTitle = '中國高等教育制度與公共治理的跨國比較研究';
const subtitle = '제도변화와공공관리연구'.repeat(4);
const institution = 'InternationalAssociationForPublicAdministrationResearch'.repeat(2);
const bio = '한국과중국의공공정책및행정제도비교연구'.repeat(5);
const chapter = '組織溝通與制度改革：' + 'InternationalComparativeAdministrativeResearch'.repeat(2);
const volumeLabel = '跨國公共治理與制度改革研究'.repeat(4);
const tocTitle = '跨國制度改革與公共治理研究總目錄'.repeat(3);
const widths = [280, 320, 360, 400, 480];
const imageName = 'ComparativeGovernanceResearchFigure'.repeat(4) + '.svg';
const imageNote = 'ImageSourceArchiveReference'.repeat(5);
const isbn = '978-962-000-000-3';

async function fixture(page: Page) {
  await page.goto('/');
  return page.evaluate(async (data) => {
    const projects = '/src/core/project.ts';
    const storage = '/src/core/storage.ts';
    const interiors = '/src/core/interior.ts';
    const { createProject, createVolume } = await import(projects) as typeof import('../src/core/project');
    const { saveProject } = await import(storage) as typeof import('../src/core/storage');
    const { createChapter, createImage, ensureInterior } = await import(interiors) as typeof import('../src/core/interior');
    const assetURL='/src/core/imageAssets.ts';
    const {svgDataUrl}=await import(assetURL) as typeof import('../src/core/imageAssets');
    const p = createProject('sample', undefined, undefined, 'tc');
    Object.assign(p.content, { titleLine1: data.bookTitle, titleLine2: '', titleConnector: '', subtitle: data.subtitle });
    p.content.contributors = [{
      id: 'responsive-contributor', kind: 'organization', name: data.institution,
      bio: data.bio, roles: [{ role: 'corporate-author' }],
    }];
    p.volumes[0]!.label = data.volumeLabel;
    p.volumes[0]!.isbn = data.isbn;
    p.volumes.push(createVolume(p.volumes[0]!.spec, '下冊'));
    const it = ensureInterior(p);
    it.chapters = [createChapter('# ' + data.chapter + '\n\n研究正文。', 0, 'body')];
    const img = createImage(data.imageName, svgDataUrl('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100" fill="black"/></svg>'), 100, 100);
    img.notes = [data.imageNote];
    it.images = [img];
    it.chapters[0]!.md += '\n\n![研究圖片](' + data.imageName + ')';
    it.front.toc = true;
    it.front.tocTitle = data.tocTitle;
    await saveProject(p);
    return p.id;
  }, { bookTitle, subtitle, institution, bio, chapter, volumeLabel, tocTitle, imageName, imageNote, isbn });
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
      { route: 'info/colophon', panels: [
        { selector: '.cp-inspector', targets: [{ selector: '.isbn-rec .rr-label', contains: volumeLabel }, { selector: '.isbn-rec .rr-summary', contains: isbn }] },
      ] },
      { route: 'manuscript/images', panels: [
        { selector: '.ms-images', targets: [{ selector: '.img-note', contains: imageNote }] },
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
      await expect(page.getByRole('textbox',{name:'書稿名稱',exact:true})).toBeVisible();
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

test('image report keeps wide table scrolling inside the image workspace', async ({ page }) => {
  const id = await fixture(page);
  await page.goto('/#/p/' + encodeURIComponent(id) + '/manuscript/images');
  await checkPanel(page, '.ms-images', [{ selector: '.img-note', contains: imageNote }], 280);
  await expect(page.getByRole('textbox', { name: '圖片檔名' })).toHaveValue(imageName);
  const region = page.getByRole('region', { name: '印前圖片報告表格' });
  await expect(region.getByRole('cell', { name: imageName, exact: true })).toBeVisible();
  const dims = await region.evaluate(el => {
    const p = el.closest('.ms-images')!;
    const a = el.getBoundingClientRect(), b = p.getBoundingClientRect();
    return { overflow: el.scrollWidth - el.clientWidth, inside: a.left >= b.left - 1 && a.right <= b.left + p.clientLeft + p.clientWidth + 1 };
  });
  expect(dims.inside).toBe(true);
  expect(dims.overflow).toBeGreaterThan(1);
  await region.focus();
  await expect(region).toBeFocused();
  await region.evaluate(el => { el.scrollLeft = 0; });
  await region.press('ArrowRight');
  await expect.poll(() => region.evaluate(el => el.scrollLeft)).toBeGreaterThan(0);
});

test('saved cover master names wrap without hiding their actions', async ({ page }) => {
  test.setTimeout(120_000);
  const id = await fixture(page);
  await page.goto('/#/p/' + encodeURIComponent(id) + '/cover/style');
  await page.getByRole('button', { name: /瀏覽全部.*款母版/ }).click();
  await page.getByRole('dialog', { name: '封面母版' }).locator('.gallery-item[data-template="pcm-a-yedu"]').click();
  await page.keyboard.press('Escape');
  const pro = page.getByRole('group', { name: '專業編輯' });
  await pro.getByRole('checkbox', { name: /在畫布上點選、拖曳個別文字/ }).check();
  const name = 'InternationalAcademicPublicationMaster2027';
  await page.getByLabel('自訂母版名稱').fill(name);
  await page.getByRole('button', { name: '另存自訂母版' }).click();
  const row = page.locator('.pro-custom li').filter({ hasText: name.slice(0, 40) });
  await expect(row).toBeVisible();
  for (const width of widths) {
    await checkPanel(page, '.cover-bench .panel-edit', [{ selector: '.pro-custom .series-list li > span:first-child', contains: name.slice(0, 40) }], width);
    await expect(row.getByRole('button', { name: '套用' })).toBeVisible();
    await expect(row.getByRole('button', { name: /^刪除/ })).toBeVisible();
  }
  await row.getByRole('button', { name: '套用' }).click();
  await expect(page.locator('#canvas-jacket .cm-flat[data-master="pcm-a-yedu"]')).toBeVisible();
});

test('backup dialog displays the full synchronized folder name at five widths', async ({ page }) => {
  test.setTimeout(120_000);
  const folder = 'InternationalPublishingCloudSyncArchive'.repeat(3);
  await page.addInitScript((name) => {
    (window as unknown as { showDirectoryPicker: () => Promise<FileSystemDirectoryHandle> }).showDirectoryPicker = async () =>
      (await navigator.storage.getDirectory()).getDirectoryHandle(name, { create: true });
  }, folder);
  await fixture(page);
  await page.goto('/#/');
  await page.getByRole('button', { name: '備份與還原' }).click();
  const dialog = page.getByRole('dialog', { name: '書庫備份與還原' });
  await dialog.getByRole('button', { name: '選擇備份資料夾…' }).click();
  await expect(dialog.getByTestId('backup-folder')).toHaveText(folder,{timeout:20_000});
  await expect(dialog.getByTestId('backup-sync-state')).toContainText('自動同步已啟用',{timeout:30_000});
  for (const width of widths) {
    await checkPanel(page, '.dialog-backup', [{ selector: '[data-testid="backup-folder"]', contains: folder }], width);
    await expect(dialog.getByRole('button', { name: '關閉' })).toBeVisible();
  }
  await dialog.getByRole('button', { name: '關閉' }).click();
  await expect(dialog).not.toBeVisible();
});
