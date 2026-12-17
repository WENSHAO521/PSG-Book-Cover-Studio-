import { expect, test } from '@playwright/test';

/** 贈書頁：橫排與直排、留白手寫與印好贈言都在版心內，獨立奇數頁、背面留白、不印頁碼。 */
const CASES = [
  { name: 'horizontal-blank', template: '', vertical: false, mode: 'blank' },
  { name: 'horizontal-printed', template: '', vertical: false, mode: 'printed' },
  { name: 'horizontal-custom', template: '', vertical: false, mode: 'custom' },
  { name: 'vertical-custom', template: '', vertical: true, mode: 'custom' },
  { name: 'vertical-custom-170x240', template: '', vertical: true, mode: 'custom', large: true },
  { name: 'vertical-custom-170x240-hand-signature', template: '', vertical: true, mode: 'custom', large: true, handSignature: true },
  { name: 'vertical-custom-170x240-long-hand-signature', template: '', vertical: true, mode: 'custom', large: true, handSignature: true, longHand: true },
  { name: 'vertical-custom-130x190', template: '', vertical: true, mode: 'custom', large: true, handSignature: true, trim: { width: 130, height: 190 } },
  { name: 'vertical-custom-148x210', template: '', vertical: true, mode: 'custom', large: true, handSignature: true, trim: { width: 148, height: 210 } },
  { name: 'vertical-custom-182x257', template: '', vertical: true, mode: 'custom', large: true, handSignature: true, trim: { width: 182, height: 257 } },
  { name: 'vertical-custom-210x297', template: '', vertical: true, mode: 'custom', large: true, handSignature: true, trim: { width: 210, height: 297 } },
  { name: 'guji-custom', template: 'psg-cn-guji', vertical: true, mode: 'custom' },
  { name: 'vertical-blank', template: '', vertical: true, mode: 'blank' },
  { name: 'horizontal-name-only', template: '', vertical: false, mode: 'blank', style: 'name' },
  { name: 'horizontal-lines', template: '', vertical: false, mode: 'blank', style: 'lines' },
  { name: 'vertical-name-only', template: '', vertical: true, mode: 'blank', style: 'name' },
  { name: 'vertical-printed', template: '', vertical: true, mode: 'printed' },
  { name: 'guji-printed', template: 'psg-cn-guji', vertical: true, mode: 'printed' },
  { name: 'english-printed', template: 'psg-uk-penguin', vertical: false, mode: 'printed' },
] as const;

test('presentation leaf fits the text area in horizontal and vertical books', async ({ page }) => {
  test.setTimeout(180000);
  await page.goto('/masters/?master=psg-fr-gallimard');
  await expect(page.locator('#proof-output')).toHaveAttribute('data-master', 'psg-fr-gallimard', { timeout: 60000 });
  for (const c of CASES) {
    const row = await page.evaluate(async ({ c, engineURL, coreURL, composeURL, projectURL }) => {
      const { Measurer, bookClass, bookLang, bookVars, loadFonts } = (await import(engineURL)) as typeof import('../src/interior/engine');
      const { defaultInterior, layoutFor } = (await import(coreURL)) as typeof import('../src/core/interior');
      const { composeVolume, pageHTML } = (await import(composeURL)) as typeof import('../src/interior/compose');
      const { createProject } = (await import(projectURL)) as typeof import('../src/core/project');
      const project = createProject('blank');
      project.content.titleLine1 = '中國制度與公共治理研究';
      const base = defaultInterior('tc');
      const start = c.template ? layoutFor(c.template, 'tc') : base.layout;
      const en = c.template === 'psg-uk-penguin';
      // 英文書看書籍語言，不看版式：語言設成英文，落款才會換成 Presented to／From
      const layout = c.vertical ? { ...start, direction: 'vertical' as const } : en ? { ...start, language: 'en' as const } : start;
      const interior = {
        ...base, layout,
        front: { ...base.front, toc: false, colophon: false, presentation: c.mode === 'blank'
          ? { on: true, mode: 'blank' as const, place: 'first' as const, ...('style' in c ? { blankStyle: c.style } : {}) }
          : c.mode === 'custom' ? { on: true, mode: 'custom' as const, place: 'first' as const, recipientMode: 'hand' as const, handLength: ('longHand' in c ? 12 : 'large' in c ? 8 : 6) as 6 | 8 | 12, message: 'large' in c ? '謹以《中國官僚政治研究》校勘整理本奉呈。\n經典歷久，重在參詳；整理存真，敬祈教正。\n聊表寸忱，伏惟雅鑒。' : '敬請雅正', giverHand: !('large' in c) || 'handSignature' in c, giverHonorific: '敬呈', giver: '宋成文 敬呈', date: 'handSignature' in c ? '歲次丙午冬月　謹識於首爾' : 'large' in c ? '丙午年冬月於首爾' : '二〇二六年冬', presentationFont: 'auto' as const }
          : en ? { on: true, mode: 'printed' as const, place: 'first' as const, recipient: 'Professor Ann Lee', message: 'With gratitude for ten years of friendship\nand many long evenings of reading', giver: 'Hua Li', date: 'Seoul, winter 2026' }
          : { on: true, mode: 'printed' as const, place: 'first' as const, recipient: '王明遠先生', message: '願此書伴君共度長夜\n亦記我們同窗十年', giver: '李華', date: '二〇二六年冬於首爾' } },
      };
      const size = 'trim' in c ? c.trim : 'large' in c ? { width: 170, height: 240 } : { width: 148, height: 210 };
      const giftText = interior.front.presentation as import('../src/core/types').PresentationPage;
      await loadFonts(layout, (giftText.message ?? '') + (giftText.giver ?? '') + (giftText.date ?? '') + (giftText.giverHonorific ?? '') + '王明遠先生惠存願此書伴君共度長夜亦記我們同窗十年李華敬贈二〇二六年冬於首爾年月日中國制度與公共治理研究ProfessorAnnLeeWithgratitude敬請雅正', c.mode === 'custom' ? ['Iansui','LXGW WenKai TC','Noto Serif TC'] : []);
      const m = new Measurer(layout, size);
      document.getElementById('pr-proof')?.remove();
      const book = document.createElement('div');
      book.id = 'pr-proof';
      book.className = bookClass(layout);
      book.lang = bookLang(layout);
      book.style.cssText = 'position:fixed;left:0;top:0;z-index:9999;background:#fff';
      for (const [k, v] of Object.entries(bookVars(layout, size))) book.style.setProperty(k, v);
      document.body.append(book);
      try {
        const v = composeVolume({ project, interior, volume: 0, chapters: [], layouts: new Map(), startPage: 1, measurer: m });
        const first = v.pages[0]!;
        book.innerHTML = pageHTML(first, 0);
        const gift = book.querySelector<HTMLElement>('.ip-title-presentation');
        const body = book.querySelector<HTMLElement>('.ip-body')!;
        const box = body.getBoundingClientRect();
        const inside = [...book.querySelectorAll<HTMLElement>('.ip-title-presentation *')].every((el) => {
          const r = el.getBoundingClientRect();
          return r.left >= box.left - 1 && r.right <= box.right + 1 && r.top >= box.top - 1 && r.bottom <= box.bottom + 1;
        });
        const main = gift?.querySelector<HTMLElement>('.ip-pr-main');
        const signature = gift?.querySelector<HTMLElement>('.ip-pr-signature');
        const message = main?.querySelector<HTMLElement>('.ip-pr-msg');
        const handwriting = main?.querySelector<HTMLElement>('.ip-pr-hand');
        const grouped = main && signature && message && handwriting ? {
          separated: c.vertical ? signature.getBoundingClientRect().right <= main.getBoundingClientRect().left + 1 || signature.getBoundingClientRect().top >= main.getBoundingClientRect().bottom : signature.getBoundingClientRect().top >= main.getBoundingClientRect().bottom + 8,
          fontPx: parseFloat(getComputedStyle(message).fontSize),
          handSize: c.vertical ? handwriting.getBoundingClientRect().height : handwriting.getBoundingClientRect().width,
          noGuide: !handwriting.classList.contains('is-ruled'),
          writingMode: getComputedStyle(message).writingMode,
        } : null;
        // Measure actual glyph columns, not only the containing boxes: an
        // in-bounds leaf can still contain a visually broken two-character column.
        const composition = main && signature && message && handwriting && c.vertical ? (() => {
          const mBox = main.getBoundingClientRect();
          const sBox = signature.getBoundingClientRect();
          const fontPx = parseFloat(getComputedStyle(message).fontSize);
          const columns = (el: Element) => {
            const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
            const counts: { x: number; count: number }[] = [];
            for (let node = walker.nextNode(); node; node = walker.nextNode()) {
              let offset = 0;
              for (const ch of Array.from(node.textContent ?? '')) {
                const range = document.createRange();
                range.setStart(node, offset);
                offset += ch.length;
                range.setEnd(node, offset);
                const r = range.getBoundingClientRect();
                if (!ch.trim() || !r.width || !r.height) continue;
                const x = (r.left + r.right) / 2;
                const existing = counts.find((col) => Math.abs(col.x - x) < fontPx * .45);
                if (existing) existing.count++;
                else counts.push({ x, count: 1 });
              }
            }
            return counts.map((col) => col.count);
          };
          const recipient = main.querySelector<HTMLElement>('.ip-pr-to')!;
          const honorific = recipient.querySelector<HTMLElement>('.ip-pr-label')!;
          const recipientBox = recipient.getBoundingClientRect();
          const messageBox = message.getBoundingClientRect();
          const giver = signature.querySelector<HTMLElement>('.ip-pr-from');
          const date = signature.querySelector<HTMLElement>('.ip-pr-date');
          const giverHand = giver?.querySelector<HTMLElement>('.ip-pr-hand');
          const giverHonorific = giver?.querySelector<HTMLElement>('.ip-pr-label');
          const giverBox = giver?.getBoundingClientRect();
          const dateBox = date?.getBoundingClientRect();
          const left = Math.min(mBox.left, sBox.left);
          const right = Math.max(mBox.right, sBox.right);
          const pageBox = book.querySelector<HTMLElement>('.ip-page')!.getBoundingClientRect();
          const glyphEdges: { left: number; right: number }[] = [];
          const walker = document.createTreeWalker(gift!, NodeFilter.SHOW_TEXT);
          for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            let offset = 0;
            for (const ch of Array.from(node.textContent ?? '')) {
              const range = document.createRange();
              range.setStart(node, offset);
              offset += ch.length;
              range.setEnd(node, offset);
              const rect = range.getBoundingClientRect();
              if (ch.trim() && rect.width && rect.height) glyphEdges.push({ left: rect.left, right: rect.right });
            }
          }
          const glyphSpan = glyphEdges.length ? Math.max(...glyphEdges.map((g) => g.right)) - Math.min(...glyphEdges.map((g) => g.left)) : 0;
          return {
            paragraphColumns: [...message.querySelectorAll('p')].map(columns),
            centerOffset: Math.abs((left + right - box.left - box.right) / 2) / box.width,
            bodySpan: (right - left) / box.width,
            glyphBodySpan: glyphSpan / box.width,
            glyphPageSpan: glyphSpan / pageBox.width,
            bodyPageRatio: box.width / pageBox.width,
            sideInsetLeft: (left - box.left) / box.width,
            sideInsetRight: (box.right - right) / box.width,
            bodyWidth: box.width,
            signatureGap: mBox.left - sBox.right,
            signatureOnLeft: sBox.right <= mBox.left + 1,
            signatureLower: sBox.top > mBox.top && sBox.bottom >= mBox.bottom - 1,
            recipientGap: recipientBox.left - messageBox.right,
            signatureColumnGap: giverBox && dateBox ? giverBox.left - dateBox.right : null,
            dateColumns: date ? columns(date) : [],
            giverHandSize: giverHand?.getBoundingClientRect().height ?? 0,
            giverHandBeforeHonorific: giverHand && giverHonorific ? giverHand.getBoundingClientRect().bottom <= giverHonorific.getBoundingClientRect().top + 1 : null,
            handwritingBeforeHonorific: handwriting.getBoundingClientRect().bottom <= honorific.getBoundingClientRect().top + 1,
          };
        })() : null;
        // 逐字量字框：任兩個可見字重疊超過較小字框的 15% 就算疊字（直排欄內、欄與欄之間都量）
        const glyphs: DOMRect[] = [];
        if (gift) {
          const walker = document.createTreeWalker(gift, NodeFilter.SHOW_TEXT);
          for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            let offset = 0;
            for (const ch of Array.from(node.textContent ?? '')) {
              const range = document.createRange();
              range.setStart(node, offset);
              offset += ch.length;
              range.setEnd(node, offset);
              const r = range.getBoundingClientRect();
              if (ch.trim() && r.width && r.height) glyphs.push(r);
            }
          }
        }
        const overlaps: string[] = [];
        for (let i = 0; i < glyphs.length; i++) for (let j = i + 1; j < glyphs.length; j++) {
          const a = glyphs[i]!, b = glyphs[j]!;
          const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
          const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
          if (ox > 0 && oy > 0 && ox * oy > 0.15 * Math.min(a.width * a.height, b.width * b.height)) overlaps.push(`${i}/${j}`);
        }
        return { overlaps: overlaps.length, gift: !!gift, recto: first.recto, folio: first.showFolio, overflow: !!first.overflow, back: v.pages[1]?.kind, inside, warnings: v.warnings, grouped, composition };
      } finally {
        m.destroy();
      }
    }, { c, engineURL: '/src/interior/engine.ts', coreURL: '/src/core/interior.ts', composeURL: '/src/interior/compose.ts', projectURL: '/src/core/project.ts' });
    const leaf = page.locator('#pr-proof .ip-page');
    await leaf.screenshot({ path: test.info().outputPath(`book-title-presentation-${c.name}.png`) });
    // 樣張縮圖也寫進 CI 日誌，artifact 下載不到時仍可取用
    console.log(`[presentation-shot] ${c.name} ${(await leaf.screenshot({ type: 'jpeg', quality: 80 })).toString('base64')}`);
    expect(row, c.name).toMatchObject({ gift: true, recto: true, folio: false, overflow: false, back: 'blank', inside: true });
    expect(row.warnings.filter((w) => w.includes('贈書頁')), c.name).toEqual([]);
    expect(row.overlaps, `${c.name}: no overlapping glyphs`).toBe(0);
    if (c.mode === 'custom') {
      expect(row.grouped, c.name).toMatchObject({ separated: true, noGuide: true, writingMode: c.vertical ? 'vertical-rl' : 'horizontal-tb' });
      expect(row.grouped!.fontPx, c.name).toBeGreaterThanOrEqual(14);
      expect(row.grouped!.handSize, c.name).toBeGreaterThan(50);
    }
    if ('large' in c) {
      expect(row.composition, c.name).not.toBeNull();
      expect(row.composition!.paragraphColumns, `${c.name}: three intact vertical paragraphs`).toEqual([[20], [20], [10]]);
      expect(row.composition!.centerOffset, `${c.name}: combined composition centered`).toBeLessThan(.12);
      expect(row.composition!.bodySpan, `${c.name}: composition uses available text width`).toBeGreaterThanOrEqual(.76);
      expect(row.composition!.bodySpan, `${c.name}: composition retains safe side insets`).toBeLessThanOrEqual(.96);
      expect(row.composition!.glyphBodySpan, `${c.name}: visible text rather than empty wrapper fills width`).toBeGreaterThanOrEqual(.70);
      expect(row.composition!.glyphPageSpan, `${c.name}: visible page coverage scales with actual text area`).toBeGreaterThanOrEqual(Math.min(.60, row.composition!.bodyPageRatio * .70));
      expect(Math.abs(row.composition!.sideInsetLeft - row.composition!.sideInsetRight), `${c.name}: balanced text area margins`).toBeLessThan(.04);
      expect(row.composition!.signatureGap, `${c.name}: nonoverlapping signature`).toBeGreaterThanOrEqual(-1);
      expect(row.composition!.signatureGap, `${c.name}: signature stays within composition`).toBeLessThan(row.composition!.bodyWidth * .65);
      expect(row.composition!.signatureOnLeft, `${c.name}: signature on left`).toBe(true);
      expect(row.composition!.signatureLower, `${c.name}: signature below text start`).toBe(true);
      expect(row.composition!.recipientGap, `${c.name}: recipient closer to message`).toBeGreaterThanOrEqual(-1);
      expect(row.composition!.recipientGap, `${c.name}: adaptive recipient gap`).toBeLessThanOrEqual(10 * 96 / 25.4 + 1);
      expect(row.composition!.signatureColumnGap, `${c.name}: compact signature columns`).toBeGreaterThanOrEqual(-1);
      expect(row.composition!.signatureColumnGap, `${c.name}: compact signature columns`).toBeLessThanOrEqual(3 * 96 / 25.4 + 1);
      expect(row.composition!.dateColumns, `${c.name}: date/location kept in one column`).toEqual(['handSignature' in c ? 11 : 8]);
      if ('handSignature' in c) {
        expect(row.composition!.giverHandBeforeHonorific, `${c.name}: handwritten giver and honorific stay together`).toBe(true);
        expect(row.composition!.giverHandSize, `${c.name}: signature handwriting reservation`).toBeGreaterThan(50);
      }
      expect(row.composition!.handwritingBeforeHonorific, `${c.name}: handwriting and honorific remain in order`).toBe(true);
    }
    if (c.template === 'psg-uk-penguin') await expect(leaf, c.name).toContainText('Presented to');
  }
});


test('gift position and content segmented controls fill two tracks without a phantom third', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const id = await page.evaluate(async ({ projectURL, coreURL, storageURL }) => {
    const { createProject } = (await import(projectURL)) as typeof import('../src/core/project');
    const { defaultInterior } = (await import(coreURL)) as typeof import('../src/core/interior');
    const { saveProject } = (await import(storageURL)) as typeof import('../src/core/storage');
    const project = createProject('blank');
    project.content.titleLine1 = '贈書頁介面驗收';
    project.interior = defaultInterior('tc');
    project.interior.front.presentation = { on: true, mode: 'custom', place: 'first', recipientMode: 'hand' };
    await saveProject(project);
    return project.id;
  }, { projectURL: '/src/core/project.ts', coreURL: '/src/core/interior.ts', storageURL: '/src/core/storage.ts' });
  await page.goto('/#/p/' + encodeURIComponent(id) + '/layout/pages');
  const position = page.getByRole('radiogroup', { name: '贈書頁位置', exact: true });
  const content = page.getByRole('radiogroup', { name: '贈書頁內容', exact: true });
  for (const group of [position, content]) {
    await expect(group.getByRole('radio')).toHaveCount(2);
    await expect(group).toBeVisible();
    const tracks = await group.evaluate((el) => {
      const style = getComputedStyle(el);
      const items = [...el.querySelectorAll<HTMLElement>(':scope > .segment')].map((x) => x.getBoundingClientRect());
      return { columns: style.gridTemplateColumns.split(' ').length, widths: items.map((r) => r.width), rightGap: el.getBoundingClientRect().right - items[1]!.right - parseFloat(style.paddingRight) - parseFloat(style.borderRightWidth) };
    });
    expect(tracks.columns).toBe(2);
    expect(Math.abs(tracks.widths[0]! - tracks.widths[1]!)).toBeLessThan(1);
    expect(Math.abs(tracks.rightGap)).toBeLessThan(1);
  }
  await position.getByRole('radio', { name: '版權頁之後、目錄之前' }).click();
  await expect(position.getByRole('radio', { name: '版權頁之後、目錄之前' })).toHaveAttribute('aria-checked', 'true');
  await content.getByRole('radio', { name: '傳統手寫格線' }).click();
  const three = page.getByRole('radiogroup', { name: '手寫頁樣式', exact: true });
  await expect(three.getByRole('radio')).toHaveCount(3);
  expect(await three.evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length)).toBe(3);
});
