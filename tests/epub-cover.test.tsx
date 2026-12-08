// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { flaps, mmToPx } from '../src/core/geometry';
import { bookOf, createProject } from '../src/core/project';
import { EpubCover, panelBox } from '../src/template/CoverBody';

describe('EPUB front cover', () => {
  it.each(['classic', 'pcm-a-zhukuang', 'pcm-a-sujian'])('%s crops the full cover at the finished front panel', (template) => {
    for (const binding of ['flapped', 'paperback'] as const) {
      const project = createProject('sample', template);
      project.volumes[0]!.spec = { ...project.volumes[0]!.spec, binding, backFlap: 75, frontFlap: 90, trimWidth: 148, trimHeight: 210, spine: 28 };
      const book = bookOf(project);
      const box = panelBox(book, 'front');
      expect(box.x).toBeCloseTo(mmToPx(flaps(book.spec).back + 148 + 28));
      expect(box.w / box.h).toBeCloseTo(148 / 210);
      const container = document.createElement('div');
      container.innerHTML = renderToStaticMarkup(<EpubCover book={book} />);
      const face = container.querySelector<HTMLElement>('[data-cover-face="front"]')!;
      expect(parseFloat(face.style.width)).toBeCloseTo(box.w);
      expect(parseFloat(face.style.height)).toBeCloseTo(box.h);
      expect(face.style.overflow).toBe('hidden');
      expect(parseFloat((face.firstElementChild as HTMLElement).style.left)).toBeCloseTo(-box.x);
      expect(face.querySelector('[data-panel="front"]')).not.toBeNull();
      expect(face.querySelector('[data-panel="spine"]')).not.toBeNull();
    }
  });
});
