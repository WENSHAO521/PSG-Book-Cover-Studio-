// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { auditEpubChapter, type EpubAuditChapter } from '../src/interior/epubAudit';

const expected: EpubAuditChapter = {
  path: 'OEBPS/text/ch001.xhtml', title:'章題', titleId:'chapter-a', heading:'章題', notes:1, noteTexts:['注釋'], noteRefs:['#fn-1','#fn-1'],
  blocks:[
    {selector:'p.ip-p:not(.ip-blank)', text:'　甲  乙\n丙\uFFFC丁漢字割注', role:'right',id:'para-a'},
    {selector:'div.ip-tbl',id:'table-a',cells:['欄一','欄二','甲','乙'],rows:[2],tableCaption:'表題  原文',tableNotes:['表注  原文']},
    {selector:'div.ip-math',id:'eq-a'},
    {selector:'figure.fig',id:'fig-a',alt:'圖說',text:'圖說'},
  ],
};
const source = '<section class="chapter-flow"><header class="ch-head" id="chapter-a"><h1>章題</h1></header>'
  + '<p class="ip-p ip-right" id="para-a">　甲  乙\u2060<a role="doc-noteref" href="#fn-1"><sup>1</sup></a><br/>丙<span class="ip-mi"><math xmlns="http://www.w3.org/1998/Math/MathML"><mi>x</mi></math></span>丁<span class="ip-ruby"><span class="ip-rb">漢字</span><span class="ip-rt">han zi</span></span><span class="ip-wari"><span class="ip-wari-r">割</span><span class="ip-wari-r">注</span></span>\u2060<a role="doc-noteref" href="#fn-1"><sup>1</sup></a></p>'
  + '<div class="ip-tbl" id="table-a"><p class="ip-tcap"><span class="ip-cl">表 1</span>表題  原文</p><table><thead><tr><th>欄一</th><th>欄二</th></tr></thead><tbody><tr><td>甲</td><td>乙</td></tr></tbody></table><div class="ip-tnote"><p>表注  原文</p></div></div>'
  + '<div class="ip-box-mixed"><div class="ip-math" id="eq-a"><math xmlns="http://www.w3.org/1998/Math/MathML"><mi>x</mi></math></div></div>'
  + '<figure class="fig" id="fig-a"><img src="../images/a.png" alt="圖說"/><figcaption>圖說</figcaption></figure>'
  + '<section class="notes"><aside role="doc-footnote"><p>注釋</p></aside></section></section>';
const audit = (html: string) => auditEpubChapter(new DOMParser().parseFromString('<html xmlns="http://www.w3.org/1999/xhtml"><body>'+html+'</body></html>', 'application/xml'), expected);

describe('EPUB audit guardrails', () => {
  it('accepts matching authored structure, whitespace and mixed formula', () => expect(audit(source)).toEqual([]));
  it.each([
    ['missing chapter anchor', 'id="chapter-a"', '', '章名錨點遺失'],
    ['missing paragraph anchor', 'id="para-a"', '', '錨點遺失'],
    ['changed paragraph role', 'ip-right', 'ip-center', '段落角色不一致'],
    ['collapsed whitespace', '甲  乙', '甲 乙', '文字或空白不一致'],
    ['missing repeated note reference', '<a role="doc-noteref" href="#fn-1"><sup>1</sup></a>', '', '注釋引用數量或指向不一致'],
    ['wrong note target', 'href="#fn-1"', 'href="#fn-2"', '注釋引用數量或指向不一致'],
    ['missing text next to inline formula', '</span>丁<span class="ip-ruby">', '</span><span class="ip-ruby">', '文字或空白不一致'],
    ['missing inline formula', '<span class="ip-mi"><math xmlns="http://www.w3.org/1998/Math/MathML"><mi>x</mi></math></span>', '', '文字或空白不一致'],
    ['missing ruby base text', '<span class="ip-rb">漢字</span>', '', '文字或空白不一致'],
    ['missing wari text', '<span class="ip-wari-r">注</span>', '', '文字或空白不一致'],
    ['missing break', '<br/>', '', '文字或空白不一致'],
    ['changed table row boundaries', '<td>甲</td><td>乙</td>', '<td>甲</td></tr><tr><td>乙</td>', '表格行列不一致'],
    ['missing table caption', '<p class="ip-tcap"><span class="ip-cl">表 1</span>表題  原文</p>', '', '表題文字不一致'],
    ['changed table caption whitespace', '表題  原文', '表題 原文', '表題文字不一致'],
    ['missing image source', 'src="../images/a.png"', '', '圖片或替代文字不一致'],
    ['empty image source', 'src="../images/a.png"', 'src=""', '圖片或替代文字不一致'],
    ['missing note paragraph', '<p>注釋</p>', '', '注釋正文遺失'],
    ['changed table note', '表注  原文', '表注 原文', '表注文字不一致'],
    ['missing formula', 'id="eq-a"><math xmlns="http://www.w3.org/1998/Math/MathML"><mi>x</mi></math>', 'id="eq-a">', 'MathML 公式遺失'],
    ['missing image', '<img src="../images/a.png" alt="圖說"/>', '', '圖片或替代文字不一致'],
    ['missing note', '<aside role="doc-footnote"><p>注釋</p></aside>', '', '注釋數量不一致'],
    ['changed note text', '<p>注釋</p>', '<p>改動</p>', '注釋文字不一致'],
  ])('rejects %s', (_name, from, to, error) => {
    expect(audit(source.replace(from,to)).join('\n')).toContain(error);
  });
});
