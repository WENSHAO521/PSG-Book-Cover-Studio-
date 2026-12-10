// @vitest-environment jsdom
import JSZip from 'jszip';
import { readFileSync } from 'node:fs';
import { fixedEditorialCss } from '../src/interior/epubFixedCss';
import { prepareFixedMath, collectFixedMath } from '../src/interior/epubFixedMath';
import { describe, expect, it } from 'vitest';
import { buildFixedEpub, collectFixedImages, fixedFontResources, fixedComposition, type FixedEpubOptions } from '../src/interior/epubFixed';
import { checkEpub } from '../src/interior/epubCheck';
import { fixedTextFontStack } from '../src/interior/epubFonts';
import { auditFixedEpub } from '../src/interior/epubFixedAudit';
import { epubFixedPagePreview } from '../src/interior/epubPreview';
import { defaultInterior } from '../src/core/interior';
import { svgDataUrl } from '../src/core/imageAssets';
import type { ComposedPage } from '../src/interior/compose';

const options: FixedEpubOptions = {
  title:'固定版式測試', identifier:'urn:uuid:00000000-0000-4000-8000-000000000000',
  language:'zh-Hant', direction:'rtl', width:600, height:800,
  pages:[{folio:'1',html:'<div class="ip-page"><p>甲  乙<br>丙</p></div>'},{folio:'2',html:'<div class="ip-page"><p>丁</p></div>'}],
  toc:[{page:0,label:'第一章'},{page:1,label:'第二章'}], css:'.ip-page{width:600px;height:800px}',
};
const parse = (s:string) => new DOMParser().parseFromString(s,'application/xml');

describe('fixed-layout EPUB packaging', () => {
  it('uses one XHTML per page, viewport, fixed metadata and searchable text', async () => {
    const bytes = await buildFixedEpub(options);
    expect((await checkEpub(bytes,false)).errors).toEqual([]);
    const zip = await JSZip.loadAsync(bytes);
    const opf = parse(await zip.file('OEBPS/content.opf')!.async('string'));
    expect(opf.querySelector('meta[property="rendition:layout"]')?.textContent).toBe('pre-paginated');
    expect(opf.querySelectorAll('spine itemref')).toHaveLength(2);
    expect(opf.querySelector('spine')?.getAttribute('page-progression-direction')).toBe('rtl');
    const page = parse(await zip.file('OEBPS/text/p00001.xhtml')!.async('string'));
    expect(page.querySelector('meta[name="viewport"]')?.getAttribute('content')).toBe('width=600,height=800');
    expect(page.querySelector('p')?.textContent).toBe('甲  乙丙');
    expect(page.querySelector('br')).not.toBeNull();
    expect(page.documentElement.getAttribute('dir')).toBe('ltr');
    const preview = new DOMParser().parseFromString(await epubFixedPagePreview(bytes,'OEBPS/text/p00001.xhtml'),'text/html');
    expect(preview.querySelector('meta[name="viewport"]')?.getAttribute('content')).toBe('width=600,height=800');
    expect(preview.querySelector('p')?.textContent).toBe('甲  乙丙');
    expect(preview.querySelector('meta[http-equiv="Content-Security-Policy"]')).not.toBeNull();
    await expect(epubFixedPagePreview(bytes,'../outside.xhtml')).rejects.toThrow('無效');
    const nav = parse(await zip.file('OEBPS/nav.xhtml')!.async('string'));
    expect(nav.querySelector('#pages a[href="text/p00002.xhtml"]')?.textContent).toBe('2');
  });
  it('reuses composed page markup, folios and real trim dimensions', () => {
    const page: ComposedPage = {kind:'body',frames:[['<p>原稿</p>']],notes:[],recto:true,folio:'7',head:'章名',showFolio:true,showHead:true};
    const result = fixedComposition({pages:[page],contents:[]},defaultInterior('tc').layout,{width:150,height:210});
    expect(result.width).toBe(567);
    expect(result.height).toBe(794);
    expect(result.pages[0]!.html).toContain('<p>原稿</p>');
    expect(result.pages[0]!.html).toContain('ip-folio');
    expect(result.pages[0]!.html).toContain('ip-rh');
    expect(result.pages[0]!.folio).toBe('7');
  });
  it('extracts and deduplicates offline image resources across composed leaves', async () => {
    const pixel = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jB1sAAAAASUVORK5CYII=';
    const extracted = collectFixedImages([{folio:'1',html:'<img alt="圖一" src="'+pixel+'">'},{folio:'2',html:'<img alt="圖二" src="'+pixel+'">'}]);
    expect(extracted.assets).toHaveLength(1);
    expect(extracted.pages[1]!.html).toContain('../images/leaf-0001.png');
    expect(extracted.pages[0]!.html).toContain('alt="圖一"');
    const zip = await JSZip.loadAsync(await buildFixedEpub({...options,...extracted}));
    expect(zip.file('OEBPS/images/leaf-0001.png')).not.toBeNull();
    const preview = new DOMParser().parseFromString(await epubFixedPagePreview(await buildFixedEpub({...options,...extracted}),'OEBPS/text/p00001.xhtml'),'text/html');
    expect(preview.querySelector('img')?.getAttribute('src')).toBe(pixel);
    expect(() => collectFixedImages([{folio:'1',html:'<img src="https://example.com/a.png">'}])).toThrow('圖片');
    expect(() => collectFixedImages([{folio:'1',html:'<img src="data:image/png;base64,YQ==">'}])).toThrow('圖片格式');
  });
  it('keeps sanitized SVG images as vector assets and rejects unsafe SVG', async () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20" viewBox="0 0 40 20"><rect width="40" height="20" fill="#c33"/></svg>';
    const src = svgDataUrl(svg);
    const extracted = collectFixedImages([{folio:'1',html:'<img alt="向量圖" src="'+src+'">'},{folio:'2',html:'<img alt="" src="'+src+'">'}]);
    expect(extracted.assets).toHaveLength(1);
    expect(extracted.assets[0]!.mediaType).toBe('image/svg+xml');
    expect(new TextDecoder().decode(extracted.assets[0]!.bytes)).toBe(svg);
    expect(extracted.pages[0]!.html).toContain('../images/leaf-0001.svg');
    const bytes = await buildFixedEpub({...options,...extracted});
    expect((await checkEpub(bytes,false)).errors).toEqual([]);
    const zip = await JSZip.loadAsync(bytes);
    expect(await zip.file('OEBPS/content.opf')!.async('string')).toContain('href="images/leaf-0001.svg" media-type="image/svg+xml"');
    const unsafe = svgDataUrl('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    expect(() => collectFixedImages([{folio:'1',html:'<img src="'+unsafe+'">'}])).toThrow('SVG');
  });
  it('carries bibliographic and accessibility metadata like the reflowable package', async () => {
    const pixel = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jB1sAAAAASUVORK5CYII=';
    const extracted = collectFixedImages([{folio:'1',html:'<img alt="" src="'+pixel+'">'}]);
    const bytes = await buildFixedEpub({...options,...extracted,toc:[{page:0,label:'第一章'}],metadata:['<dc:creator id="au0">作者甲</dc:creator>','<dc:publisher>出版社</dc:publisher>']});
    expect((await checkEpub(bytes,false)).errors).toEqual([]);
    const opf = await (await JSZip.loadAsync(bytes)).file('OEBPS/content.opf')!.async('string');
    expect(opf).toContain('<dc:creator id="au0">作者甲</dc:creator>');
    expect(opf).toContain('<dc:publisher>出版社</dc:publisher>');
    expect(opf).toContain('<meta property="schema:accessMode">visual</meta>');
    expect(opf).toContain('<meta property="schema:accessibilityFeature">printPageNumbers</meta>');
  });
  it('retains licensed font assets and license notices', async () => {
    const fonts = fixedFontResources({assets:[{name:'fonts/test.woff2',bytes:new Uint8Array([119,79,70,50]),css:'@font-face{font-family:Test;src:url("fonts/test.woff2")}'}],licenses:[{name:'test.txt',text:'Test license fixture'}],warnings:[]});
    const zip = await JSZip.loadAsync(await buildFixedEpub({...options,...fonts,css:options.css+fonts.css}));
    expect(zip.file('OEBPS/fonts/test.woff2')).not.toBeNull();
    expect(await zip.file('META-INF/psg-font-licenses/test.txt')!.async('string')).toBe('Test license fixture');
    await expect(buildFixedEpub({...options,assets:fonts.assets})).rejects.toThrow('字體授權檔');
  });
  it('packages the actual editorial stylesheet and a separate formal cover', async () => {
    const css = fixedEditorialCss();
    expect(css).toContain('.ip-page');
    expect(css).toContain('.ip-book.is-vertical');
    expect(css).toContain('.cp-rows');
    const cover = new Uint8Array(readFileSync('src/cover/masters/art/met-49393.jpg'));
    const bytes = await buildFixedEpub({...options,css,cover});
    expect((await checkEpub(bytes,true)).errors).toEqual([]);
    const zip = await JSZip.loadAsync(bytes);
    const opf = parse(await zip.file('OEBPS/content.opf')!.async('string'));
    expect(opf.querySelector('spine itemref')?.getAttribute('idref')).toBe('cover');
    expect(opf.querySelectorAll('spine itemref')).toHaveLength(3);
    expect(zip.file('OEBPS/images/cover.jpg')).not.toBeNull();
    expect(await zip.file('OEBPS/fixed.css')!.async('string')).toContain(css);
    await expect(buildFixedEpub({...options,cover:new Uint8Array([1,2,3])})).rejects.toThrow('封面 JPEG');
  });
  it('links same-volume TOC and authored anchors across fixed XHTML pages', async () => {
    const pages = [
      {folio:'i',html:'<p class="ip-toc" data-toc-page="1"><span class="ip-toc-t">章名</span></p><p><a href="#sec">見章節</a> <span class="ip-pref" data-ref="sec">1</span></p>'},
      {folio:'1',html:'<h1 id="sec">章名</h1><p><a href="#sec">本頁</a></p>'},
    ];
    const bytes = await buildFixedEpub({...options,pages});
    const zip = await JSZip.loadAsync(bytes);
    const first = parse(await zip.file('OEBPS/text/p00001.xhtml')!.async('string'));
    expect(first.querySelector('.ip-toc-link')?.getAttribute('href')).toBe('p00002.xhtml');
    expect(first.querySelector('p:not(.ip-toc) > a')?.getAttribute('href')).toBe('p00002.xhtml#sec');
    expect(first.querySelector('.ip-pref a')?.getAttribute('href')).toBe('p00002.xhtml#sec');
    const second = parse(await zip.file('OEBPS/text/p00002.xhtml')!.async('string'));
    expect(second.querySelector('a')?.getAttribute('href')).toBe('#sec');
    expect((await checkEpub(bytes,false)).errors).toEqual([]);
    await expect(buildFixedEpub({...options,pages:[{folio:'1',html:'<a href="#missing">missing</a>'}],toc:[]})).rejects.toThrow('錨點');
    await expect(buildFixedEpub({...options,pages:[{folio:'1',html:'<p class="ip-toc" data-toc-page="9">missing</p>'}],toc:[]})).rejects.toThrow('目錄頁碼');
  });
  it('keeps KaTeX CSS geometry and only packages licensed WOFF2 resources', async () => {
    const css='@font-face{font-family:KaTeX_Main;src:url(fonts/KaTeX_Main-Regular.woff2) format("woff2"),url(fonts/KaTeX_Main-Regular.ttf) format("truetype")}.katex{font-size:1.21em}';
    const licenses=[{name:'katex-code.txt',text:'Permission is hereby granted (test fixture)'},{name:'katex-font.txt',text:'Copyright (test fixture) SIL OPEN FONT LICENSE Version 1.1'}];
    const load=async()=>new Uint8Array([119,79,70,50]);
    const result=await prepareFixedMath(css,load,licenses);
    expect(result.css).toContain('fonts/KaTeX_Main-Regular.woff2');
    expect(result.css).not.toContain('.ttf');
    expect(result.css).toContain('.katex{font-size:1.21em}');
    expect(result.assets).toHaveLength(1);
    await expect(prepareFixedMath(css,load,licenses.slice(0,1))).rejects.toThrow('授權檔');
    await expect(collectFixedMath([{html:'<span class="ip-math-error">bad</span>'}])).rejects.toThrow('無效公式');
    expect(await collectFixedMath([{html:'<p>正文</p>'}])).toEqual({css:'',assets:[],fontLicenses:[]});
  });
  it('audits packaged fixed leaves against original composition and detects silent loss', async () => {
    const pixel='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jB1sAAAAASUVORK5CYII=';
    const pages=[{folio:'1',html:'<div class="ip-page"><p>甲  乙<br>丙</p><table><tbody><tr><td colspan="2">資料</td></tr></tbody></table><math xmlns="http://www.w3.org/1998/Math/MathML"><mi>x</mi></math><div class="ip-notes"><p>注釋正文</p></div><img src="'+pixel+'" alt="圖"/></div>'},options.pages[1]!];
    const images=collectFixedImages(pages);
    const input={...options,...images};
    const expected={...input,pages};
    const bytes=await buildFixedEpub(input);
    expect(await auditFixedEpub(bytes,expected)).toEqual([]);
    const zip=await JSZip.loadAsync(bytes);
    const path='OEBPS/text/p00001.xhtml';
    const original=await zip.file(path)!.async('string');
    for(const [from,to] of [['甲  乙','甲乙'],['colspan="2"','colspan="1"'],['>x</mi>','>y</mi>'],['注釋正文',''],['width=600,height=800','width=601,height=800']]){
      expect(original).toContain(from);
      zip.file(path,original.replace(from!,to!));
      expect((await auditFixedEpub(await zip.generateAsync({type:'uint8array'}),expected)).length).toBeGreaterThan(0);
    }
    zip.file(path,original);
    zip.file('OEBPS/images/leaf-0001.png',new Uint8Array([1,2,3]));
    expect((await auditFixedEpub(await zip.generateAsync({type:'uint8array'}),expected)).join(' ')).toContain('圖片內容不一致');
    zip.file('OEBPS/images/leaf-0001.png',images.assets[0]!.bytes);
    const opf=await zip.file('OEBPS/content.opf')!.async('string');
    const css=await zip.file('OEBPS/fixed.css')!.async('string');
    zip.file('OEBPS/fixed.css',css.replace('.ip-page{width:600px;height:800px}','.ip-page{width:600px;height:600px}'));
    expect((await auditFixedEpub(await zip.generateAsync({type:'uint8array'}),expected)).join(' ')).toContain('正文樣式或頁面幾何不一致');
    zip.file('OEBPS/fixed.css',css);
    const nav=await zip.file('OEBPS/nav.xhtml')!.async('string');
    zip.file('OEBPS/nav.xhtml',nav.replace('第一章','其他章'));
    expect((await auditFixedEpub(await zip.generateAsync({type:'uint8array'}),expected)).join(' ')).toContain('章節目錄不一致');
    zip.file('OEBPS/nav.xhtml',nav);
    zip.file('OEBPS/content.opf',opf.replace('<itemref idref="p0"/>','<itemref idref="p1"/>'));
    expect((await auditFixedEpub(await zip.generateAsync({type:'uint8array'}),expected)).join(' ')).toContain('閱讀順序不一致');
  });
  it('links source note IDs across pages and scopes repeated IDs to their chapter', async () => {
    const pages=[
      {folio:'1',html:'<div data-chapter="a"><p>正文<sup class="ip-fnref" data-note-source="1">1</sup></p></div>'},
      {folio:'2',html:'<div data-chapter="a"><p class="ip-endnote" data-note-source="1"><span class="ip-mk">1</span>注甲</p></div>'},
      {folio:'3',html:'<div data-chapter="b"><p>正文<sup class="ip-fnref" data-note-source="1">1</sup></p><p class="ip-note" data-note-source="1"><span class="ip-nl">1</span>注乙</p></div>'},
    ];
    const input={...options,pages};
    const bytes=await buildFixedEpub(input);
    expect(await auditFixedEpub(bytes,input)).toEqual([]);
    const zip=await JSZip.loadAsync(bytes);
    const first=parse(await zip.file('OEBPS/text/p00001.xhtml')!.async('string'));
    const second=parse(await zip.file('OEBPS/text/p00002.xhtml')!.async('string'));
    const third=parse(await zip.file('OEBPS/text/p00003.xhtml')!.async('string'));
    expect(first.querySelector('[role="doc-noteref"]')?.getAttribute('href')).toBe('p00002.xhtml#psg-note-1');
    expect(second.querySelector('[role="doc-backlink"]')?.getAttribute('href')).toBe('p00001.xhtml#psg-noteref-1');
    expect(third.querySelector('[role="doc-noteref"]')?.getAttribute('href')).toBe('#psg-note-1');
    await expect(buildFixedEpub({...input,pages:[pages[0]!],toc:[]})).rejects.toThrow('注釋缺少對應正文');
  });
  it('requests specialized fixed-page font roles and explicit title slot overrides', () => {
    const doc=new DOMParser().parseFromString('<div class="ip-book has-f-titlepage" style="--f-body: Body;--f-head: Heading;--f-kai: Kai;--f-mono: Mono;--f-titlepage: Title"><h1 id="h">章</h1><p id="p">正文</p><em id="e">引文</em><code id="c">code</code><div class="kind-title"><div class="ip-body"><span class="ip-inline-format" style="font-family:Local" id="t">扉頁</span></div></div><div class="cp" lang="zh-Hant"><p id="cp">版權</p></div></div>','text/html');
    const roles={body:['Fallback'],heading:['HeadFallback'],fixed:true};
    for(const [id,name] of [['h','Heading'],['p','Body'],['e','Kai'],['c','Mono'],['t','Title'],['cp','QJ Latin Serif']]){
      expect(fixedTextFontStack(doc.getElementById(id!)!,roles)[0]?.trim()).toBe(name);
    }
  });
  it('rejects invalid dimensions, missing assets and invalid navigation', async () => {
    await expect(buildFixedEpub({...options,width:0})).rejects.toThrow('頁面尺寸');
    await expect(buildFixedEpub({...options,toc:[{page:2,label:'missing'}]})).rejects.toThrow('目錄頁碼');
    await expect(buildFixedEpub({...options,pages:[{folio:'1',html:'<img src="https://example.com/a.png">'}],toc:[]})).rejects.toThrow('頁面資源');
    await expect(buildFixedEpub({...options,css:'@import "remote.css";'})).rejects.toThrow('CSS');
    await expect(buildFixedEpub({...options,css:'@font-face{src:url(fonts/missing.woff2)}'})).rejects.toThrow('樣式資源');
  });
});
