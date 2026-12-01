import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { bookOf, createProject } from '../src/core/project';
import { MasterCover } from '../src/cover/engine';

describe('MasterCover 指定母版', () => {
  it('明確指定以 Jacket 版面渲染的母版時，改用該母版的模板 ID', () => {
    const night = bookOf(createProject('sample', 'night'));
    expect(renderToStaticMarkup(<MasterCover book={night} />)).toContain('tpl-night');
    const wenheng = renderToStaticMarkup(<MasterCover book={night} masterId="pcm-wenheng" />);
    expect(wenheng).toContain('tpl-classic');
    expect(wenheng).not.toContain('tpl-night');
    const grid = renderToStaticMarkup(<MasterCover book={bookOf(createProject('sample', 'classic'))} masterId="grid" />);
    expect(grid).toContain('tpl-grid');
  });
});
