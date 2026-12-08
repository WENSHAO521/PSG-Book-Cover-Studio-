import { describe, expect, it } from 'vitest';
import { createChapter, defaultInterior, layoutFor, splitOwnNumber } from '../src/core/interior';
import { createProject, createVolume } from '../src/core/project';
import { chapterHeadHTML, collectAnchors, prepareChapter, resolveRefs } from '../src/interior/engine';
import { parseChapter, runsText } from '../src/interior/markdown';
import { renderLayout } from '../src/interior/styles';
import { chapterNumbers, manuscriptChapterNames, volumeChapters } from '../src/interior/useTypeset';
import { applyEditorText, editorOffset, editorText, manuscriptMarks, sourceOffset, visibleSourceWhitespace } from '../src/ui/manuscript/sourceTools';
import { sectionLocations } from '../src/ui/manuscript/Structure';

describe('Manuscript Workspace chapter names', () => {
  it.each([
    ['第一章　制度研究', '第一章', '制度研究'],
    ['第十七篇 史料', '第十七篇', '史料'],
    ['第一編 理論', '第一編', '理論'],
    ['上卷：史料', '上卷', '史料'],
    ['第一部分 背景', '第一部分', '背景'],
    ['第一部 總論', '第一部', '總論'],
    ['第一卷', '第一卷', ''],
    ['Chapter 3: Methods', 'Chapter 3', 'Methods'],
    ['Chapter 3, Methods', 'Chapter 3', 'Methods'],
    ['Kapitel IV, Methode', 'Kapitel IV', 'Methode'],
    ['Book II', 'Book II', ''],
    ['Kapitel IV – Methode', 'Kapitel IV', 'Methode'],
    ['제2장 연구', '제2장', '연구'],
    ['الفصل ٢ الدراسة', 'الفصل ٢', 'الدراسة'],
  ])('preserves the authored number in %s', (source, label, title) => {
    expect(splitOwnNumber(source)).toEqual({ label, title });
    const layout = layoutFor('psg-wenheng', 'tc');
    const chapter = createChapter('# ' + source + '\n\n正文  內容\u3000\n');
    const original = chapter.md;
    const prepared = prepareChapter(chapter, 99, layout, []);
    expect(prepared.label).toBe(label);
    expect(prepared.title).toBe(title);
    expect(runsText(prepared.sourceTitle!)).toBe(source);
    expect(chapterHeadHTML(prepared)).not.toContain('class="ip-cnum"');
    expect(chapter.md).toBe(original);
  });

  it.each(['Chapter Introduction', 'Particular methods', 'Book illustration', '上卷曲的線條', '研究方法'])('does not treat ordinary text as a number: %s', (title) => {
    expect(splitOwnNumber(title)).toBeNull();
  });

  it('uses the same numbering policy before pagination across volumes and special sections', () => {
    const project = createProject('blank');
    project.volumes.push(createVolume());
    const interior = defaultInterior('tc');
    interior.layout = { ...interior.layout, chapterNumbering: 'cn' };
    interior.chapters = [
      createChapter('# 前言\n\n原文', 0),
      createChapter('# 第一編 理論\n\n內容', 0),
      createChapter('# 第一章　方法\n\n內容', 0),
      createChapter('# 結果\n\n內容', 1),
      createChapter('# 附錄 A\n\n內容', 1),
    ];
    const before = interior.chapters.map((c) => c.md);
    const numbers = chapterNumbers(interior, 2, project.volumes.map((v) => v.id));
    expect(numbers.get(interior.chapters[2]!.id)).toBe(1);
    expect(numbers.get(interior.chapters[3]!.id)).toBe(2);
    for (const volume of [0, 1]) {
      const names = manuscriptChapterNames(project, interior, volume);
      for (const chapter of volumeChapters(interior, volume)) {
        const prepared = prepareChapter(chapter, numbers.get(chapter.id) ?? 0, renderLayout(interior), [], null, undefined, { volumeId: project.volumes[volume]!.id });
        expect(names.get(chapter.id)).toMatchObject({ label: prepared.label, title: prepared.title });
      }
    }
    expect(manuscriptChapterNames(project, interior, 0).get(interior.chapters[2]!.id)?.display).toBe('第一章　方法');
    expect(manuscriptChapterNames(project, interior, 1).get(interior.chapters[4]!.id)?.label).toBe('');
    expect(interior.chapters.map((c) => c.md)).toEqual(before);
  });
  it('resolves references using the target volume numbering override', () => {
    const project = createProject('blank');
    project.volumes.push(createVolume());
    const ids = project.volumes.map((v) => v.id);
    const interior = defaultInterior('tc');
    interior.layout.chapterNumbering = 'cn';
    interior.styles = { schema: 1, book: { numbering: { props: { format: { m: 'set', v: 'cn' } } } }, volumes: { [ids[1]!]: { numbering: { props: { format: { m: 'set', v: 'roman' } } } } } };
    interior.chapters = [
      createChapter('# 研究背景 {#first}\n\n參見 [@second]。', 0),
      createChapter('# 研究方法 {#second}\n\n參見 [@first]。', 1),
    ];
    const chapters = ids.flatMap((_, v) => volumeChapters(interior, v));
    const numbers = chapterNumbers(interior, 2, ids);
    const layout = renderLayout(interior);
    const anchors = collectAnchors(chapters, numbers, layout, ids);
    expect(anchors.get('first')).toBe('第一章');
    expect(anchors.get('second')).toBe('II');
    expect(resolveRefs(chapters[0]!.md, anchors, [], false)).toContain('參見 II。');
    expect(prepareChapter(chapters[1]!, 2, layout, [], null, undefined, { volumeId: ids[1] }).label).toBe(anchors.get('second'));
  });

});

describe('Manuscript Workspace source fidelity and locations', () => {
  it('leaves mixed line endings, tabs and trailing spaces unchanged unless edited', () => {
    const md = '# 題\r\n\r\n甲  \u3000乙\t\n丙\u00a0\r\n';
    const editable = editorText(md);
    expect(applyEditorText(md, editable)).toBe(md);
    expect(applyEditorText(md, editable.replace('甲', '丁'))).toBe(md.replace('甲', '丁'));
    expect(sourceOffset(md, editable.indexOf('丙'))).toBe(md.indexOf('丙'));
    expect(editorOffset(md, md.indexOf('丙'))).toBe(editable.indexOf('丙'));
    expect(visibleSourceWhitespace(' \t\u00a0\u3000\r')).toBe('·⇥⍽□␍');
  });

  it('preserves existing mixed line endings across separated edits and incremental drafts', () => {
    const md = '甲\r\n乙\n丙\r丁\r\n';
    expect(applyEditorText(md, editorText(md).replace('甲', 'A').replace('丁', 'D'))).toBe('A\r\n乙\n丙\rD\r\n');
    const draft = applyEditorText(md, editorText(md).replace('乙', 'B\nNew'));
    expect(applyEditorText(draft, editorText(draft).replace('丁', 'D'))).toBe('甲\r\nB\nNew\n丙\rD\r\n');
  });

  it('keeps footnote text and exact offsets in CR and CRLF sources', () => {
    const md = '# 題\r[^n]\r[^n]: Actual footnote text\r  continuation\r\n## 下一節';
    const marks = manuscriptMarks(md);
    const note = marks.find((m) => m.kind === 'note-definition')!;
    expect(note.body).toBe('Actual footnote text\ncontinuation');
    expect(md.slice(note.offset, note.offset + note.length)).toBe('[^n]: Actual footnote text\r  continuation');
    const head = sectionLocations(md)[0]!;
    expect(md.slice(head.offset, head.offset + head.length)).toBe('## 下一節');
  });

  it('locates both HTML and Markdown image references, excluding code examples', () => {
    const md = '<img src="plate.png" alt="Plate" />\n![圖](other.png)\n~~~html\n<img src="example.png" />\n~~~';
    const marks = manuscriptMarks(md).filter((m) => m.kind === 'image');
    expect(marks.map((m) => m.key)).toEqual(['plate.png', 'other.png']);
    for (const m of marks) expect(md.slice(m.offset, m.offset + m.length)).toBe(m.text);
  });

  it('uses the publication figure destination even when the quoted caption contains parentheses', () => {
    const md = `# Title\n\n![Plate](plate.png "Figure (a)"){width=60%}\n\n![Next](<next.png> 'Next (b)')`;
    const images = manuscriptMarks(md).filter((m) => m.kind === 'image');
    const published = parseChapter(md).blocks.filter((b) => b.type === 'figure');
    expect(images.map((m) => m.key)).toEqual(published.map((b) => b.src));
    expect(images.map((m) => m.key)).toEqual(['plate.png', 'next.png']);
    expect(images[0]!.text).toBe('![Plate](plate.png "Figure (a)"){width=60%}');
    for (const m of images) expect(md.slice(m.offset, m.offset + m.length)).toBe(m.text);
  });

  it('keeps Setext sections and their original CRLF ranges without treating the title or fenced text as sections', () => {
    const md = 'Title\r\n=====\r\n\r\nMethods\r\n-------\r\n\r\n~~~md\r\nExample\r\n---\r\n~~~\r\n\r\nResults\r\n=======\r\n\r\n## Discussion';
    const sections = sectionLocations(md);
    expect(sections.map((h) => h.text)).toEqual(['Methods', 'Results', 'Discussion']);
    expect(sections.map((h) => md.slice(h.offset, h.offset + h.length))).toEqual(['Methods\r\n-------', 'Results\r\n=======', '## Discussion']);
    expect(parseChapter(md).blocks.filter((b) => b.type === 'heading').map((b) => runsText(b.runs))).toEqual(sections.map((h) => h.text));
    expect(sectionLocations('# Title\n\nTwo lines\nof a paragraph\n---')).toEqual([]);
  });

  it('returns original offsets for nested sections, skipping fenced examples', () => {
    const md = '# 題\r\n\r\n## 第一節  背景 {#sec}\r\n~~~md\r\n## 假標題\r\n~~~\r\n### 資料\r\n';
    const heads = sectionLocations(md);
    expect(heads.map((h) => [h.level, h.text])).toEqual([[2, '第一節  背景'], [3, '資料']]);
    expect(heads.map((h) => md.slice(h.offset, h.offset + h.length))).toEqual(['## 第一節  背景 {#sec}', '### 資料']);
  });

  it('locates notes, images, index marks and cross-references without changing Markdown', () => {
    const md = '# 題 {#intro}\n\n[^n] [[治理]] [@intro] ![圖](images/a.png)\n\n[^n]: 說明\n\n~~~md\n[@example]\n~~~\n';
    const marks = manuscriptMarks(md);
    expect(marks.map((m) => m.kind)).toEqual(['anchor', 'note', 'index', 'reference', 'image', 'note-definition']);
    for (const m of marks) expect(md.slice(m.offset, m.offset + m.length)).toBe(m.text);
  });
});
