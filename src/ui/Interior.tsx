import { formalOutputErrors } from '../core/compliance';
import { ensureFont, settleFontLoads } from '../core/fontLoader';
import { inlineFontStack, INLINE_FONTS, type FormatCommand, type InlineFormat } from '../interior/inlineFormat';
import { formatSelection, publicationFontSample } from '../interior/manuscriptFormat';
import { DialogHeader } from './DialogHeader';
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, Dispatch, ReactNode, RefObject, SetStateAction } from 'react';
import { createPortal } from 'react-dom';
import { linkedRightsErrors } from '../core/publishingRules';
import { colophonText, volumePrintSpec } from '../core/colophon';
import { colophonOverflows, loadColophonFonts } from '../core/colophonPage';
import { useColophonOverflow } from './ColophonStudio';
import { printPages, syncTypesetPages, writeVolumePages } from './pageSync';
import { bibOf, CHAPTER_SIZE, chapterTitle, countMatches, DEFAULT_OPENING_ART, createChapter, effectiveChapterKind, guessKind, ensureInterior, findImage, findPattern, interiorOf, LAYOUT_RANGE, layoutFor, matchContext, replaceMatches, thousandWords, wordCount } from '../core/interior';
import { authorNames, colophonLang, fullTitle, volumeName } from '../core/project';
import type { BibSettings, Chapter, HeadSource, ChapterKind, CslItem, FolioPosition, IndexKind, IndexSettings, Interior, InteriorLayout, OpeningArt, PresentationPage, Project } from '../core/types';
import { CITE_CREDIT, CSL_STYLES, cslMeta, findCitations, mergeEntries, parseReferences, styleInfo } from '../interior/cite';
import type { ComposedPage, ComposedVolume } from '../interior/compose';
import { findPageIndex, headSources, pageHTML } from '../interior/compose';
import { bookClass, bookLang, bookVars, isEnglishLayout, isRightBound, isVertical, PX_PER_MM, usesMasterOpening } from '../interior/engine';
import { applyBookLanguage, BOOK_LANGUAGES, bookLanguage, termsOf, type BookLanguage } from '../interior/language';
import { effectiveLeading, scriptTypography } from '../interior/scriptTypography';
import { FONT_FACES, isFontFace, type FaceGroup, type FontFaces } from '../interior/fontFaces';
import {parsePinnedBookFamily,pinnedBookFamily} from '../core/onlineFontReference';
import { isCustomFontId, libraryFont, libraryFontByFamily, type InteriorSlot, type SlotFont } from '../core/fontLibrary';
import { customFontMeta } from '../core/customFonts';
import { missingCustomFonts, onlineFontOutputErrors } from '../core/fontChecks';
import { customScripts, SlotFontField } from './FontLibrary';
import { renderLayout, switchMasterStyles, type MasterSwitchMode } from '../interior/styles';
import { FIGURE_LAYOUTS, FIGURE_SIZES, readFigure, sizeOf, writeFigure, type FigureLayout, type FigureSize } from '../interior/figureAttrs';
import { ARTS, artPPI, masterColumnGap, masterHeadSizes, openingArtFrame, openingOf } from '../interior/masters';
import { buildIndex, folioList, parseTerms, type IndexHit, type IndexNode } from '../interior/indexer';
import { indexList, INDEX_KIND_LABEL, INDEX_KIND_TITLE, isOriginal, MAIN_INDEX, newIndex, parseOriginalEntries, splitHits } from '../interior/indexes';
import { addSampleChapters } from './sampleInterior';
import { esc } from '../interior/render';
import { pageListMatcher } from '../interior/overlays';
import { interiorTemplate } from '../interior/templates';
import { continuousPaging, manuscriptChapterNames, useTypeset, volumeChapters } from '../interior/useTypeset';
import type { Typeset } from '../interior/useTypeset';
import { download } from './download';
import { ColorControl, Field, Icon, NumberInput, RangeInput, TextArea, TextInput } from './fields';
import { PRESENTATION_FONTS, PRESENTATION_LABELS, presentationActive, presentationLang } from '../interior/presentation';
import { TocNameInput } from './TocNameInput';
import { droppedFiles, importFiles, readInteriorImage, replaceImage, restoreImage, type ImportResult } from './interiorFiles';
import { ImageKind, ImageOrigin, ImageReport, PrintSpecSettings, VectorZoom } from './ImageQuality';
import { imageClass, requiredPPI } from '../core/imageAssets';
import { ImportReview, type ImportDecision } from './manuscript/ImportReview';
import { applyEdition, editionMode, isReprint, touchSourceSetting } from '../core/edition';
import { EditionSettings, SourceDiffList, useSourceDiffs } from './manuscript/SourceDiffView';
import { interiorTabRoute, navigate, projectRoute, routeHref, takeAction } from './route';
import type { InteriorTab } from './route';
import { checkInterior, glyphFindings, pageFindings, withGlyphs } from '../interior/check';
import { locateInPages, locateInSource } from '../interior/sourceMap';
import { fontFaces, useFontCssLoaded } from './fontCss';
import { proofread, type ProofHit } from '../interior/proof';
import { signatureFill } from '../core/specsheet';
import { saveTypesetCheck, saveTypesetPages } from '../core/storage';
import { typesetSignature } from '../interior/signature';
import { extendToBleed } from '../interior/bleed';
import { ColorOutputPanel } from './ColorOutputPanel';
import { initialColorOutput, MONO_CLASS, monoPageHTML, monoVars, varsStyle } from '../interior/mono';
import { ensureMonoStyles } from '../interior/monoDom';
import { splitVolumesPdf } from './splitVolumes';
import type { PageTarget } from '../core/pdfboxes';
import { ScriptConvert } from './ScriptConvert';
import { PdfFinish } from './PdfFinishPanel';
import {expectedPdfTextPages} from './pdfFontAudit';
import { ElectronicPdfDialog } from './ElectronicPdfDialog';
import { printLinks } from './pdfPrintLinks';
export { printLinks } from './pdfPrintLinks';
import { expectedImages } from './pdfImages';
import { EpubExport } from './EpubExport';
import { useEditor } from './store';
import { PREVIEW_GOTO_EVENT, takePreviewPage } from './previewGoto';
import { useFrameInput } from './useFrameInput';
import { ProjectHeader } from './Shell';
import { PanelResizer } from './PanelResizer';
import { Fold } from './Fold';
import { PaletteRow, TemplateCard, TemplatePicker } from './StyleCenter';
import { TEMPLATE_REGISTRY, templateInfo } from '../interior/registry';
import { paletteOf } from '../interior/palettes';
import { PAPER_COLORS, paperColorOf, paperOutputColor, paperBleedInset } from '../interior/paperColor';
import { chapterRole, rolesOf } from '../core/structure';
import { MissingImages, sectionLocations, StructureTree } from './manuscript/Structure';
import { applyEditorText, editorOffset, editorText, manuscriptMarks, sourceLines, visibleSourceWhitespace, type SourceMarkKind } from './manuscript/sourceTools';
import { chapterStyleDedicated } from '../interior/chapterStyle';
import { PageOverlayPanel } from './PageOverlays';
import { ChapterStyleSettings } from './ChapterStyleSettings';
import { GujiPanel } from './GujiPanel';
import { GUJI_TEMPLATE, GUJI_MAX_FONT, DEFAULT_GUJI, gujiLayoutPatch } from '../interior/guji';
import { EditorialStylePicker, NumberingFold, StyleLibraryFold } from './EditorialStylePicker';
import { startOverlayDrag, useEditingOverlay } from './overlayEdit';

const KIND_LABEL: Record<ChapterKind, string> = { front: '書前', body: '正文', back: '書後' };

type EditInterior = (key: string, recipe: (it: Interior, p: Project) => void) => void;

function useEditInterior(): EditInterior {
  const edit = useEditor((s) => s.edit);
  return (key, recipe) => edit(`interior.${key}`, (p) => recipe(ensureInterior(p), p));
}

const WS_TITLE = { manuscript: '稿件管理', layout: '正文排版', check: '品質檢查' } as const;
type InteriorWs = keyof typeof WS_TITLE;

/** 稿件管理、正文排版與品質檢查共用的內文工作台；各工作區只顯示自己的分頁。 */
export function InteriorWorkbench({ project, ws, tab }: { project: Project; ws: InteriorWs; tab: InteriorTab }) {
  const rawVolume = useEditor((s) => s.volume);
  const volume = Math.min(rawVolume, project.volumes.length - 1);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const interior = useMemo(() => interiorOf(project), [project.interior, project.style.script]);
  // 稿件管理：等打字停下來（約 1.5 秒）才在背景重排，正文排版與品質檢查照常即時重排
  const ts = useTypeset(project, volume, 'print', ws === 'manuscript' ? 1500 : 220);
  const volumeId = project.volumes[volume]?.id;
  const typesetPages = ts.fresh ? ts.result?.pages.length : undefined;
  useEffect(() => {
    if (!volumeId || !typesetPages) return;
    void saveTypesetPages(project.id, volumeId, typesetPages);
    syncTypesetPages({ [volumeId]: typesetPages });
  }, [project.id, volumeId, typesetPages]);
  // 接續編頁碼時會一併排好前面各冊，那些冊的頁數也一起同步
  const totals = ts.fresh ? ts.totals : undefined;
  useEffect(() => {
    if (!totals) return;
    const byId: Record<string, number> = {};
    for (const [i, t] of Object.entries(totals)) { const id = project.volumes[Number(i)]?.id; if (id && t.pages) byId[id] = t.pages; }
    syncTypesetPages(byId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [totals]);
  // 分頁檢查的摘要存起來，品質檢查總覽與出版交付不必重排也能顯示上次的結果
  const pageCheck = useMemo(() => {
    if (!ts.fresh || !ts.result) return null;
    const f = pageFindings(ts.result);
    return { pages: ts.result.pages.length, errors: f.filter((x) => x.severity === 'error').length, warnings: f.filter((x) => x.severity === 'warning').length };
  }, [ts.fresh, ts.result]);
  useEffect(() => {
    // 記下排版當下的內容指紋，之後稿件改了品質檢查就能提示「結果已過期」
    const current = useEditor.getState().project;
    const sig = current?.id === project.id ? typesetSignature(current, volume) : null;
    if (volumeId && pageCheck) void saveTypesetCheck(project.id, volumeId, sig ? { ...pageCheck, sig } : pageCheck);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.id, volumeId, pageCheck]);
  const [chapterId, setChapterId] = useState<string | null>(null);
  // Keep working-view state separate from the project and its undo history.
  const editorPositions = useMemo(() => new Map<string, EditorPosition>(), [project.id]);
  const [printing, setPrinting] = useState(false);
  const [ebookPrinting, setEbookPrinting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const editInterior = useEditInterior();
  const settingsScroll = useRef<HTMLDivElement>(null);
  // 正文排版右欄：總覽（版式模板、各組摘要），點進去才看到該組全部設定
  const [sub, setSub] = useState<DesignPart | null>(null);
  useEffect(() => { if (tab !== 'design') setSub(null); }, [tab]);
  const view: LayoutView = tab === 'design' ? sub ?? 'overview' : (tab as LayoutView);

  useEffect(() => setChapterId(null), [volume]);
  // 稿件管理一進來就打開第一個正文章，不讓寫作欄空著
  useEffect(() => {
    if (ws !== 'manuscript' || tab !== 'text' || chapterId) return;
    const list = interior.chapters.filter((c) => c.volume === volume);
    setChapterId((list.find((c) => c.kind === 'body') ?? list[0])?.id ?? null);
  }, [ws, tab, chapterId, volume, interior.chapters]);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(t);
  }, [notice]);

  const go = (t: InteriorTab) => {
    const r = interiorTabRoute(project.id, t);
    navigate(r, r.view === 'project' && r.ws === ws);
  };
  // 從出版交付中心過來時，排版完成就打開輸出視窗
  const ready = !!ts.result && ts.fresh && (ts.result?.pages.length ?? 0) > 0;
  useEffect(() => {
    if (!ready) return;
    if (takeAction('ebook-pdf')) setEbookPrinting(true);
    else if (takeAction('interior-print')) setPrinting(true);
  }, [ready]);

  const [review, setReview] = useState<ImportResult | null>(null);
  const runImport = async (files: File[]) => {
    if (!files.length) return;
    setNotice('正在匯入…');
    const r = await importFiles(files);
    if (!r.chapters.length && !r.images.length) {
      setNotice(r.errors[0] ?? '沒有可以匯入的 Markdown 或圖片檔案。');
      return;
    }
    // 有稿件時先確認結構與出版模式；只有圖片就直接放進圖片庫
    if (r.sources.length) { setNotice(null); setReview(r); return; }
    commitImport(r, null);
  };
  const commitImport = (r: ImportResult, d: ImportDecision | null) => {
    let firstNew: string | null = null;
    const list: ImportDecision['chapters'] = d ? d.chapters : r.chapters.map((md) => ({ md }));
    editInterior('import', (it) => {
      for (const img of r.images) {
        const i = it.images.findIndex((x) => x.name.toLowerCase() === img.name.toLowerCase());
        if (i >= 0) it.images[i] = { ...img, id: it.images[i]!.id };
        else it.images.push(img);
      }
      for (const c0 of list) {
        const c = createChapter(c0.md, volume, c0.kind);
        if (c0.importTitle) c.importTitle = c0.importTitle;
        if (c0.role) c.role = c0.role;
        firstNew ??= c.id;
        it.chapters.push(c);
      }
      if (d) {
        if (d.mode !== editionMode(it)) applyEdition(it, d.mode);
        if (Object.keys(d.rules).length) it.structure = { rules: { ...it.structure?.rules, ...d.rules } };
      }
    });
    const n = list.length;
    const parts = [n ? `${n} 章` : '', r.images.length ? `${r.images.length} 張圖片` : ''].filter(Boolean).join('、');
    setNotice(`已匯入 ${parts}${r.skipped.length ? `；略過 ${r.skipped.length} 個不支援的檔案` : ''}${r.errors.length ? `；${r.errors[0]}${r.errors.length > 1 ? ` 等 ${r.errors.length} 項` : ''}` : ''}`);
    if (n && tab !== 'text') go('text');
    if (firstNew && n === 1) setChapterId(firstNew);
  };

  const pickChapter = (id: string, hit?: PreviewHit) => {
    if (hit) {
      const md = interior.chapters.find((c) => c.id === id)?.md;
      const chapterPages = ts.result?.pages.flatMap((p,index) => p.chapter === id ? [index] : []) ?? [];
      const pageOffset = hit.pageIndex === undefined ? -1 : chapterPages.indexOf(hit.pageIndex);
      const preferred = md && pageOffset >= 0 ? md.length * (pageOffset + 0.5) / chapterPages.length : undefined;
      const at = md ? locateInSource(md, hit.after, hit.before, preferred) : null;
      if (at) caretRequest = { chapter: id, offset: at.offset, length: at.length };
    }
    setChapterId(id);
    if (tab !== 'text') go('text');
    if (hit) window.dispatchEvent(new Event(CARET_EVENT));
  };

  const previewEl = (
    <Preview ts={ts} layout={renderLayout(interior)} selected={chapterId} onPick={pickChapter} empty={interior.chapters.filter((c) => c.volume === volume).length === 0}
        onLoadSample={ws === 'manuscript' ? undefined : () => editInterior('sample', addSampleChapters(interior.layout.script, volume))} manuscriptHref={routeHref(projectRoute(project.id, 'manuscript', 'text'))} rail={ws === 'layout'} editorPositions={ws === 'manuscript' ? editorPositions : undefined} />
  );
  return (
    <div
      className={`interior is-${ws}${dragging ? ' is-dragging' : ''}`}
      onDragOver={(e) => {
        if (![...e.dataTransfer.types].includes('Files')) return;
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target || !e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false);
      }}
      onDrop={(e) => {
        if (![...e.dataTransfer.types].includes('Files')) return;
        e.preventDefault();
        setDragging(false);
        void droppedFiles(e.dataTransfer).then(runImport);
      }}
    >
      <InteriorTopBar project={project} volume={volume} title={WS_TITLE[ws]} ts={ts} onPrint={() => setPrinting(true)} pages={false} />
      {ws === 'manuscript' ? (
        <ManuscriptBench project={project} interior={interior} volume={volume} ts={ts} tab={tab} go={go} chapterId={chapterId} setChapterId={setChapterId} editorPositions={editorPositions}
          onImport={runImport} preview={previewEl} />
      ) : ws === 'layout' ? (<>
      <aside className="panel panel-edit ip-panel lo-panel" aria-label="排版設定">
        <PanelResizer edge="left" />
        {view !== 'overview' && (
          <div className="lo-head">
            <button type="button" className="lo-back" onClick={() => { setSub(null); if (tab !== 'design') go('design'); }}><Icon name="back" /> 排版總覽</button>
            <h2 className="lo-title">{VIEW_TITLE[view]}</h2>
          </div>
        )}
        <SettingsFilter tab={view} scroller={settingsScroll} onGo={(t) => { if (t === 'templates' || t === 'palette' || t === 'type') { setSub(t); if (tab !== 'design') go('design'); } else { setSub(null); go(t); } }} />
        <div ref={settingsScroll} className="panel-scroll">
          {view === 'overview' && <LayoutOverview project={project} interior={interior} volume={volume} open={(v) => { if (v === 'templates' || v === 'palette' || v === 'type') setSub(v); else go(v); }} />}
          {(view === 'templates' || view === 'palette' || view === 'type') && <DesignPanel project={project} interior={interior} volume={volume} ts={ts} part={view} />}
          {tab === 'chapters' && <ChaptersPanel project={project} interior={interior} volume={volume} />}
          {tab === 'pages' && <PagesPanel project={project} interior={interior} volume={volume} ts={ts} />}
          {tab === 'refs' && <RefsPanel project={project} interior={interior} ts={ts} />}
          {tab === 'index' && <IndexPanel project={project} interior={interior} volume={volume} ts={ts} />}
        </div>
        <LayoutStatus ts={ts} check={pageCheck} checkHref={routeHref(projectRoute(project.id, 'check', 'interior'))} />
      </aside>
      {previewEl}
      </>) : (<>
      <aside className="panel panel-edit ip-panel" aria-label="內文檢查">
        <PanelResizer edge="right" />
        <div className="lo-head">
          <a className="lo-back" href={routeHref(projectRoute(project.id, 'check', 'overview'))}><Icon name="back" /> 品質檢查總覽</a>
          <h2 className="lo-title">正文完整檢查</h2>
        </div>
        <div className="panel-scroll">
          <CheckPanel project={project} interior={interior} volume={volume} ts={ts} onOpen={(id, offset, length) => { if (offset !== undefined) caretRequest = { chapter: id, offset, length: length ?? 1 }; pickChapter(id); if (offset !== undefined) window.dispatchEvent(new Event(CARET_EVENT)); }} />
        </div>
      </aside>
      {previewEl}
      </>)}
      {printing && ts.result && <PrintDialog project={project} volume={volume} ts={ts} layout={renderLayout(interior)} onClose={() => setPrinting(false)} />}
      {ebookPrinting && <ElectronicPdfDialog project={project} initialVolume={volume} onClose={() => setEbookPrinting(false)} />}
      {review && <ImportReview sources={review.sources} images={review.images} warnings={review.errors} interior={interior}
        onCancel={() => setReview(null)} onConfirm={(d) => { const r = review; setReview(null); commitImport(r, d); }} />}
      {dragging && <div className="drop-hint" aria-hidden="true"><p>放開滑鼠即可匯入 Markdown 與圖片</p></div>}
      {notice && <div className="toast" role="status"><span>{notice}</span></div>}
    </div>
  );
}

type DesignPart = 'templates' | 'palette' | 'type';
type LayoutView = 'overview' | DesignPart | Exclude<InteriorTab, 'design'>;
const VIEW_TITLE: Record<LayoutView, string> = {
  overview: '排版總覽', templates: '版式模板', palette: '配色', type: '字體與間距', chapters: '章節與章首', pages: '書前與頁碼', refs: '文獻', index: '索引',
  text: '稿件', images: '圖片', check: '檢查',
};
const NUMBERING_LABEL = { cn: '第一章', arabic: '第 1 章', en: 'Chapter 1', none: '不編章號' } as const;
const FOLIO_LABEL: Record<FolioPosition, string> = { 'bottom-center': '頁碼居中', 'bottom-outer': '頁碼在外側', 'top-outer': '頁碼在書眉外側', 'bottom-inner': '頁碼在內側', 'top-inner': '頁碼在書眉內側' };

/**
 * 正文排版總覽：出版模式、常用版式模板、各組設定的目前值；按一組才展開那組的全部設定。
 * 每一項都是 .group，設定搜尋在總覽也能過濾。
 */
function LayoutOverview({ project, interior, volume, open }: { project: Project; interior: Interior; volume: number; open: (v: Exclude<LayoutView, 'overview'>) => void }) {
  const editInterior = useEditInterior();
  const l = interior.layout;
  const spec = project.volumes[volume]!.spec;
  const size = { width: spec.trimWidth, height: spec.trimHeight };
  const cur = templateInfo(interiorTemplate(l.template));
  const firstSix = TEMPLATE_REGISTRY.slice(0, 6);
  const shown = firstSix.some((t) => t.id === cur.id) ? firstSix : [cur, ...TEMPLATE_REGISTRY.slice(0, 5)];
  const face = l.fontFaces?.[l.bodyFont];
  const pinned=parsePinnedBookFamily(face);
  const bodyName = (pinned?`${pinned.font.split(':')[2]}（${pinned.font.split(':')[3]}）`:face && (FONT_FACES.find((f) => f.family === face)?.name ?? libraryFontByFamily(face)?.label)) || FONT_LABEL[l.bodyFont];
  const palette = l.accentColor ? (l.accentColor2 ? '自訂漸變' : '自訂顏色') : paletteOf(l.palette)?.name ?? '模板原色';
  const refs = interior.bib?.entries.length ?? 0;
  const indexCount = (interior.index.enabled ? 1 : 0) + (interior.indexes?.filter((x) => x.enabled).length ?? 0);
  const rows: [Exclude<LayoutView, 'overview' | 'templates'>, string, string][] = [
    ['palette', '配色', palette],
    ['type', '字體與間距', `${bodyName} · ${l.fontSize} pt · 行距 ${l.leading}`],
    ['chapters', '章節與章首', `${l.chapterRecto ? '另起右頁' : '接排'} · ${NUMBERING_LABEL[l.chapterNumbering]}`],
    ['pages', '書前與頁碼', `${interior.front.toc ? interior.front.tocTitle || '目錄' : '不排目錄'} · ${FOLIO_LABEL[l.folio]}`],
    ['refs', '文獻', refs ? `${refs} 條` : '沒有書目'],
    ['index', '索引', indexCount ? `${indexCount} 種` : '未建立'],
  ];
  return (
    <>
      <section className="group lo-mode">
        <EditionSettings project={project} interior={interior} volume={volume} bare />
      </section>
      <section className="group lo-tpl" aria-labelledby="lo-tpl-title">
        <div className="lo-tpl-head">
          <h3 id="lo-tpl-title" className="field-label">版式模板</h3>
          <span className="muted">{cur.name}</span>
        </div>
        <div className="lo-tpl-grid" role="radiogroup" aria-label="常用版式模板">
          {shown.map((t) => (
            <TemplateCard key={t.id} id={t.id} script={l.script} size={size} current={t.id === l.template} maxH={96}
              onPick={() => { if (t.id !== l.template) editInterior('template', (it) => applyTemplate(it, t.id, 'inherit')); }} />
          ))}
        </div>
        <button type="button" className="lo-more" onClick={() => open('templates')}>全部版式模板 {TEMPLATE_REGISTRY.length} 款<Icon name="chevron" /></button>
      </section>
      {rows.map(([k, title, value]) => (
        <button key={k} type="button" className="group lo-row" onClick={() => open(k)}>
          <span className="field-label lo-row-title">{title}</span>
          <span className="lo-row-value">{value}</span>
          <Icon name="chevron" />
        </button>
      ))}
    </>
  );
}

/** 右欄底部的排版狀態：排版進度、頁數、有沒有要處理的版面問題。排版是自動的，改設定就重排。 */
function LayoutStatus({ ts, check, checkHref }: { ts: Typeset; check: { pages: number; errors: number; warnings: number } | null; checkHref: string }) {
  const pages = ts.result?.pages.length ?? 0;
  const tone = ts.running || !ts.fresh ? 'is-running' : check?.errors ? 'is-error' : check?.warnings ? 'is-warn' : 'is-ok';
  return (
    <div className={`lo-status ${tone}`} role="status">
      <span className="lo-status-dot" aria-hidden="true" />
      <span className="lo-status-text">
        {ts.running ? <>排版中 <span className="num">{Math.round(ts.progress * 100)}%</span></>
          : !pages ? '尚未排版'
          : <>排版完成 · <span className="num">{pages}</span> 頁{pages % 2 ? <span className="muted">（印刷 <span className="num">{pages + 1}</span>）</span> : null}
            {check && (check.errors ? `，${check.errors} 處要處理` : check.warnings ? `，${check.warnings} 項提醒` : '，沒有溢出')}</>}
      </span>
      {!ts.running && check && (check.errors > 0 || check.warnings > 0) && <a className="lo-status-link" href={checkHref}>查看</a>}
    </div>
  );
}

/** 各分頁有哪些設定，給設定搜尋在本分頁找不到時指路（只列常找的字眼）。 */
type IndexedView = DesignPart | 'chapters' | 'pages' | 'refs' | 'index';
const SETTINGS_INDEX: Record<IndexedView, string> = {
  templates: '版式模板 母版 換模板 十國版式',
  palette: '配色 主色 強調色 模板原色',
  type: '文字 排列方向 橫排 直排 書籍語言 副語言 漢字字形 字號 行距 兩端對齊 段首縮排 字體 正文字體 標題字體 扉頁字體 版權頁字體 宋體 黑體 楷體 西文 英文字體 括號 版心 欄數 雙欄 欄間分隔線 天頭 地腳 訂口 切口 出版模式 文獻再版 標點 引號 中英文間距 斷字 連字號',
  chapters: '章首 章首頁頁碼 章號 章名字號 章首插畫 奇數頁 右頁 編首頁 編首語 編首頁頁碼 編號 起始號 重新起算 小標自動編號 節標題 次級標題 引文 強調 表格 注釋 尾注 頁下注 圖 樣式庫 自訂樣式 匯出樣式',
  pages: '書前頁 半扉頁 扉頁 叢書 分冊扉頁 正扉頁 版權頁 目錄 目錄標題 收錄 圖目錄 表目錄 疏排 總目錄 引導線 雙語目錄 書前書後頁 書眉 頁碼 頁碼位置 頁碼符號 羅馬數字 起始頁碼 接續 統計 字數 頁面圖片 浮水印 底圖',
  refs: '參考文獻 引文 文獻 樣式 GB/T APA Chicago 語系 書目 匯入',
  index: '索引 人名索引 原著索引 原書頁碼 排序 筆畫 拼音 詞表',
};
const TAB_OF_INDEX = Object.keys(SETTINGS_INDEX) as (keyof typeof SETTINGS_INDEX)[];

/**
 * 設定搜尋：正文排版的設定分在五個分頁、幾十個群組。打字即過濾目前分頁，只留名稱相符的群組並暫時展開；
 * 本分頁沒有時列出可能有的分頁。只比對標題與欄位名稱，不比對縮圖裡的示範文字。
 */
function SettingsFilter({ tab, scroller, onGo }: { tab: LayoutView; scroller: RefObject<HTMLDivElement | null>; onGo: (t: IndexedView) => void }) {
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<number | null>(null);
  const query = q.trim().toLowerCase();
  useEffect(() => {
    const root = scroller.current;
    if (!root) return;
    const groups = [...root.children] as HTMLElement[];
    const opened: HTMLDetailsElement[] = [];
    if (!query) {
      for (const g of groups) g.hidden = false;
      setHits(null);
      return;
    }
    let n = 0;
    for (const g of groups) {
      if (!g.matches('.group, .ip-sec-title')) continue;
      const labels = [...g.querySelectorAll<HTMLElement>('legend, summary, .field-label, label, .segment, option, .gallery-name')]
        .filter((el) => !el.closest('.es-gallery') || el.matches('.gallery-name'))
        .map((el) => el.textContent ?? '').join(' ').toLowerCase();
      const ok = !g.matches('.ip-sec-title') && labels.includes(query);
      g.hidden = !ok;
      if (!ok) continue;
      n++;
      if (g instanceof HTMLDetailsElement && !g.open) { g.dataset.sf = '1'; g.open = true; opened.push(g); }
    }
    setHits(n);
    return () => { for (const d of opened) if (d.dataset.sf) d.open = false; };
  }, [query, scroller, tab]);
  const elsewhere = query && hits === 0 ? TAB_OF_INDEX.filter((t) => t !== tab && SETTINGS_INDEX[t].toLowerCase().includes(query)) : [];
  return (
    <div className="ip-filter" role="search">
      <input type="search" className="input" aria-label="搜尋設定" placeholder="搜尋設定，例如：書眉、行距、目錄" value={q}
        onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') setQ(''); }} />
      {query && hits !== null && (
        <p className="field-hint ip-filter-hint" role="status">
          {hits > 0 ? `這裡有 ${hits} 組相符` : elsewhere.length ? <>這裡沒有，到{elsewhere.map((t, i) => <span key={t}>{i > 0 && '、'}<button type="button" className="link-btn" onClick={() => onGo(t)}>{VIEW_TITLE[t]}</button></span>)}看看</> : '沒有相符的設定'}
        </p>
      )}
    </div>
  );
}

/**
 * 頁數平常會自動寫入開本；只有在開本手動填過頁數、又和排版結果不同時，才在頂列提醒並可一鍵改回自動。
 */
function PageSyncChip({ project, volume, ts }: { project: Project; volume: number; ts: Typeset }) {
  const edit = useEditor((s) => s.edit);
  const total = ts.fresh ? ts.result?.pages.length ?? 0 : 0;
  const spec = project.volumes[volume]?.spec;
  if (!total || !spec?.pagesManual) return null;
  const even = printPages(total);
  if (even === spec.pages) return null;
  return (
    <button type="button" className="check-chip is-warn" title="開本頁數是手動填的。按一下改用排版頁數，並恢復自動同步；書脊寬度與版權頁印張依開本頁數計算"
      onClick={() => writeVolumePages(edit, volume, even)}>
      開本手動填 <span className="num">{spec.pages || 0}</span> 頁 · 改用 <span className="num">{even}</span> 頁
    </button>
  );
}

function InteriorTopBar({ project, volume, title, ts, onPrint, pages: showPages = true }: { project: Project; volume: number; title: string; ts: Typeset; onPrint: () => void; pages?: boolean }) {
  const pages = ts.result?.pages.length ?? 0;
  return (
    <ProjectHeader project={project} title={title}>
      <PageSyncChip project={project} volume={volume} ts={ts} />
      {showPages && <span className={`ts-chip${ts.running ? ' is-running' : ''}`} role="status">
        {ts.running ? <>排版中 <span className="num">{Math.round(ts.progress * 100)}%</span></> : <>共 <span className="num">{pages}</span> 頁{pages % 2 ? <span className="muted">（印刷 <span className="num">{pages + 1}</span>）</span> : null}</>}
      </span>}
      <button type="button" className="btn btn-primary" disabled={!ts.result || pages === 0 || !ts.fresh} title={ts.fresh ? undefined : '排版完成後才能輸出'} onClick={onPrint}>輸出正文</button>
    </ProjectHeader>
  );
}

// ---------- 稿件 ----------

/**
 * 稿件管理：左邊章節樹，中間寫作欄，右邊是本章的圖片、註釋與樣式；
 * 按「對照排版」時右邊換成書頁預覽。圖片分頁在左邊切換，寫作欄換成插圖管理。
 */
function ManuscriptBench({ project, interior, volume, ts, tab, go, chapterId, setChapterId, onImport, preview, editorPositions }: {
  project: Project; interior: Interior; volume: number; ts: Typeset; tab: InteriorTab; go: (t: InteriorTab) => void;
  chapterId: string | null; setChapterId: (id: string | null) => void; onImport: (f: File[]) => void; preview: React.ReactNode; editorPositions: Map<string, EditorPosition>;
}) {
  const chapter = chapterId ? interior.chapters.find((c) => c.id === chapterId) : undefined;
  useEffect(() => {
    if (chapterId && !chapter) setChapterId(null);
  }, [chapterId, chapter, setChapterId]);
  const [compare, setCompare] = useState(false);
  const [finding, setFinding] = useState(false);
  const [diffOpen, setDiffOpen] = useState(false);
  const diffLayout = useMemo(() => renderLayout(interior), [interior]);
  const diffs = useSourceDiffs(project, interior, volume, diffLayout, diffOpen);
  const findState = useState<FindState>(EMPTY_FIND);
  const words = volumeChapters(interior, volume).reduce((n, c) => n + wordCount(c.md), 0);
  const ranges = pageRanges(ts.fresh ? ts.result : null);
  const cr = chapter ? ranges.get(chapter.id) : undefined;
  const onOpen = (id: string, offset?: number, length = 0) => {
    if (offset !== undefined) caretRequest = { chapter: id, offset, length };
    setChapterId(id);
    if (tab !== 'text') go('text');
    if (offset !== undefined) window.dispatchEvent(new Event(CARET_EVENT));
  };
  return (
    <>
      <aside className="ms-chap-col" aria-label="章節">
        <ChapterList project={project} interior={interior} volume={volume} ts={ts} onOpen={onOpen} onImport={onImport} selected={tab === 'text' ? chapter?.id ?? null : null}
          structure={interior.chapters.length > 0 ? <StructureTree project={project} interior={interior} volume={volume} onOpen={onOpen} /> : null}
          images={{ count: interior.images.length, current: tab === 'images', open: () => go('images') }} />
      </aside>
      <section className="ms-work" aria-label="寫作">
        {tab === 'images' ? (
          <div className="ms-images"><ImagesPanel project={project} interior={interior} volume={volume} onImport={onImport} onOpen={onOpen} /></div>
        ) : (
          <>
            {chapter
              ? <ChapterEditor key={`${project.id}:${chapter.id}`} interior={interior} chapter={chapter} positions={editorPositions} compare={compare}
                  bar={<div className="ms-modes">
                    <div className="seg" role="group" aria-label="預覽方式">
                      <button type="button" aria-pressed={!compare} onClick={() => setCompare(false)}>寫作</button>
                      <button type="button" aria-pressed={compare} onClick={() => setCompare(true)}>對照排版</button>
                    </div>
                    <button type="button" className="btn btn-outline btn-sm" aria-expanded={finding} onClick={() => setFinding(!finding)}>查找與替換</button>
                    <button type="button" className="btn btn-outline btn-sm" aria-expanded={diffOpen} onClick={() => setDiffOpen(!diffOpen)}>原稿差異</button>
                  </div>}
                  finder={<>{finding && <FindReplace project={project} interior={interior} volume={volume} onOpen={onOpen} open state={findState} />}{diffOpen && <section className="ms-diff-inline"><p className="note">比較原稿與排版解析結果；不改動稿件。實際 PDF 字元與複雜語法仍需另行核對。</p><SourceDiffList diffs={diffs.filter((d) => d.chapter === chapter.id)} /></section>}</>} />
              : <div className="ms-empty">
                  <p className="ms-empty-title">選一章開始寫作</p>
                  <p className="note">點左邊的章節就在這裡編輯；也可以把 .md、.docx 或整個資料夾拖進視窗匯入。</p>
                  {interior.chapters.length > 0 && <div className="ms-modes"><button type="button" className="btn btn-outline btn-sm" onClick={() => setFinding(!finding)}>查找與替換</button></div>}
                  {finding && <FindReplace project={project} interior={interior} volume={volume} onOpen={onOpen} open state={findState} />}
                </div>}
            <footer className="ms-status">
              <span className="num">{(chapter ? wordCount(chapter.md) : words).toLocaleString('zh-Hant')} 字</span>
              {cr && <span className="num">第 {cr[0] === cr[1] ? cr[0] : `${cr[0]}–${cr[1]}`} 頁</span>}
              {chapter && <span className="num">{(chapter.md.match(/^\[\^[^\]]+\]:/gm) ?? []).length} 註釋 · {(chapter.md.match(/!\[[^\]]*\]\(/g) ?? []).length} 圖</span>}
              <span className="ms-status-end">
                <details className="ms-pop">
                  <summary>繁簡轉換</summary>
                  <div className="ms-pop-body">{interior.chapters.length > 0 ? <ScriptConvert project={project} /> : <p className="note">還沒有稿件。</p>}</div>
                </details>
                <details className="ms-pop">
                  <summary>Markdown 寫法</summary>
                  <div className="ms-pop-body"><MarkdownHelp /></div>
                </details>
              </span>
            </footer>
          </>
        )}
      </section>
      <aside className="ms-side" aria-label={compare ? '書頁預覽' : '本章資訊'}>
        {compare ? preview : <ChapterSide project={project} interior={interior} chapter={chapter} onImport={onImport} go={go} onOpen={onOpen} />}
      </aside>
    </>
  );
}

/** 稿件管理右側：目前這章用到的圖片、註釋與章節樣式。 */
function ChapterSide({ project, interior, chapter, onImport, go, onOpen }: { project: Project; interior: Interior; chapter: Chapter | undefined; onImport: (f: File[]) => void; go: (t: InteriorTab) => void; onOpen: (id: string, offset?: number, length?: number) => void }) {
  const editInterior = useEditInterior();
  const multi = project.volumes.length > 1;
  const imgFiles = useRef<HTMLInputElement>(null);
  const marks = useMemo(() => manuscriptMarks(chapter?.md ?? ''), [chapter?.md]);
  if (!chapter) return <div className="ms-side-empty"><p className="note">選一章後，這裡會列出本章的圖片、註釋與章節樣式。</p></div>;
  const used = interior.images.flatMap((img) => {
    const ref = marks.find((m) => m.kind === 'image' && findImage(interior.images, m.key)?.id === img.id);
    return ref ? [{ img, ref }] : [];
  });
  const notes = marks.filter((m) => m.kind === 'note-definition');
  const related = marks.filter((m) => ['note', 'index', 'reference', 'anchor'].includes(m.kind));
  const markLabel: Partial<Record<SourceMarkKind, string>> = { note: '注碼', index: '索引', reference: '引用', anchor: '錨點' };
  const spec = interior.printImages;
  return (
    <div className="ms-side-scroll">
      <section className="ms-side-block">
        <div className="ms-side-head"><h2>本章圖片</h2><span className="num muted">{used.length}</span></div>
        {used.length === 0 ? <p className="note">這章還沒有引用圖片。</p> : (
          <ul className="ms-img-list">
            {used.map(({ img, ref }) => {
              const vector = imageClass(img) === 'vector';
              const need = requiredPPI(img, spec);
              const textW = project.volumes[chapter.volume]!.spec.trimWidth - interior.layout.marginInner - interior.layout.marginOuter;
              const ppi = Math.round(img.width / (textW / 25.4));
              return (
                <li key={img.id}>
                  <img src={img.src} alt="" className="ms-img-thumb" loading="lazy" decoding="async" />
                  <button type="button" className="link-btn ms-img-name" onClick={() => onOpen(chapter.id, ref.offset, ref.length)}>{img.name}</button>
                  <span className={'ms-img-meta num' + (!vector && ppi < need ? ' is-warn' : '')}>{vector ? '向量' : `${ppi} dpi${ppi < need ? ' · 偏低' : ''}`}</span>
                </li>
              );
            })}
          </ul>
        )}
        <div className="btn-row">
          <button type="button" className="btn btn-outline btn-sm ms-add-img" onClick={() => imgFiles.current?.click()}><Icon name="plus" /> 加入圖片</button>
          <button type="button" className="btn btn-quiet btn-sm" onClick={() => go('images')}>管理全部圖片</button>
          <input ref={imgFiles} type="file" multiple hidden accept="image/*" onChange={(e) => { const list = [...(e.target.files ?? [])]; e.target.value = ''; onImport(list); }} />
        </div>
      </section>
      <section className="ms-side-block">
        <div className="ms-side-head"><h2>本章註釋</h2><span className="num muted">{notes.length}</span></div>
        {notes.length === 0 ? <p className="note">這章沒有註釋。</p> : (
          <ol className="ms-notes">{notes.map((n, i) => <li key={n.offset}><span className="num ms-note-no">{i + 1}</span><button type="button" className="link-btn ms-note-text" onClick={() => onOpen(chapter.id, n.offset, n.length)} title={`[^${n.key}]`}>{n.body || n.text}</button></li>)}</ol>
        )}
      </section>
      <section className="ms-side-block">
        <div className="ms-side-head"><h2>索引與引用定位</h2><span className="num muted">{related.length}</span></div>
        {related.length ? <ul className="ms-source-marks">{related.map((m) => <li key={m.offset + ':' + m.kind}><span className="muted">{markLabel[m.kind]}</span><button type="button" className="link-btn" onClick={() => onOpen(chapter.id, m.offset, m.length)}>{m.text}</button></li>)}</ul> : <p className="note">本章沒有顯式標記。</p>}
      </section>
      <section className="ms-side-block">
        <div className="ms-side-head"><h2>本章樣式</h2></div>
        <div className="ce-options">
          <div className="segmented" role="radiogroup" aria-label="章節種類">
            {(Object.keys(KIND_LABEL) as ChapterKind[]).map((k) => (
              <button key={k} type="button" role="radio" aria-checked={chapter.kind === k} className="segment"
                onClick={() => editInterior('kind', (it) => { const c = it.chapters.find((x) => x.id === chapter.id); if (c) { c.kind = k; c.kindManual = true; } })}>
                {KIND_LABEL[k]}
              </button>
            ))}
          </div>
          <button type="button" className="btn btn-quiet btn-sm" title="依章名重新判定書前、正文或書後" onClick={() => editInterior('kind', (it) => { const c = it.chapters.find((x) => x.id === chapter.id); if (c) { delete c.kindManual; c.kind = guessKind(chapterTitle(c.md)); } })}>自動判定</button>
          {multi && (
            <label className="ce-vol">
              <span className="visually-hidden">所屬分冊</span>
              <select className="vol-select" title={volumeName(project, chapter.volume)} value={chapter.volume}
                onChange={(e) => editInterior('volume', (it) => { const c = it.chapters.find((x) => x.id === chapter.id); if (c) c.volume = Number(e.target.value); })}>
                {project.volumes.map((v, i) => <option key={v.id} value={i}>{volumeName(project, i)}</option>)}
              </select>
            </label>
          )}
        </div>
        <ChapterOverrides interior={interior} chapter={chapter} />
      </section>
    </div>
  );
}

function ImportButtons({ onImport, images, onExport }: { onImport: (f: File[]) => void; images?: boolean; onExport?: () => void }) {
  const files = useRef<HTMLInputElement>(null);
  const folder = useRef<HTMLInputElement>(null);
  useEffect(() => {
    folder.current?.setAttribute('webkitdirectory', '');
  }, []);
  const take = (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = [...(e.target.files ?? [])];
    e.target.value = '';
    onImport(list);
  };
  return (
    <div className="btn-row ip-import">
      <button type="button" className="btn btn-outline btn-sm" onClick={() => files.current?.click()}>{images ? '上傳圖片' : '匯入 Markdown、Word 與圖片'}</button>
      <button type="button" className="btn btn-quiet btn-sm" onClick={() => folder.current?.click()}>匯入資料夾</button>
      {onExport && <button type="button" className="btn btn-quiet btn-sm" onClick={onExport}>下載 Markdown</button>}
      <input ref={files} type="file" multiple hidden accept={images ? 'image/*' : '.md,.markdown,.mdown,.txt,.docx,text/markdown,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/*'} onChange={take} />
      <input ref={folder} type="file" multiple hidden onChange={take} />
    </div>
  );
}

function pageRanges(result: ComposedVolume | null): Map<string, [string, string]> {
  const out = new Map<string, [string, string]>();
  if (!result) return out;
  result.pages.forEach((p) => {
    if (!p.chapter) return;
    const r = out.get(p.chapter);
    if (r) r[1] = p.folio;
    else out.set(p.chapter, [p.folio, p.folio]);
  });
  return out;
}

function ChapterList({ project, interior, volume, ts, onOpen, onImport, selected = null, structure, images }: {
  project: Project; interior: Interior; volume: number; ts: Typeset; onOpen: (id: string, offset?: number, length?: number) => void; onImport: (f: File[]) => void; selected?: string | null;
  structure?: ReactNode; images?: { count: number; current: boolean; open: () => void };
}) {
  const editInterior = useEditInterior();
  const list = volumeChapters(interior, volume);
  const ranges = pageRanges(ts.fresh ? ts.result : null);
  const names = useMemo(() => manuscriptChapterNames(project, interior, volume), [project, interior, volume]);
  const multi = project.volumes.length > 1;
  const words = list.reduce((n, c) => n + wordCount(c.md), 0);
  // 章號與小節取自排版目錄（跟書上印的一致）；還沒排好時小節直接讀稿件標題
  const toc = useMemo(() => {
    const subs = new Map<string, string[]>();
    for (const e of (ts.fresh ? ts.result?.contents : null) ?? []) {
      if (e.level === 2) subs.set(e.chapter, [...(subs.get(e.chapter) ?? []), [e.num, e.text].filter(Boolean).join(e.num.endsWith('、') ? '' : ' ')]);
    }
    return subs;
  }, [ts.fresh, ts.result]);

  const addChapter = () => {
    const c = createChapter(`# ${project.style.script === 'tc' ? '新章節' : '新章节'}\n\n`, volume, 'body');
    editInterior('add', (it) => { it.chapters.push(c); });
    onOpen(c.id);
  };
  const loadSample = () => editInterior('sample', addSampleChapters(interior.layout.script, volume));
  /** 把章節移到同一冊、同一類（書前、正文、書後各自分組）裡另一章的前面或後面，只記一次修改、只重排一次 */
  const placeChapter = (id: string, targetId: string, after: boolean) => {
    if (id === targetId) return;
    editInterior('move', (it) => {
      const from = it.chapters.findIndex((x) => x.id === id);
      if (from < 0) return;
      const [moved] = it.chapters.splice(from, 1);
      const to = it.chapters.findIndex((x) => x.id === targetId);
      if (to < 0 || !moved) { if (moved) it.chapters.splice(from, 0, moved); return; }
      it.chapters.splice(after ? to + 1 : to, 0, moved);
    });
  };
  /** 鍵盤：在拖曳把手上按 ↑／↓ 移一格 */
  const stepChapter = (c: Chapter, dir: -1 | 1) => {
    const peers = list.filter((x) => x.kind === c.kind);
    const other = peers[peers.findIndex((x) => x.id === c.id) + dir];
    if (other) placeChapter(c.id, other.id, dir > 0);
  };
  const [collapsed, setCollapsed] = useState<Set<ChapterKind>>(new Set());
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [drag, setDrag] = useState<{ id: string; kind: ChapterKind } | null>(null);
  const [over, setOver] = useState<{ id: string; after: boolean } | null>(null);
  const endDrag = () => { setDrag(null); setOver(null); };

  return (
    <>
      {list.length === 0 ? (
        <div className="callout ip-empty">
          <p><b>這{multi ? '一冊' : '本書'}還沒有內文。</b>匯入 Markdown 後會自動排成書頁：扉頁、版權頁、目錄、章首、書眉、頁碼、頁下注與圖表編號都會自動產生。</p>
          <div className="btn-row">
            <button type="button" className="btn btn-primary btn-sm" onClick={loadSample}>載入範例內文</button>
            <button type="button" className="btn btn-quiet btn-sm" onClick={addChapter}><Icon name="plus" /> 新增空白章節</button>
          </div>
        </div>
      ) : (
        <section className="group">
          <div className="ch-head">
            <h2 className="group-title">章節{multi && <span className="visually-hidden">（{volumeName(project, volume)}）</span>}</h2>
            <span className="muted num ch-sum">{list.length} 章 · {words.toLocaleString('zh-Hant')} 字</span>
          </div>
          <ol className="ch-list">
            {list.map((c, i) => {
              const peers = list.filter((x) => x.kind === c.kind);
              const r = ranges.get(c.id);
              const title = names.get(c.id)?.display || chapterTitle(c.md) || c.importTitle || '（沒有章名）';
              const locations = sectionLocations(c.md).filter((h) => h.level === 2);
              const printed = toc.get(c.id);
              const subs = locations.map((h, j) => ({ ...h, text: printed?.length === locations.length ? printed[j]! : h.text }));
              const showSubs = expanded[c.id] ?? selected === c.id;
              const hidden = collapsed.has(c.kind) && selected !== c.id;
              const prevKind = list[i - 1]?.kind;
              return (
                <li key={c.id}
                  className={`ch-item kind-${c.kind}${selected === c.id ? ' is-current' : ''}${drag?.id === c.id ? ' is-dragging' : ''}${over?.id === c.id ? (over.after ? ' drop-after' : ' drop-before') : ''}`}
                  onDragOver={(e) => {
                    if (!drag || drag.kind !== c.kind || drag.id === c.id) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    const box = e.currentTarget.getBoundingClientRect();
                    const after = e.clientY > box.top + box.height / 2;
                    if (over?.id !== c.id || over.after !== after) setOver({ id: c.id, after });
                  }}
                  onDragLeave={(e) => { if (over?.id === c.id && !e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(null); }}
                  onDrop={(e) => {
                    if (!drag || drag.kind !== c.kind) return;
                    e.preventDefault();
                    if (over?.id === c.id) placeChapter(drag.id, c.id, over.after);
                    endDrag();
                  }}>
                  {c.kind !== prevKind && <div className="ch-group"><button type="button" className="link-btn" aria-expanded={!collapsed.has(c.kind)} onClick={() => setCollapsed((prev) => { const next = new Set(prev); if (next.has(c.kind)) next.delete(c.kind); else next.add(c.kind); return next; })}>{KIND_LABEL[c.kind]} · {peers.length} 節</button></div>}
                  {!hidden && <div className="ch-row" draggable={peers.length > 1}
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', title);
                      setDrag({ id: c.id, kind: c.kind });
                    }}
                    onDragEnd={endDrag}>
                    <button type="button" className="ch-grip" aria-label={`${title}：拖曳排序，或按上下方向鍵移動`} title="拖曳調整順序"
                      disabled={peers.length < 2}
                      onKeyDown={(e) => {
                        if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
                        e.preventDefault();
                        stepChapter(c, e.key === 'ArrowUp' ? -1 : 1);
                      }}>
                      <Icon name="grip" />
                    </button>
                    <button type="button" className="ch-open" aria-current={selected === c.id ? 'true' : undefined} onClick={() => onOpen(c.id)}>
                      <span className="ch-title" title={title} style={{ overflowWrap: 'anywhere', whiteSpace: 'normal' }}>{title}</span>
                      <span className="ch-meta num">{wordCount(c.md).toLocaleString('zh-Hant')} 字{r ? ` · 第 ${r[0]}${r[1] !== r[0] ? `–${r[1]}` : ''} 頁` : ''}</span>
                    </button>
                    <button type="button" className="icon-btn" aria-label={`刪除${title}`}
                      onClick={() => editInterior('remove', (it) => { it.chapters = it.chapters.filter((x) => x.id !== c.id); })}>
                      <Icon name="remove" />
                    </button>
                  </div>}
                  {!hidden && subs.length > 0 && <>
                    <button type="button" className="btn btn-quiet btn-sm" aria-expanded={showSubs} onClick={() => setExpanded((prev) => ({ ...prev, [c.id]: !showSubs }))}>{showSubs ? '收起' : '展開'} {subs.length} 個小節</button>
                    {showSubs && <ol className="ch-subs" aria-label={`${title}的小節`}>{subs.map((h) => <li key={h.offset}><button type="button" className="link-btn" title={h.text} onClick={() => onOpen(c.id, h.offset, h.length)}>{h.text}</button></li>)}</ol>}
                  </>}
                </li>
              );
            })}
          </ol>
          <button type="button" className="ch-add" onClick={addChapter}><Icon name="plus" /> 新增章節</button>
        </section>
      )}
      {structure}
      <div className="ms-drop">
        {images && <button type="button" className="ms-images-link" aria-pressed={images.current} onClick={images.open}>插圖庫{images.count > 0 && <span className="num muted"> {images.count} 張</span>}</button>}
        <p>拖入 .md、.docx 或整個資料夾</p>
        <ImportButtons onImport={onImport} onExport={list.length ? () => {
          const md = list.map((c) => c.md).join('\n\n<!-- pagebreak -->\n\n');
          download(`${project.name || 'book'}${multi ? `-${volumeName(project, volume)}` : ''}.md`, md, 'text/markdown');
        } : undefined} />
      </div>
    </>
  );
}

/** 全書查找與替換：可限本冊或全書，列出每章的匹配數與前後文，點章名打開該章。 */
type FindState = { query: string; repl: string; matchCase: boolean; regex: boolean; whole: boolean };
const EMPTY_FIND: FindState = { query: '', repl: '', matchCase: false, regex: false, whole: false };

/** state 由外層保管時，換章（編輯器重新掛載）也不會清掉查找內容與結果。 */
function FindReplace({ project, interior, volume, onOpen, open, state }: {
  project: Project; interior: Interior; volume: number; onOpen: (id: string) => void; open?: boolean;
  state?: [FindState, Dispatch<SetStateAction<FindState>>];
}) {
  const editInterior = useEditInterior();
  const multi = project.volumes.length > 1;
  const own = useState<FindState>(EMPTY_FIND);
  const [{ query, repl, matchCase, regex, whole }, setFind] = state ?? own;
  const patch = (p: Partial<FindState>) => setFind((f) => ({ ...f, ...p }));
  const setQuery = (v: string) => patch({ query: v });
  const setRepl = (v: string) => patch({ repl: v });
  const setMatchCase = (v: boolean) => patch({ matchCase: v });
  const setRegex = (v: boolean) => patch({ regex: v });
  const setWhole = (v: boolean) => patch({ whole: v });
  const [done, setDone] = useState<string | null>(null);
  const re = findPattern(query, { matchCase, regex });
  const bad = !!query && !re;
  const scope = multi && whole ? interior.chapters : volumeChapters(interior, volume);
  const hits = re ? scope.map((c) => ({ c, n: countMatches(c.md, re) })).filter((h) => h.n > 0) : [];
  const total = hits.reduce((n, h) => n + h.n, 0);
  const replace = (ids: string[]) => {
    if (!re) return;
    const set = new Set(ids);
    const n = hits.filter((h) => set.has(h.c.id)).reduce((k, h) => k + h.n, 0);
    editInterior('replace', (it) => {
      for (const c of it.chapters) if (set.has(c.id)) c.md = replaceMatches(c.md, re, repl, regex);
    });
    setDone(`已替換 ${n} 處，可按 ⌘Z／Ctrl+Z 復原`);
  };
  return (
    <details className="md-help ip-find" open={open} onToggle={() => setDone(null)}>
      <summary>查找與替換</summary>
      <div className="ip-find-body">
        <TextInput name="ip-find" label="查找" value={query} onChange={(v) => { setQuery(v); setDone(null); }} placeholder={regex ? '正則表達式，例如 (\\d+)年' : '要找的文字'} />
        <TextInput name="ip-replace" label="替換為" value={repl} onChange={setRepl} placeholder={regex ? '可用 $1 引用分組' : '留空表示刪除'} />
        <div className="ip-find-opts">
          <label><input type="checkbox" checked={matchCase} onChange={(e) => setMatchCase(e.target.checked)} /> 區分大小寫</label>
          <label><input type="checkbox" checked={regex} onChange={(e) => setRegex(e.target.checked)} /> 正則表達式</label>
          {multi && <label><input type="checkbox" checked={whole} onChange={(e) => setWhole(e.target.checked)} /> 搜尋全書各冊</label>}
        </div>
        {bad && <p className="note is-warn">正則表達式寫法有誤，或會匹配空字串。</p>}
        {re && (
          <p className="note num">{total ? `${hits.length} 章共 ${total} 處` : '沒有找到'}</p>
        )}
        {hits.length > 0 && (
          <ul className="ip-find-list" role="list">
            {hits.map(({ c, n }) => (
              <li key={c.id}>
                <div className="ip-find-row">
                  <button type="button" className="ip-find-title" onClick={() => onOpen(c.id)}>
                    {multi && whole && <span className="muted">{volumeName(project, c.volume)} · </span>}{chapterTitle(c.md) || c.importTitle || '（沒有章名）'}
                  </button>
                  <span className="num muted">{n} 處</span>
                  <button type="button" className="btn btn-quiet btn-sm" onClick={() => replace([c.id])}>替換本章</button>
                </div>
                {matchContext(c.md, re!).map((m, k) => (
                  <p key={k} className="ip-find-ctx">…{m.before}<mark>{m.match}</mark>{m.after}…</p>
                ))}
              </li>
            ))}
          </ul>
        )}
        <div className="btn-row">
          <button type="button" className="btn btn-outline btn-sm" disabled={!total} onClick={() => replace(hits.map((h) => h.c.id))}>全部替換{total ? `（${total} 處）` : ''}</button>
        </div>
        {done && <p className="note" role="status">{done}</p>}
      </div>
    </details>
  );
}

function MarkdownHelp() {
  return (
    <details className="md-help">
      <summary>Markdown 寫法</summary>
      <dl>
        <dt><code># 章名</code></dt><dd>每章第一行，一個檔案多個 # 會切成多章</dd>
        <dt><code>## 節</code> <code>### 小節</code></dt><dd>正文標題，會進目錄（目錄深度在「書前與頁碼」）</dd>
        <dt>回車、空行</dt><dd>按一次回車就是換行；空一行另起一段；再多空的每一行，排出來都留一行空白（署名與日期之間等）</dd>
        <dt><code>**粗體**</code> <code>*強調*</code></dt><dd>中文的強調用楷體表示</dd>
        <dt><code>正文[^1]</code> 與 <code>[^1]: 注釋</code></dt><dd>頁下注，自動編號；也可寫 <code>^[行內注]</code></dd>
        <dt><code>![圖說](fig.png)</code></dt><dd>獨立一行的圖片，自動編號「圖 1-1」；<code>{'{width=60%}'}</code> 可設寬度；<code>{'{wrap=left}'}</code>（圖左文右）、<code>{'{wrap=right}'}</code>（圖右文左）讓文字從圖旁排起；<code>{'{place=page}'}</code>（或 <code>{'{單獨成頁}'}</code>）讓這張圖單獨一頁；也可以用上方工具列的「佈局」「大小」直接改；雙欄時 <code>{'{place=span}'}</code>（或 <code>{'{跨欄}'}</code>）放在下一頁頁頂、橫跨兩欄。<code>![替代文字](fig.png "圖說")</code> 可另寫給讀屏軟體的描述</dd>
        <dt><code>{'{#名稱}'}</code> 與 <code>[@名稱]</code></dt><dd>交叉引用：在圖的屬性（<code>{'{#地圖 width=60%}'}</code>）、表題或標題行尾加錨點，正文寫 <code>見[@地圖]</code> 會排成「見圖 2-1」，改稿後編號自動更新；寫 <code>見第 [@地圖:頁] 頁</code> 會排成那張圖所在的頁碼</dd>
        <dt><code>| 表頭 | 表頭 |</code></dt><dd>表格排成三線表；前一行寫「表 1-1 標題」當表題，跨頁自動加「續表」</dd>
        <dt><code>&gt; 引文</code></dt><dd>楷體縮排；章名下第一段引文是題詞</dd>
        <dt><code>- 項目</code> <code>1. 項目</code></dt><dd>清單，可縮排成多層</dd>
        <dt><code>[[詞]]</code> <code>[[顯示|索引詞]]</code></dt><dd>索引標記，書末自動排出索引與頁碼（詳見「索引」分頁）</dd>
        <dt><code>::: right</code> … <code>:::</code></dt><dd>中間的段落靠右、不縮排，用於署名與日期落款；<code>::: center</code> 置中</dd>
        <dt><code>$E=mc^2$</code>、<code>$$ … $$ {'{#eq:名稱}'}</code></dt><dd>LaTeX 公式（KaTeX）：行內與獨立公式；獨立公式加 <code>{'{#eq:名稱}'}</code> 依章編號（式 2.1），用 <code>[@eq:名稱]</code> 引用。金額 $100 不會被當成公式；要印 $ 本身寫 <code>\$</code>。直排時公式以橫排嵌入</dd>
        <dt><code>{'{漢字|かんじ}'}</code></dt><dd>注音：小字排在字的上方（直排在右側），不撐高行距；注音用空白分成和字數一樣多段時逐字對齊，例如 <code>{'{東京|とう きょう}'}</code></dd>
        <dt><code>{'{{夾注:注文}}'}</code></dt><dd>雙行夾注：短注（24 字以內）排成一個字高的兩行小字，直排注疏常用；長注改排成小一號字</dd>
        <dt><code>::: 定理 標題</code> … <code>:::</code></dt><dd>學術區塊：定義、定理、命題、研究假設依章編號（定理 2.1）；另有證明、案例（政策案例、研究案例、臨床案例）、編者按、說明、資料來源、課後練習、本章小結。標題可省略，跨頁時照常分頁</dd>
        <dt><code>***</code></dt><dd>分隔符號</dd>
        <dt><code>{'<!-- pagebreak -->'}</code></dt><dd>強制換頁</dd>
      </dl>
    </details>
  );
}

const SNIPPETS: { label: string; title: string; make: (sel: string, n: number) => { text: string; line?: boolean; note?: string } }[] = [
  { label: 'B', title: '粗體', make: (s) => ({ text: `**${s || '粗體'}**` }) },
  { label: '強調', title: '強調（中文用楷體）', make: (s) => ({ text: `*${s || '強調'}*` }) },
  { label: '節', title: '二級標題', make: (s) => ({ text: `## ${s || '節標題'}`, line: true }) },
  { label: '小節', title: '三級標題', make: (s) => ({ text: `### ${s || '小節標題'}`, line: true }) },
  { label: '引文', title: '引文', make: (s) => ({ text: `> ${s || '引文'}`, line: true }) },
  { label: '清單', title: '項目清單', make: (s) => ({ text: (s || '項目').split('\n').map((l) => `- ${l}`).join('\n'), line: true }) },
  { label: '注', title: '頁下注', make: (_s, n) => ({ text: `[^${n}]`, note: `[^${n}]: 注釋內容` }) },
  { label: '索引', title: '把選取的詞標記為索引詞條', make: (s) => ({ text: `[[${s || '詞條'}]]` }) },
  { label: '文獻', title: '引用參考文獻（[@鍵]，鍵見「文獻」分頁）', make: (s) => ({ text: `[@${s || '鍵'}]` }) },
  { label: '表', title: '表格', make: () => ({ text: '表 1 表格標題\n\n| 項目 | 數值 | 說明 |\n| :--- | ---: | :--- |\n| 甲 | 1 | 說明 |\n| 乙 | 2 | 說明 |', line: true }) },
  { label: '分隔', title: '分隔符號', make: () => ({ text: '***', line: true }) },
  { label: '換頁', title: '強制換頁', make: () => ({ text: '<!-- pagebreak -->', line: true }) },
];

/** 從「檢查」跳到稿件某個位置：打開章節後選取這段文字。 */
let caretRequest: { chapter: string; offset: number; length: number } | null = null;
/** 預覽點選後要稿件選取某處；稿件游標移動後要預覽捲到某頁。 */
const CARET_EVENT = 'qjyw:interior-caret';
const REVEAL_EVENT = 'qjyw:interior-reveal';
interface RevealDetail { chapter: string; md: string; caret: number }
/** 預覽上點到的文字：點選處之後與之前各一段（同一個段落、標題或清單項目內）。 */
interface PreviewHit { after: string; before: string; pageIndex?: number }

/** 原文與排版結果差異：區分內容變更（文字、標點）與純排版差異（空白、縮排），列出自動加上的編號。 */
function SourceDiffCheck({ project, interior, volume, onOpen }: { project: Project; interior: Interior; volume: number; onOpen: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const diffs = useSourceDiffs(project, interior, volume, interior.layout, open);
  const content = diffs.reduce((n, d) => n + d.content, 0);
  return (
    <details className="group sd-check" onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
      <summary className="group-title">原文差異{open ? <span className="muted num">{'\u3000'}內容變更 {content} 處</span> : null}</summary>
      <p className="note">逐段比對稿件原文與排版要印的文字。文字、標點的改動算內容變更（文獻再版應為 0）；只差空白與段首縮排的算純排版差異，不列出明細。</p>
      {open && <SourceDiffList diffs={diffs} onOpen={onOpen} />}
    </details>
  );
}

function CheckPanel({ project, interior, volume, ts, onOpen }: { project: Project; interior: Interior; volume: number; ts: Typeset; onOpen: (chapter: string, offset?: number, length?: number) => void }) {
  const chapters = useMemo(() => volumeChapters(interior, volume), [interior, volume]);
  const fontsReady = useFontCssLoaded();
  const findings = useMemo(
    () => withGlyphs(
      checkInterior({ chapters, volumeId: project.volumes[volume]?.id, allChapters: interior.chapters, images: interior.images, layout: renderLayout({ layout: interior.layout, styles: interior.styles }), size: ts.size, result: ts.fresh ? ts.result : null, overlays: interior.overlays, edition: interior.edition?.mode, printSpec: interior.printImages }),
      glyphFindings(chapters, interior.layout, fontFaces(fontsReady)),
    ),
    [chapters, project.volumes, volume, interior.chapters, interior.images, interior.layout, interior.styles, interior.overlays, interior.edition?.mode, interior.printImages, ts.size, ts.fresh, ts.result, fontsReady],
  );
  const hits = useMemo(() => proofread(chapters.map((c) => ({ id: c.id, md: c.md, title: chapterTitle(c.md) })), interior.layout.script), [chapters, interior.layout.script]);
  const titleOf = (id?: string) => (id ? chapterTitle(chapters.find((c) => c.id === id)?.md ?? '') || '未命名章節' : '');
  const KIND: Record<ProofHit['kind'], string> = { script: '簡繁', variant: '異體', pair: '標點', repeat: '重複' };
  return (
    <>
      <fieldset className="group">
        <legend className="group-title">印前檢查{project.volumes.length > 1 ? `（${volumeName(project, volume)}）` : ''}</legend>
        {!ts.fresh && <p className="muted">排版中，完成後會更新頁面相關的項目…</p>}
        <ul className="check-list" role="list">
          {findings.map((f) => (
            <li key={f.id} className={`check check-${f.severity}`}>
              <span className="check-badge">{f.severity === 'error' ? '需修正' : f.severity === 'warning' ? '提醒' : '通過'}</span>
              <div className="check-body">
                {f.chapter ? <button type="button" className="check-title link-btn" onClick={() => onOpen(f.chapter!, f.offset, f.length)}>{f.title}</button> : <p className="check-title">{f.title}</p>}
                <p className="check-detail">{f.detail}</p>
              </div>
            </li>
          ))}
        </ul>
      </fieldset>
      <SourceDiffCheck project={project} interior={interior} volume={volume} onOpen={(id) => onOpen(id)} />
      <fieldset className="group">
        <legend className="group-title">校對（{hits.length ? `${hits.length} 處可疑` : '沒有發現問題'}）</legend>
        <p className="note">只列出可疑之處，不會自動改稿。檢查{interior.layout.script === 'tc' ? '繁體稿裡的簡體字、異體字混用' : '簡體稿裡的繁體字'}、成對標點與誤疊字。點選可跳到稿件中的位置。</p>
        {hits.length > 0 && (
          <ul className="proof-list" role="list">
            {hits.slice(0, 300).map((h, i) => (
              <li key={i}>
                <button type="button" className="proof-hit" onClick={() => onOpen(h.chapter, h.offset, h.length)}>
                  <span className="proof-kind">{KIND[h.kind]}</span>
                  <span className="proof-title">{h.title}<span className="muted">{'\u3000'}{h.detail}</span></span>
                  <span className="proof-excerpt">{titleOf(h.chapter)}：{h.excerpt}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {hits.length > 300 && <p className="note">只列出前 300 處。</p>}
      </fieldset>
    </>
  );
}

interface EditorPosition {
  text: string;
  start: number;
  end: number;
  direction: 'forward' | 'backward' | 'none';
  top: number;
  left: number;
}

function readEditorPosition(el: HTMLTextAreaElement): EditorPosition {
  return { text: el.value, start: el.selectionStart, end: el.selectionEnd, direction: el.selectionDirection, top: el.scrollTop, left: el.scrollLeft };
}

/** Map a saved range over an external source change (undo/redo, find/replace, etc.).
 * Offsets refer to the LF-normalised textarea, not the underlying CRLF manuscript. */
function mapEditorPosition(saved: EditorPosition, text: string): EditorPosition {
  if (saved.text === text) return saved;
  let prefix = 0;
  while (prefix < saved.text.length && prefix < text.length && saved.text[prefix] === text[prefix]) prefix++;
  let before = saved.text.length, after = text.length;
  while (before > prefix && after > prefix && saved.text[before - 1] === text[after - 1]) { before--; after--; }
  const map = (n: number) => n <= prefix ? n : n >= before ? n + after - before : Math.min(after, prefix + n - prefix);
  return { ...saved, text, start: map(saved.start), end: map(saved.end) };
}

function ChapterEditor({ interior, chapter, bar, finder, positions, compare }: { interior: Interior; chapter: Chapter; bar?: React.ReactNode; finder?: React.ReactNode; positions: Map<string, EditorPosition>; compare: boolean }) {
  const editInterior = useEditInterior();
  const area = useRef<HTMLTextAreaElement>(null);
  const composing = useRef(false);
  useEffect(() => {
    const apply = () => {
      const req = caretRequest;
      if (!req || req.chapter !== chapter.id) return;
      caretRequest = null;
      requestAnimationFrame(() => {
        const el = area.current;
        if (!el) return;
        el.focus({ preventScroll: true });
        const start = editorOffset(chapter.md, req.offset);
        const end = editorOffset(chapter.md, req.offset + req.length);
        el.setSelectionRange(start, end);
        setCaret(start);
        // 把選取的位置捲到可見範圍：先跳到開頭，再讓瀏覽器捲到游標
        const line = el.value.slice(0, start).split('\n').length;
        el.scrollTop = Math.max(0, (line - 3) * parseFloat(getComputedStyle(el).lineHeight || '20'));
        positions.set(chapter.id, readEditorPosition(el));
      });
    };
    apply();
    // 章節已開著時，預覽上再點同一章的別處
    window.addEventListener(CARET_EVENT, apply);
    return () => window.removeEventListener(CARET_EVENT, apply);
  }, [chapter.id, chapter.md, positions]);
  // 在稿件裡點選或用方向鍵移動游標時，預覽捲到那段文字所在的頁
  const reveal = () => {
    const el = area.current;
    if (!el) return;
    window.dispatchEvent(new CustomEvent<RevealDetail>(REVEAL_EVENT, { detail: { chapter: chapter.id, md: el.value, caret: el.selectionStart } }));
  };
  const setMd = (md: string) => editInterior(`md.${chapter.id}`, (it) => {
    const c = it.chapters.find((x) => x.id === chapter.id);
    if (c && md !== c.md) { c.md = md; c.kind = effectiveChapterKind(c); }
  });
  const input = useFrameInput(chapter.md, setMd, undefined, 180);
  const editable = useMemo(() => editorText(input.value), [input.value]);
  const updateEditor = (next: string) => input.update(applyEditorText(input.value, next));
  // 游標所在那一行是圖片時，「大小」「佈局」改這張圖；不是圖片時，設定下一張插入的圖
  const [caret, setCaret] = useState(() => positions.get(chapter.id)?.start ?? 0);
  const remember = (el: HTMLTextAreaElement) => positions.set(chapter.id, readEditorPosition(el));
  // Restore before paint, after React writes the controlled value. Do not steal
  // focus from another control or interfere with the browser's IME composition.
  useLayoutEffect(() => {
    const el = area.current;
    const saved = positions.get(chapter.id);
    if (!el || !saved || composing.current) return;
    const next = mapEditorPosition(saved, editable);
    if (el.selectionStart !== next.start || el.selectionEnd !== next.end || el.selectionDirection !== next.direction) {
      el.setSelectionRange(next.start, next.end, next.direction);
    }
    el.scrollTop = next.top;
    el.scrollLeft = next.left;
    positions.set(chapter.id, readEditorPosition(el));
    setCaret(el.selectionStart);
  }, [chapter.id, editable, compare, positions]);
  const [inspect, setInspect] = useState(false);
  const [formatColor, setFormatColor] = useState('#9b2335');
  const [viewFont, setViewFont] = useState(() => { try { return localStorage.getItem('qjyw.editor-font') ?? ''; } catch { return ''; } });
  const [viewSize, setViewSize] = useState(() => { try { const n = Number(localStorage.getItem('qjyw.editor-size')); return n >= 12 && n <= 28 ? n : 15; } catch { return 15; } });
  const [viewLeading, setViewLeading] = useState(() => { try { const n = Number(localStorage.getItem('qjyw.editor-leading')); return n >= 1.3 && n <= 2.2 ? n : 1.7; } catch { return 1.7; } });
  useEffect(() => {
    if (viewFont) void ensureFont(viewFont);
    try {
      localStorage.setItem('qjyw.editor-font', viewFont);
      localStorage.setItem('qjyw.editor-size', String(viewSize));
      localStorage.setItem('qjyw.editor-leading', String(viewLeading));
    } catch { /* reading preferences only */ }
  }, [viewFont, viewSize, viewLeading]);
  const [formatHint, setFormatHint] = useState('');
  const inlineIds=useMemo(()=>INLINE_FONTS.map(f=>f.id),[]);
  const formatSequence = useRef(0);
  const changeFormat = (kind: FormatCommand, format: InlineFormat = {}) => {
    const el = area.current;
    if (!el || composing.current) return;
    const saved = readEditorPosition(el);
    const result = formatSelection(el.value, saved.start, saved.end, kind, format);
    if (!result) { setFormatHint('請選取正文文字或完整格式標記；不修改章節、公式、程式碼及其他結構標記。'); return; }
    const raw = applyEditorText(input.value, result.text);
    input.flush();
    el.focus({ preventScroll: true });
    positions.set(chapter.id, { ...saved, text: editorText(raw), start: result.start, end: result.end });
    editInterior(`format.${chapter.id}.${++formatSequence.current}`, it => {
      const c = it.chapters.find(x => x.id === chapter.id);
      if (c) { c.md = raw; c.kind = effectiveChapterKind(c); }
    });
    setFormatHint('');
    return true;
  };
  const [showWhitespace, setShowWhitespace] = useState(true);
  const line = editable.slice(0, caret).split('\n').length;
  const column = caret - editable.lastIndexOf('\n', caret - 1);
  const inspectLines = useMemo(() => inspect ? editable.split('\n') : [], [inspect, editable]);
  const originalInspectLines = useMemo(() => inspect ? sourceLines(input.value).map((l) => l.text + l.ending.replace(/\n$/, '')) : [], [inspect, input.value]);
  const [figDefault, setFigDefault] = useState<{ layout: FigureLayout; size: FigureSize }>({ layout: 'center', size: 'full' });
  const figAt = (() => {
    const v = editable, s = v.lastIndexOf('\n', Math.max(0, caret - 1)) + 1, e0 = v.indexOf('\n', caret), e = e0 < 0 ? v.length : e0;
    const fig = readFigure(v.slice(s, e));
    return fig ? { s, e, text: v.slice(s, e), layout: fig.layout, size: sizeOf(fig.layout, fig.width) } : undefined;
  })();
  const figValue = figAt ? { layout: figAt.layout, size: figAt.size } : figDefault;
  const setFigure = (next: { layout: FigureLayout; size: FigureSize }) => {
    if (!figAt) { setFigDefault(next); return; }
    const v = editable;
    if (area.current) remember(area.current);
    updateEditor(v.slice(0, figAt.s) + writeFigure(figAt.text, next.layout, next.size) + v.slice(figAt.e));
  };
  const insert = (text: string, line = false, note?: string) => {
    const el = area.current;
    const md = el?.value ?? editable;
    const a = el?.selectionStart ?? md.length;
    const b = el?.selectionEnd ?? md.length;
    const before = md.slice(0, a);
    const after = md.slice(b);
    let t = text;
    if (line) {
      if (before && !before.endsWith('\n\n')) t = (before.endsWith('\n') ? '\n' : '\n\n') + t;
      if (!after.startsWith('\n\n')) t += after.startsWith('\n') ? '\n' : '\n\n';
    }
    const next = before + t + after;
    let raw = applyEditorText(input.value, next);
    if (note) raw = applyEditorText(raw, next + (next.endsWith('\n\n') ? '' : next.endsWith('\n') ? '\n' : '\n\n') + note + '\n');
    const caret = a + t.length;
    if (el) {
      const saved = readEditorPosition(el);
      el.focus({ preventScroll: true });
      positions.set(chapter.id, { ...saved, text: editorText(raw), start: caret, end: caret, direction: 'none' });
    }
    input.update(raw);
    input.flush();
  };
  const nextNote = () => {
    const used = [...(area.current?.value ?? editable).matchAll(/\[\^(\d+)\]/g)].map((m) => Number(m[1]));
    return used.length ? Math.max(...used) + 1 : 1;
  };
  return (
    <div className="ce">
      <div className="ce-bar">
      <div className="ce-tools" role="toolbar" aria-label="書稿結構與插入">
        {SNIPPETS.filter(s => s.label !== 'B' && s.label !== '強調').map((s) => (
          <button key={s.label} type="button" className="btn btn-quiet btn-sm" title={s.title} onMouseDown={e => e.preventDefault()}
            onClick={() => {
              const el = area.current;
              const sel = el ? el.value.slice(el.selectionStart, el.selectionEnd) : '';
              const r = s.make(sel, nextNote());
              insert(r.text, r.line, r.note);
            }}>
            {s.label}
          </button>
        ))}
        <details className="ms-pop ce-img-pop">
          <summary className={`btn btn-quiet btn-sm${figAt ? ' is-on' : ''}`} title={figAt ? '改游標所在這張圖' : '插入圖片、設定下一張圖的佈局與大小'}>{figAt ? '這張圖' : '圖片'}<Icon name="down" /></summary>
          <div className="ms-pop-body ce-img-body">
          {interior.images.length > 0 && (
            <select className="input ce-img select-compact" value="" aria-label="插入圖片"
              onChange={(e) => {
                const img = interior.images.find((i) => i.id === e.target.value);
                if (img) insert(writeFigure(`![圖說](${img.name})`, figValue.layout, figValue.size), true);
              }}>
              <option value="">插入圖片…</option>
              {interior.images.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
            </select>
          )}
          <span className="ce-fig" title={figAt ? '改游標所在這張圖' : '下一張插入的圖；游標放在圖片那一行可改那張圖'}>
            <span className="ce-fig-label">{figAt ? '這張圖' : '插圖'}</span>
            <select className="input" aria-label="圖片佈局" value={figValue.layout} onChange={(e) => setFigure({ ...figValue, layout: e.target.value as FigureLayout })}>
              {FIGURE_LAYOUTS.map((f) => <option key={f.id} value={f.id} title={f.hint}>{f.name}</option>)}
            </select>
            <select className="input" aria-label="圖片大小" value={figValue.size} onChange={(e) => setFigure({ ...figValue, size: e.target.value as FigureSize })}>
              {FIGURE_SIZES.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
          </span>
          </div>
        </details>
      </div>
      {bar}
      </div>
      <div className="ce-format-bar" role="group" aria-label="文字格式">
        <div className="ce-format-group ce-format-type" role="group" aria-label="出版字體與字號">
          <select className="input input-sm select-sm" aria-label="局部出版字體" title="局部出版字體" value="" onChange={e=>{if(e.target.value&&inlineIds.includes(e.target.value))changeFormat('span',{font:e.target.value});}}>
            <option value="">出版字體…</option>
            {INLINE_FONTS.map(f=><option key={f.id} value={f.id}>{f.label}</option>)}
          </select>
          <select className="input input-sm select-sm" aria-label="局部出版字號" title="局部出版字號" value="" onChange={e => { if (e.target.value) changeFormat('span', { size: Number(e.target.value) }); }}>
            <option value="">字號…</option>
            {[8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 36].map(n => <option key={n} value={n}>{n} pt</option>)}
          </select>
        </div>
        <div className="ce-format-group ce-format-emphasis" role="group" aria-label="強調樣式">
          <button type="button" className="icon-btn ce-format-symbol" title="粗體" aria-label="粗體" onMouseDown={e => e.preventDefault()} onClick={() => changeFormat('bold')}><strong aria-hidden="true">B</strong></button>
          <button type="button" className="icon-btn ce-format-symbol" title="斜體／強調" aria-label="斜體／強調" onMouseDown={e => e.preventDefault()} onClick={() => changeFormat('italic')}><em aria-hidden="true">I</em></button>
          <button type="button" className="icon-btn ce-format-symbol" aria-label="底線" title="底線" onMouseDown={e => e.preventDefault()} onClick={() => changeFormat('span', {underline:true})}><u aria-hidden="true">U</u></button>
          <button type="button" className="icon-btn ce-format-symbol" aria-label="刪除線" title="刪除線" onMouseDown={e => e.preventDefault()} onClick={() => changeFormat('span', {strike:true})}><s aria-hidden="true">S</s></button>
          <button type="button" className="icon-btn ce-format-symbol" title="上標" aria-label="上標" onMouseDown={e => e.preventDefault()} onClick={() => changeFormat('sup')}><span aria-hidden="true">X<sup>2</sup></span></button>
          <button type="button" className="icon-btn ce-format-symbol" title="下標" aria-label="下標" onMouseDown={e => e.preventDefault()} onClick={() => changeFormat('sub')}><span aria-hidden="true">X<sub>2</sub></span></button>
        </div>
        <div className="ce-format-group ce-format-actions" role="group" aria-label="顏色與格式清除">
          <details className="ms-pop ce-format-pop" name="ce-format-panel">
            <summary className="btn btn-quiet btn-sm"><span className="ce-format-color" aria-hidden="true" style={{ '--ce-color': formatColor } as CSSProperties}>A</span><span>文字顏色</span><Icon name="down" /></summary>
            <div className="ms-pop-body">
              <ColorControl label="文字顏色" value={formatColor} onChange={setFormatColor} />
              <button type="button" className="btn btn-primary btn-sm" onClick={() => changeFormat('span', { color: formatColor })}>套用顏色</button>
            </div>
          </details>
          <button type="button" className="btn btn-quiet btn-sm" title="清除格式" aria-label="清除格式" onMouseDown={e => e.preventDefault()} onClick={() => changeFormat('clear')}>清除格式</button>
        </div>
        <div className="ce-format-group ce-format-view" role="group" aria-label="編輯器顯示">
          <details className="ms-pop ce-format-pop" name="ce-format-panel">
            <summary className="btn btn-quiet btn-sm"><span>顯示設定</span><Icon name="down" /></summary>
            <div className="ms-pop-body">
              <p className="note">只影響寫作區，不改變正文母版及出版輸出。</p>
              <label>編輯器字體<select className="input" value={viewFont} onChange={e=>setViewFont(e.target.value)}><option value="">預設等寬字體</option>{INLINE_FONTS.map(f=><option key={f.id} value={f.id}>{f.label}</option>)}</select></label>
              <label>編輯器字號<select className="input" value={viewSize} onChange={e => setViewSize(Number(e.target.value))}>{[12,14,15,16,18,20,24,28].map(n => <option key={n} value={n}>{n} px</option>)}</select></label>
              <label>編輯器行距<select className="input" value={viewLeading} onChange={e => setViewLeading(Number(e.target.value))}>{[1.3,1.5,1.7,1.9,2.2].map(n => <option key={n} value={n}>{n}</option>)}</select></label>
            </div>
          </details>
        </div>
      </div>
      {formatHint && <p className="note" role="status">{formatHint}</p>}
      {finder}
      <div className="ce-source-controls">
        <span className="muted num">行 {line} · 列 {Math.max(1, column)}</span>
        <button type="button" className="btn btn-quiet btn-sm" aria-expanded={inspect} onClick={() => setInspect(!inspect)}>原稿標記</button>
        {inspect && <label className="toggle"><input type="checkbox" checked={showWhitespace} onChange={(e) => setShowWhitespace(e.target.checked)} /> 顯示空白</label>}
      </div>
      {inspect && <section className="ce-source-inspector" aria-label="Markdown 原稿標記（唯讀）">
        <p className="note">唯讀對照：點行號定位編輯器；標記不寫入稿件。· 空格，⇥ Tab，⍽ 不換行空格，□ 全形空格，↵ 換行。</p>
        <ol>{inspectLines.slice(Math.max(0, line - 101), line + 100).map((text, i) => {
          const n = Math.max(0, line - 101) + i;
          const kind = /^\s*#/.test(text) ? 'heading' : /^\s*(?:!\[|\[\^|\[@|\[\[|\{#)/.test(text) ? 'mark' : /^\s*(?:>|[-*+]\s|\d+[.)]\s)/.test(text) ? 'quote' : '';
          return <li key={n} className={kind ? 'is-' + kind : undefined}><button type="button" className="link-btn num" onClick={() => { const start = inspectLines.slice(0, n).reduce((sum, l) => sum + l.length + 1, 0); const el = area.current; if (el) { el.focus({ preventScroll: true }); el.setSelectionRange(start, start); setCaret(start); el.scrollTop = Math.max(0, (n - 2) * parseFloat(getComputedStyle(el).lineHeight || '20')); remember(el); reveal(); } }}>{n + 1}</button><code>{showWhitespace ? visibleSourceWhitespace(originalInspectLines[n] ?? text) + (n < inspectLines.length - 1 ? '↵' : '') : text}</code></li>;
        })}</ol>
      </section>}
      <label className="visually-hidden" htmlFor="ce-text">章節內容（Markdown）</label>
      <textarea id="ce-text" ref={area} className="input ce-text" style={{ fontFamily: inlineFontStack(viewFont), fontSize: viewSize, lineHeight: viewLeading }} spellCheck={false} value={editable}
        onSelect={(e) => { remember(e.currentTarget); setCaret(e.currentTarget.selectionStart); }}
        onScroll={(e) => remember(e.currentTarget)}
        onChange={(e) => { remember(e.currentTarget); setCaret(e.currentTarget.selectionStart); updateEditor(e.currentTarget.value); }}
        onCompositionStart={() => { composing.current = true; }}
        onCompositionEnd={(e) => { composing.current = false; remember(e.currentTarget); updateEditor(e.currentTarget.value); }}
        onBlur={(e) => { remember(e.currentTarget); input.flush(); }}
        onKeyDown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); remember(e.currentTarget); input.flush(); } }} onClick={reveal} onKeyUp={(e) => { if (/^(Arrow|Page|Home|End)/.test(e.key)) reveal(); }} />
    </div>
  );
}

/** 本章例外設定：欄數、書眉、起排頁；不設就沿用全書版式。 */
function ChapterOverrides({ interior, chapter }: { interior: Interior; chapter: Chapter }) {
  const editInterior = useEditInterior();
  const o = chapter.opts ?? {};
  const set = (fn: (opts: NonNullable<Chapter['opts']>) => void) => editInterior(`opts.${chapter.id}`, (it) => {
    const c = it.chapters.find((x) => x.id === chapter.id);
    if (!c) return;
    const next = { ...(c.opts ?? {}) };
    fn(next);
    if (Object.keys(next).length) c.opts = next;
    else delete c.opts;
  });
  const count = Object.keys(o).length;
  const l = interior.layout;
  return (
    <details className="ce-overrides">
      <summary>本章例外設定{count ? `（${count} 項）` : ''}</summary>
      <div className="ce-overrides-grid">
        <label>欄數
          <select className="input" value={o.columns ?? ''} onChange={(e) => set((x) => { if (e.target.value) x.columns = Number(e.target.value) as 1 | 2; else delete x.columns; })}>
            <option value="">沿用全書（{l.columns === 2 ? '雙欄' : '單欄'}）</option>
            <option value="1">單欄</option>
            <option value="2">雙欄</option>
          </select>
        </label>
        <label>書眉
          <select className="input" value={o.noHead ? 'none' : ''} onChange={(e) => set((x) => { if (e.target.value) x.noHead = true; else delete x.noHead; })}>
            <option value="">沿用全書</option>
            <option value="none">本章不印書眉</option>
          </select>
        </label>
        <label>起排
          <select className="input" value={o.recto === undefined ? '' : o.recto ? 'recto' : 'flow'} onChange={(e) => set((x) => { if (e.target.value) x.recto = e.target.value === 'recto'; else delete x.recto; })}>
            <option value="">沿用全書（{l.chapterRecto ? '奇數頁' : '接續前頁'}）</option>
            <option value="recto">從奇數頁開始</option>
            <option value="flow">接續前頁</option>
          </select>
        </label>
        <label>頁碼
          <select className="input" value={o.folioStyle ?? ''} onChange={(e) => set((x) => { if (e.target.value) x.folioStyle = e.target.value as 'roman' | 'arabic' | 'none'; else delete x.folioStyle; })}>
            <option value="">沿用位置（{chapter.kind === 'front' ? '羅馬數字' : '阿拉伯數字'}）</option>
            <option value="roman">羅馬數字</option>
            <option value="arabic">阿拉伯數字</option>
            <option value="none">不印頁碼</option>
          </select>
        </label>
        <label>頁碼起算
          <input className="input" type="number" min={1} max={9999} placeholder="接續" value={o.folioStart ?? ''} onChange={(e) => set((x) => { const n = Number(e.target.value); if (e.target.value && Number.isInteger(n) && n >= 1) x.folioStart = n; else delete x.folioStart; })} />
        </label>
        <label>頁碼前綴
          <input className="input" type="text" maxLength={8} placeholder="例如 附" value={o.folioPrefix ?? ''} onChange={(e) => set((x) => { if (e.target.value.trim()) x.folioPrefix = e.target.value; else delete x.folioPrefix; })} />
        </label>
        {(usesMasterOpening(l) || (l.chapterStyle && l.direction !== 'vertical')) && (
          <label>章首圖
            <select className="input select-compact" title={interior.images.find(i => i.id === o.art)?.name} value={o.art ?? ''} onChange={(e) => set((x) => { if (e.target.value) x.art = e.target.value; else delete x.art; })}>
              <option value="">沿用全書</option>
              {interior.images.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
            </select>
          </label>
        )}
      </div>
      <p className="note">只影響這一章；獨立頁碼只用在本章各頁（目錄與索引跟著用），本章之後照常接續。章首圖從圖片庫選（先在稿件管理的「圖片」上傳）。欄數例外不適用於直排書與使用特殊網格的模板，排版提示會說明。</p>
    </details>
  );
}

// ---------- 圖片 ----------

function ImagesPanel({ project, interior, volume, onImport, onOpen }: { project: Project; interior: Interior; volume: number; onImport: (f: File[]) => void; onOpen: (id: string) => void }) {
  const editInterior = useEditInterior();
  const [copied, setCopied] = useState<string | null>(null);
  const spec0 = project.volumes[volume]!.spec;
  const l = interior.layout;
  const textW = (spec0.trimWidth - l.marginInner - l.marginOuter - (l.columns === 2 ? 6 : 0)) / l.columns;
  const lowerChapters = useMemo(() => interior.chapters.map(c => c.md.toLowerCase()), [interior.chapters]);
  const referenceCounts = useMemo(() => new Map(interior.images.map(img => {
    const name = img.name.toLowerCase();
    return [img.id, name ? lowerChapters.reduce((n, md) => n + md.split(name).length - 1, 0) : 0] as const;
  })), [interior.images, lowerChapters]);
  const [replaceError, setReplaceError] = useState<string | null>(null);
  const replace = async (id: string, f: File) => {
    setReplaceError(null);
    try {
      const img = await readInteriorImage(f);
      editInterior('image.replace', (it) => {
        const i = it.images.findIndex((x) => x.id === id);
        if (i >= 0) it.images[i] = replaceImage(it.images[i]!, img);
      });
    } catch (e) {
      setReplaceError(e instanceof Error ? e.message : '無法讀取圖片');
    }
  };
  const restore = (id: string) => editInterior('image.restore', (it) => {
    const i = it.images.findIndex((x) => x.id === id);
    if (i >= 0) it.images[i] = restoreImage(it.images[i]!);
  });
  const spec = interior.printImages;
  return (
    <>
      <section className="group">
        <h2 className="group-title">插圖</h2>
        <ImportButtons onImport={onImport} images />
        <p className="note">Markdown 以檔名引用圖片，例如 <code>![圖說](fig-1.png)</code>，大小寫與資料夾路徑不影響對應。點陣圖在書稿裡壓縮保存，長邊最多 4000 像素，原檔另存在這台電腦可隨時下載；SVG 經安全過濾後保持向量，不轉點陣。</p>
        {replaceError && <p className="note is-warn" role="alert">{replaceError}</p>}
      </section>
      <PrintSpecSettings interior={interior} edit={editInterior} />
      <MissingImages interior={interior} onOpen={onOpen} />
      {interior.images.length === 0 ? (
        <p className="muted">還沒有圖片。</p>
      ) : (
        <ul className="img-list">
          {interior.images.map((img) => {
            const vector = imageClass(img) === 'vector';
            const ppi = Math.round(img.width / (textW / 25.4));
            const need = requiredPPI(img, spec);
            const n = referenceCounts.get(img.id) ?? 0;
            return (
              <li key={img.id} className="img-item">
                <img src={img.src} alt="" className="img-thumb" loading="lazy" decoding="async" />
                <div className="img-info">
                  <input className="input img-name" aria-label="圖片檔名" value={img.name}
                    onChange={(e) => editInterior(`image.name.${img.id}`, (it) => { const x = it.images.find((y) => y.id === img.id); if (x) x.name = e.target.value; })} />
                  <div className="img-kind-row"><ImageKind img={img} edit={editInterior} /></div>
                  <p className="img-meta num">
                    {vector ? <>向量 · 不受解析度限制</> : <>{img.width} × {img.height} px · 滿版約 <span className={ppi < need ? 'is-warn' : ''}>{ppi} ppi</span>（要求 {need}）</>} · {[n ? `引用 ${n} 次` : '', interior.overlays?.some((o) => o.imageId === img.id) ? '頁面圖片' : '', interior.layout.chapterStyle?.imageId === img.id ? '章首樣式' : '', interior.chapters.some((c) => c.opts?.art === img.id) ? '本章章首圖' : ''].filter(Boolean).join(' · ') || '未使用'}
                  </p>
                  <ImageOrigin img={img} />
                  <div className="img-actions">
                    <button type="button" className="btn btn-quiet btn-sm" onClick={() => {
                      void navigator.clipboard?.writeText(`![圖說](${img.name})`).then(() => { setCopied(img.id); setTimeout(() => setCopied(null), 1500); });
                    }}>{copied === img.id ? '已複製' : '複製引用'}</button>
                    <label className="btn btn-quiet btn-sm">
                      替換
                      <input type="file" accept="image/*,.svg" hidden aria-label={`替換${img.name}`} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void replace(img.id, f); }} />
                    </label>
                    {img.history?.length ? <button type="button" className="btn btn-quiet btn-sm" onClick={() => restore(img.id)}>還原上一版</button> : null}
                    <button type="button" className="btn btn-quiet btn-sm" onClick={() => editInterior('image.remove', (it) => { it.images = it.images.filter((x) => x.id !== img.id); })}>刪除</button>
                  </div>
                  <VectorZoom img={img} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <p className="note">「滿版」指圖片寬度等於版心寬度（{textW.toFixed(0)} mm），圖片設成 <code>{'{width=60%}'}</code> 時實際解析度會更高；下面的報告按實際用法計算。</p>
      <ImageReport interior={interior} volume={volume} size={{ width: spec0.trimWidth, height: spec0.trimHeight }} />
    </>
  );
}

// ---------- 版式 ----------

const FONT_LABEL = { serif: '宋體', sans: '黑體', kai: '楷體' } as const;

/**
 * 出版字體（字體庫）：正文、扉頁、版權頁各自從字體庫或自訂字體選字。
 * 正文寫進正文字體角色的字族（中日韓字體寫左欄、西文字體寫右欄），扉頁與版權頁存在 layout.fontSlots。
 */
function PublishingFonts({ layout: l, edit }: { layout: InteriorLayout; edit: ReturnType<typeof useEditInterior> }) {
  const project = useEditor((s) => s.project);
  const editProject = useEditor((s) => s.edit);
  const volume = useEditor(s=>s.volume);
  const titleSample = project ? (project.content.titleLine1+project.content.titleLine2).trim()||'扉頁預覽' : '扉頁預覽';
  const sample=useMemo(()=>publicationFontSample(project?.interior?volumeChapters(project.interior,volume):[]),[project?.interior,volume]);
  const rights=project?colophonText(project,volume,'print',true):undefined;
  const rightsSample=Array.from(rights?.notice.trim()||rights?.rows[0]?.[1]||'版權頁文字預覽').slice(0,120).join('');
  const missing = project ? missingCustomFonts(project) : [];
  const record = (id: string) => {
    const m = customFontMeta(id);
    if (m && project) editProject('style.fontRefs', (p) => { p.style.fontRefs = { ...p.style.fontRefs, [id]: { name: m.name, family: m.family, ...(m.version ? { version: m.version } : {}) } }; });
  };
  const role = l.bodyFont;
  const cur = l.fontFaces?.[role] ?? l.fontFaces?.[`${role}Latin`];
  const bodyPin=parsePinnedBookFamily(cur);
  const bodyValue = bodyPin?.font ?? (cur ? (isCustomFontId(cur) ? cur : libraryFontByFamily(cur)?.id) : undefined);
  const setPinnedBody=(v:SlotFont,group:FaceGroup)=>edit('layout.fontFaces.body',(it)=>{
    const family=pinnedBookFamily(v.font,v.onlinePin);if(!family)return;
    const next:FontFaces={...it.layout.fontFaces};
    delete next[role];delete next[`${role}Latin`];
    next[group==='cjk'?role:(`${role}Latin` as const)]=family;
    it.layout.fontFaces=next;
  });
  const setBody = (v: SlotFont | undefined) => edit('layout.fontFaces.body', (it) => {
    const next: FontFaces = { ...it.layout.fontFaces };
    delete next[role];
    delete next[`${role}Latin`];
    if (v) {
      const lib = libraryFont(v.font);
      const m = lib ? undefined : customFontMeta(v.font);
      const cjk = lib ? lib.scripts.some((x) => x === 'hant' || x === 'hans' || x === 'ja' || x === 'ko') : !!m && customScripts(m).some((x) => x === 'hant' || x === 'ja' || x === 'ko');
      next[cjk ? role : (`${role}Latin` as const)] = lib ? lib.family : v.font;
    }
    if (Object.keys(next).length) it.layout.fontFaces = next; else delete it.layout.fontFaces;
  });
  const setSlot = (k: InteriorSlot, v: SlotFont | undefined) => edit(`layout.fontSlots.${k}`, (it) => {
    const next = { ...it.layout.fontSlots };
    if (v) next[k] = v; else delete next[k];
    if (Object.keys(next).length) it.layout.fontSlots = next; else delete it.layout.fontSlots;
  });
  const pick = (f: (v: SlotFont | undefined) => void) => (v: SlotFont | undefined) => { f(v); if (v && isCustomFontId(v.font)) record(v.font); };
  return (
    <div className="fl-interior">
      {missing.length > 0 && <p className="dialog-alert" role="alert">缺少自訂字體：{missing.map((m) => m.name).join('、')}。成品會改用後備字體，請重新匯入或替換。</p>}
      <SlotFontField label="正文" use="body" plain allowPinned onPinnedChange={setPinnedBody} value={bodyPin??(bodyValue ? { font: bodyValue } : undefined)} sample={sample} missingName={bodyValue ? project?.style.fontRefs?.[bodyValue]?.name : undefined} onChange={pick(setBody)} />
      <SlotFontField label="扉頁" use="titlePage" allowPinned value={l.fontSlots?.titlePage} sample={titleSample} missingName={project?.style.fontRefs?.[l.fontSlots?.titlePage?.font ?? '']?.name} onChange={pick((v) => setSlot('titlePage', v))} />
      <SlotFontField label="版權頁" use="colophon" allowPinned value={l.fontSlots?.colophon} sample={rightsSample} language={project?colophonLang(project):undefined} missingName={project?.style.fontRefs?.[l.fontSlots?.colophon?.font ?? '']?.name} onChange={pick((v) => setSlot('colophon', v))} />
    </div>
  );
}

/**
 * 字體：正文、標題用哪個角色（宋、黑、楷），各角色實際用哪套字，扉頁與版權頁另選，正文英文與括號內文字。
 * 原本分在「文字」「字體選擇」「標點與中英混排」三處，合成一組。
 */
function FontsFold({ layout: l, edit, set, children }: {
  layout: InteriorLayout; edit: ReturnType<typeof useEditInterior>;
  set: <K extends keyof InteriorLayout>(k: K, v: InteriorLayout[K]) => void; children?: ReactNode;
}) {
  const lang = bookLanguage(l);
  const project=useEditor(s=>s.project);
  const setFace = (key: keyof FontFaces, v: string) => edit(`layout.fontFaces.${key}`, (it) => {
    const next: FontFaces = { ...it.layout.fontFaces };
    if (v) next[key] = v; else delete next[key];
    if (Object.keys(next).length) it.layout.fontFaces = next; else delete it.layout.fontFaces;
  });
  const faceField=(role:'serif'|'sans'|'kai',group:FaceGroup)=>{
    const key: keyof FontFaces=group==='cjk'?role:`${role}Latin`;
    const stored=l.fontFaces?.[key];
    const pinned=parsePinnedBookFamily(stored);
    const current=pinned?.font??(stored?(isCustomFontId(stored)?stored:libraryFontByFamily(stored)?.id):undefined);
    // Retain the old role-specific choices plus the currently valid override.
    // Custom fonts already assigned remain visible; new custom fonts are chosen
    // through the existing PublishingFonts path, not these restricted fields.
    const allowed=[...new Set([...FONT_FACES.filter(f=>f.group===group&&f.roles.includes(role))
      .sort((a,b)=>Number(b.langs.includes(lang))-Number(a.langs.includes(lang)))
      .flatMap(f=>{const id=libraryFontByFamily(f.family)?.id;return id?[id]:[]}),...(current?[current]:[])])];
    const sample=group==='latin'?'The Art of the Book · ABC 123':lang==='ja'?'日本語の書物　出版':lang==='ko'?'한국의 책과 출판':lang==='zh-Hans'?'学术出版与正文排版':'學術出版與正文排印';
    return <SlotFontField label={FONT_LABEL[role]+(group==='cjk'?'（中日韓）':'（西文）')} use="body" plain defaultLabel="依書籍語言預設"
      value={pinned??(current?{font:current}:undefined)} allowPinned pinnedGroup={group} onPinnedChange={(v,g)=>{const family=pinnedBookFamily(v.font,v.onlinePin);if(family&&g===group)setFace(key,family);}} missingName={current?project?.style.fontRefs?.[current]?.name:undefined}
      sample={sample} preferredScript={group==='latin'?'latin':lang==='ja'?'ja':lang==='ko'?'ko':lang==='zh-Hans'?'hans':'hant'} allowedIds={allowed} allowCustom={false} onChange={v=>{
        if(!v){setFace(key,'');return;}
        const family=libraryFont(v.font)?.family;
        if(family&&allowed.includes(v.font)&&isFontFace(family,group))setFace(key,family);
      }}/>;
  };
  return (
    <Fold id="layout.fonts" title="字體" defaultOpen>
      <Segmented label="正文字體" value={l.bodyFont} options={(['serif', 'sans', 'kai'] as const).map((f) => [f, FONT_LABEL[f]])} onChange={(v) => set('bodyFont', v)} />
      <Segmented label="標題字體" value={l.headFont} options={(['serif', 'sans', 'kai'] as const).map((f) => [f, FONT_LABEL[f]])} onChange={(v) => set('headFont', v)} />
      <p className="field-label es-sub">從字體庫選字（覆蓋上面的角色）</p>
      <PublishingFonts layout={l} edit={edit} />
      <p className="field-label es-sub">各角色用哪套字</p>
      <p className="field-hint">上面選的是宋、黑、楷哪一個角色；這裡決定每個角色實際用哪套字。漢字、假名、諺文用左欄，西文字母與數字用右欄。</p>
      {(['serif', 'sans', 'kai'] as const).map((role) => (
        <div className="field-pair" key={role}>
          {faceField(role,'cjk')}
          {faceField(role,'latin')}
        </div>
      ))}
      <p className="field-label es-sub">混排</p>
      {children}
    </Fold>
  );
}

/**
 * 模板章首：章號與章名字號、章首插畫（預設、關閉或換成自己的圖，透明度、大小、位置），
 * 自訂圖片依插畫框的印刷尺寸算出有效解析度，低於 300 ppi 提醒。
 */
function OpeningSettings({ interior, size, target = 'chapter' }: { interior: Interior; size: { width: number; height: number }; target?: 'chapter'|'part' }) {
  const editInterior = useEditInterior();
  const l = interior.layout;
  const [busy, setBusy] = useState(false);
  if (!usesMasterOpening(l)) return null;
  const sizes = masterHeadSizes(l.template);
  const part = target === 'part';
  const key = part ? 'partArt' : 'art';
  if (part) return null;
  const art = l[key] ?? DEFAULT_OPENING_ART;
  const activeMode = art.mode;
  const hasArt = !!openingOf(l.template)?.art;
  const setArt = (patch: Partial<OpeningArt>) => editInterior(`layout.${key}`, (it) => { it.layout[key] = { ...(it.layout[key] ?? DEFAULT_OPENING_ART), ...patch }; });
  const img = art.imageId ? interior.images.find((i) => i.id === art.imageId) : undefined;
  const frame = openingArtFrame(l.template, size, art.scale);
  const ppi = img && frame ? artPPI(img, frame, art.fit) : null;
  const upload = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true);
    try {
      const im = await readInteriorImage(f);
      editInterior(`layout.${key}`, (it) => {
        it.images.push(im);
        it.layout[key] = { ...(it.layout[key] ?? DEFAULT_OPENING_ART), mode: 'custom', imageId: im.id };
      });
    } finally {
      setBusy(false);
    }
  };
  const artName = openingOf(l.template)?.art ?? '';
  return (
    <>
      {!part && <>
      {hasArt && <Segmented label="章首起排" value={l.chapterOpening ?? 'dedicated'} options={[['dedicated', '獨立章首頁'], ['inline', '章題與正文同頁']]} onChange={(v) => editInterior('layout.chapterOpening', (it) => { if (v === 'dedicated') delete it.layout.chapterOpening; else it.layout.chapterOpening = v; })} />}
      {hasArt && l.chapterOpening==='inline' && <p className="field-hint">同頁起排不使用獨立圖版；保留模板文字排印規則。</p>}
      <div className="field-pair">
        <NumberInput name="layout.chapterLabelSize" label="章號字號" unit="pt" value={l.chapterLabelSize ?? sizes.label} step={0.5} min={CHAPTER_SIZE.label.min} max={CHAPTER_SIZE.label.max}
          onChange={(v) => editInterior('layout.chapterLabelSize', (it) => { it.layout.chapterLabelSize = v; })} hint={`「第一章」；模板預設 ${sizes.label} pt`} />
        <NumberInput name="layout.chapterTitleSize" label="章名字號" unit="pt" value={l.chapterTitleSize ?? sizes.title} step={0.5} min={CHAPTER_SIZE.title.min} max={CHAPTER_SIZE.title.max}
          onChange={(v) => editInterior('layout.chapterTitleSize', (it) => { it.layout.chapterTitleSize = v; })} hint={`模板預設 ${sizes.title} pt`} />
      </div>
      {(l.chapterLabelSize !== undefined || l.chapterTitleSize !== undefined) && (
        <button type="button" className="btn btn-quiet btn-sm" onClick={() => editInterior('layout.chapterSize', (it) => { delete it.layout.chapterLabelSize; delete it.layout.chapterTitleSize; })}>字號恢復模板預設</button>
      )}
      </>}
      {hasArt && (part ? l.partIntro!=='same' : l.chapterOpening!=='inline') && (
        <>
          <Segmented<OpeningArt['mode']> label={part?'編首插畫':'章首插畫'} value={activeMode} options={[['default', '模板圖版'], ['custom', '自訂圖片'], ['off', '不用插畫']]} onChange={(v) => setArt({ mode: v })} />
          {art.mode === 'default' && <p className="note">模板預設圖版：{ARTS[artName]?.name ?? artName}，每章章首頁相同。</p>}
          {art.mode === 'custom' && (
            <>
              <Field name={`layout.${key}.image`} label="圖片" hint="PNG、JPG 或 SVG；SVG 保持向量，不轉點陣。也可以選圖片庫裡已有的圖。">
                {(id) => (
                  <div className="btn-row">
                    <select id={id} className="input select-compact" title={interior.images.find(i => i.id === art.imageId)?.name} value={art.imageId ?? ''} onChange={(e) => setArt({ imageId: e.target.value || undefined })}>
                      <option value="">（未選）</option>
                      {interior.images.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
                    </select>
                    <label className="btn btn-outline btn-sm">
                      {busy ? '讀取中…' : '上傳圖片'}
                      <input type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp" hidden onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = ''; }} />
                    </label>
                  </div>
                )}
              </Field>
              {!img && <p className="note is-warn">還沒選圖片，章首頁暫時用模板圖版。</p>}
              {img && frame && ppi !== null && (
                <p className={`note${ppi < 300 ? ' is-warn' : ''}`}>
                  {img.width} × {img.height} 像素印成約 {Math.round(frame.w)} × {Math.round(frame.h)} mm，約 {ppi} ppi
                  {ppi < 300 ? `。印刷建議 300 ppi 以上，請換至少 ${Math.ceil((frame.w / 25.4) * 300)} 像素寬的圖。` : '，足夠印刷。'}
                </p>
              )}
              <Segmented label="放法" value={art.fit} options={[['cover', '填滿裁切'], ['contain', '完整顯示']]} onChange={(v) => setArt({ fit: v })} />
            </>
          )}
          {activeMode !== 'off' && (
            <>
              <RangeInput name={`layout.${key}.opacity`} label="不透明度" value={art.opacity} min={10} max={100} onChange={(v) => setArt({ opacity: v })} />
              <RangeInput name={`layout.${key}.scale`} label="大小" value={art.scale} min={50} max={150} onChange={(v) => setArt({ scale: v })} />
              <RangeInput name={`layout.${key}.x`} label="左右位置" value={art.x} min={-50} max={50} onChange={(v) => setArt({ x: v })} />
              <RangeInput name={`layout.${key}.y`} label="上下位置" value={art.y} min={-50} max={50} onChange={(v) => setArt({ y: v })} />
            </>
          )}
          {l[key] && <button type="button" className="btn btn-quiet btn-sm" onClick={() => editInterior(`layout.${key}`, (it) => { delete it.layout[key]; })}>插畫恢復模板預設</button>}
        </>
      )}
    </>
  );
}

function Segmented<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <Field name={`layout.${label}`} label={label}>
      {() => (
        <div className="segmented segmented-wrap" role="radiogroup" aria-label={label}>
          {options.map(([v, text]) => (
            <button key={String(v)} type="button" role="radio" aria-checked={value === v} className="segment" onClick={() => onChange(v)}>{text}</button>
          ))}
        </div>
      )}
    </Field>
  );
}

const HEAD_OPTIONS: [HeadSource, string][] = [['book', '書名'], ['volume', '冊名'], ['part', '編名'], ['chapter', '章名'], ['section', '節名'], ['custom', '自訂文字'], ['none', '不要書眉']];
const FOLIO_MARKS: [string, string][] = [['|', '只有數字'], ['— | —', '— 12 —'], ['- | -', '- 12 -'], ['〔|〕', '〔12〕'], ['第 | 頁', '第 12 頁']];

function SelectField<T extends string>({ name, label, value, options, onChange }: { name: string; label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <Field name={name} label={label}>
      {(id) => (
        <select id={id} className="input" value={value} onChange={(e) => onChange(e.target.value as T)}>
          {options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
        </select>
      )}
    </Field>
  );
}

function Toggle({ label, checked, onChange, hint, disabled }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: ReactNode; disabled?: boolean }) {
  return (
    <div className="toggle-field">
      <label className="toggle">
        <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
        {label}
      </label>
      {hint && <p className="field-hint">{hint}</p>}
    </div>
  );
}

const SWITCH_HINT: Record<MasterSwitchMode, string> = {
  inherit: '換模板後，你選過的章首、目錄等樣式照舊；沒選過的跟著新模板。',
  keep: '換模板後，目前生效的編首、章首等樣式（包括舊設定帶來的）一律固定；仍用「母版設計」的部分換成新模板的設計。',
  reset: '換模板後，清除全書、分冊與單章的樣式設定，全部用新模板預設（樣式庫保留）。',
};

/** 自動整理標點的修改預覽：關閉時預覽打開後會改哪些地方，開啟時列出目前改了哪些地方；按「關閉」或復原即撤銷（稿件本身從來不改）。 */
function PunctPreview({ project, interior, volume }: { project: Project; interior: Interior; volume: number }) {
  const [open, setOpen] = useState(false);
  const layout = useMemo(() => ({ ...interior.layout, manuscriptMode: 'standard' as const, punct: true, quotes: interior.layout.quotes, chapterNumbering: 'none' as const, headingNumbers: false }), [interior.layout]);
  const diffs = useSourceDiffs(project, interior, volume, layout, open);
  return (
    <details className="field" onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
      <summary className="link-btn">{interior.layout.manuscriptMode !== 'faithful' && interior.layout.manuscriptMode && interior.layout.punct ? '查看標點整理改了哪些地方' : '預覽：打開自動整理標點會改哪些地方'}</summary>
      {open && <SourceDiffList diffs={diffs} />}
    </details>
  );
}

/** 換版式模板：配色保留；依「換模板時的正文樣式」決定保留、固定或重設自訂樣式。 */
function applyTemplate(it: Interior, id: string, switchMode: MasterSwitchMode) {
  // 固定目前樣式要在換版式之前解析（舊母版的編首、章首設定會隨版式重建而消失）
  if (switchMode === 'keep') switchMasterStyles(it, 'keep');
  const cs = switchMode === 'reset' ? undefined : it.layout.chapterStyle, { palette, accentColor, accentColor2, paperColor } = it.layout;
  const { manuscriptMode, normalizeWhitespace, punct, quotes, autospace } = it.layout;
  it.layout = { ...layoutFor(id, it.layout.script), direction: it.layout.direction, manuscriptMode: manuscriptMode ?? 'faithful', normalizeWhitespace, punct, quotes, autospace, ...(cs ? { chapterStyle: cs } : {}), ...(palette ? { palette } : {}), ...(accentColor ? { accentColor } : {}), ...(accentColor2 ? { accentColor2 } : {}), ...(paperColor ? { paperColor } : {}) };
  if (switchMode === 'reset') switchMasterStyles(it, 'reset');
  // 文獻再版：換模板不能把標點整理與自動編號帶回來
  if (isReprint(it)) applyEdition(it, 'reprint');
}

function DesignPanel({ project, interior, volume, ts, part }: { project: Project; interior: Interior; volume: number; ts: Typeset; part: 'templates' | 'palette' | 'type' }) {
  const editInterior = useEditInterior();
  const edit = useEditor((s) => s.edit);
  const l = interior.layout;
  const [switchMode, setSwitchMode] = useState<MasterSwitchMode>('inherit');
  const spec = project.volumes[volume]!.spec;
  const set = <K extends keyof InteriorLayout>(k: K, v: InteriorLayout[K]) => editInterior(`layout.${k}`, (it) => { it.layout[k] = v; touchSourceSetting(it, k); });
  const size = { width: spec.trimWidth, height: spec.trimHeight };
  const textW = spec.trimWidth - l.marginInner - l.marginOuter;
  const textH = spec.trimHeight - l.marginTop - l.marginBottom;
  const vertical = isVertical(l);
  const charMm = (l.fontSize * 25.4) / 72;
  // 直排：行長是版心高（分兩欄時上下各一半），行數由版心寬決定
  const lineLen = vertical ? textH : textW;
  const colW = l.columns === 2 ? (lineLen - masterColumnGap(l)) / 2 : lineLen;
  const perLine = Math.floor(colW / charMm);
  const lines = Math.floor((vertical ? textW : textH) / (charMm * l.leading));
  const tpl = interiorTemplate(l.template);
  const differs = (Object.keys(tpl.defaults) as (keyof typeof tpl.defaults)[]).some((k) => k !== 'direction' && tpl.defaults[k] !== l[k]);
  return (
    <>
      {part === 'templates' && (
      <fieldset className="group">
        <legend className="group-title">版式模板</legend>
        <TemplatePicker layout={l} size={size} differs={differs}
          onPick={(id) => editInterior('template', (it) => { applyTemplate(it, id, switchMode); if (id === GUJI_TEMPLATE) Object.assign(it.layout, gujiLayoutPatch(it.layout.guji ?? DEFAULT_GUJI, size)); })}
          onReset={() => editInterior('template', (it) => { it.layout = { ...layoutFor(l.template, l.script), direction: l.direction, manuscriptMode: l.manuscriptMode ?? 'faithful', normalizeWhitespace: l.normalizeWhitespace, punct: l.punct, quotes: l.quotes, autospace: l.autospace, ...(l.paperColor ? { paperColor: l.paperColor } : {}) }; if (isReprint(it)) applyEdition(it, 'reprint'); })}
          onTrim={(W, H) => edit('spec.trim', (p) => { p.volumes.forEach((v) => { v.spec.trimWidth = W; v.spec.trimHeight = H; }); })} />
        <Segmented label="換模板時的正文樣式" value={switchMode} options={[['inherit', '保留自訂'], ['keep', '固定目前樣式'], ['reset', '全部重設']]} onChange={setSwitchMode} />
        <p className="field-hint">{SWITCH_HINT[switchMode]}</p>
      </fieldset>
      )}
      {part === 'templates' && l.template === GUJI_TEMPLATE && (
        <GujiPanel layout={l} size={size} onChange={(patch) => editInterior('layout.guji', (it) => { Object.assign(it.layout, patch); })} />
      )}
      {part === 'palette' && (<>
      <fieldset className="group">
        <legend className="group-title">正文主色與強調色</legend>
        <PaletteRow layout={l} onColors={(c) => editInterior('layout.palette', (it) => { delete it.layout.palette; delete it.layout.accentColor; delete it.layout.accentColor2; Object.assign(it.layout, Object.fromEntries(Object.entries(c).filter(([, v]) => v))); })} />
      </fieldset>
      <fieldset className="group">
        <legend className="group-title">紙張底色</legend>
        <div className="ip-paper-options" role="group" aria-label="紙張底色預設">
          {PAPER_COLORS.map(p => <button key={p.color} type="button" className="btn btn-outline ip-paper-option" aria-pressed={paperColorOf(l) === p.color} onClick={() => set('paperColor', p.color)}><span className="ip-paper-swatch" style={{ backgroundColor: p.color }} aria-hidden="true" />{p.name}</button>)}
        </div>
        <div className="ui-color-section">
          <div className="ui-color-section-head"><span>自訂紙色</span><button type="button" className="btn btn-quiet btn-sm" onClick={() => editInterior('layout.paperColor', it => { delete it.layout.paperColor; })}>恢復預設</button></div>
          <ColorControl label="自訂紙張底色" value={paperColorOf(l)} onChange={v => set('paperColor', v)} />
        </div>
        <p className="field-hint">全書各冊共用紙色，與正文主色分開設定。預覽與 PDF 預設保留紙色；使用有色實體紙張交印時，可在正文輸出取消紙色。EPUB 由閱讀器控制底色。</p>
      </fieldset>
      </>)}
      {part === 'type' && (<>
      <fieldset className="group">
        <legend className="group-title">文字</legend>
        <Segmented label="排列方向" value={l.direction} options={[['horizontal', '橫排'], ['vertical', '直排']]} onChange={(v) => set('direction', v)} />
        {vertical && <p className="field-hint ip-dir-hint">直排由上而下、由右而左，書口在左、向右翻，奇數頁在左手邊；原稿引號保持不變，一兩位數字直立合字，圖片不旋轉。</p>}
        <SelectField name="layout.language" label="書籍語言" value={bookLanguage(l)} options={BOOK_LANGUAGES.map((x) => [x.id, x.name])}
          onChange={(v) => editInterior('layout.language', (it) => applyBookLanguage(it, v))} />
        <SelectField name="layout.language2" label="副語言（雙語標題、雙語目錄）" value={l.language2 ?? ''} options={[['', '無'], ...BOOK_LANGUAGES.filter((x) => x.id !== bookLanguage(l)).map((x): [string, string] => [x.id, x.name])]}
          onChange={(v) => editInterior('layout.language2', (it) => { if (v) it.layout.language2 = v as BookLanguage; else delete it.layout.language2; })} />
        <p className="field-hint">書籍語言決定斷行與連字規則、目錄與圖表的預設字樣和預設字體。原稿文字不會被翻譯，副語言只顯示你填寫的內容。</p>
        {(() => {
          const t = scriptTypography(bookLanguage(l));
          if (t.family === 'cjk') return null;
          return <p className="field-hint ip-script-hint" data-status={t.status}>
            {l.direction === 'vertical' ? '這種文字不能直排，排版時一律橫排。' : ''}
            {t.dir === 'rtl' ? '由右至左：整頁版心、書眉、頁碼、注釋與目錄左右鏡像。' : ''}
            實際行距 {effectiveLeading(l.leading, bookLanguage(l))} 倍（依文字系統調整）。
            {t.status === 'experimental' ? `實驗性支援${t.limits.length ? '：' + t.limits.join(' ') : '。'}` : ''}
          </p>;
        })()}
        {!bookLanguage(l).startsWith('zh') && <Segmented label="正文漢字字形" value={l.script} options={[['sc', '簡體'], ['tc', '繁體']]} onChange={(v) => editInterior('script', (it) => { it.layout.script = v; })} />}
        <div className="field-pair">
          <NumberInput name="layout.fontSize" label="字號" unit="pt" value={l.fontSize} step={0.5} min={LAYOUT_RANGE.fontSize.min} max={l.template === GUJI_TEMPLATE ? GUJI_MAX_FONT : LAYOUT_RANGE.fontSize.max} onChange={(v) => set('fontSize', v)} />
          <NumberInput name="layout.leading" label="行距" unit="倍" value={l.leading} step={0.05} min={LAYOUT_RANGE.leading.min} max={LAYOUT_RANGE.leading.max} onChange={(v) => set('leading', Math.round(v * 100) / 100)} />
        </div>
        <Toggle label="兩端對齊" checked={l.justify} onChange={(v) => set('justify', v)} />
        <Toggle label="段首縮排兩字" checked={l.indent} onChange={(v) => set('indent', v)} />
      </fieldset>
      <FontsFold layout={l} edit={editInterior} set={set}>
        <Segmented label="正文英文字體" value={l.latinFont} options={[['match', l.bodyFont === 'sans' ? 'Noto Sans' : 'Noto Serif'], ['cjk', '用中文字體自帶的']]} onChange={(v) => set('latinFont', v)} />
        <Segmented label="括號內文字" value={l.parenFont} options={[['none', '不換字體'], ...(['kai', 'serif', 'sans'] as const).map((f): [typeof f, string] => [f, FONT_LABEL[f]])]} onChange={(v) => set('parenFont', v)} />
        {l.parenFont !== 'none' && (
          <NumberInput name="layout.parenScale" label="括號內字號" unit="倍" value={l.parenScale} step={0.05} min={0.7} max={1.2} onChange={(v) => set('parenScale', Math.round(v * 100) / 100)} hint="全形括號（）裡的文字換成上面選的字體與大小，括號本身照正文字體" />
        )}
      </FontsFold>
      <fieldset className="group">
        <legend className="group-title">版心</legend>
        <Segmented label="欄數" value={l.columns} options={[[1, '單欄'], [2, vertical ? '上下兩欄' : '雙欄']]} onChange={(v) => editInterior('layout.columns', it => { it.layout.columns=v; })} />
        {l.columns === 2 && <Toggle label="欄間分隔線" checked={l.columnRule === true} onChange={(v) => set('columnRule', v)} hint="預設關閉；開啟時僅在兩欄皆有內容時顯示，跨欄圖表及空欄不畫線。" />}
        {l.columns === 2 && !vertical && <Toggle label="章末雙欄平衡" checked={l.balanceLastColumns === true} onChange={(v) => set('balanceLastColumns', v)} hint={`預設關閉；僅平衡符合條件的普通正文末頁，保留注釋、圖表、側欄及特殊頁的原排版。`} />}
        <div className="field-pair">
          <NumberInput name="layout.marginTop" label="天頭" value={l.marginTop} min={LAYOUT_RANGE.margin.min} max={LAYOUT_RANGE.margin.max} onChange={(v) => set('marginTop', v)} />
          <NumberInput name="layout.marginBottom" label="地腳" value={l.marginBottom} min={LAYOUT_RANGE.margin.min} max={LAYOUT_RANGE.margin.max} onChange={(v) => set('marginBottom', v)} />
          <NumberInput name="layout.marginInner" label="訂口" value={l.marginInner} min={LAYOUT_RANGE.margin.min} max={LAYOUT_RANGE.margin.max} onChange={(v) => set('marginInner', v)} hint="靠書脊一側" />
          <NumberInput name="layout.marginOuter" label="切口" value={l.marginOuter} min={LAYOUT_RANGE.margin.min} max={LAYOUT_RANGE.margin.max} onChange={(v) => set('marginOuter', v)} />
        </div>
        <dl className="readout">
          <dt>開本</dt><dd className="num">{spec.trimWidth} × {spec.trimHeight} mm（<a href={routeHref(projectRoute(project.id, 'info', 'spec'))}>在出版資訊修改{project.volumes.length > 1 ? `${volumeName(project, volume)}的` : ''}開本</a>）</dd>
          <dt>版心</dt><dd className="num">{textW.toFixed(1)} × {textH.toFixed(1)} mm</dd>
          <dt>字數</dt><dd className="num">每行約 {perLine} 字{l.columns === 2 ? '（每欄）' : ''} × 每頁約 {lines} 行{vertical ? '（直行）' : ''}</dd>
        </dl>
      </fieldset>
      <Fold id="layout.punct" title="標點與中英混排" defaultOpen={editionMode(interior) !== 'standard'}>
        <Segmented label="原稿排印模式" value={l.manuscriptMode ?? 'faithful'} options={[["faithful", "忠實原稿"], ["standard", "標準出版"], ["smart", "智能整理"]]} onChange={(mode) => editInterior('layout.manuscriptMode', (it) => {
          it.layout.manuscriptMode = mode;
          if (mode === 'standard') { it.layout.punct = false; it.layout.normalizeWhitespace = false; }
          if (mode === 'smart') { it.layout.punct = true; it.layout.normalizeWhitespace = true; touchSourceSetting(it, 'punct'); }
        })} />
        <p className="field-hint">忠實原稿保留文字與空白；標準出版由你獨立選擇整理功能；智能整理預設開啟標點與空白整理。所有整理只作用於排版副本。</p>
        {isReprint(interior) && <p className="note">文獻再版：自動整理標點已關閉，原文標點、引號與符號照錄。打開任何一項會改字的整理，出版模式會改成「自訂」。</p>}
        <PunctPreview project={project} interior={interior} volume={volume} />
        <Toggle label="自動整理標點" checked={!!l.manuscriptMode && l.manuscriptMode !== 'faithful' && l.punct} disabled={!l.manuscriptMode || l.manuscriptMode === 'faithful'} onChange={(v) => set('punct', v)}
          hint={<>整理標點與引號，不會自行整理原稿空白。{l.manuscriptMode !== 'faithful' && l.punct && ts.fresh && ts.fixes > 0 && <strong className="num">{project.volumes.length > 1 ? volumeName(project, volume) : '本書'}共整理 {ts.fixes} 處。</strong>}</>} />
        {l.manuscriptMode && l.manuscriptMode !== 'faithful' && l.punct && (
          <Segmented label="引號" value={l.quotes} options={[['auto', l.script === 'tc' ? '依字形（「」）' : '依字形（“”）'], ['corner', '「直角」'], ['curly', '“彎引號”'], ['keep', '不改']]} onChange={(v) => set('quotes', v)} />
        )}
        <Toggle label="空白規範化" checked={!!l.manuscriptMode && l.manuscriptMode !== 'faithful' && l.normalizeWhitespace === true} disabled={!l.manuscriptMode || l.manuscriptMode === 'faithful'} onChange={(v) => set('normalizeWhitespace', v)} hint="僅在排版副本整理普通空格與定位字元；全形及不換行空格會保留。" />
        <Toggle label="中英文之間自動加間距" checked={l.autospace} onChange={(v) => set('autospace', v)} hint="以視覺間距排版，不刪除或替換稿件已有的空格。" />
        <Toggle label="英文長詞行尾斷字" checked={l.hyphenate !== false} onChange={(v) => editInterior('layout.hyphenate', (it) => { if (v) delete it.layout.hyphenate; else it.layout.hyphenate = false; })} hint="七個字母以上的英文詞在行尾可加連字號斷開，兩端對齊時不會把整行字距撐開；直排不適用。" />
      </Fold>
      </>)}
    </>
  );
}

// ---------- 章節 ----------

function ChaptersPanel({ project, interior, volume }: { project: Project; interior: Interior; volume: number }) {
  const editInterior = useEditInterior();
  const l = interior.layout;
  const spec = project.volumes[volume]!.spec;
  const set = <K extends keyof InteriorLayout>(k: K, v: InteriorLayout[K]) => editInterior(`layout.${k}`, (it) => { it.layout[k] = v; touchSourceSetting(it, k); });
  const size = { width: spec.trimWidth, height: spec.trimHeight };
  const vertical = isVertical(l);
  const hasParts = interior.chapters.some((c) => chapterRole(c, rolesOf(interior)) === 'part');
  return (
    <>
      <p className="ip-sec-title">章與編</p>
      <EditorialStylePicker project={project} interior={interior} kind="chapter" size={size} edit={editInterior} title="章首" defaultOpen
        hint="12 款章首，縮圖是用目前母版、開本與語言真的排出來的。可以全書套用，也可以只改一冊或一章。"
        lead={<>
          <Toggle label={`每章從奇數頁（${vertical ? '左頁' : '右頁'}）開始`} checked={l.chapterRecto} onChange={(v) => set('chapterRecto', v)} hint="前一章結束在奇數頁時，自動插入空白頁" />
          <SelectField name="layout.chapterFolio" label="章首頁印頁碼" value={l.chapterFolio === undefined ? 'auto' : l.chapterFolio ? 'on' : 'off'} options={[['auto', '自動（頁碼在上方時不印，在下方照印）'], ['on', '印'], ['off', '不印（照樣計頁，目錄頁碼不變）']]} onChange={(v) => editInterior('layout.chapterFolio', (it) => { if (v === 'auto') delete it.layout.chapterFolio; else it.layout.chapterFolio = v === 'on'; })} />
          {((usesMasterOpening(l) && l.chapterOpening!=='inline') || (l.chapterStyle && l.direction !== 'vertical' && chapterStyleDedicated(l.chapterStyle))) && <Toggle label="獨立章首頁後的正文從奇數頁開始" checked={!!l.chapterTextRecto} onChange={(v) => editInterior('layout.chapterTextRecto', (it) => { if(v) it.layout.chapterTextRecto=true; else delete it.layout.chapterTextRecto; })} hint="需要時插入空白頁；對頁圖文仍依原有物理頁序" />}
        </>}
        after={<ChapterStyleSettings interior={interior} size={size} edit={editInterior} hidePicker>
          <OpeningSettings interior={interior} size={size} />
        </ChapterStyleSettings>} />
      <EditorialStylePicker project={project} interior={interior} kind="part" size={size} edit={editInterior} title="編首頁"
        lead={<>
          <p className="field-hint">{hasParts ? '書裡有編（第一編、Part I 等），編首頁照下面的設定排。' : '書裡還沒有編。一級標題寫「第一編」「第一篇」「Part I」會自動當成編，也可在稿件管理的書籍結構手動指定。'}</p>
          <SelectField name="layout.partRecto" label="編首頁起排" value={l.partRecto === undefined ? 'inherit' : l.partRecto ? 'recto' : 'flow'} options={[["inherit", "沿用章首頁設定"], ["recto", "從奇數頁開始"], ["flow", "接續前頁"]]} onChange={(v) => editInterior('layout.partRecto', (it) => { if(v==='inherit') delete it.layout.partRecto; else it.layout.partRecto=v==='recto'; })} />
          <Segmented label="編首語（編名後的文字）" value={l.partIntro ?? 'next'} options={[['next', '另起一頁'], ['same', '與編名同頁']]} onChange={(v) => editInterior('layout.partIntro', (it) => { it.layout.partIntro = v; })} />
          <Toggle label="編首頁印頁碼" checked={!!l.partFolio} hint="不印時照樣計入頁碼；編首頁不印書眉" onChange={(v) => editInterior('layout.partFolio', (it) => { if (v) it.layout.partFolio = true; else delete it.layout.partFolio; })} />
        </>} />
      <NumberingFold project={project} interior={interior} edit={editInterior}>
        <Toggle label="小標自動編號" checked={l.headingNumbers} onChange={(v) => set('headingNumbers', v)} hint={l.chapterNumbering === 'cn' ? '第一節、一、（一）' : '1.1、1.1.1'} />
      </NumberingFold>
      <p className="ip-sec-title">標題與內文</p>
      <EditorialStylePicker project={project} interior={interior} kind="section" size={size} edit={editInterior} title="節標題" hint="二級標題（##）。選「母版設計」沿用母版自己的節標題。" />
      <EditorialStylePicker project={project} interior={interior} kind="subhead" size={size} edit={editInterior} title="次級標題" hint="三、四級標題（###、####）。" />
      <EditorialStylePicker project={project} interior={interior} kind="paragraph" size={size} edit={editInterior} title="引文" hint="以「>」開頭的引文段落。" />
      <EditorialStylePicker project={project} interior={interior} kind="character" size={size} edit={editInterior} title="強調" hint="以 *星號* 標起來的強調文字。" />
      <EditorialStylePicker project={project} interior={interior} kind="object" size={size} edit={editInterior} title="表格" />
      <Fold id="layout.chapters" title="注釋與圖">
        <Segmented label="注釋" value={l.noteNumbering} options={[['page', '頁下 ①②'], ['chapter', '頁下 1 2 3'], ['endnote', '章末尾注']]} onChange={(v) => set('noteNumbering', v)} />
        <Toggle label="放不下的圖移到下一欄，文字先補位" checked={l.floatFigures} onChange={(v) => set('floatFigures', v)} />
      </Fold>
      <StyleLibraryFold interior={interior} edit={editInterior} />
    </>
  );
}

// ---------- 書前與頁碼 ----------

/** 贈書頁：開關、留白手寫或印好贈言、位置與內容。關掉時保留已填的文字。 */
function PresentationFields({ interior }: { interior: Interior }) {
  const editInterior = useEditInterior();
  const defaults: PresentationPage = { on: false, mode: 'custom', place: 'first', recipientMode: 'none', presentationFont: 'auto' };
  const g: PresentationPage = interior.front.presentation ?? defaults;
  const L = PRESENTATION_LABELS[presentationLang(interior.layout)];
  const setG = (key: string, patch: Partial<PresentationPage>) => editInterior(`front.presentation.${key}`, (it) => {
    const previous = it.front.presentation ?? defaults;
    const migrate: Partial<PresentationPage> = previous.mode === 'printed' && patch.on !== false ? { mode: 'custom', recipientMode: 'print', presentationFont: 'inherit' } : {};
    const next: PresentationPage = { ...previous, ...migrate, ...patch };
    for (const k of ['recipient', 'message', 'giver', 'date'] as const) if (!next[k]) delete next[k];
    it.front.presentation = next;
  });
  const recipientMode = g.recipientMode ?? 'print';
  return (
    <>
      <Toggle label="啟用贈書頁" checked={g.on} onChange={(v) => setG('on', { on: v })} hint="獨立奇數頁，背面留白、不印頁碼；多佔一張紙（兩頁），書脊寬度會跟著重算" />
      {g.on && (
        <>
          <Segmented label="贈書頁內容" value={g.mode === 'blank' ? 'blank' : 'custom'} options={[['blank', '傳統手寫格線'], ['custom', '自訂／混合贈書頁']]} onChange={(v) => setG('mode', { mode: v, ...(v === 'custom' && g.mode === 'blank' ? { recipientMode: g.recipientMode ?? 'none', presentationFont: g.presentationFont ?? 'auto' } : {}) })} />
          <Segmented label="贈書頁位置" value={g.place} options={[['first', '全書第一頁'], ['after-title', '版權頁之後、目錄之前']]} onChange={(v) => setG('place', { place: v })} />
          <SelectField name="front.presentation.font" label="贈書頁字體" value={g.presentationFont ?? (g.mode === 'custom' ? 'auto' : 'inherit')} options={PRESENTATION_FONTS} onChange={(v) => setG('presentationFont', { presentationFont: v })} />
          {g.mode === 'blank'
            ? <>
              <Segmented label="手寫頁樣式" value={g.blankStyle ?? 'labeled'} options={[['labeled', `印「${L.to}」等字`], ['lines', '只有格線'], ['name', '只留名字線']]} onChange={(v) => setG('blankStyle', { blankStyle: v })} />
              <p className="note">{(g.blankStyle ?? 'labeled') === 'labeled'
                ? <>印出「{L.labelFirst ? `${L.to}＿＿＿` : `＿＿＿${L.to}`}」、三行書寫格線、「{L.labelFirst ? `${L.from}＿＿＿` : `＿＿＿${L.from}`}」與日期欄，留給贈書人手寫。</>
                : g.blankStyle === 'lines'
                  ? <>名字線、三行格線、落款線與日期線，一個字都不印，贈書人自己寫。</>
                  : <>整頁只有一條空白名字線，不印任何字，贈書人寫上受贈人的名字。</>}
                只排進紙本；固定版式 PDF 與 EPUB 不收錄。</p>
            </>
            : <>
              <SelectField name="front.presentation.recipientMode" label="受贈人姓名方式" value={recipientMode} options={[['print', '印刷姓名（選填）'], ['hand', '預留手寫空間'], ['none', '不顯示受贈人']]} onChange={(v) => setG('recipientMode', { recipientMode: v })} />
              {recipientMode === 'print' && <TextInput name="front.presentation.recipient" label="受贈人（選填）" value={g.recipient ?? ''} onChange={(v) => setG('recipient', { recipient: v })} placeholder="例如：王明遠先生" />}
              {recipientMode !== 'none' && <TextInput name="front.presentation.recipientHonorific" label="受贈敬語（留空不印）" value={g.recipientHonorific ?? L.to} onChange={(v) => setG('recipientHonorific', { recipientHonorific: v })} />}
              {(recipientMode === 'hand' || g.giverHand || g.dateHand) && <>
                <SelectField name="front.presentation.handLength" label="手寫預留長度" value={String(g.handLength ?? 8)} options={['4','6','8','12'].map((v): [string,string] => [v, v + ' 個字寬'])} onChange={(v) => setG('handLength', { handLength: Number(v) as PresentationPage['handLength'] })} />
                <Toggle label="印刷手寫輔助線" checked={!!g.handGuide} onChange={(v) => setG('handGuide', { handGuide: v })} hint="預設不印線；啟用時線條屬於正式印刷內容。" />
              </>}
              <TextArea name="front.presentation.message" label="贈言" value={g.message ?? ''} onChange={(v) => setG('message', { message: v })} rows={3} hint="選填；一行一句" />
              <Toggle label="贈書人留白手寫" checked={!!g.giverHand} onChange={(v) => setG('giverHand', { giverHand: v })} />
              {!g.giverHand && <TextInput name="front.presentation.giver" label="贈書人（選填）" value={g.giver ?? ''} onChange={(v) => setG('giver', { giver: v })} />}
              <TextInput name="front.presentation.giverHonorific" label="贈書敬語（留空不印）" value={g.giverHonorific ?? L.from} onChange={(v) => setG('giverHonorific', { giverHonorific: v })} />
              <Toggle label="日期留白手寫" checked={!!g.dateHand} onChange={(v) => setG('dateHand', { dateHand: v })} />
              {!g.dateHand && <TextInput name="front.presentation.date" label="日期（選填）" value={g.date ?? ''} onChange={(v) => setG('date', { date: v })} placeholder="例如：二〇二六年冬" />}
              <p className="note">自訂模式即使全部留空，也保留紙本及固定版式 PDF 的贈書頁；EPUB 只收錄實際印刷文字，不收手寫空間。舊版印好贈言設定首次編輯時自動轉換。</p>
            </>}
        </>
      )}
    </>
  );
}

function PagesPanel({ project, interior, volume, ts }: { project: Project; interior: Interior; volume: number; ts: Typeset }) {
  const editInterior = useEditInterior();
  const edit = useEditor((s) => s.edit);
  const f = interior.front;
  const l = interior.layout;
  const set = <K extends keyof InteriorLayout>(k: K, v: InteriorLayout[K]) => editInterior(`layout.${k}`, (it) => { it.layout[k] = v; touchSourceSetting(it, k); });
  const r = ts.result;
  const multi = project.volumes.length > 1;
  const spec = project.volumes[volume]!.spec;
  const total = r?.pages.length ?? 0;
  const even = total + (total % 2);
  // 字數要掃過全書原文，只在稿件改動時重算
  const perVolume = useMemo(() => project.volumes.map((_, i) => volumeChapters(interior, i).reduce((n, c) => n + wordCount(c.md), 0)), [interior, project.volumes]);
  const words = perVolume.reduce((n, w) => n + w, 0);
  const volWords = perVolume[volume] ?? 0;
  const script = interior.layout.script;
  const allTyped = project.volumes.every((_, i) => ts.totals[i]);
  const writeWords = () =>
    edit('content.colophon.wordCount', (p) => {
      p.content.colophon.wordCount = thousandWords(words, script);
      const current = p.volumes[volume]!;
      // 曾經分冊的書稿仍優先讀本冊字數，寫入時同步更新。
      if (multi || current.wordCount !== undefined) current.wordCount = thousandWords(volWords, script);
    });
  /** 各冊字數寫入版權頁（頁數已由排版自動寫入開本）。 */
  const writeAll = () =>
    edit('volumes.stats', (p) => {
      p.content.colophon.wordCount = thousandWords(words, script);
      p.volumes.forEach((v, i) => { v.wordCount = thousandWords(perVolume[i] ?? 0, script); });
    });
  const written = multi && project.volumes.every((v, i) => v.wordCount === thousandWords(perVolume[i] ?? 0, script));
  const setFront = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => editInterior(`front.${k}`, (it) => { it.front[k] = v; });


  return (
    <>
      <fieldset className="group">
        <legend className="group-title">書前頁</legend>
        <PresentationFields interior={interior} />
        <Toggle label="半扉頁" checked={f.halfTitle === true} onChange={(v) => setFront('halfTitle', v)} hint="僅列主書名；獨立奇數頁，背面留白" />
        <TextInput name="front.seriesTitle" label="叢書扉頁名稱（選填）" value={f.seriesTitle ?? ''} onChange={(v) => setFront('seriesTitle', v)} placeholder={project.content.seriesName?.trim() || '留空則用出版資訊的叢書名'} />
        {multi && <Toggle label="獨立分冊扉頁" checked={f.volumeTitlePage === true} onChange={(v) => setFront('volumeTitlePage', v)} hint="使用現有分冊名稱；沒有分冊名稱時不新增頁面" />}
        <Toggle label="正扉頁" checked={f.titlePage} onChange={(v) => setFront('titlePage', v)} hint="書名、作者與出版社取自出版資訊" />
        <Toggle label="版權頁" checked={f.colophon} onChange={(v) => setFront('colophon', v)} hint="與封面共用同一張版權頁，內容在出版資訊的「版權頁」填寫" />
        <Toggle label="目錄" checked={f.toc} onChange={(v) => setFront('toc', v)} />
        <Toggle label="圖目錄" checked={f.lof === true} onChange={(v) => setFront('lof', v)} hint="列出有圖說的圖與頁碼，排在目錄之後；沒有圖時不排。" />
        {f.lof && <TocNameInput kind="lof" name="front.lofTitle" label="圖目錄標題" value={f.lofTitle ?? termsOf(interior.layout).lof} lang={bookLanguage(interior.layout)} onChange={(v) => setFront('lofTitle', v)} />}
        <Toggle label="表目錄" checked={f.lot === true} onChange={(v) => setFront('lot', v)} hint="列出有表題的表格與頁碼，排在目錄之後；沒有表時不排。" />
        {f.lot && <TocNameInput kind="lot" name="front.lotTitle" label="表目錄標題" value={f.lotTitle ?? termsOf(interior.layout).lot} lang={bookLanguage(interior.layout)} onChange={(v) => setFront('lotTitle', v)} />}
        {(f.toc || f.lof || f.lot || (multi && f.setToc !== 'off')) && (
          <Toggle label="目錄標題疏排" checked={f.tocTitleSpaced === true} onChange={(v) => setFront('tocTitleSpaced', v)} hint="兩字標題字間空一字（目　次），三字空半字；古籍常見排法。只改版面字距，PDF 書籤與 EPUB 仍是原字。" />
        )}
        {multi && <Segmented label="總目錄" value={f.setToc} options={[['off', '不排'], ['first', `只排在${volumeName(project, 0)}`], ['every', '每冊都排']]} onChange={(v) => setFront('setToc', v)} />}
        <p className="note">頁碼：扉頁、版權頁、目錄與書前章節（序、前言）用羅馬數字 i、ii、iii；正文與書後從下面設定的頁碼起算，正文第一頁一定在奇數頁（{isRightBound(interior.layout) ? '右翻書在左手邊' : '右手邊'}）。</p>
      </fieldset>
      <fieldset className="group">
        <legend className="group-title">空白紙</legend>
        <Toggle label="書前空白紙" checked={f.frontLeaf !== false} onChange={(v) => setFront('frontLeaf', v)}
          hint={presentationActive(f.presentation, 'print')
            ? '已開贈書頁，書前不再另加空白紙；關掉贈書頁後才會加。'
            : '翻開封面先見一整張空白紙（兩頁），可以手寫贈言，再接扉頁。這兩頁不印頁碼，書前頁碼照舊從扉頁起算。書脊寬度跟著多算一張紙；開了贈書頁時不加；只加在印刷版，電子 PDF 與 EPUB 不加。'} />
        <Toggle label="書末空白紙" checked={f.endLeaf !== false} onChange={(v) => setFront('endLeaf', v)}
          hint="在全書最後一頁之後留一整張空白紙（兩頁），翻到最後不會直接碰到封底。最後一頁落在奇數頁時先補背面，再加這一張。書脊寬度跟著多算一張紙；只加在印刷版，電子 PDF 與 EPUB 不加。" />
      </fieldset>
      {f.toc || (multi && f.setToc !== 'off') ? (
        <EditorialStylePicker project={project} interior={interior} kind="toc" size={{ width: spec.trimWidth, height: spec.trimHeight }} edit={editInterior} title="目錄" defaultOpen
          hint="12 款目錄，縮圖用目前母版與開本真的排出來。分冊目錄與總目錄可以各用一款；也可以只改引導線、頁碼位置、欄數或開啟雙語目錄。"
          lead={<>
            {f.toc && <>
              <TocNameInput kind="toc" name="front.tocTitle" label="目錄標題" value={f.tocTitle} lang={bookLanguage(interior.layout)} onChange={(v) => setFront('tocTitle', v)} />
              <Segmented label="目錄收錄到" value={f.tocDepth} options={[[1, '只有章名'], [2, '到節（##）'], [3, '到小節（###）']]} onChange={(v) => setFront('tocDepth', v)} />
              <Toggle label="目錄顯示編首語" checked={f.tocPartIntro === true} onChange={(v) => setFront('tocPartIntro', v)} hint="編首語不佔節號；獨立於收錄深度。" />
              <Toggle label="目錄章名加粗" checked={f.tocChapterBold !== false} onChange={(v) => setFront('tocChapterBold', v)} />
              <Toggle label="目錄顯示編頁碼" checked={f.tocPartFolio !== false} onChange={(v) => setFront('tocPartFolio', v)} hint="關閉時保留編名，移除編的頁碼與引線；章、節頁碼不受影響。" />
            </>}
            {multi && f.setToc !== 'off' && <>
              <p className="field-label es-sub">總目錄</p>
              <TocNameInput kind="setToc" name="front.setTocTitle" label="總目錄標題" value={f.setTocTitle} lang={bookLanguage(interior.layout)} onChange={(v) => setFront('setTocTitle', v)} />
              <Segmented label="總目錄收錄到" value={f.setTocDepth} options={[[1, '只有章名'], [2, '到節（##）'], [3, '到小節（###）']]} onChange={(v) => setFront('setTocDepth', v)} />
              <Toggle label="總目錄顯示編首語" checked={f.setTocPartIntro === true} onChange={(v) => setFront('setTocPartIntro', v)} />
              <Toggle label="總目錄章名加粗" checked={f.setTocChapterBold !== false} onChange={(v) => setFront('setTocChapterBold', v)} />
              <Toggle label="總目錄顯示編頁碼" checked={f.setTocPartFolio !== false} onChange={(v) => setFront('setTocPartFolio', v)} hint="獨立於分冊目錄設定，適用於總目錄中的所有冊。" />
              <p className="note">總目錄依冊分組，列出全套各冊的章節與頁碼，放在本冊目錄之前。排有總目錄的那一冊時，會先排完全套各冊。</p>
            </>}
          </>} />
      ) : null}
      <EditorialStylePicker project={project} interior={interior} kind="matter" size={{ width: spec.trimWidth, height: spec.trimHeight }} edit={editInterior} title="書前書後頁樣式"
        hint="序、前言、後記、參考文獻、附錄等頁的標題樣式。章首設計已勾選「也套用到書前書後」時，以章首設計為準。" />
      <EditorialStylePicker project={project} interior={interior} kind="running" size={{ width: spec.trimWidth, height: spec.trimHeight }} edit={editInterior} title="書眉與頁碼" defaultOpen
        hint="書眉的線條、字體與頁碼的樣子。"
        lead={<>
          <Toggle label="奇偶頁書眉分開設定" checked={!!(l.headVerso || l.headRecto)} hint="可選書名、冊名、編名、章名、節名或自訂文字"
            onChange={(on) => editInterior('layout.heads', (it) => {
              const [v, r] = headSources(it.layout);
              if (on) { it.layout.headVerso = v === 'none' ? 'book' : v; it.layout.headRecto = r === 'none' ? 'chapter' : r; }
              else { delete it.layout.headVerso; delete it.layout.headRecto; }
            })} />
          {l.headVerso || l.headRecto ? (
            <>
              <div className="field-pair">
                <SelectField name="layout.headVerso" label="偶數頁（左）書眉" value={l.headVerso ?? 'book'} options={HEAD_OPTIONS} onChange={(v) => set('headVerso', v)} />
                <SelectField name="layout.headRecto" label="奇數頁（右）書眉" value={l.headRecto ?? 'chapter'} options={HEAD_OPTIONS} onChange={(v) => set('headRecto', v)} />
              </div>
              {(l.headVerso === 'custom' || l.headRecto === 'custom') && <TextInput name="layout.headCustom" label="自訂書眉文字" value={l.headCustom ?? ''} onChange={(v) => set('headCustom', v)} placeholder="例如：叢書名" />}
            </>
          ) : (
            <Segmented label="書眉" value={l.runningHead} options={[['both', '左書名右章名'], ['chapter', '都用章名'], ['none', '不要書眉']]} onChange={(v) => set('runningHead', v)} />
          )}
          <SelectField name="layout.folio" label="頁碼位置" value={l.folio} options={[['bottom-outer', '下方外側'], ['bottom-center', '下方置中'], ['bottom-inner', '下方內側'], ['top-outer', '上方外側'], ['top-inner', '上方內側']]} onChange={(v) => set('folio', v)} />
          <div className="field-pair">
            <SelectField name="layout.folioStyle" label="正文頁碼" value={l.folioStyle ?? 'arabic'} options={[['arabic', '阿拉伯數字 1 2 3'], ['roman', '羅馬數字 i ii iii']]} onChange={(v) => editInterior('layout.folioStyle', (it) => { if (v === 'arabic') delete it.layout.folioStyle; else it.layout.folioStyle = v; })} />
            <SelectField name="layout.folioMark" label="頁碼符號" value={`${l.folioPrefix ?? ''}|${l.folioSuffix ?? ''}`} options={FOLIO_MARKS}
              onChange={(v) => editInterior('layout.folioMark', (it) => { const [a, b] = v.split('|'); if (a) it.layout.folioPrefix = a; else delete it.layout.folioPrefix; if (b) it.layout.folioSuffix = b; else delete it.layout.folioSuffix; })} />
          </div>
          <p className="field-hint">頁碼符號只加在頁面上，目錄與索引照樣只寫數字。章首頁與目錄首頁在頁碼放上方時不印頁碼，但照樣計數。</p>
        </>} />
      <fieldset className="group">
        <legend className="group-title">{multi ? '各冊正文起始頁碼' : '正文起始頁碼'}</legend>
        {project.volumes.map((v, i) => {
          const paging = interior.paging[v.id];
          const mode = paging?.startPage === null && i > 0 ? 'continue' : paging && paging.startPage !== 1 ? 'custom' : 'one';
          const setPaging = (startPage: number | null) => editInterior(`paging.${v.id}`, (it) => { it.paging[v.id] = { startPage }; });
          const t = ts.totals[i];
          return (
            <div key={v.id} className={`paging-row${i === volume ? ' is-current' : ''}`}>
              {multi && <p className="paging-name">{volumeName(project, i)}{t ? <span className="muted num">{'\u3000'}{t.pages} 頁，正文 {t.first}–{t.last}</span> : null}</p>}
              <div className="segmented segmented-wrap" role="radiogroup" aria-label={`${volumeName(project, i)}的起始頁碼`}>
                <button type="button" role="radio" aria-checked={mode === 'one'} className="segment" onClick={() => setPaging(1)}>從 1 起</button>
                {i > 0 && <button type="button" role="radio" aria-checked={mode === 'continue'} className="segment" onClick={() => setPaging(null)}>接續上一冊</button>}
                <button type="button" role="radio" aria-checked={mode === 'custom'} className="segment" onClick={() => setPaging(paging?.startPage && paging.startPage !== 1 ? paging.startPage : 2)}>自訂</button>
              </div>
              {mode === 'custom' && (
                <NumberInput name={`paging.${v.id}`} label="正文第一頁的頁碼" unit="" step={1} min={1} max={9999} value={paging?.startPage ?? 1} onChange={(n) => setPaging(Math.round(n))} />
              )}
            </div>
          );
        })}
        {multi && <p className="note">選「接續上一冊」時，會先排好前面各冊再接著編頁碼；切換到某一冊才會排那一冊。</p>}
      </fieldset>
      <fieldset className="group">
        <legend className="group-title">{multi ? `${volumeName(project, volume)}統計` : '統計'}</legend>
        {r ? (
          <dl className="readout">
            {r.frontBlank > 0 && <><dt>書前空白</dt><dd className="num">{r.frontBlank} 頁</dd></>}
            <dt>書前</dt><dd className="num">{r.frontCount - r.frontBlank} 頁{r.frontCount > r.frontBlank ? `（i–${r.pages[r.frontCount - 1]?.folio ?? ''}）` : ''}</dd>
            <dt>正文與書後</dt><dd className="num">{total - r.frontCount - r.endBlank} 頁{total - r.endBlank > r.frontCount ? `（${r.bodyFirst}–${r.bodyLast}）` : ''}</dd>
            {r.endBlank > 0 && <><dt>書末空白</dt><dd className="num">{r.endBlank} 頁{r.endBlank > 2 ? '（含補成偶數的一頁）' : ''}</dd></>}
            <dt>共計</dt><dd className="num">{total} 頁{total % 2 ? `，印刷時補成 ${even} 頁` : ''}{even % 16 ? `；湊滿 16 頁一帖需 ${Math.ceil(even / 16) * 16} 頁` : ''}</dd>
            <dt>字數</dt><dd className="num">{volWords.toLocaleString('zh-Hant')}{multi ? `（全書 ${words.toLocaleString('zh-Hant')}）` : ''}</dd>
          </dl>
        ) : <p className="muted">排版中…</p>}
        {!multi && (
          <div className="btn-row">
            <button type="button" className="btn btn-quiet btn-sm" disabled={!words} onClick={writeWords}>字數寫入版權頁</button>
          </div>
        )}
        {multi && (
          <>
            <p className="field-label vol-stats-title">各冊一覽</p>
            <table className="vol-stats num">
              <thead><tr><th>冊次</th><th>頁數</th><th>字數</th></tr></thead>
              <tbody>
                {project.volumes.map((v, i) => (
                  <tr key={v.id} className={i === volume ? 'is-current' : undefined}>
                    <td>{volumeName(project, i)}</td>
                    <td>{ts.totals[i] ? ts.totals[i]!.pages : '—'}</td>
                    <td>{(perVolume[i] ?? 0).toLocaleString('zh-Hant')}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr><td>全套</td><td>{allTyped ? project.volumes.reduce((n, _, i) => n + ts.totals[i]!.pages, 0) : '—'}</td><td>{words.toLocaleString('zh-Hant')}</td></tr>
              </tfoot>
            </table>
            <div className="btn-row">
              <button type="button" className="btn btn-outline btn-sm" disabled={!words || written} onClick={writeAll}>
                {written ? '各冊字數已寫入版權頁' : '各冊字數寫入版權頁'}
              </button>
            </div>
          </>
        )}
        <p className="note">{spec.pagesManual ? <>開本頁數是手動填的（<span className="num">{spec.pages || 0}</span> 頁），不跟著排版變；按頂列的提醒可改回自動。</> : '頁數排完自動寫入開本，書脊與版權頁印張跟著算。'}</p>
      </fieldset>
      <PageOverlayPanel interior={interior} volume={volume} trimWidth={spec.trimWidth} trimHeight={spec.trimHeight} edit={editInterior} />
    </>
  );
}

// ---------- 索引 ----------

function TermsEditor({ value, onCommit, label = '自動標記的詞表', placeholder }: { value: string; onCommit: (v: string) => void; label?: string; placeholder?: string }) {
  // 詞表一改就要全書重排，先存在本地，停手 0.8 秒或離開欄位才寫入
  const [text, setText] = useState(value);
  const latest = useRef(value);
  useEffect(() => {
    if (value !== latest.current) {
      latest.current = value;
      setText(value);
    }
  }, [value]);
  useEffect(() => {
    if (text === latest.current) return;
    const t = setTimeout(() => { latest.current = text; onCommit(text); }, 800);
    return () => clearTimeout(t);
  }, [text, onCommit]);
  return (
    <>
      <label className="field-label" htmlFor="ix-terms">{label}</label>
      <textarea id="ix-terms" className="input ix-terms" spellCheck={false} rows={8} value={text}
        placeholder={placeholder ?? '一行一個詞，例如：\n五年規劃\n孔丘、仲尼 = 孔子\n改革!農村改革\n改革!農村改革!土地制度\n陶淵明 → 陶潛\n改革 ⇒ 治理'}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => { if (text !== latest.current) { latest.current = text; onCommit(text); } }} />
    </>
  );
}

function IndexPanel({ project, interior, volume, ts }: { project: Project; interior: Interior; volume: number; ts: Typeset }) {
  const editInterior = useEditInterior();
  const defs = useMemo(() => indexList(interior), [interior]);
  const [selId, setSel] = useState(MAIN_INDEX);
  const ix = defs.find((d) => d.id === selId) ?? defs[0]!;
  const main = ix.id === MAIN_INDEX;
  const original = isOriginal(ix);
  const multi = project.volumes.length > 1;
  const vertical = isVertical(interior.layout);
  /** 寫入目前選的索引：主索引在 index，其他在 indexes */
  const target = (it: Interior): IndexSettings | undefined => (ix.id === MAIN_INDEX ? it.index : it.indexes?.find((x) => x.id === ix.id));
  const set = <K extends keyof IndexSettings>(k: K, v: IndexSettings[K]) => editInterior(`index.${ix.id}.${k}`, (it) => { const t = target(it); if (t) t[k] = v; });
  const commitTerms = useRef((v: string) => set('terms', v));
  commitTerms.current = (v: string) => set('terms', v);
  const onCommit = useMemo(() => (v: string) => commitTerms.current(v), []);
  const commitEntries = useRef((v: string) => set('entries', v));
  commitEntries.current = (v: string) => set('entries', v);
  const onEntries = useMemo(() => (v: string) => commitEntries.current(v), []);
  const [newKind, setNewKind] = useState<IndexKind>('person');
  const addIndex = () => {
    const id = `ix-${Date.now().toString(36)}`;
    editInterior('index.add', (it) => { it.indexes = [...(it.indexes ?? []), newIndex(newKind, it.layout.script, id)]; });
    setSel(id);
  };
  const removeIndex = () => { const id = ix.id; editInterior('index.remove', (it) => { it.indexes = it.indexes?.filter((x) => x.id !== id); if (!it.indexes?.length) delete it.indexes; }); setSel(MAIN_INDEX); };
  const moveIndex = (dir: -1 | 1) => editInterior('index.move', (it) => {
    const list = it.indexes ?? [];
    const i = list.findIndex((x) => x.id === ix.id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j]!, list[i]!];
  });
  const r = ts.result;
  const ownHits = useMemo(() => (r ? splitHits(r.indexHits, defs).byIndex.get(ix.id) ?? new Map<string, IndexHit[]>() : new Map<string, IndexHit[]>()), [r, defs, ix.id]);
  const groups = main ? r?.index ?? [] : original ? [] : buildIndex(ownHits, parseTerms(ix.terms).refs, ix.sort, interior.layout.script, isEnglishLayout(interior.layout), ix.strokeOrder ?? 'cns');
  const placed = r?.indexes.find((x) => x.id === ix.id);
  const en = isEnglishLayout(interior.layout);
  const flatten=(nodes:IndexNode[],depth=1,parent=''): {node:IndexNode;depth:number;key:string}[]=>nodes.flatMap(node=>{
    const key=parent+node.term;
    return [{node,depth,key},...flatten(node.subs??[],depth+1,key+'!')];
  });
  const entries=groups.reduce((n,g)=>n+flatten(g.entries).length,0);
  const marks = [...ownHits.values()].reduce((n, l) => n + l.length, 0);
  const terms = parseTerms(ix.terms);
  // 詞表裡在本冊找不到的詞
  const missing = r && !original ? terms.rules.filter((t) => !ownHits.has(t.key)).map((t) => t.text) : [];
  const origEntries = original ? parseOriginalEntries(ix.entries ?? '') : [];
  const origMarks = r ? splitHits(r.indexHits, defs).orig : new Map<string, IndexHit[]>();
  const lastVolume = project.volumes.length - 1;
  const here = !multi || ix.scope === 'volume' || volume === lastVolume;
  const label = multi && ix.scope === 'book' && !continuousPaging(project, interior) ? (v: number) => project.volumes[v]?.label.trim() || `第 ${v + 1} 冊` : undefined;
  return (
    <>
      <fieldset className="group ix-manager">
        <legend className="group-title">索引管理 <span className="muted num">{defs.length} 個</span></legend>
        <div className="segmented segmented-wrap" role="radiogroup" aria-label="選擇索引">
          {defs.map((d) => (
            <button key={d.id} type="button" role="radio" aria-checked={d.id === ix.id} className="segment" onClick={() => setSel(d.id)}>
              {d.title || INDEX_KIND_LABEL[d.kind]}{!d.enabled && <span className="muted">（關）</span>}
            </button>
          ))}
        </div>
        <div className="btn-row">
          <select className="input ir-select" aria-label="新索引的種類" value={newKind} onChange={(e) => setNewKind(e.target.value as IndexKind)}>
            {(Object.keys(INDEX_KIND_LABEL) as IndexKind[]).map((k) => <option key={k} value={k}>{INDEX_KIND_TITLE[k][0]}</option>)}
          </select>
          <button type="button" className="btn btn-outline btn-sm" onClick={addIndex}><Icon name="plus" /> 新增索引</button>
          {!main && <>
            <button type="button" className="btn btn-quiet btn-sm" onClick={() => moveIndex(-1)} aria-label="往前移">↑</button>
            <button type="button" className="btn btn-quiet btn-sm" onClick={() => moveIndex(1)} aria-label="往後移">↓</button>
            <button type="button" className="btn btn-quiet btn-sm" onClick={removeIndex}>刪除這個索引</button>
          </>}
        </div>
        <p className="field-hint">人名、地名、主題、術語與自訂索引用新版頁碼自動收集；原著索引照原書錄入，頁碼是原版頁碼，兩者分開排印、不混用。</p>
      </fieldset>
      <fieldset className="group">
        <legend className="group-title">{ix.title || '索引'}{main ? '（主索引）' : ''}</legend>
        <Toggle label={original ? '排印這個原著索引' : '產生這個索引'} checked={ix.enabled} onChange={(v) => set('enabled', v)} hint={original ? '照錄原書索引的條目與原版頁碼；排在書末並自動加進目錄' : '有標記的詞才會列入；排在書後並自動加進目錄'} />
        {ix.enabled && (
          <>
            <TextInput name="index.title" label="索引標題" value={ix.title} onChange={(v) => set('title', v)} />
            <SelectField name="index.kind" label="種類" value={ix.kind} options={(Object.keys(INDEX_KIND_LABEL) as IndexKind[]).filter((k) => main ? k !== 'original' : true).map((k): [IndexKind, string] => [k, INDEX_KIND_TITLE[k][0]])} onChange={(v) => set('kind', v)} />
            <Segmented label="位置" value={ix.placement ?? 'end'} options={[['end', '書末（書後資料之後）'], ['before-back', '正文之後、書後資料之前']]} onChange={(v) => set('placement', v)} />
            {!original && <Segmented label="排序" value={ix.sort} options={[['stroke', '筆畫'], ['pinyin', '漢語拼音']]} onChange={(v) => set('sort', v)} />}
            {!original && ix.sort === 'stroke' && (
              <Segmented label="同筆畫" value={ix.strokeOrder ?? 'cns'} options={[['cns', '依起筆（全字庫筆順）'], ['icu', 'Unicode 筆畫字序']]} onChange={(v) => set('strokeOrder', v)} />
            )}
            {!original && <p className="field-hint">
              {ix.sort === 'pinyin'
                ? '依拼音首字母分組（A、B、C…），同音依聲調；西文條目併入同字母。'
                : (ix.strokeOrder ?? 'cns') === 'cns'
                  ? '依首字筆畫分組（一畫、二畫…）；同筆畫先比起筆（橫、豎、撇、點、折），再逐筆比。筆畫與筆順取自 CNS11643 全字庫（臺灣標準字形，政府資料開放授權）；簡體書的部分字形筆順和大陸規範不同，請核對。西文條目排在最後。'
                  : '依首字筆畫分組（一畫、二畫…），同筆畫依瀏覽器內建的 Unicode 筆畫字序；西文條目排在最後。'}
            </p>}
            <Segmented label="欄數" value={ix.columns} options={[[1, '單欄'], [2, vertical ? '上下兩欄' : '雙欄']]} onChange={(v) => set('columns', v)} />
            {multi && (
              <Segmented label="分冊" value={ix.scope} options={[['book', '全書索引放在最後一冊'], ['volume', '每冊各附本冊索引']]} onChange={(v) => set('scope', v)} />
            )}
          </>
        )}
      </fieldset>
      {ix.enabled && original && (
        <section className="group">
          <h2 className="group-title">原書索引條目</h2>
          <TermsEditor value={ix.entries ?? ''} onCommit={onEntries} label="照原書錄入（一行一條，頁碼放最後）" placeholder={'孔子　12, 45–47\n　論語　13\n陶潛　88\n# 子條目行首空一個全形空白'} />
          <Toggle label="對照列出新版頁碼" checked={ix.mapNew !== false} onChange={(v) => set('mapNew', v)} hint="在正文用 [[原頁::12]] 標出原書第 12 頁從哪裡開始，索引就會另起〔今 35〕標示本版頁碼；沒有標記的頁碼不猜。" />
          <Toggle label="正文標出原書頁碼" checked={interior.layout.origPages === true} onChange={(v) => editInterior('layout.origPages', (it) => { if (v) it.layout.origPages = true; else delete it.layout.origPages; })} hint="把 [[原頁::12]] 印成小字〔原12〕，方便讀者對照原書。" />
          <p className="note num">{origEntries.length} 條；正文有 {origMarks.size} 個原書頁碼標記{placed ? `；本冊從第 ${r?.pages[placed.start]?.folio} 頁起，共 ${placed.pages} 頁` : ''}。</p>
        </section>
      )}
      {ix.enabled && !original && (
        <>
          <section className="group">
            <h2 className="group-title">標記詞條</h2>
            <TermsEditor value={ix.terms} onCommit={onCommit} />
            <p className="note">詞表裡的詞會在全書正文、標題、圖表說明與注釋中自動標記，不改動稿件。「別名 = 索引詞」把別名歸到同一條；「主詞!子詞!細目」排成多級條目；「甲 → 乙」為參見；「甲 ⇒ 乙」為另見，保留頁碼；# 開頭為備註。</p>
            <details className="md-help">
              <summary>在稿件裡手動標記</summary>
              <dl>
                <dt><code>[[孔子]]</code></dt><dd>顯示「孔子」，並列入索引</dd>
                <dt><code>[[夫子|孔子]]</code></dt><dd>顯示「夫子」，頁碼記在「孔子」條下</dd>
                <dt><code>[[|孔子]]</code></dt><dd>不顯示文字，只在這一頁記一筆（適合整段在講某人時）</dd>
                <dt><code>[[|改革!農村改革]]</code></dt><dd>子條目：排在「改革」之下</dd>
                <dt><code>[[人名::孔子]]</code></dt><dd>列入指定的索引（寫索引標題、種類如「人名」「地名」或 ID）；不寫就進主索引</dd>
                <dt><code>[[原頁::12]]</code></dt><dd>原書第 12 頁從這裡開始（不印字），給原著索引對照新版頁碼</dd>
              </dl>
              <p className="note">章節編輯器的「索引」按鈕會把選取的文字包成 <code>[[ ]]</code>。</p>
            </details>
          </section>
          <section className="group">
            <div className="ch-head">
              <h2 className="group-title">{here ? '索引預覽' : '本冊標記'}</h2>
              {r && <span className="muted num ch-sum">{here ? `${entries} 條 · ` : ''}本冊 {marks} 處標記</span>}
            </div>
            {!r ? <p className="muted">排版中…</p> : !here ? (
              <p className="note">全書索引排在{project.volumes[lastVolume]?.label.trim() || '最後一冊'}，切換到那一冊即可預覽；本冊的頁碼會一起收入。</p>
            ) : groups.length === 0 ? (
              <p className="muted">還沒有標記任何詞。在上方詞表輸入詞語，或在稿件裡用 <code>[[詞]]</code> 標記。</p>
            ) : (
              <>
                {placed && <p className="note num">{ix.title}共 {placed.pages} 頁，從第 {r.pages[placed.start]?.folio} 頁起。</p>}
                <div className="ix-preview">
                  {groups.map((g) => (
                    <div key={g.label} className="ix-group">
                      <p className="ix-g">{g.label}</p>
                      {flatten(g.entries).map(({node,depth,key})=>(
                        <p key={key} className={'ix-e'+(depth>1?' is-sub':'')} style={{paddingInlineStart: depth>1?Math.min(depth-1,3)*1.1+'em':undefined}}>
                          <span>{node.term}</span>{node.hits.length>0&&<span className="num muted" dangerouslySetInnerHTML={{__html:folioList(node.hits,{en,volumeLabel:label})}}/>}
                          {node.see&&<span className="muted">{en?'see ':interior.layout.script==='tc'?'參見':'参见'}{node.see.replaceAll('!','／')}</span>}
                          {node.seeAlso?.length&&<span className="muted">{en?'see also ':'另見'}{node.seeAlso.map(t=>t.replaceAll('!','／')).join('；')}</span>}
                        </p>
                      ))}
                    </div>
                  ))}
                </div>
              </>
            )}
            {missing.length > 0 && (
              <p className="note is-warn">詞表中有 {missing.length} 個詞在{multi ? '本冊' : '書中'}沒有出現：{missing.slice(0, 12).join('、')}{missing.length > 12 ? ' 等' : ''}</p>
            )}
          </section>
        </>
      )}
    </>
  );
}

// ---------- 預覽 ----------

// ---------- 參考文獻 ----------

const entryLine = (e: CslItem) => {
  const names = (e.author ?? []).map((a) => a.literal ?? [a.family, a.given].filter(Boolean).join(HAN_RE.test(a.family ?? '') ? '' : ', ')).filter(Boolean);
  const year = e.issued?.['date-parts']?.[0]?.[0];
  return [names.slice(0, 3).join('、') + (names.length > 3 ? ' 等' : ''), year, e.title].filter(Boolean).join('．');
};
const HAN_RE = /\p{Script=Han}/u;

function RefsPanel({ project, interior, ts }: { project: Project; interior: Interior; ts: Typeset }) {
  const editInterior = useEditInterior();
  const bib = bibOf(interior);
  const script = interior.layout.script;
  const set = <K extends keyof BibSettings>(k: K, v: BibSettings[K]) => editInterior(`bib.${k}`, (it) => { it.bib = { ...bibOf(it), [k]: v }; });
  const [paste, setPaste] = useState('');
  const [msg, setMsg] = useState<{ text: string; warn?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  const cslInput = useRef<HTMLInputElement>(null);
  const info = styleInfo(bib);
  const cited = useMemo(() => {
    const ids = new Set(bib.entries.map((e) => e.id));
    const out = new Map<string, number>();
    for (const c of interior.chapters) for (const f of findCitations(c.md, (id) => ids.has(id))) for (const it of f.items) out.set(it.id, (out.get(it.id) ?? 0) + 1);
    return out;
  }, [interior.chapters, bib.entries]);
  void project;

  const add = async (text: string, from: string) => {
    setBusy(true);
    setMsg(null);
    try {
      const items = await parseReferences(text, script);
      if (!items.length) throw new Error('empty');
      let r = { added: 0, replaced: 0 };
      editInterior('bib.entries', (it) => {
        const b = bibOf(it);
        const m = mergeEntries(b.entries, items);
        r = m;
        it.bib = { ...b, entries: m.entries };
      });
      setMsg({ text: `${from}：新增 ${r.added} 條${r.replaced ? `，更新 ${r.replaced} 條同鍵條目` : ''}。` });
      return true;
    } catch (e) {
      const net = e instanceof Error && /fetch|network|Failed/i.test(e.message);
      setMsg({ text: net ? '查不到 DOI：需要連上 doi.org，請確認網路後再試。' : `讀不懂${from}的內容。支援 BibTeX、BibLaTeX、RIS、CSL-JSON，或一行一個 DOI。`, warn: true });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const importFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    for (const f of [...files]) await add(await f.text(), f.name);
  };

  const importCsl = async (files: FileList | null) => {
    const f = files?.[0];
    if (!f) return;
    const xml = await f.text();
    const meta = cslMeta(xml);
    if (!meta) return setMsg({ text: `${f.name} 不是 CSL 樣式檔（.csl）。`, warn: true });
    const id = `custom-${Date.now().toString(36)}`;
    editInterior('bib.style', (it) => {
      const b = bibOf(it);
      it.bib = { ...b, customStyles: [...b.customStyles, { id, name: meta.title || f.name, xml }], style: id };
    });
    setMsg({ text: `已加入樣式「${meta.title || f.name}」並套用。` });
  };

  const q = filter.trim().toLowerCase();
  const shown = bib.entries.filter((e) => !q || e.id.toLowerCase().includes(q) || entryLine(e).toLowerCase().includes(q));
  const missing = ts.result?.warnings?.filter((w) => w.includes('引用文獻要先')) ?? [];
  return (
    <>
      <fieldset className="group">
        <legend className="group-title">引文與參考文獻</legend>
        <Field name="bib.style" label="樣式">
          {(id) => (
            <select id={id} className="input select-compact" title={bib.customStyles.find(s => s.id === bib.style)?.name} value={bib.style} onChange={(e) => set('style', e.target.value)}>
              <optgroup label="中文">
                {CSL_STYLES.filter((s) => s.lang === 'zh').map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
              </optgroup>
              <optgroup label="西文">
                {CSL_STYLES.filter((s) => s.lang === 'en').map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
              </optgroup>
              {bib.customStyles.length > 0 && (
                <optgroup label="匯入的樣式">
                  {bib.customStyles.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </optgroup>
              )}
            </select>
          )}
        </Field>
        <p className="field-hint">{info.kind === 'numeric' ? '順序編碼：依第一次引用的先後編號，正文排成上標［1］。' : info.kind === 'note' ? '腳注：每次引用排成一條頁下注（依「版式」的注釋編號方式）。' : '著者-出版年：正文排成（作者，年份）。'}</p>
        <Segmented label="語系" value={bib.locale} options={[['auto', '依樣式'], ['zh-CN', '簡體中文'], ['zh-TW', '繁體中文'], ['en-US', 'English']]} onChange={(v) => set('locale', v)} />
        <Segmented label="列出" value={bib.include} options={[['cited', '只列有引用的'], ['all', '全部條目']]} onChange={(v) => set('include', v)} />
        <Segmented label="位置" value={bib.placement} options={[['auto', '最後一冊書末自動加一章'], ['manual', '只放在 {{參考文獻}} 那一行']]} onChange={(v) => set('placement', v)} />
        {bib.placement === 'auto' && <TextInput name="bib.title" label="章名" value={bib.title} onChange={(v) => set('title', v)} />}
        <div className="row-actions-inline">
          <button type="button" className="btn btn-quiet btn-sm" onClick={() => cslInput.current?.click()}>匯入 .csl 樣式</button>
          {bib.customStyles.some((s) => s.id === bib.style) && (
            <button type="button" className="btn btn-quiet btn-sm" onClick={() => editInterior('bib.style', (it) => { const b = bibOf(it); it.bib = { ...b, customStyles: b.customStyles.filter((s) => s.id !== b.style), style: 'gb2025-numeric' }; })}>移除這個樣式</button>
          )}
        </div>
        <input ref={cslInput} type="file" accept=".csl,.xml" hidden onChange={(e) => { void importCsl(e.target.files); e.target.value = ''; }} />
      </fieldset>

      <section className="group">
        <h2 className="group-title">書目資料</h2>
        <p className="note">從 Zotero、EndNote、知網或 Google 學術匯出 BibTeX、RIS 或 CSL-JSON；也可以貼上 DOI（一行一個，需連上 doi.org 查詢）。</p>
        <div className="row-actions-inline">
          <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => fileInput.current?.click()}>匯入檔案</button>
        </div>
        <input ref={fileInput} type="file" accept=".bib,.bibtex,.ris,.json,.txt,.nbib,.enw" multiple hidden onChange={(e) => { void importFiles(e.target.files); e.target.value = ''; }} />
        <label className="field-label" htmlFor="bib-paste">或貼上</label>
        <textarea id="bib-paste" className="input ix-terms" rows={5} spellCheck={false} value={paste} placeholder={'@book{zhang2020,\n  author = {张三},\n  title = {书名},\n  year = {2020}\n}\n\n或 10.1000/xyz123'} onChange={(e) => setPaste(e.target.value)} />
        <div className="row-actions-inline">
          <button type="button" className="btn btn-outline btn-sm" disabled={busy || !paste.trim()} onClick={async () => { if (await add(paste, '貼上的內容')) setPaste(''); }}>{busy ? '處理中' : '加入'}</button>
        </div>
        {msg && <p className={`note${msg.warn ? ' is-warn' : ''}`} role="status">{msg.text}</p>}
      </section>

      <section className="group">
        <div className="ch-head">
          <h2 className="group-title">條目 <span className="num">{bib.entries.length}</span></h2>
          {bib.entries.length > 0 && (
            <button type="button" className="btn btn-quiet btn-sm" onClick={() => download(`${(fullTitle(project.content) || project.name).replace(/[\\/:*?"<>|]/g, '_')}_書目.json`, JSON.stringify(bib.entries, null, 2), 'application/json')}>下載 CSL-JSON</button>
          )}
        </div>
        {bib.entries.length > 6 && <TextInput name="bib-filter" label="篩選" value={filter} onChange={setFilter} placeholder="鍵、作者或標題" />}
        {bib.entries.length === 0 ? (
          <p className="note">還沒有條目。匯入後，在稿件裡寫 <code>[@鍵]</code> 引用。</p>
        ) : (
          <ul className="bib-list">
            {shown.map((e) => (
              <li key={e.id}>
                <div>
                  <code className="bib-key">{e.id}</code>
                  <span className={`bib-count${cited.get(e.id) ? '' : ' is-zero'}`}>{cited.get(e.id) ? `引用 ${cited.get(e.id)} 次` : '未引用'}</span>
                </div>
                <p className="bib-line">{entryLine(e)}</p>
                <button type="button" className="btn btn-quiet btn-sm" aria-label={`刪除 ${e.id}`}
                  onClick={() => editInterior('bib.entries', (it) => { const b = bibOf(it); it.bib = { ...b, entries: b.entries.filter((x) => x.id !== e.id) }; })}>刪除</button>
              </li>
            ))}
          </ul>
        )}
        {missing.length > 0 && <p className="note is-warn">{missing.length} 處引用找不到條目，詳見「檢查」。</p>}
      </section>

      <details className="md-help">
        <summary>在稿件裡引用</summary>
        <dl>
          <dt><code>[@zhang2020]</code></dt><dd>引用一筆</dd>
          <dt><code>[@zhang2020, 第45页]</code></dt><dd>加頁碼（也可寫 <code>p. 45</code>、<code>pp. 45-47</code>）</dd>
          <dt><code>[@zhang2020; @smith2019]</code></dt><dd>同一處引用多筆</dd>
          <dt><code>[-@zhang2020]</code></dt><dd>正文已寫作者時省略作者</dd>
          <dt><code>{'{{参考文献}}'}</code></dt><dd>單獨一行：書目排在這裡（例如某章末尾）</dd>
        </dl>
        <p className="note">鍵和圖表錨點同名時，當作圖表的交叉引用。</p>
      </details>
      <p className="note">{CITE_CREDIT}</p>
    </>
  );
}

// 長書保留全部實際頁碼與輕量占位，只建立視窗附近的完整書頁 DOM。
// 正式輸出仍以完整 ComposedVolume 為資料來源，不使用此預覽。
const LAZY_PREVIEW_LIMIT = 100;
const PreviewLeaf = memo(function PreviewLeaf({ page, index }: { page: ComposedPage; index: number }) {
  const html = useMemo(() => pageHTML(page, index), [page, index]);
  return <div dangerouslySetInnerHTML={{ __html: html }} />;
});

// 滾動視窗變動只重繪進出可視範圍的對頁，不反覆建立所有書頁子樹。
const PreviewGroup = memo(function PreviewGroup({ group, groupIndex, pages, show, selected, width, height }: {
  group: (number | null)[]; groupIndex: number; pages: ComposedPage[]; show: boolean; selected: string | null; width: number; height: number;
}) {
  return (
    <div data-preview-group={groupIndex} className="pv-spread" style={{ containIntrinsicSize: `${width * group.length}px ${height + 40}px` }}>
      {group.map((i, k) => i === null
        ? <div key={`e${k}`} className="pv-page is-void" style={{ width, height }} />
        : <div key={i} data-preview-index={i} className={`pv-page${pages[i]!.chapter && pages[i]!.chapter === selected ? ' is-selected' : ''}`}>
            {show ? <PreviewLeaf page={pages[i]!} index={i} /> : <div className="pv-placeholder" aria-hidden="true" style={{ width, height }} />}
            <span className="pv-label num">{pages[i]!.folio}{pages[i]!.kind === 'blank' ? '（空白頁）' : ''}</span>
          </div>)}
    </div>
  );
});

/** 正文排版左側的頁面導覽：每個對頁一格，用簡單的版面示意（章首、正文、書名頁、空白），點一下捲到那一頁。 */
function PageRail({ pages, groups, scroller, onGo, onActive }: { pages: ComposedPage[]; groups: (number | null)[][]; scroller: RefObject<HTMLDivElement | null>; onGo: (i: number) => void; onActive?: (group: number) => void }) {
  const [active, setActive] = useState(0);
  useEffect(() => { onActive?.(active); }, [active, onActive]);
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const top = el.getBoundingClientRect().top + 8;
        let found = 0;
        for (const g of el.querySelectorAll<HTMLElement>('[data-preview-group]')) {
          if (g.getBoundingClientRect().bottom > top) { found = Number(g.dataset.previewGroup); break; }
        }
        setActive(found);
      });
    };
    onScroll();
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => { el.removeEventListener('scroll', onScroll); cancelAnimationFrame(frame); };
  }, [scroller, groups]);
  useEffect(() => {
    list.current?.querySelector<HTMLElement>(`[data-rail="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active]);
  const leaf = (i: number | null, k: number) => {
    if (i === null) return <span key={`v${k}`} className="rail-leaf is-void" />;
    const kind = pages[i]!.kind;
    const look = kind === 'opening' ? 'is-opening' : kind === 'blank' ? 'is-blank' : kind === 'title' || kind === 'colophon' ? 'is-title' : kind.startsWith('toc') || kind.startsWith('index') ? 'is-list' : 'is-body';
    return <span key={i} className={`rail-leaf ${look}`} />;
  };
  return (
    <nav className="pv-rail" aria-label="頁面導覽">
      <p className="pv-rail-count num">{pages.length} 頁</p>
      <ol ref={list}>
        {groups.map((g, gi) => {
          const nums = g.filter((i): i is number => i !== null);
          const label = nums.map((i) => pages[i]!.folio).filter(Boolean).join('–');
          return (
            <li key={gi}>
              <button type="button" data-rail={gi} className="pv-rail-item" aria-current={gi === active ? 'true' : undefined}
                aria-label={`第 ${label || nums.map((i) => i + 1).join('–')} 頁`} onClick={() => { if (nums[0] !== undefined) onGo(nums[0]); }}>
                <span className="pv-rail-spread" aria-hidden="true">{g.map(leaf)}</span>
                <span className="pv-rail-label num">{label}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function Preview({ ts, layout, selected, onPick, empty, onLoadSample, manuscriptHref, rail = false, editorPositions }: { ts: Typeset; layout: InteriorLayout; selected: string | null; onPick: (id: string, hit?: PreviewHit) => void; empty: boolean; onLoadSample?: () => void; manuscriptHref: string; rail?: boolean; editorPositions?: Map<string, EditorPosition> }) {
  const scroller = useRef<HTMLDivElement>(null);
  const editInterior = useEditInterior();
  const overlayEditing = useEditingOverlay();
  // 從預覽點進來選章時，預覽留在原處，不捲回章首
  const pickedHere = useRef<string | null>(null);
  const [spread, setSpread] = useState(() => {
    try { return localStorage.getItem('qjyw.preview-view') !== 'single'; } catch { return true; }
  });
  useEffect(() => {
    try { localStorage.setItem('qjyw.preview-view', spread ? 'spread' : 'single'); } catch { /* 僅影響偏好。 */ }
  }, [spread]);
  const [zoom, setZoom] = useState<number | 'fit'>('fit');
  const [fit, setFit] = useState(0.6);
  // 輔助線只畫在預覽上，不進 PDF；記在本機偏好
  const [guides, setGuides] = useState(() => {
    try { return localStorage.getItem('qjyw.preview-guides') === '1'; } catch { return false; }
  });
  useEffect(() => {
    try { localStorage.setItem('qjyw.preview-guides', guides ? '1' : '0'); } catch { /* 僅影響偏好。 */ }
  }, [guides]);
  const [showWarn, setShowWarn] = useState(false);
  const r = ts.result;
  const pw = ts.size.width * PX_PER_MM;
  const ph = ts.size.height * PX_PER_MM;
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const w = el.clientWidth - 64;
      setFit(Math.max(0.2, Math.min(1.4, w / ((spread ? 2 : 1) * pw + (spread ? 0 : 0)))));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [pw, spread]);
  const z = zoom === 'fit' ? fit : zoom;
  // 縮放只改變看的大小：書頁先照實際尺寸排好，再用 transform 等比例縮放。
  // CSS zoom 會讓瀏覽器用縮放後的字寬重新排行，部分段落的斷行和列印不同，排滿的頁還會多出一行溢出版心。
  const bookEl = useRef<HTMLDivElement>(null);
  const [bookBox, setBookBox] = useState<{ width: number; height: number } | null>(null);
  const hasBook = !(empty && !r?.pages.length);
  useLayoutEffect(() => {
    const el = bookEl.current;
    if (!el) { setBookBox(null); return; }
    const measure = () => setBookBox((b) => (b && b.width === el.offsetWidth && b.height === el.offsetHeight ? b : { width: el.offsetWidth, height: el.offsetHeight }));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [hasBook]);
  const pageCount = r?.pages.length ?? 0;
  const lazy = pageCount > LAZY_PREVIEW_LIMIT && typeof IntersectionObserver !== 'undefined';
  const groups = useMemo(() => {
    const idx = Array.from({ length: pageCount }, (_, i) => i);
    if (!spread) return idx.map((i) => [i]);
    const out: (number | null)[][] = [[null, 0]];
    for (let i = 1; i < idx.length; i += 2) out.push([i, i + 1 < idx.length ? i + 1 : null]);
    return idx.length ? out : [];
  }, [pageCount, spread]);
  const [visible, setVisible] = useState<Set<number>>(() => new Set([0, 1, 2, 3]));
  useEffect(() => {
    const root = scroller.current;
    if (!lazy || !root) return;
    const observer = new IntersectionObserver((entries) => {
      setVisible(previous => {
        const next = new Set(previous);
        for (const entry of entries) {
          const index = Number((entry.target as HTMLElement).dataset.previewGroup);
          if (entry.isIntersecting) next.add(index); else next.delete(index);
        }
        return next.size === previous.size && [...next].every(i => previous.has(i)) ? previous : next;
      });
    }, { root, rootMargin: '1000px 0px' });
    root.querySelectorAll('[data-preview-group]').forEach(el => observer.observe(el));
    return () => observer.disconnect();
  }, [lazy, groups]);
  // Scroll only the preview viewport, never its editor/workbench ancestors.
  const scrollPreview = useCallback((el: HTMLElement) => {
    const root = scroller.current;
    if (!root) return;
    root.scrollTo({ top: root.scrollTop + el.getBoundingClientRect().top - root.getBoundingClientRect().top - root.clientTop, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, []);
  const lastSelected = useRef<string | null>(null);
  // A fresh pagination result for the same chapter is not a new navigation.
  useEffect(() => {
    if (!selected) { lastSelected.current = null; return; }
    if (!r || lastSelected.current === selected) return;
    if (pickedHere.current === selected) { pickedHere.current = null; lastSelected.current = selected; return; }
    let start = r.chapterStart[selected];
    const saved = editorPositions?.get(selected);
    if (editorPositions && !ts.fresh) return;
    if (saved) {
      const pages = r.pages.flatMap((page, index) => page.chapter === selected ? [{ index, html: pageHTML(page, index) }] : []);
      const found = locateInPages(pages, saved.text, saved.start);
      if (found >= 0) start = found;
    }
    if (start === undefined) return;
    const el = scroller.current?.querySelector<HTMLElement>(`[data-preview-index="${start}"]`);
    if (!el) return;
    lastSelected.current = selected;
    scrollPreview(el);
  }, [selected, r, editorPositions, ts.fresh, scrollPreview]);
  const [jump, setJump] = useState('');
  const [jumpMiss, setJumpMiss] = useState(false);
  const scrollToPage = (i: number) => {
    const el = scroller.current?.querySelector<HTMLElement>(`[data-preview-index="${i}"]`);
    if (!el) return;
    scrollPreview(el);
    el.classList.remove('is-flash');
    void el.offsetWidth;
    el.classList.add('is-flash');
  };
  // 校次對紅點「在預覽中看這頁」：排好後捲過去
  const previewVolume = useEditor((s) => s.volume);
  useEffect(() => {
    const go = () => {
      if (!r || !ts.fresh) return;
      const i = takePreviewPage(previewVolume);
      if (i !== null) requestAnimationFrame(() => scrollToPage(Math.min(i, r.pages.length - 1)));
    };
    go();
    window.addEventListener(PREVIEW_GOTO_EVENT, go);
    return () => window.removeEventListener(PREVIEW_GOTO_EVENT, go);
  });
  useEffect(() => {
    const onReveal = (e: Event) => {
      const d = (e as CustomEvent<RevealDetail>).detail;
      if (!r || !d || !ts.fresh) return;
      const pages = r.pages.flatMap((p, i) => (p.chapter === d.chapter ? [{ index: i, html: pageHTML(p, i) }] : []));
      const i = locateInPages(pages, d.md, d.caret);
      if (i < 0) return;
      const el = scroller.current?.querySelector<HTMLElement>(`[data-preview-index="${i}"]`);
      const box = scroller.current?.getBoundingClientRect();
      const rect = el?.getBoundingClientRect();
      // 已經在畫面上就只閃一下，不捲動
      if (el && box && rect && rect.top >= box.top - 4 && rect.bottom <= box.bottom + 4) {
        el.classList.remove('is-flash');
        void el.offsetWidth;
        el.classList.add('is-flash');
      } else scrollToPage(i);
    };
    window.addEventListener(REVEAL_EVENT, onReveal);
    return () => window.removeEventListener(REVEAL_EVENT, onReveal);
  });
  const goPage = () => {
    if (!r) return;
    const i = findPageIndex(r.pages, jump);
    setJumpMiss(i < 0);
    if (i >= 0) scrollToPage(i);
  };
  const warnings = [...new Set(r?.warnings ?? [])];
  const [activeGroup, setActiveGroup] = useState(0);
  const activeLabel = r ? (groups[activeGroup] ?? []).filter((i): i is number => i !== null).map((i) => r.pages[i]?.folio).filter(Boolean).join('–') : '';
  const step = (d: number) => setZoom(Math.min(2, Math.max(0.2, Math.round((z + d) * 10) / 10)));
  return (
    <section className={`ip-preview${rail && r && r.pages.length > 0 ? ' has-rail' : ''}`} aria-label="版面預覽">
      {rail && r && r.pages.length > 0 && <PageRail pages={r.pages} groups={groups} scroller={scroller} onGo={scrollToPage} onActive={setActiveGroup} />}
      <div className="pv-bar">
        <div className="pv-status">
          {ts.running && <span className="pv-progress" style={{ '--p': ts.progress } as CSSProperties} aria-hidden="true" />}
          {r && <span className="readout-inline num">{ts.size.width} × {ts.size.height} mm{activeLabel ? ` · 第 ${activeLabel} 頁` : ''}</span>}
          {warnings.length > 0 && (
            <button type="button" className="check-chip is-warn pv-warn" aria-expanded={showWarn} onClick={() => setShowWarn(!showWarn)}>
              {warnings.length} 項提醒
            </button>
          )}
        </div>
        <div className="canvas-tools">
          <div className="seg pv-view" role="radiogroup" aria-label="檢視">
            <button type="button" role="radio" aria-checked={spread} className="seg-item" onClick={() => setSpread(true)}>對頁</button>
            <button type="button" role="radio" aria-checked={!spread} className="seg-item" onClick={() => setSpread(false)}>單頁</button>
          </div>
          <label className="pv-guides" title="版心（藍）、欄（紫）、書眉與頁碼區（橙）、圖表（綠）、行格；只顯示在預覽，不會輸出">
            <input type="checkbox" checked={guides} onChange={(e) => setGuides(e.target.checked)} /> 版心線
          </label>
          {r && r.pages.length > 1 && (
            <form className={`pv-jump${jumpMiss ? ' is-miss' : ''}`} onSubmit={(e) => { e.preventDefault(); goPage(); }}>
              <button type="button" className="icon-btn" aria-label="首頁" title="第一頁" onClick={() => scrollToPage(0)}><Icon name="chevrons-left" /></button>
              <input id="pv-jump" className="input num" value={jump} placeholder="跳到頁" aria-label="跳到頁" inputMode="text" autoComplete="off"
                title="輸入頁面上印的頁碼，如 12 或 iii；#12 表示第 12 張"
                onChange={(e) => { setJump(e.target.value); setJumpMiss(false); }} />
              <button type="submit" className="btn btn-quiet btn-sm pv-go" aria-label="前往指定頁碼">前往</button>
              <button type="button" className="icon-btn" aria-label="末頁" title="最後一頁" onClick={() => scrollToPage(r.pages.length - 1)}><Icon name="chevrons-right" /></button>
              {jumpMiss && <span className="pv-jump-miss" role="status">沒有這一頁</span>}
            </form>
          )}
          <div className="zoom pv-zoom" role="group" aria-label="縮放">
            <button type="button" className="icon-btn" aria-label="縮小" onClick={() => step(-0.1)}><Icon name="minus" /></button>
            <button type="button" className="pv-zoom-value num" aria-label="符合寬度" aria-pressed={zoom === 'fit'} title="按一下符合寬度" onClick={() => setZoom('fit')}>{Math.round(z * 100)}%</button>
            <button type="button" className="icon-btn" aria-label="放大" onClick={() => step(0.1)}><Icon name="plus" /></button>
          </div>
        </div>
      </div>
      {showWarn && warnings.length > 0 && (
        <ul className="pv-warnings" role="list">
          {warnings.map((w) => <li key={w}>{w}</li>)}
        </ul>
      )}
      <div className="pv-scroll" ref={scroller} tabIndex={0} role="region" aria-label="書頁預覽">
        {empty && onLoadSample && (
          <div className="callout pv-empty-hint" role="note">
            <p><b>正文還沒有內容</b>，目前只排出書前頁。載入範例內文或到稿件管理匯入 Markdown、Word 後，章節會排在這裡。</p>
            <div className="btn-row">
              <button type="button" className="btn btn-primary btn-sm" onClick={onLoadSample}>載入範例內文</button>
              <a className="btn btn-quiet btn-sm" href={manuscriptHref}>到稿件管理匯入</a>
            </div>
          </div>
        )}
        {empty && !r?.pages.length ? (
          null
        ) : (
          <div className="pv-zoomer" style={bookBox ? { width: bookBox.width * z, height: bookBox.height * z } : undefined}>
          <div ref={bookEl} className={bookClass(layout)} lang={bookLang(layout)} style={{ ...(bookVars(layout, ts.size) as CSSProperties), transform: `scale(${z})` }}>
            <div className={`pv-stage${guides ? ' show-guides' : ''}${spread ? ' is-spread' : ''}${isRightBound(layout) ? ' is-rtl' : ''}${lazy ? ' is-windowed' : ''}${overlayEditing ? ' ov-edit' : ''}`}
              onPointerDown={overlayEditing ? (e) => {
                startOverlayDrag(e, (d) => editInterior(`overlays.${d.id}`, (it) => {
                  const o = it.overlays?.find((x) => x.id === d.id);
                  if (o) { o.x = d.x; o.y = d.y; o.width = d.width; }
                }));
              } : undefined}
              onClick={(e) => {
                if (overlayEditing && (e.target as HTMLElement).closest('.ip-ov')) return;
                const id = (e.target as HTMLElement).closest<HTMLElement>('[data-chapter]')?.dataset.chapter;
                if (!id) return;
                pickedHere.current = selected === id ? null : id;
                const target = e.target as HTMLElement;
                const hit = previewHit(e.clientX, e.clientY, target);
                const page = target.closest<HTMLElement>('[data-preview-index]');
                const pageIndex = page ? Number(page.dataset.previewIndex) : undefined;
                onPick(id, hit ? { ...hit, pageIndex } : undefined);
              }}>
              {overlayEditing && <style>{`.pv-stage.ov-edit .ip-ov[data-ov="${CSS.escape(overlayEditing)}"]{outline:2px solid #2563eb}`}</style>}
              {groups.map((g, gi) => (
                <PreviewGroup key={gi} group={g} groupIndex={gi} pages={r!.pages} show={!lazy || visible.has(gi)} selected={selected} width={pw} height={ph} />
              ))}
            </div>
          </div>
          </div>
        )}
      </div>
    </section>
  );
}

/** 點選處所在的段落（標題、清單項目、表格儲存格）裡，點選處前後的文字；注碼不算。 */
function previewHit(x: number, y: number, target: HTMLElement): PreviewHit | undefined {
  const block = target.closest<HTMLElement>('p, li, h1, h2, h3, h4, h5, h6, td, th, figcaption, blockquote, dd, dt') ?? target;
  const doc = document as Document & { caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null };
  let node: Node | null = null;
  let offset = 0;
  if (doc.caretPositionFromPoint) {
    const pos = doc.caretPositionFromPoint(x, y);
    if (pos) { node = pos.offsetNode; offset = pos.offset; }
  } else if (document.caretRangeFromPoint) {
    const range = document.caretRangeFromPoint(x, y);
    if (range) { node = range.startContainer; offset = range.startOffset; }
  }
  let after = '';
  let before = '';
  let seen = !node || !block.contains(node);
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  for (let t = walker.nextNode(); t; t = walker.nextNode()) {
    if (t.parentElement?.closest('.ip-fnref')) continue;
    const text = t.textContent ?? '';
    if (seen) after += text;
    else if (t === node) { before += text.slice(0, offset); after += text.slice(offset); seen = true; }
    else before += text;
  }
  return after || before ? { after, before } : undefined;
}

// ---------- 輸出 ----------

const SLUG = 12;

/** 排好的頁面 HTML（含頁面圖片），給交印 PDF 的圖片核對統計預期圖片。 */
function pagesHtml(r: ComposedVolume, interior: Interior): string[] {
  const out = r.pages.flatMap((p) => [...p.frames.flat(), ...p.notes, ...(p.aside ?? []), p.html ?? '', p.deco ?? '']);
  for (const o of interior.overlays ?? []) {
    const img = o.hidden ? undefined : interior.images.find((i) => i.id === o.imageId);
    if (img) out.push(`<img src="${img.src}">`);
  }
  return out;
}

function PrintDialog({ project, volume, ts, layout, onClose }: { project: Project; volume: number; ts: Typeset; layout: InteriorLayout; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [crop, setCrop] = useState(false);
  const [bleed, setBleed] = useState(0);
  const [go, setGo] = useState(false);
  // 校樣：加「校樣・日期・第幾校」標記，可只印部分頁碼
  const [proof, setProof] = useState(false);
  // Preserve the selected paper color in PDF by default; physical-stock printing may opt out.
  const [includePaper, setPaperOutput] = useState(true);
  // 色彩：原色、全黑白、彩色黑白混合（ColorOutputPanel）；isMono 決定每一頁要不要轉黑白
  const [color, setColor] = useState(initialColorOutput);
  const [isMono, setIsMono] = useState<((volume: number, index: number) => boolean) | null>(() => () => false);
  const onDecide = useCallback((fn: ((volume: number, index: number) => boolean) | null) => setIsMono(() => fn), []);
  const selectedPaper = paperColorOf(layout);
  const [round, setRound] = useState('一校');
  const [range, setRange] = useState('');
  const r = ts.result!;
  const size = ts.size;
  // 全套一次輸出：各冊開本相同時才能放進同一個列印工作（瀏覽器一次只能有一種頁面尺寸）
  const sameTrim = project.volumes.every((v) => v.spec.trimWidth === size.width && v.spec.trimHeight === size.height);
  const canAll = project.volumes.length > 1 && sameTrim;
  const [all, setAll] = useState(false);
  const [others, setOthers] = useState<Record<number, ComposedVolume>>({});
  const results = all && !proof ? project.volumes.map((_, i) => (i === volume ? r : others[i])) : [r];
  const proofMatch = proof && range.trim() ? pageListMatcher(range) : null;
  const proofCount = proofMatch ? r.pages.filter((p, i) => proofMatch({ index: i, folio: p.folio })).length : r.pages.length;
  const allReady = results.every(Boolean);
  const ready = (results.filter(Boolean) as ComposedVolume[]);
  const onVolume = useCallback((i: number, res: ComposedVolume) => setOthers((o) => (o[i] === res ? o : { ...o, [i]: res })), []);
  const overflow = r.pages.filter((p) => p.overflow).length;
  const hasColophon = r.pages.some((page) => page.kind === 'colophon');
  const colophonOverflow = useColophonOverflow(project, volume, hasColophon);
  const colophon = project.content.colophon;
  // 全套一次輸出時，每一冊的權利聲明都要檢查，不能只看目前這冊
  const checkVolumes = all ? project.volumes.map((_, i) => i) : [volume];
  const colophonErrors = [...new Set([
    ...onlineFontOutputErrors(project),
    ...(hasColophon || (all && ready.some((res) => res.pages.some((page) => page.kind === 'colophon'))) ? formalOutputErrors(project, 'print', all ? undefined : volume) : []),
    ...checkVolumes.flatMap((v) => linkedRightsErrors(colophon, interiorOf(project), 'print', v, project.volumes[v]?.id)),
  ])];
  const fill = signatureFill(r.pages.length, volumePrintSpec(project, volume).format, project.volumes[volume]?.pagesPerSheet);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  useEffect(() => {
    if (!go) return;
    if(onlineFontOutputErrors(project).length){setGo(false);return;}
    const style = document.getElementById('page-rule');
    const pad = crop ? SLUG : bleed;
    const w = size.width + pad * 2;
    const h = size.height + pad * 2;
    const before = style?.textContent ?? '';
    if (style) style.textContent = `@page{size:${w}mm ${h}mm;margin:0}`;
    const title = document.title;
    document.title = `${project.name || 'book'}-內文${all && !proof ? '-全套' : project.volumes.length > 1 ? `-${volumeName(project, volume)}` : ''}${proof ? `-校樣-${round}` : ''}`;
    let done = false;
    const restore = () => {
      if (done) return;
      done = true;
      document.title = title;
      if (style) style.textContent = before;
      window.removeEventListener('afterprint', restore);
      setGo(false);
      onClose();
    };
    window.addEventListener('afterprint', restore);
    ref.current?.close();
    requestAnimationFrame(() => requestAnimationFrame(() => {
      void settleFontLoads().then(() => document.fonts?.ready).then(()=>{const current=useEditor.getState().project;const errors=onlineFontOutputErrors(current?.id===project.id?current:project);if(errors.length){restore();window.alert(errors.join('；'));return;}window.print();});
    }));
    return () => window.removeEventListener('afterprint', restore);
  }, [go, crop, bleed, size, project, volume, onClose, all, proof, round]);
  return (
    <>
      <dialog ref={ref} className="dialog" aria-labelledby="ip-print-title" onClose={() => { if (!go) onClose(); }}>
        <form method="dialog" className="dialog-body" onSubmit={(e) => e.preventDefault()}>
          <DialogHeader id="ip-print-title" title="輸出正文" closeLabel="關閉輸出正文" onClose={() => ref.current?.close()} />
          <div className="mode-list" role="radiogroup" aria-label="輸出版本">
            <button type="button" role="radio" aria-checked={!crop} className="mode" onClick={() => setCrop(false)}>
              <span className="mode-name">成品尺寸</span>
              <span className="mode-detail">{size.width} × {size.height} mm，每頁一張，交印廠或做電子書</span>
            </button>
            <button type="button" role="radio" aria-checked={crop} className="mode" onClick={() => setCrop(true)}>
              <span className="mode-name">加裁切線</span>
              <span className="mode-detail">四周各留 {SLUG} mm 並畫上裁切線，方便核對與手工裁切</span>
            </button>
          </div>
          <label className="toggle">
            <input type="checkbox" name="interiorProof" checked={proof} onChange={(e) => setProof(e.target.checked)} />
            <span>校樣（每頁加「校樣・日期・校次」，可只印部分頁）</span>
          </label>
          {proof && (
            <div className="field-pair">
              <SelectField name="proofRound" label="校次" value={round} options={['一校', '二校', '三校', '付印前'].map((x) => [x, x] as [string, string])} onChange={setRound} />
              <TextInput name="proofRange" label="頁碼範圍（留空＝全部）" value={range} onChange={setRange} placeholder="例如 1-20, iii, #5" />
            </div>
          )}
          {proof && range.trim() !== '' && <p className="note field-hint">符合的頁：<span className="num">{proofCount}</span> 頁{proofCount === 0 ? '，請檢查頁碼範圍' : ''}。頁碼照頁面上印的寫；#5 表示第 5 張。</p>}
          {canAll && !proof && (
            <>
              <label className="toggle">
                <input type="checkbox" name="interiorAll" checked={all} onChange={(e) => setAll(e.target.checked)} />
                <span>全部 {project.volumes.length} 冊一次輸出</span>
              </label>
              <p className="note field-hint">{all ? (allReady ? `${project.volumes.length} 冊都排好了，共 ${ready.reduce((n, x) => n + x.pages.length, 0)} 頁，存成一個 PDF；第二步再拖回來切成每冊一個檔案。` : `正在排其他分冊（${ready.length} / ${project.volumes.length}）…`) : '一個列印工作印完全套，不必逐冊切換。'}</p>
            </>
          )}
          <label className="toggle">
            <input type="checkbox" name="interiorBleed" checked={bleed > 0} onChange={(e) => setBleed(e.target.checked ? 3 : 0)} />
            <span>四周加 3 mm 出血</span>
          </label>
          <label className="toggle">
            <input type="checkbox" name="interiorPaperColor" checked={includePaper} onChange={e => setPaperOutput(e.target.checked)} />
            <span>PDF 保留紙張底色</span>
          </label>
          <p className="field-hint"><span className="ip-paper-swatch" style={{ backgroundColor: paperOutputColor(layout, includePaper) }} aria-hidden="true" />{includePaper ? `輸出紙色 ${selectedPaper}；如有出血，紙色延伸至出血線。` : '不印紙色，保留實際紙張的自然顏色；章首、圖表及其他設計色彩不受影響。'}{includePaper && selectedPaper !== '#ffffff' && !proof ? ' 全頁底色可能增加印製成本，正式交印請與印廠確認。' : ''}</p>
          <p className="note field-hint">有滿版圖、章首色帶或頁面底圖時打開：貼齊成品邊的圖與色塊會延伸到出血線，裁切後不留白邊。{crop ? '' : `頁面尺寸變成 ${size.width + 6} × ${size.height + 6} mm。`}</p>
          <ColorOutputPanel state={color} onChange={setColor} onDecide={onDecide} layout={layout} size={size} paper={paperOutputColor(layout, includePaper)} results={ready} ready={allReady} />
          <dl className="readout">
            <dt>範圍</dt><dd>{project.volumes.length > 1 ? volumeName(project, volume) : '全書'}，{proofMatch ? <>校樣印 <span className="num">{proofCount}</span> / {r.pages.length} 頁</> : <>共 <span className="num">{r.pages.length}</span> 頁</>}</dd>
            <dt>頁碼</dt><dd className="num">書前 {r.frontCount - r.frontBlank} 頁{r.frontBlank ? `（另有空白紙 ${r.frontBlank} 頁）` : ''}，正文 {r.bodyFirst}–{r.bodyLast}</dd>
            <dt>印刷帖數</dt><dd>{fill.blanks ? `每帖 ${fill.signature} 頁，${fill.signatures} 帖還差 ${fill.blanks} 頁，印廠會補空白頁；可加內封、廣告頁或微調版心湊齊` : `每帖 ${fill.signature} 頁，剛好 ${fill.signatures} 帖`}</dd>
          </dl>
          {colophonErrors.map((error) => <p className="dialog-alert" role="alert" key={error}>{error}</p>)}
          {colophonOverflow && <p className="dialog-alert" role="alert">版權頁超出版心。請在出版資訊的「版權頁」調整內容或版式。</p>}
          {overflow > 0 && <p className="dialog-alert" role="alert">有 {overflow} 頁內容超出版心（預覽中以紅框標示），建議先調整圖片寬度或拆開表格。</p>}
          <p className="note">列印視窗請選「另存為 PDF」，縮放 100%，關閉頁首頁尾並開啟背景圖形。頁面尺寸已由檔案指定。</p>
          <div className="dialog-actions">
            <button type="button" className="btn btn-quiet" onClick={() => ref.current?.close()}>取消</button>
            <button type="button" className="btn btn-primary" disabled={!ts.fresh || !allReady || !isMono || colophonOverflow || colophonErrors.length > 0 || proofCount === 0} onClick={async () => {
              if (onlineFontOutputErrors(project).length) return;
              if (hasColophon) {
                await loadColophonFonts(project, volume).catch(() => undefined);
                if (colophonOverflows(project, volume)) return;
              }
              setGo(true);
            }}>{!ts.fresh || !allReady ? '排版中…' : !isMono ? '正在找彩色頁…' : '列印為 PDF'}</button>
          </div>
          {proof ? <p className="note">校樣只供校對，不做交印的裁切框與書籤；定稿後取消勾選「校樣」再輸出交印 PDF。</p> : all ? <SplitFinish project={project} results={ready} target={{ trimWidth: size.width, trimHeight: size.height, bleed, insets: [bleed, SLUG], label: '內文' }} /> : <PdfFinish
            project={project}
            filename={`${project.name || 'book'}-內文${project.volumes.length > 1 ? `-${volumeName(project, volume)}` : ''}_交印.pdf`}
            options={{
              targets: [{ trimWidth: size.width, trimHeight: size.height, bleed, insets: [bleed, SLUG], label: '內文' }],
              title: fullTitle(project.content) || project.name,
              author: authorNames(project.content).join('、'),
              subject: project.content.subtitle,
              keywords: project.content.keywords,
              outline: r.toc.filter((e) => e.level <= 2).map((e) => ({ title: [e.num, e.text].filter(Boolean).join('\u3000'), page: e.page, level: e.level })),
              expectedPages:r.pages.length,
              expectedTextPages:expectedPdfTextPages(r.pages.map((page,i)=>pageHTML(page,i))),
              images: expectedImages(pagesHtml(r, interiorOf(project)), interiorOf(project).images),
            }}
          />}
          <EpubExport project={project} volume={volume} />
        </form>
      </dialog>
      {all && project.volumes.map((_, i) => i === volume ? null : <VolumeTypesetProbe key={i} project={project} volume={i} onDone={onVolume} />)}
      {go && <InteriorPrint results={ready} layout={layout} size={size} crop={crop} bleed={bleed} includePaper={includePaper} isMono={color.mode === 'color' ? undefined : isMono ?? undefined} proof={proof ? { word: layout.script === 'tc' ? '校樣' : '校样', label: `${layout.script === 'tc' ? '校樣' : '校样'}・${new Date().toLocaleDateString('sv-SE')}・${round}`, match: proofMatch } : undefined} />}
    </>
  );
}

/** 全套一次輸出時在背景排其他分冊，排好就回報。 */
function VolumeTypesetProbe({ project, volume, onDone }: { project: Project; volume: number; onDone: (volume: number, result: ComposedVolume) => void }) {
  const ts = useTypeset(project, volume);
  useEffect(() => { if (ts.fresh && ts.result) onDone(volume, ts.result); }, [ts.fresh, ts.result, volume, onDone]);
  return null;
}

/** 全套一次輸出的第二步：把存好的 PDF 拖回來，依各冊頁數切成每冊一個交印 PDF，打包成 ZIP。 */
function SplitFinish({ project, results, target }: { project: Project; results: ComposedVolume[]; target: PageTarget }) {
  const input = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<{ kind: 'idle' | 'busy' } | { kind: 'done'; text: string } | { kind: 'error'; text: string }>({ kind: 'idle' });
  const title = fullTitle(project.content) || project.name;
  const run = async (file: File) => {
    const guard=()=>{const current=useEditor.getState().project;return onlineFontOutputErrors(current?.id===project.id?current:project);};
    const errors=guard();if(errors.length){setState({kind:'error',text:errors.join('；')});return;}
    setState({ kind: 'busy' });
    try {
      const parts = results.map((res, i) => ({
        name: `${project.name || 'book'}-內文-${volumeName(project, i)}`,
        pages: res.pages.length,
        expectedTextPages:expectedPdfTextPages(res.pages.map((page,i)=>pageHTML(page,i))),
        title: `${title}・${volumeName(project, i)}`,
        outline: res.toc.filter((e) => e.level <= 2).map((e) => ({ title: [e.num, e.text].filter(Boolean).join('\u3000'), page: e.page, level: e.level })),
      }));
      const out = await splitVolumesPdf(await file.arrayBuffer(), parts, { targets: [target], author: authorNames(project.content).join('、'), subject: project.content.subtitle, keywords: project.content.keywords });
      const latest=guard();if(latest.length){setState({kind:'error',text:latest.join('；')});return;}
      const url = URL.createObjectURL(new Blob([out.zip as BlobPart], { type: 'application/zip' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `${(project.name || 'book').replace(/[\\/:*?"<>|]/g, '_')}-內文-全套_交印.zip`;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      setState({ kind: 'done', text: `已下載，切成 ${out.files.length} 個檔案：${out.files.map((f) => `${f.name}（${f.pages} 頁${f.matched < f.pages ? `，${f.pages - f.matched} 頁對不上開本` : ''}；字體資源 ${f.fonts.resources.length} 項，未內嵌 ${f.fonts.unembedded} 項，應有文字但無字體資源 ${f.fonts.missingTextResourcePages.length} 頁）`).join('、')}。` });
    } catch (e) {
      const m = e instanceof Error ? /^pages:(\d+):(\d+)$/.exec(e.message) : null;
      setState({ kind: 'error', text: m ? `這個 PDF 有 ${m[1]} 頁，全套應該是 ${m[2]} 頁。請確認存的是剛才全套一次輸出的檔案，且列印時沒有選頁碼範圍。` : '讀不了這個 PDF，請確認是剛從列印視窗存下的檔案。' });
    }
  };
  return (
    <section className="pdf-finish" aria-labelledby="split-finish-title">
      <h3 id="split-finish-title" className="group-title">第二步：切成每冊一個交印 PDF</h3>
      <p className="note">把剛存好的全套 PDF 拖進來，會依各冊頁數切開，每冊加上裁切框、出血框、書名與章節書籤，打包成一個 ZIP。</p>
      <button type="button" className="drop-zone" disabled={state.kind === 'busy'} onClick={() => input.current?.click()}
        onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) void run(f); }}>
        {state.kind === 'busy' ? '處理中…' : '選擇或拖入全套 PDF'}
      </button>
      <input ref={input} type="file" accept="application/pdf,.pdf" hidden aria-label="選擇全套 PDF" onChange={(e) => { const f = e.target.files?.[0]; if (f) void run(f); e.target.value = ''; }} />
      {state.kind === 'done' && <p className="note" role="status">{state.text}</p>}
      {state.kind === 'error' && <p className="note is-warn" role="alert">{state.text}</p>}
    </section>
  );
}

function InteriorPrint({ results, layout, size, crop, bleed, includePaper, isMono, proof }: { results: ComposedVolume[]; layout: InteriorLayout; size: { width: number; height: number }; crop: boolean; bleed: number; includePaper: boolean; isMono?: (volume: number, index: number) => boolean; proof?: { word: string; label: string; match: ((p: { index: number; folio: string }) => boolean) | null } }) {
  const host = document.getElementById('print-root');
  const root = useRef<HTMLDivElement>(null);
  // 出血：列印前把貼邊的圖與色塊往外延伸（列印用 DOM 每次重新產生，延伸不會累加）
  // 螢幕模式下 #print-root 是 display:none，量不到尺寸；量測時暫時在畫面外排版，量完還原
  useLayoutEffect(() => {
    const el = root.current;
    const box = document.getElementById('print-root');
    if (!el || !box || bleed <= 0) return;
    const prev = box.getAttribute('style');
    box.style.cssText = 'display:block;position:absolute;left:-100000px;top:0;visibility:hidden';
    el.dataset.bleedExtended = String(extendToBleed(el, size.width, bleed));
    el.dataset.bleedMeasured = el.querySelector('.ip-page')?.getBoundingClientRect().width ? 'yes' : 'no';
    if (prev === null) box.removeAttribute('style');
    else box.setAttribute('style', prev);
  }, [bleed, size.width, results]);
  // 黑白頁的覆寫樣式要在列印前放進 <head>
  useLayoutEffect(() => { if (isMono) ensureMonoStyles(); }, [isMono]);
  if (!host) return null;
  const mark = proof ? `<div class="ip-proofmark" aria-hidden="true"><span>${esc(proof.label)}</span><b>${esc(proof.word)}</b></div>` : '';
  const paper = paperOutputColor(layout, includePaper);
  const vars = bookVars(layout, size);
  const mv = isMono ? monoVars({ ...vars, '--ip-paper-color': paper }) : {};
  const pages = results.flatMap((result, v) => result.pages.flatMap((p, i) => {
    if (proof?.match && !proof.match({ index: i, folio: p.folio })) return [];
    const h = proof ? pageHTML(p, i) : printLinks(pageHTML(p, i), v, i);
    const html = mark ? h.replace(/<\/div>$/, `${mark}</div>`) : h;
    return [{ html: isMono?.(v, i) ? monoPageHTML(html, mv) : html, mono: !!isMono?.(v, i) }];
  }));
  const marks = (() => {
    // 裁切線：離成品邊 3 mm 起畫 6 mm
    const o = SLUG;
    const W = size.width;
    const H = size.height;
    const s = 'position:absolute;background:#000;';
    const hz = (x: number, y: number) => `<i style="${s}left:${x}mm;top:${y}mm;width:6mm;height:0.25pt"></i>`;
    const vt = (x: number, y: number) => `<i style="${s}left:${x}mm;top:${y}mm;width:0.25pt;height:6mm"></i>`;
    return [
      hz(o - 9, o), hz(o + W + 3, o), hz(o - 9, o + H), hz(o + W + 3, o + H),
      vt(o, o - 9), vt(o + W, o - 9), vt(o, o + H + 3), vt(o + W, o + H + 3),
    ].join('');
  })();
  const paintBleed = bleed > 0 && paper !== '#ffffff';
  const sheetInset = `--ip-paper-bleed-inset:${paperBleedInset(bleed, crop ? SLUG : bleed)}mm;`;
  // 黑白頁外面的 .ip-sheet 也要是黑白（出血線內的紙色、章首底色畫在 sheet 的 ::before）
  const sheetClass = (mono: boolean) => `ip-sheet${paintBleed && !mono ? ' ip-paper-bleed' : ''}${mono ? ` ${MONO_CLASS}` : ''}`;
  const sheetVars = (mono: boolean) => (mono ? `${varsStyle(mv).replace(/"/g, '&quot;')};` : '');
  const body = crop
    ? pages.map((p) => `<div class="${sheetClass(p.mono)}" style="${sheetVars(p.mono)}${sheetInset}width:${size.width + SLUG * 2}mm;height:${size.height + SLUG * 2}mm;padding:${SLUG}mm">${p.html}<div class="ip-crop">${marks}</div></div>`).join('')
    : bleed > 0
      ? pages.map((p) => `<div class="${sheetClass(p.mono)}" style="${sheetVars(p.mono)}${sheetInset}width:${size.width + bleed * 2}mm;height:${size.height + bleed * 2}mm;padding:${bleed}mm;overflow:hidden">${p.html}</div>`).join('')
      : pages.map((p) => p.html).join('');
  return createPortal(
    <div ref={root} className={`${bookClass(layout)}${bleed > 0 ? ' ip-bleed' : ''}`} lang={bookLang(layout)} style={{ ...vars, '--ip-paper-color': paper } as CSSProperties} dangerouslySetInnerHTML={{ __html: body }} />,
    host,
  );
}
