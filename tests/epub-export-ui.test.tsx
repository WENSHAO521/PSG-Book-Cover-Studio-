// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createProject } from '../src/core/project';
import { EpubExport } from '../src/ui/EpubExport';
import { renderToImage } from '../src/ui/snapshot';

vi.mock('../src/ui/snapshot', () => ({ renderToImage: vi.fn() }));
vi.mock('../src/core/compliance', async (importOriginal) => ({ ...await importOriginal<typeof import('../src/core/compliance')>(), formalOutputErrors: () => [] }));
vi.mock('../src/core/publishingRules', async (importOriginal) => ({ ...await importOriginal<typeof import('../src/core/publishingRules')>(), linkedRightsErrors: () => [] }));
vi.mock('../src/core/isbn', async (importOriginal) => ({ ...await importOriginal<typeof import('../src/core/isbn')>(), epubIsbnError: () => null }));

beforeEach(() => vi.clearAllMocks());
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('EPUB export UI', () => {
  it('reports a failed cover instead of silently downloading an incomplete EPUB', async () => {
    vi.mocked(renderToImage).mockRejectedValueOnce(new Error('封面圖片載入失敗'));
    render(<EpubExport project={createProject('sample')} volume={0} />);
    fireEvent.click(screen.getByRole('button', { name: '下載 EPUB' }));
    expect((await screen.findByRole('alert')).textContent).toContain('封面圖片載入失敗');
    expect(screen.queryByAltText('EPUB 封面預覽')).toBeNull();
  });

  it('discards a cover preview that completes after switching projects', async () => {
    let complete!: (url: string) => void;
    vi.mocked(renderToImage).mockReturnValueOnce(new Promise((resolve) => { complete = resolve; }));
    const first = createProject('sample');
    const second = createProject('sample');
    const spec = first.volumes[0]!.spec;
    vi.stubGlobal('Image', class {
      src = '';
      naturalWidth = 1600;
      naturalHeight = Math.round(1600 * spec.trimHeight / spec.trimWidth);
      decode = async () => undefined;
    });
    const fetchMock = vi.fn(async () => ({ arrayBuffer: async () => new ArrayBuffer(1) }));
    vi.stubGlobal('fetch', fetchMock);
    const view = render(<EpubExport project={first} volume={0} />);
    fireEvent.click(screen.getByRole('button', { name: '預覽 EPUB 封面' }));
    view.rerender(<EpubExport project={second} volume={0} />);
    complete('data:image/jpeg;base64,AA==');
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(screen.queryByAltText('EPUB 封面預覽')).toBeNull();
  });
});
