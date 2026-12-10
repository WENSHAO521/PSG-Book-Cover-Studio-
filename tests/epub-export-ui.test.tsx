// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createProject } from '../src/core/project';
import { EpubExport } from '../src/ui/EpubExport';
import { renderToImage } from '../src/ui/snapshot';
import { buildEpub } from '../src/interior/epub';
import { checkEpub } from '../src/interior/epubCheck';
import { readEpubColophonPreview } from '../src/interior/epubColophonPreview';
import { epubChapterPreview } from '../src/interior/epubPreview';

vi.mock('../src/ui/snapshot', () => ({ renderToImage: vi.fn() }));
vi.mock('../src/interior/epub', () => ({ buildEpub: vi.fn() }));
vi.mock('../src/interior/epubCheck', () => ({ checkEpub: vi.fn() }));
vi.mock('../src/interior/epubColophonPreview', () => ({ readEpubColophonPreview: vi.fn() }));
vi.mock('../src/interior/epubPreview', () => ({ epubChapterPreview: vi.fn() }));
vi.mock('../src/interior/epubFonts', () => ({ collectEpubFonts: vi.fn() }));
vi.mock('../src/core/compliance', async (importOriginal) => ({ ...await importOriginal<typeof import('../src/core/compliance')>(), formalOutputErrors: () => [] }));
vi.mock('../src/core/publishingRules', async (importOriginal) => ({ ...await importOriginal<typeof import('../src/core/publishingRules')>(), linkedRightsErrors: () => [] }));
vi.mock('../src/core/isbn', async (importOriginal) => ({ ...await importOriginal<typeof import('../src/core/isbn')>(), epubIsbnError: () => null }));

beforeEach(() => vi.clearAllMocks());
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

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

describe('checked EPUB package reuse', () => {
  const setup = () => {
    const project = createProject('sample');
    const spec = project.volumes[0]!.spec;
    vi.stubGlobal('Image', class {
      src = '';
      naturalWidth = 1600;
      naturalHeight = Math.round(1600 * spec.trimHeight / spec.trimWidth);
      decode = async () => undefined;
    });
    vi.stubGlobal('fetch', vi.fn(async () => ({ arrayBuffer: async () => new ArrayBuffer(1) })));
    vi.mocked(renderToImage).mockResolvedValue('data:image/jpeg;base64,AA==');
    const bytes = new Uint8Array([80,75,3,4,1,2,3,4]);
    const audit=[{path:'OEBPS/text/ch001.xhtml',title:'Chapter 1',blocks:[],notes:0,noteTexts:[]}];
    vi.mocked(buildEpub).mockResolvedValue({bytes,chapters:1,images:0,notes:0,fontWarnings:[],layoutWarnings:[],audit});
    vi.mocked(epubChapterPreview).mockResolvedValue('<!doctype html><p>Checked chapter</p>');
    vi.mocked(checkEpub).mockResolvedValue({errors:[],warnings:[]});
    vi.mocked(readEpubColophonPreview).mockResolvedValue({srcDoc:'<!doctype html><p>Checked colophon</p>',xhtml:'<section/>',css:''});
    const download = vi.fn((blob: Blob) => { void blob; return 'blob:epub-test'; });
    vi.stubGlobal('URL',class extends URL {
      static createObjectURL = download;
      static revokeObjectURL = vi.fn();
    });
    vi.spyOn(HTMLAnchorElement.prototype,'click').mockImplementation(() => {});
    return {project,bytes,download,audit};
  };

  it('checks and previews one package and downloads exactly its bytes without rebuilding', async () => {
    const {project,bytes,download,audit} = setup();
    render(<EpubExport project={project} volume={0} colophonOnly />);
    fireEvent.click(screen.getByRole('button',{name:'預覽 EPUB 正式版權頁'}));
    const frame = await screen.findByTitle('EPUB 正式版權頁預覽');
    expect(frame.getAttribute('sandbox')).toBe('');
    expect(frame.getAttribute('srcdoc')).toContain('Checked colophon');
    expect(checkEpub).toHaveBeenCalledWith(bytes,true,audit);
    expect(readEpubColophonPreview).toHaveBeenCalledWith(bytes);
    expect(download).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button',{name:'下載 EPUB'}));
    await waitFor(() => expect(download).toHaveBeenCalledTimes(1));
    const blob = download.mock.calls[0]![0];
    const buffer = await new Promise<ArrayBuffer>((resolve,reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.onerror = reject;
      reader.readAsArrayBuffer(blob);
    });
    expect(Array.from(new Uint8Array(buffer))).toEqual(Array.from(bytes));
    expect(buildEpub).toHaveBeenCalledTimes(1);
    expect(checkEpub).toHaveBeenCalledTimes(1);
    expect(readEpubColophonPreview).toHaveBeenCalledTimes(1);
    expect(epubChapterPreview).not.toHaveBeenCalled();
    expect(screen.queryByRole('button',{name:'預覽 EPUB 正文'})).toBeNull();
  });

  it('reuses the same audited EPUB for chapter preview, colophon and download', async () => {
    const {project,bytes,download,audit}=setup();
    render(<EpubExport project={project} volume={0} />);
    fireEvent.click(screen.getByRole('button',{name:'預覽 EPUB 正文'}));
    const frame=await screen.findByTitle('EPUB 正文閱讀預覽');
    expect(frame.getAttribute('sandbox')).toBe('');
    expect(frame.getAttribute('srcdoc')).toContain('Checked chapter');
    expect(epubChapterPreview).toHaveBeenCalledWith(bytes,audit[0]!.path);
    expect(checkEpub).toHaveBeenCalledWith(bytes,true,audit);
    fireEvent.click(screen.getByRole('button',{name:'預覽 EPUB 正式版權頁'}));
    await screen.findByTitle('EPUB 正式版權頁預覽');
    fireEvent.click(screen.getByRole('button',{name:'下載 EPUB'}));
    await waitFor(()=>expect(download).toHaveBeenCalledTimes(1));
    expect(buildEpub).toHaveBeenCalledTimes(1);
    expect(checkEpub).toHaveBeenCalledTimes(1);
    expect(readEpubColophonPreview).toHaveBeenCalledWith(bytes);
  });

  it('does not publish a checked package from a previous project revision', async () => {
    const {project,bytes,download,audit} = setup();
    let finish!: (result: Awaited<ReturnType<typeof checkEpub>>) => void;
    vi.mocked(checkEpub).mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    const view = render(<EpubExport project={project} volume={0} />);
    fireEvent.click(screen.getByRole('button',{name:'預覽 EPUB 正式版權頁'}));
    await waitFor(() => expect(checkEpub).toHaveBeenCalledWith(bytes,true,audit));
    const changed = {...project,content:{...project.content,titleLine1:'Changed title'}};
    view.rerender(<EpubExport project={changed} volume={0} />);
    finish({errors:[],warnings:[]});
    // Let the obsolete check complete before the next run.
    await Promise.resolve();
    expect(screen.queryByTitle('EPUB 正式版權頁預覽')).toBeNull();
    expect(download).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button',{name:'預覽 EPUB 正式版權頁'}));
    await screen.findByTitle('EPUB 正式版權頁預覽');
    expect(buildEpub).toHaveBeenCalledTimes(2);
    expect(readEpubColophonPreview).toHaveBeenCalledTimes(1);
  });

  it('blocks preview and download when the package integrity check fails', async () => {
    const {project,download} = setup();
    vi.mocked(checkEpub).mockResolvedValueOnce({errors:['EPUB integrity error'],warnings:[]});
    render(<EpubExport project={project} volume={0} />);
    fireEvent.click(screen.getByRole('button',{name:'下載 EPUB'}));
    expect((await screen.findByRole('alert')).textContent).toContain('EPUB integrity error');
    expect(readEpubColophonPreview).not.toHaveBeenCalled();
    expect(screen.queryByTitle('EPUB 正式版權頁預覽')).toBeNull();
    expect(download).not.toHaveBeenCalled();
  });
});
