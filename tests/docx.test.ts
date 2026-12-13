// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { docxSvgOriginals, htmlToMarkdown } from '../src/ui/docx';

describe('word to markdown', () => {
  it('converts headings, marks, lists, tables, images with captions and footnotes', () => {
    const html = [
      '<h1>第一章 開端</h1>',
      '<p>正文<strong>粗體</strong>與<em>斜體</em><sup><a href="#footnote-1" id="footnote-ref-1">[1]</a></sup>，2*3。</p>',
      '<ul><li>甲<ul><li>乙</li></ul></li><li>丙</li></ul>',
      '<table><tr><td><p>欄 A</p></td><td><p>欄|B</p></td></tr><tr><td><p>1</p></td><td><p>2</p></td></tr></table>',
      '<p><img src="稿-01.png" /></p><p>圖 1 年度指數</p>',
      '<ol><li id="footnote-1"><p>注釋文字。 <a href="#footnote-ref-1">↑</a></p></li></ol>',
    ].join('');
    const md = htmlToMarkdown(html);
    expect(md).toContain('# 第一章 開端');
    expect(md).toContain('正文**粗體**與*斜體*[^1]，2\\*3。');
    expect(md).toContain('- 甲\n  - 乙\n- 丙');
    expect(md).toContain('| 欄 A | 欄\\|B |\n| --- | --- |\n| 1 | 2 |');
    expect(md).toContain('![年度指數](稿-01.png)');
    expect(md.trim().endsWith('[^1]: 注釋文字。')).toBe(true);
  });

  it('finds the SVG original behind each PNG fallback Word stores for an SVG picture', async () => {
    const zip = new JSZip();
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="M0 0h10v10z"/></svg>';
    zip.file('word/document.xml', '<w:document><w:body>'
      + '<w:p><w:r><w:drawing><a:graphic><a:graphicData><pic:pic><pic:blipFill><a:blip r:embed="rId5"><a:extLst><a:ext uri="{96DAC541-7B7A-43D3-8B79-37D633B846F1}"><asvg:svgBlip xmlns:asvg="http://schemas.microsoft.com/office/drawing/2016/SVG/main" r:embed="rId6"/></a:ext></a:extLst></a:blip></pic:blipFill></pic:pic></a:graphicData></a:graphic></w:drawing></w:r></w:p>'
      + '<w:p><w:r><w:drawing><a:blip r:embed="rId7"/></w:drawing></w:r></w:p>'
      + '</w:body></w:document>');
    zip.file('word/_rels/document.xml.rels', '<Relationships>'
      + '<Relationship Id="rId5" Type="image" Target="media/image1.png"/>'
      + '<Relationship Id="rId6" Type="image" Target="media/image2.svg"/>'
      + '<Relationship Id="rId7" Type="image" Target="media/image3.png"/>'
      + '</Relationships>');
    zip.file('word/media/image1.png', new Uint8Array([137, 80, 78, 71, 1]));
    zip.file('word/media/image2.svg', svg);
    zip.file('word/media/image3.png', new Uint8Array([137, 80, 78, 71, 2]));
    const map = await docxSvgOriginals(await zip.generateAsync({ type: 'uint8array' }));
    expect([...map.values()]).toEqual([svg]);
    expect(map.get(await zip.file('word/media/image1.png')!.async('base64'))).toBe(svg);
    expect(map.has(await zip.file('word/media/image3.png')!.async('base64'))).toBe(false);
  });
});
