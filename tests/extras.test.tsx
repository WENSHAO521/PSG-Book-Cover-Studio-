import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { colophonPlain, colophonText } from '../src/core/colophon';
import { parseArt, parseImage, parseSpineArt, TEXTURES } from '../src/core/extras';
import { checkContent, effectivePpi } from '../src/core/preflight';
import { bookOf, createProject, createVolume, parseProject, serializeProject } from '../src/core/project';
import { logoVars, luminance, spinePanorama, spineSlice, textureCss } from '../src/template/art';
import { Jacket } from '../src/template/Jacket';
import { templateDef } from '../src/template/templates';

const PNG = 'data:image/png;base64,iVBORw0KGgo=';

describe('cover art data', () => {
  it('accepts only raster data URLs', () => {
    expect(parseImage({ src: PNG, width: 100, height: 200 })).toEqual({ src: PNG, width: 100, height: 200 });
    expect(parseImage({ src: 'data:image/svg+xml;base64,PHN2Zz4=', width: 1, height: 1 })).toBeNull();
    expect(parseImage({ src: 'https://example.com/a.png', width: 1, height: 1 })).toBeNull();
  });
  it('falls back to defaults for bad values', () => {
    const art = parseArt({ placement: 'nowhere', opacity: 900, texture: 'grid' });
    expect(art.placement).toBe('front');
    expect(art.opacity).toBe(100);
    expect(art.texture).toBe('grid');
    expect(parseSpineArt({ source: 'image', image: null }).source).toBe('none');
  });
  it('survives a save and load round trip', () => {
    const p = createProject('sample');
    p.style.art = { ...p.style.art, image: { src: PNG, width: 3000, height: 4000, bottomLuma: 0.1 }, texture: 'dots' };
    p.content.qr = { show: true, url: 'https://example.com/book', caption: '掃碼' };
    const back = parseProject(serializeProject(p));
    expect(back.style.art.image?.bottomLuma).toBe(0.1);
    expect(back.style.art.texture).toBe('dots');
    expect(back.content.qr.show).toBe(true);
    expect(back.style.booksLogo).toBe(true);
  });
});

describe('textures and spine panorama', () => {
  it('builds an SVG tile for every texture except none', () => {
    for (const t of TEXTURES) {
      const css = textureCss(t.id, '#123456');
      if (t.id === 'none') expect(css).toBeNull();
      else expect(css?.image).toMatch(/^url\("data:image\/svg\+xml/);
    }
  });
  it('slices one image across all spines', () => {
    const a = spineSlice(1000, 500, 200, 500, 0);
    const b = spineSlice(1000, 500, 200, 500, 100);
    expect(a.size).toBe(b.size);
    expect(parseFloat(b.position) - parseFloat(a.position)).toBeCloseTo(-100);
  });
  it('draws generated panoramas', () => {
    const pal = templateDef('classic').palette;
    expect(spinePanorama('none', pal, 100, 600)).toBeNull();
    expect(spinePanorama('mountains', pal, 100, 600)).toMatch(/svg/);
  });
  it('offsets each volume spine by the spines before it', () => {
    const p = createProject('sample');
    p.volumes.push(createVolume(p.volumes[0]!.spec, '下册'));
    const first = bookOf(p, 0);
    const second = bookOf(p, 1);
    expect(first.spineOffset).toBe(0);
    expect(second.spineOffset).toBeCloseTo(first.spec.spine);
    expect(second.spineTotal).toBeCloseTo(first.spec.spine + second.spec.spine);
  });
});

describe('publisher logo tone', () => {
  it('switches to the light version on dark backgrounds', () => {
    expect(luminance('#ffffff')).toBeCloseTo(1);
    expect(logoVars('auto', '#101418')['--psg-logo-red']).toBe('#cc0000');
    expect(logoVars('auto', '#f4efe6')['--psg-logo-black']).toBe('#141414');
    expect(logoVars('light', '#ffffff')['--psg-logo-black']).toBe('#ffffff');
  });
  it('renders the Books logo on the back and hides it when switched off', () => {
    const p = createProject('sample');
    const { container, rerender } = render(<Jacket book={bookOf(p)} />);
    expect(container.querySelector('[data-panel="back"] .books-logo')).not.toBeNull();
    p.style.booksLogo = false;
    rerender(<Jacket book={bookOf(p)} />);
    expect(container.querySelector('.books-logo')).toBeNull();
  });
});

describe('QR code', () => {
  it('renders a vector code on the back when switched on', () => {
    const p = createProject('sample');
    p.content.qr = { show: true, url: 'https://example.com/book', caption: '掃碼瞭解本書' };
    const { container } = render(<Jacket book={bookOf(p)} />);
    const path = container.querySelector('.qr-code path')?.getAttribute('d') ?? '';
    expect(path.length).toBeGreaterThan(100);
  });

  it('sits under the publisher intro on the back flap, and beside the barcode on a paperback', () => {
    const p = createProject('sample');
    p.content.qr = { show: true, url: 'https://example.com/book', caption: '掃碼瞭解本書' };
    p.volumes[0]!.spec.binding = 'flapped';
    const { container, rerender } = render(<Jacket book={bookOf(p)} />);
    const flapQr = container.querySelector('[data-panel="backFlap"] .flap-qr .qr-code');
    expect(flapQr).not.toBeNull();
    expect(container.querySelector('[data-panel="back"] .qr-code')).toBeNull();
    // 說明文字與網址在同一組，網址仍在最下一行
    expect(container.querySelector('.flap-qr .qr-caption')?.textContent).toBe('掃碼瞭解本書');
    expect(container.querySelector('.flap-qr > .press-url')).not.toBeNull();

    p.volumes[0]!.spec.binding = 'paperback';
    rerender(<Jacket book={bookOf(p)} />);
    expect(container.querySelector('[data-panel="backFlap"]')).toBeNull();
    expect(container.querySelector('[data-panel="back"] .codes .qr-code')).not.toBeNull();
  });
});

describe('colophon', () => {
  it('builds CIP lines and data rows from the project', () => {
    const p = createProject('sample');
    const t = colophonText(p);
    expect(t.cip[0]).toBe('出版者编目');
    expect(t.rows.some(([k, v]) => k.includes('ISBN') || v.includes('ISBN'))).toBe(true);
    expect(colophonPlain(t)).toContain(p.content.publisherZh.trim());
  });
});

describe('image resolution', () => {
  it('computes effective ppi and flags low-resolution cover images for print', () => {
    expect(effectivePpi(2835, 2835, 240, 240)).toBe(300);
    const p = createProject('sample');
    p.style.art.image = { src: PNG, width: 600, height: 800 };
    const low = checkContent(p, 'print').find((f) => f.id === 'img-cover');
    expect(low?.severity).toBe('error');
    expect(checkContent(p, 'digital').find((f) => f.id === 'img-cover')).toBeUndefined();
  });
});

describe('chinese script', () => {
  it('defaults to simplified, round-trips traditional and marks the jacket language', () => {
    const p = createProject('sample');
    expect(p.style.script).toBe('sc');
    p.style.script = 'tc';
    expect(parseProject(serializeProject(p)).style.script).toBe('tc');
    const { container } = render(<Jacket book={bookOf(p)} />);
    const jacket = container.querySelector('.psg-jacket');
    expect(jacket?.getAttribute('data-script')).toBe('tc');
    expect(jacket?.getAttribute('lang')).toBe('zh-Hant');
  });
});

describe('全景印務 mark', () => {
  it('sits before the back-cover credit line that names 全景印務 and can be switched off', () => {
    const p = createProject('sample');
    const { container, rerender } = render(<Jacket book={bookOf(p)} />);
    const line = container.querySelector('[data-panel="back"] .meta-qjyw');
    expect(line?.textContent).toContain('全景印務');
    expect(line?.querySelector('.qjyw-inline')).not.toBeNull();
    p.style.qjywMark = false;
    rerender(<Jacket book={bookOf(p)} />);
    expect(container.querySelector('.qjyw-inline')).toBeNull();
  });
});

describe('shared colophon page', () => {
  it('the cover and the interior render the same colophon HTML', async () => {
    const { createProject } = await import('../src/core/project');
    const { colophonBlockHTML } = await import('../src/core/colophonPage');
    const { colophonPageHTML } = await import('../src/interior/compose');
    const p = createProject('sample');
    p.content.colophon.printer = '北京全景印務有限公司';
    const html = colophonBlockHTML(p, 0);
    expect(colophonPageHTML(p, 0)).toBe(html);
    expect(html).toContain('class="cp-rows"');
    expect(html).toContain('cp-mark');
    p.content.colophon.mark = false;
    expect(colophonBlockHTML(p, 0)).not.toContain('cp-mark');
  });
});

describe('colophon notice', () => {
  it('keeps each line the user typed as its own line', async () => {
    const { createProject } = await import('../src/core/project');
    const { colophonBlockHTML } = await import('../src/core/colophonPage');
    const p = createProject('sample');
    p.content.colophon.rights.mode = 'custom';
    p.content.colophon.notice = '© 2027 宋成文\n\n版权所有，侵权必究。';
    expect(colophonBlockHTML(p, 0)).toContain('<div class="cp-notice"><p>© 2027 宋成文</p><p>版权所有，侵权必究。</p></div>');
  });
});

describe('professional colophon settings', () => {
  it('migrates an old schema 2 record without discarding CIP number or notice paragraphs', async () => {
    const { defaultColophon, parseColophon } = await import('../src/core/extras');
    const { colophonBlockHTML } = await import('../src/core/colophonPage');
    const p = createProject('blank');
    const oldNotice = '原聲明\n仍在同一段\n\n下一段';
    p.content.colophon = parseColophon({ place: '北京', cipNumber: '原核字號', notice: oldNotice });
    const reopened = parseProject(serializeProject(p));
    expect(reopened.schema).toBe(2);
    expect(defaultColophon().catalog.mode).toBe('publisher');
    expect(reopened.content.colophon).toMatchObject({ cipNumber: '原核字號', catalog: { mode: 'official' }, rights: { mode: 'custom' }, notice: oldNotice });
    expect(colophonText(reopened).cip.join('\n')).toContain('原核字號');
    expect(colophonBlockHTML(reopened, 0)).toContain('<p>原聲明<br>仍在同一段</p><p>下一段</p>');
  });

  it('renders official text as submitted and removes the catalog container in hidden mode', async () => {
    const { colophonBlockHTML } = await import('../src/core/colophonPage');
    const p = createProject('sample');
    const col = p.content.colophon;
    col.language = 'zh-Hant';
    col.catalog.mode = 'official';
    expect(colophonText(p).cip).toEqual([]);
    col.catalog.text = '核發書目\n\n機構原文 <不可視為 HTML>';
    col.catalog.agency = '核發機構';
    col.catalog.source = 'https://example.org/record/1';
    expect(colophonText(p).cip).toEqual(['圖書在版編目（CIP）資料', '核發書目', '', '機構原文 <不可視為 HTML>', '編目機構：核發機構', '來源：https://example.org/record/1']);
    expect(colophonBlockHTML(p, 0)).toContain('&lt;不可視為 HTML&gt;');
    col.catalog.mode = 'custom';
    col.catalog.customText = 'My classification';
    col.language = 'en';
    expect(colophonText(p).cip).toEqual(['Cataloging data', 'My classification']);
    col.catalog.mode = 'none';
    expect(colophonBlockHTML(p, 0)).not.toContain('cp-cip');
    expect(parseProject(serializeProject(p)).content.colophon.catalog.text).toBe(col.catalog.text);
  });

  it('uses the subtitle only in the bibliographic title and requires confirmation of the work holder', async () => {
    const { fullTitle } = await import('../src/core/project');
    const p = createProject('sample');
    p.content.subtitle = '獨立副書名';
    const col = p.content.colophon;
    col.date = '2027.1';
    const t = colophonText(p);
    expect(t.rows[0]?.[1]).toContain('——獨立副書名');
    expect(fullTitle(p.content)).not.toContain('獨立副書名');
    expect(t.notice).not.toContain('作品著作权 ©');
    col.rights.workHolder = '已確認權利人';
    col.rights.editionUsesPublisher = true;
    col.rights.publisher = '版權頁出版者';
    col.rights.editionYear = '2028';
    expect(colophonText(p).notice).toContain('作品著作权 © 2027 已確認權利人');
    expect(colophonText(p).notice).toContain('版式设计版权 © 2028 版權頁出版者');
    col.rights.mode = 'cc';
    col.rights.cc = 'BY-NC-SA';
    col.rights.url = 'https://example.org/permissions';
    expect(colophonText(p).notice).toContain('https://creativecommons.org/licenses/by-nc-sa/4.0/');
    expect(colophonText(p).notice).toContain('https://example.org/permissions');
    expect(colophonText(p).notice).not.toContain('版权所有。');
  });

  it('retains layout and language settings in the series template', async () => {
    const { fromSeries, seriesSeed } = await import('../src/core/series');
    const p = createProject('sample');
    Object.assign(p.content.colophon.layout, { fontSize: 10, rules: false, markTone: 'color' });
    p.content.colophon.language = 'en';
    p.content.colophon.catalog.mode = 'official';
    p.content.colophon.catalog.text = 'Issued for this title only';
    const next = fromSeries(seriesSeed(p), 'New title');
    expect(next.content.colophon).toMatchObject({ language: 'en', layout: { fontSize: 10, rules: false, markTone: 'color' }, catalog: { mode: 'publisher', text: '' } });
  });
});

describe('copyright notice templates', () => {
  it('uses the selected language, official publisher name, and permissions site', () => {
    const p = createProject('blank');
    const col = p.content.colophon;
    p.content.publisherZh = '某學術出版社';
    p.content.publisherEn = '';
    p.content.publisherUrl = 'https://publisher.example/';
    col.date = '2031-04';
    col.rights.workHolders = ['甲', '乙'];
    col.rights.showEdition = true;
    const notices = [
      ['zh-Hans', '作品著作权 © 2031 甲、乙\n版式设计版权 © 2031 某學術出版社', '版权与授权：'],
      ['zh-Hant', '作品著作權 © 2031 甲、乙\n版式設計版權 © 2031 某學術出版社', '版權與授權：'],
      ['en', 'Copyright © 2031 甲, 乙\nTypographical arrangement © 2031 某學術出版社', 'Rights and permissions: '],
    ] as const;
    for (const [language, attribution, permissions] of notices) {
      col.language = language;
      const blocks = colophonText(p).notice.split('\n\n');
      expect(blocks).toHaveLength(3);
      expect(blocks[0]).toBe(attribution);
      expect(blocks[2]).toBe(permissions + 'https://books.panorama-sg.com/');
    }
    expect(colophonText(p).notice.split('\n\n')[1]).toBe('All rights reserved. Except as permitted by applicable law or licence, no part of this publication may be reproduced, distributed, adapted, translated or transmitted without the prior written permission of the relevant rights holder or its authorised representative.');
    col.rights.showEdition = false;
    col.rights.editionHolder = '保留但暫不顯示的權利人';
    expect(colophonText(p).notice).not.toContain('Typographical arrangement');
  });

  it('inherits only unset volume fields and keeps custom notices across save and reopen', () => {
    const p = createProject('blank');
    p.volumes.push(createVolume(p.volumes[0]!.spec, '下冊'));
    const col = p.content.colophon;
    col.rights.workHolders = ['共用甲', '共用乙'];
    col.rights.mode = 'custom';
    col.notice = '全書自訂聲明\n原有文字';
    p.volumes[1]!.copyright = {
      mode: 'cc', cc: 'BY', workYear: '2040', workHolders: [], showEdition: true, editionHolder: '本冊版式設計者',
      url: 'https://example.org/permissions', notice: '本冊舊聲明',
    };
    const reopened = parseProject(serializeProject(p));
    expect(colophonText(reopened, 0).notice).toContain('全書自訂聲明\n原有文字');
    expect(colophonText(reopened, 0).notice).not.toContain('books.panorama-sg.com');
    const second = colophonText(reopened, 1).notice;
    expect(second).toContain('https://creativecommons.org/licenses/by/4.0/');
    expect(second).toContain('https://example.org/permissions');
    expect(second).toContain('版式设计版权 © 本冊版式設計者');
    expect(second).not.toMatch(/版权所有|共用甲|本冊舊聲明/);
    reopened.volumes[1]!.copyright!.mode = 'custom';
    expect(colophonText(reopened, 1).notice).toContain('本冊舊聲明');
    delete reopened.volumes[1]!.copyright;
    expect(colophonText(reopened, 1).notice).toBe(colophonText(reopened, 0).notice);
  });
});
