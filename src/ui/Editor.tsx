import {onlineFontOutputErrors,assertOnlineFontOutputAllowed} from '../core/fontChecks';
import { DialogHeader } from './DialogHeader';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { flushContinuousInputs } from './continuousInputs';
import { flaps, geometry } from '../core/geometry';
import type { Finding } from '../core/preflight';
import { authorNames, bookOf, fullTitle, volumeName } from '../core/project';
import type { Book, OutputMode, Project } from '../core/types';
import { Sheet } from '../template/Sheet';
import { fileTitle, MODE_LABEL, pageRules } from '../template/output';
import { Canvas } from './Canvas';
import { CoverFilmstrip } from './CoverStyleCenter';
import { coverTemplateDef } from '../template/coverTemplates';
import { sameThumbBook } from './Thumbs';
import { COVER_SECTIONS, fieldRoute, navigate, projectRoute, routeHref, takeAction } from './route';
import { ProjectHeader } from './Shell';
import { PanelResizer } from './PanelResizer';
import type { SectionId } from './route';
import { SECTION_LABEL, SectionPanel, sectionOf } from './Sections';
import { ImageExport } from './ImageExport';
import { ColophonSheets } from './ColophonStudio';
import { specSheet } from '../core/specsheet';
import { download } from './download';
import { PdfFinish } from './PdfFinishPanel';
import { Fold } from './Fold';
import { CmykExport } from './CmykExport';
import { hardcoverOf } from '../core/hardcover';
import { plateLabel, usedProcesses } from '../template/finishes';
import { FinishExport } from './FinishExport';
import { downloadProject } from './SaveStatus';
import { useEditor } from './store';
import { usePreflight, useVolumeSummaries } from './usePreflight';


export function CoverWorkbench({ project, section }: { project: Project; section: SectionId }) {
  const select = useEditor((s) => s.select);
  const edit = useEditor((s) => s.edit);
  const outputMode = useEditor((s) => s.outputMode);
  const volume = useEditor((s) => s.volume);
  const book = bookOf(project, volume);
  const pre = usePreflight(project, outputMode, book.volumeIndex);
  const summaries = useVolumeSummaries(project, outputMode);
  const [exporting, setExporting] = useState(false);

  // 瀏覽器直接列印與交付按鈕皆必須先提交尚在預覽的最後值。
  useEffect(() => {
    const before = () => flushSync(() => flushContinuousInputs());
    window.addEventListener('beforeprint', before);
    return () => window.removeEventListener('beforeprint', before);
  }, []);
  const openExport = () => {
    flushContinuousInputs();
    // 上次選了「全部分冊」且冊數沒變就沿用，否則預設只輸出目前這一冊
    const { printVolumes, setPrintVolumes, setPrintKind } = useEditor.getState();
    setPrintKind('jacket');
    const all = project.volumes.length > 1 && printVolumes.length === project.volumes.length;
    if (!all) setPrintVolumes([book.volumeIndex]);
    setExporting(true);
  };
  const go = (s: SectionId) => navigate(projectRoute(project.id, 'cover', s), true);
  // 從出版交付中心過來時直接打開輸出視窗
  useEffect(() => {
    if (takeAction('cover-export')) openExport();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const pick = (field: string) => {
    select(field);
    // 分冊、開本、版權頁與全套書號在出版資訊
    const target = field.startsWith('set.') ? 'set' : sectionOf(field, flaps(book.spec).back > 0);
    if (target === section) return;
    if (COVER_SECTIONS.includes(target as SectionId)) go(target as SectionId);
    else navigate(fieldRoute(project.id, target));
  };

  // 專業編輯的「編輯文字內容」：跳到對應的書稿欄位
  const pickRef = useRef(pick);
  pickRef.current = pick;
  useEffect(() => {
    const f = (e: Event) => pickRef.current((e as CustomEvent<string>).detail);
    addEventListener('cover:pick-field', f);
    return () => removeEventListener('cover:pick-field', f);
  }, []);

  const tabs = (
    <nav className="seg cover-faces" aria-label="編輯分頁">
      {COVER_SECTIONS.map((s) => (
        <a key={s} className="seg-item" href={routeHref(projectRoute(project.id, 'cover', s))} aria-current={s === section ? 'page' : undefined}
          onClick={(e) => { e.preventDefault(); go(s); }}>
          {SECTION_LABEL[s]}
        </a>
      ))}
    </nav>
  );
  return (
    <div className="workbench cover-bench">
      <TopBar project={project} errors={pre.errors} warnings={pre.warnings} onExport={openExport} />
      <aside className="panel panel-edit" aria-label="編輯">
        <PanelResizer edge="left" />
        <div className="panel-scroll">
          <h2 className="cover-sel-title">{SECTION_LABEL[section]}</h2>
          <SectionPanel project={project} book={book} section={section} />
          <section id="cover-preflight-panel" className="cover-check" aria-label="印前檢查">
            <Preflight project={project} book={book} findings={pre.findings} errors={pre.errors} warnings={pre.warnings} summaries={summaries} onPick={pick} />
          </section>
        </div>
      </aside>
      <Canvas book={book} onPick={pick} onPickElement={() => { if (section !== 'style') go('style'); }} lead={tabs} />
      <CoverFilmstrip book={book} books={project.volumes.map((_, i) => bookOf(project, i))} value={project.style.template}
        onPick={(id) => edit('style.template', (p) => { const d = coverTemplateDef(id); p.style.template = d.id; p.style.palette = { ...d.palette }; })} />
      {exporting && <ExportDialog project={project} onClose={() => setExporting(false)} />}
      <PrintRoot project={project} mode={outputMode} />
    </div>
  );
}

function TopBar({ project, errors, warnings, onExport }: { project: Project; errors: number; warnings: number; onExport: () => void }) {
  return (
    <ProjectHeader project={project} title="封面設計">
      <a className={`check-chip${errors ? ' is-error' : warnings ? ' is-warn' : ''}`} href="#cover-preflight-panel" title="跳到印前檢查"
        onClick={(e) => { e.preventDefault(); document.getElementById('cover-preflight-panel')?.scrollIntoView({ block: 'start', behavior: 'smooth' }); }}>
        {errors ? `${errors} 項需修正` : warnings ? `${warnings} 項提醒` : '印前檢查通過'}
      </a>
      <button type="button" className="btn btn-primary" onClick={onExport}>
        輸出
      </button>
    </ProjectHeader>
  );
}

const SEVERITY_LABEL = { error: '需修正', warning: '提醒', pass: '通過' } as const;

function Preflight({ project, book, findings, errors, warnings, summaries, onPick }: {
  project: Project; book: Book; findings: Finding[]; errors: number; warnings: number;
  summaries: { errors: number; warnings: number }[]; onPick: (f: string) => void;
}) {
  const setVolume = useEditor((s) => s.setVolume);
  const open = findings.filter((f) => f.severity !== 'pass');
  const passed = findings.filter((f) => f.severity === 'pass');
  const multi = project.volumes.length > 1;
  return (
    <>
      <div className="check-head">
        <h2>印前檢查</h2>
        <p className="check-sum">
          {multi ? `${volumeName(project, book.volumeIndex)}：` : ''}
          {errors || warnings ? <span className="num">{errors} 項需修正，{warnings} 項提醒</span> : '沒有待處理的項目'}
        </p>
      </div>
      {open.length > 0 && (
        <ul className="check-list">
          {open.map((f) => <CheckItem key={f.id} f={f} onPick={onPick} />)}
        </ul>
      )}
      <p className="check-more">
        {passed.length > 0 && <span className="muted">另有 <span className="num">{passed.length}</span> 項已通過。</span>}
        <a href={routeHref(projectRoute(project.id, 'check', 'cover'))}>封面完整檢查清單</a>
      </p>
      {multi && (
        <section className="vol-summary" aria-labelledby="vol-summary-title">
          <h3 id="vol-summary-title">各分冊</h3>
          <ul>
            {project.volumes.map((v, i) => {
              const s = summaries[i] ?? { errors: 0, warnings: 0 };
              const current = i === book.volumeIndex;
              return (
                <li key={v.id}>
                  <button type="button" className="vol-row" aria-current={current ? 'true' : undefined} onClick={() => setVolume(i)}>
                    <span className="vol-row-name">{volumeName(project, i)}</span>
                    <span className={`vol-row-state${s.errors ? ' is-error' : s.warnings ? ' is-warn' : ''}`}>
                      {s.errors ? `${s.errors} 項需修正` : s.warnings ? `${s.warnings} 項提醒` : '通過'}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="note">其他分冊只列出資料檢查；文字是否排得下，切換到該冊後才會檢查。</p>
        </section>
      )}
    </>
  );
}

function CheckItem({ f, onPick }: { f: Finding; onPick: (field: string) => void }) {
  return (
    <li className={`check check-${f.severity}`}>
      <span className="check-badge">{SEVERITY_LABEL[f.severity]}</span>
      <div className="check-body">
        {f.field ? (
          <button type="button" className="check-title link-btn" onClick={() => onPick(f.field!)}>
            {f.title}
          </button>
        ) : (
          <p className="check-title">{f.title}</p>
        )}
        <p className="check-detail">{f.detail}</p>
      </div>
    </li>
  );
}

const MODE_DETAIL: Record<OutputMode, string> = {
  print: '含出血，交印刷廠製版',
  proof: '含出血、裁切線、折線與安全區，給作者與編輯核對',
  digital: '淨尺寸，不含出血，給網站或電子書',
};

function ExportDialog({ project, onClose }: { project: Project; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const mode = useEditor((s) => s.outputMode);
  const setMode = useEditor((s) => s.setOutputMode);
  const volume = useEditor((s) => s.volume);
  const printVolumes = useEditor((s) => s.printVolumes);
  const setPrintVolumes = useEditor((s) => s.setPrintVolumes);
  const printPart = useEditor((s) => s.printPart);
  const setPrintPart = useEditor((s) => s.setPrintPart);
  const printPlate = useEditor((s) => s.printPlate);
  const setPrintPlate = useEditor((s) => s.setPrintPlate);
  const processes = usedProcesses(project.style);
  const plate = mode !== 'digital' && printPlate && (printPlate === 'dieline' || processes.includes(printPlate)) ? printPlate : null;
  const printEffect = useEditor((s) => s.printEffect);
  const setPrintEffect = useEditor((s) => s.setPrintEffect);
  const effect = !plate && printEffect && processes.length > 0;
  const pre = usePreflight(project, mode, volume);
  const summaries = useVolumeSummaries(project, mode);
  const multi = project.volumes.length > 1;
  const all = project.volumes.map((_, i) => i);
  const scope: 'one' | 'all' = multi && printVolumes.length === project.volumes.length ? 'all' : 'one';


  const targets = scope === 'all' ? all : [volume];
  const errors = targets.reduce((n, i) => n + (i === volume ? pre.errors : (summaries[i]?.errors ?? 0)), 0);
  const warnings = targets.reduce((n, i) => n + (i === volume ? pre.warnings : (summaries[i]?.warnings ?? 0)), 0);
  const checking = mode !== 'digital' && pre.pending;
  const fontErrors=onlineFontOutputErrors(project);
  const blocked=fontErrors.length>0||(mode!=='digital'&&errors>0);
  // 精裝：有勒口的是護封，另可輸出書殼；無勒口精裝只有書殼
  const hardcover = targets.some((i) => hardcoverOf(project.volumes[i]!.spec));
  const withJacket = targets.some((i) => hardcoverOf(project.volumes[i]!.spec) && project.volumes[i]!.spec.binding === 'flapped');
  const part = withJacket ? printPart : undefined;
  const sizes = [...new Set(targets.map((i) => { const g = geometry(bookOf(project, i, part).spec, mode); return `${g.page.width} × ${g.page.height}`; }))];

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  const print = () => {
    if(blocked||checking)return;
    try{assertOnlineFontOutputAllowed(useEditor.getState().project??project);}catch(e){window.alert(e instanceof Error?e.message:'固定字體尚未驗收');return;}
    setPrintVolumes(targets);
    const title = document.title;
    document.title = fileTitle(project, mode, targets, part, plate, effect);
    const restore = () => {
      document.title = title;
      window.removeEventListener('afterprint', restore);
    };
    window.addEventListener('afterprint', restore);
    ref.current?.close();
    // 等所有字型切片下載完再列印，避免 PDF 裡出現代替字型
    requestAnimationFrame(() => requestAnimationFrame(() => { void (async()=>{
      try {
        const {prepareCoverPrintFonts}=await import('./snapshot');
        const sheets=[...document.querySelectorAll<HTMLElement>('#print-root > .psg-sheet')];
        if(!sheets.length)throw Error('找不到可列印的封面印張');
        for(const sheet of sheets)await prepareCoverPrintFonts(sheet);
        assertOnlineFontOutputAllowed(useEditor.getState().project??project);
        window.print();
      }catch(e){restore();window.removeEventListener('afterprint',restore);window.alert(e instanceof Error?e.message:'封面字體尚未完成驗收');}
    })(); }));
  };

  return (
    <dialog ref={ref} className="dialog" aria-labelledby="export-title" onClose={onClose}>
      <form method="dialog" className="dialog-body" onSubmit={(e) => e.preventDefault()}>
        <DialogHeader id="export-title" title="輸出" closeLabel="關閉輸出" onClose={() => ref.current?.close()} />
        <h3 className="group-title export-step">{mode === 'digital' ? '選版本，列印為 PDF' : '第一步：選版本，列印為 PDF'}</h3>
        <div className="mode-list" role="radiogroup" aria-label="輸出版本">
          {(Object.keys(MODE_LABEL) as OutputMode[]).map((m) => (
            <button key={m} type="button" role="radio" aria-checked={mode === m} className="mode" onClick={() => setMode(m)}>
              <span className="mode-name">{MODE_LABEL[m]}</span>
              <span className="mode-detail">{MODE_DETAIL[m]}</span>
            </button>
          ))}
        </div>
        {withJacket && (
          <div className="segmented" role="radiogroup" aria-label="精裝輸出">
            <button type="button" role="radio" aria-checked={printPart === 'jacket'} className="segment" onClick={() => setPrintPart('jacket')}>護封（帶勒口）</button>
            <button type="button" role="radio" aria-checked={printPart === 'case'} className="segment" onClick={() => setPrintPart('case')}>書殼（包邊、書槽）</button>
          </div>
        )}
        {mode !== 'digital' && (
          <div className="segmented segmented-wrap" role="radiogroup" aria-label="印刷內容">
            <button type="button" role="radio" aria-checked={!plate && !effect} className="segment" onClick={() => setPrintPlate(null)}>彩色印刷</button>
            {processes.length > 0 && <button type="button" role="radio" aria-checked={effect} className="segment" onClick={() => setPrintEffect(true)}>工藝效果校樣</button>}
            {processes.map((p) => (
              <button key={p} type="button" role="radio" aria-checked={plate === p} className="segment" onClick={() => setPrintPlate(p)}>{plateLabel(p)}</button>
            ))}
            <button type="button" role="radio" aria-checked={plate === 'dieline'} className="segment" onClick={() => setPrintPlate('dieline')}>刀模版</button>
          </div>
        )}
        {plate && mode !== 'digital' && (
          <p className="note">{plate === 'dieline' ? '刀模與加工參考版：只有裁切線、出血線、折線（精裝另有書槽），與封面同尺寸，給印廠核對。' : `${plateLabel(plate)}：要加工的元素依字形、線條與圖形輪廓印成 100% 黑，其餘留白，尺寸與位置和彩色版完全相同。CMYK 輸出時只用黑版；需要專色分版請用下方「特殊工藝分版與交付」。`}</p>
        )}
        {effect && mode !== 'digital' && (
          <p className="note">工藝效果校樣：在彩色版上加入燙金、燙銀、局部 UV 與凹凸的螢幕模擬，頁面右下角標示「非交印文件」，只供確認效果，不能交印。</p>
        )}
        {!plate && !effect && processes.length > 0 && mode !== 'digital' && (
          <p className="note">彩色印刷版是正式主印版，不含任何工藝模擬像素；加工處依「特殊工藝 › 印製設定」照印或鏤空。</p>
        )}
        {hardcover && !withJacket && <p className="note">精裝無護封：輸出的是書殼，四周出血為包邊寬，校樣版另標出書槽。</p>}
        {multi && (
          <div className="segmented" role="radiogroup" aria-label="輸出範圍">
            <button type="button" role="radio" aria-checked={scope === 'one'} className="segment" onClick={() => setPrintVolumes([volume])}>
              只輸出{volumeName(project, volume)}
            </button>
            <button type="button" role="radio" aria-checked={scope === 'all'} className="segment" onClick={() => setPrintVolumes(all)}>
              全部 {project.volumes.length} 冊，合成一個 PDF
            </button>
          </div>
        )}
        <dl className="readout">
          <dt>頁面尺寸</dt>
          <dd className="num">{sizes.join('、')} mm，{targets.length > 1 ? `共 ${targets.length} 頁，每冊一頁` : '單頁'}</dd>
          <dt>印前檢查</dt>
          <dd>{errors ? `${errors} 項需修正` : '沒有需修正的項目'}{warnings ? `，${warnings} 項提醒` : ''}</dd>
        </dl>
        {fontErrors.length>0&&<p className="dialog-alert" role="alert">{fontErrors.join('；')}。所有輸出版本均須通過字體驗收。</p>}
        {mode!=='digital'&&errors>0&&<p className="dialog-alert" role="alert">印刷版與校樣版需要先修正印前檢查的問題{scope === 'all' ? '（看右側「各分冊」）' : ''}。</p>}
        <p className="note">
          列印視窗請選「另存為 PDF」，縮放 100%，關閉頁首頁尾並開啟背景圖形。頁面尺寸已由檔案指定{targets.length > 1 ? '，各冊開本不同時每頁尺寸也會不同' : ''}。
        </p>
        <div className="dialog-actions">
          <button type="button" className="btn btn-quiet" onClick={() => ref.current?.close()}>
            取消
          </button>
          <button type="button" className="btn btn-primary" disabled={blocked || checking} onClick={print}>
            {checking ? '檢查中' : '列印為 PDF'}
          </button>
        </div>
        {mode !== 'digital' && !effect && (
          <PdfFinish
            project={project}
            filename={`${fileTitle(project, mode, targets, part, plate)}_交印.pdf`}
            options={{
              targets: targets.map((i) => { const g = geometry(bookOf(project, i, part).spec, mode); return { trimWidth: g.trim.width, trimHeight: g.trim.height, bleed: g.bleed, insets: [g.offset], label: `${volumeName(project, i)}${part === 'case' ? '書殼' : '封面'}` }; }),
              title: `${fullTitle(project.content) || project.name}（封面）`,
              author: authorNames(project.content).join('、'),
              subject: project.content.subtitle,
              keywords: project.content.keywords,
            }}
          />
        )}
        {mode !== 'digital' && processes.length > 0 && (
          <Fold id="export.finish" title="特殊工藝分版與交付（專色 PDF、效果校樣、工藝說明）">
            <FinishExport project={project} volumes={targets} part={part} blocked={blocked || checking} />
          </Fold>
        )}
        {mode === 'print' && (
          <Fold id="export.cmyk" title="進階：點陣 CMYK 交印 PDF">
            <CmykExport project={project} volumes={targets} part={part} plate={plate} blocked={blocked || checking || effect} />
          </Fold>
        )}
        <Fold id="export.more" title="其他檔案：預覽圖片、印製規格單、專案檔">
          <div className="btn-row">
            <button type="button" className="btn btn-outline btn-sm" onClick={() => download(`${fullTitle(project.content) || project.name}_印製規格單.txt`, specSheet(project), 'text/plain')}>
              印製規格單
            </button>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => downloadProject(project)}>
              下載專案檔
            </button>
          </div>
          <ImageExport project={project} volume={volume} />
        </Fold>
      </form>
    </dialog>
  );
}

/** 列印時輸出選定分冊的印張，每冊一頁；螢幕上隱藏。 */
// 保留原生列印與自動 PDF 取證路徑，不延遲真正的輸出資料。
const PrintSheet = memo(Sheet, (a, b) => a.mode === b.mode && a.page === b.page && a.plate === b.plate && a.effect === b.effect && sameThumbBook(a.book, b.book));

function PrintRoot({ project, mode }: { project: Project; mode: OutputMode }) {
  const host = document.getElementById('print-root');
  const volume = useEditor((s) => s.volume);
  const chosen = useEditor((s) => s.printVolumes);
  const count = project.volumes.length;
  const volumes = useMemo(() => (chosen.length > 1 ? chosen.filter((i) => i < count) : [volume]), [chosen, count, volume]);
  const kind = useEditor((s) => s.printKind);
  const printPart = useEditor((s) => s.printPart);
  const printPlate = useEditor((s) => s.printPlate);
  const printEffect = useEditor((s) => s.printEffect);
  useEffect(() => {
    const style = document.getElementById('page-rule');
    if (!style) return;
    if (kind === 'colophon') {
      const spec = bookOf(project, volume).block;
      style.textContent = `@page colophon{size:${spec.trimWidth}mm ${spec.trimHeight}mm;margin:0}`;
    } else {
      const rules = pageRules(project, mode, volumes, printPart);
      if (style.textContent !== rules) style.textContent = rules;
    }
  }, [project, mode, volumes, kind, volume, printPart]);
  if (!host) return null;
  if (kind === 'colophon') return createPortal(<ColophonSheets project={project} volume={volume} />, host);
  return createPortal(volumes.map((i) => <PrintSheet key={i} book={bookOf(project, i, printPart)} mode={mode} page={`vol${i}`} plate={mode !== 'digital' && printPlate && (printPlate === 'dieline' || usedProcesses(project.style).includes(printPlate)) ? printPlate : undefined} effect={mode !== 'digital' && !printPlate && printEffect && usedProcesses(project.style).length > 0} />), host);
}

