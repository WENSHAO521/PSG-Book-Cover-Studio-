import { publicationTemplate } from '../core/publicationRecord';
import { formalOutputErrors } from '../core/compliance';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { colophonPlain, colophonText, copyrightDefaults, creativeCommonsStatement, standardCopyrightStatement, volumePrintSpec, type ColophonMedium } from '../core/colophon';
import { colophonOverflows, fitColophon, loadColophonFonts, type ColophonFit } from '../core/colophonPage';
import { ColophonDetailSeg, ColophonFitFields, ColophonFitReport, ColophonOutputGroup } from './ColophonFit';
import { COLOPHON_MASTERS, colophonMasterOf, colophonMasterPreset, matchesColophonMasterPreset, applyColophonMasterPreset, type ColophonMasterId } from '../core/colophonMasters';
import { ColophonMasterPicker } from './ColophonMasterPicker';
import { ColophonPresetManager } from './ColophonPresetManager';
import { COLOPHON_ALIGNMENTS, colophonAlignmentOf, type ColophonAlignment } from '../core/colophonAlignment';
import { EpubExport } from './EpubExport';
import { CATALOG_MODES, CC_LICENSES, COLOPHON_LAYOUT_RANGE, PUBLICATION_LANGUAGES } from '../core/extras';
import { chapterTitle, interiorOf } from '../core/interior';
import { currencyOf } from '../core/bookset';
import { COLOPHON_TEMPLATES, copyrightRecordReady, effectiveCopyrightYear, DEPOSIT_STATES, defaultLegalDeposit, depositIssues, JURISDICTION_CHOICES, type LegalDepositRecord, officialCatalogReady, PSG_PERMISSIONS, publicationRules, publishingIssues, RIGHTS_MEDIA, supplementalRightReady, SUPPLEMENTAL_RIGHTS, emptySupplementalRight, type SupplementalRight } from '../core/publishingRules';
import { authorNames, bookLanguageOf, bookOf, colophonLang, uid, volumeName } from '../core/project';
import { isCjk, languageLabel } from '../core/languages';
import type { Colophon, Project, Volume } from '../core/types';
import { ProjectHeader } from './Shell';
import { InfoNav } from './InfoNav';
import { projectRoute, routeHref, takeAction } from './route';
import { Field, Icon, NumberInput, TextArea, TextInput } from './fields';
import { Group } from './Sections';
import { ColophonLanguageGroup, LegacyRightsPanel, OriginalWorkGroup, RightsRecordsEditor } from './ColophonRights';
import { CompliancePanel, IsbnAssignmentsGroup, MarketsField, PublicationTypeGroup } from './ColophonCompliance';
import { useEditor } from './store';

/** 版權頁內容（含自動適配與分頁）。封面、內文、全套與「版權頁」頁面都用這一份 HTML，排法只在 colophon.css。 */
export function ColophonBlock({ project, volume }: { project: Project; volume: number }) {
  const fit = useColophonFit(project, volume);
  return <>{fit.pages.map((html, i) => <div className="cp-host" data-page={i + 1} key={i} dangerouslySetInnerHTML={{ __html: html }} />)}</>;
}

/** 成品尺寸的版權頁各頁（列印、獨立 PDF 與「版權頁」頁面的預覽共用）。 */
export function ColophonSheets({ project, volume, draftPreview = false, fit: given }: { project: Project; volume: number; draftPreview?: boolean; fit?: ColophonFit }) {
  const spec = bookOf(project, volume).block;
  const fit = given ?? fitColophon(project, volume, draftPreview);
  return <>{fit.pages.map((html, i) => (
    <div className="cp-page" data-page={i + 1} key={i} style={{ width: `${spec.trimWidth}mm`, height: `${spec.trimHeight}mm` }}
      dangerouslySetInnerHTML={{ __html: html }} />
  ))}</>;
}

/** 量度後的版權頁排法：先照目前字體排，版權頁字體載入後重新量度。 */
export function useColophonFit(project: Project, volume: number, draftPreview = false, medium: ColophonMedium = 'print'): ColophonFit & { fontsReady: boolean } {
  const [loaded, setLoaded] = useState<{ project: Project; volume: number; medium: ColophonMedium }>();
  useEffect(() => {
    let active = true;
    void loadColophonFonts(project, volume, draftPreview, medium).catch(() => undefined)
      .then(() => document.fonts?.ready)
      .then(() => { if (active) setLoaded({ project, volume, medium }); });
    return () => { active = false; };
  }, [project, volume, draftPreview, medium]);
  return { ...fitColophon(project, volume, draftPreview, medium), fontsReady: loaded?.project === project && loaded.volume === volume && loaded.medium === medium };
}

/** 小預覽卡：封面「版權頁」分頁與「全套」頁用，字級與正式版權頁相同，只是不畫整頁。 */
export function ColophonCard({ project, volume }: { project: Project; volume: number }) {
  return (
    <div className="cp-card" aria-label="版權頁預覽">
      <ColophonBlock project={project} volume={volume} />
    </div>
  );
}

/** 複製文字與列印 PDF。列印時把成品尺寸的版權頁放進 #print-root。 */
export function useColophonActions(project: Project, volume: number) {
  const setPrintKind = useEditor((s) => s.setPrintKind);
  const [copied, setCopied] = useState(false);
  const text = colophonText(project, volume);
  const copy = async () => {
    const errors = formalOutputErrors(project, 'print', volume);
    if (errors.length) {
      setCopied(false);
      window.alert(errors.join('\n'));
      return;
    }
    try {
      await navigator.clipboard.writeText(colophonPlain(text));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };
  const print = async () => {
    const errors = formalOutputErrors(project, 'print', volume);
    if (errors.length) {
      window.alert(errors.join('\n'));
      return;
    }
    await loadColophonFonts(project, volume).catch(() => undefined);
    if (colophonOverflows(project, volume)) {
      window.alert('版權頁自動適配與分頁後仍有內容超出版心，請調整內容或版式後再列印。');
      return;
    }
    setPrintKind('colophon');
    const reset = () => {
      setPrintKind('jacket');
      window.removeEventListener('afterprint', reset);
    };
    window.addEventListener('afterprint', reset);
    requestAnimationFrame(()=>requestAnimationFrame(()=>{const current=useEditor.getState().project;const errors=formalOutputErrors(current?.id===project.id?current:project,'print',volume);if(errors.length){reset();window.alert(errors.join('；'));return;}window.print();}));
  };
  return { copied, copy, print };
}

/** 列印用：成品尺寸的 @page 與版權頁。 */
export function ColophonPrintRoot({ project, volume }: { project: Project; volume: number }) {
  const host = document.getElementById('print-root');
  const kind = useEditor((s) => s.printKind);
  const spec = bookOf(project, volume).block;
  useEffect(() => {
    const style = document.getElementById('page-rule');
    if (style && kind === 'colophon') style.textContent = `@page colophon{size:${spec.trimWidth}mm ${spec.trimHeight}mm;margin:0}`;
  }, [kind, spec.trimWidth, spec.trimHeight]);
  if (!host || kind !== 'colophon') return null;
  // 自動適配後的全部頁面（分頁、雙語分頁時不只一頁）
  return createPortal(<ColophonSheets project={project} volume={volume} />, host);
}

function ColophonButtons({ project, volume }: { project: Project; volume: number }) {
  const { copied, copy, print } = useColophonActions(project, volume);
  return (
    <div className="btn-row">
      <button type="button" className="btn btn-outline btn-sm" onClick={copy}>
        <Icon name={copied ? 'check' : 'copy'} /> {copied ? '已複製' : '複製文字'}
      </button>
      <button type="button" className="btn btn-outline btn-sm" onClick={print}>列印版權頁 PDF</button>
    </div>
  );
}

/** 封面工作區「版權頁」分頁：預覽，欄位在「版權頁」頁面填寫。 */
export function ColophonSummary({ project, volume }: { project: Project; volume: number }) {
  const href = `#/p/${encodeURIComponent(project.id)}/info/colophon`;
  return (
    <div className="cp-summary">
      <p className="note">封面與內文共用同一張版權頁：在「版權頁」頁面填寫一次，這裡、內文排版的書頁和列印 PDF 都會一起更新。</p>
      <a className="btn btn-primary btn-sm" href={href}>到「版權頁」頁面編輯</a>
      <ColophonCard project={project} volume={volume} />
      <ColophonButtons project={project} volume={volume} />
    </div>
  );
}

/** 「版權頁」頁面：封面與內文共用的版權頁，左邊填寫，右邊是成品尺寸的頁面。 */
export function ColophonStudio({ project }: { project: Project }) {
  const form = useRef<HTMLDivElement>(null);
  const rawVolume = useEditor((s) => s.volume);
  const volume = Math.min(rawVolume, project.volumes.length - 1);
  const { print } = useColophonActions(project, volume);
  const [previewMedium, setPreviewMedium] = useState<ColophonMedium>('print');
  const [zoom, setZoom] = useState('fit');
  const [viewportWidth, setViewportWidth] = useState(0);
  const previewViewport = useRef<HTMLDivElement>(null);
  const pageBlock = bookOf(project, volume).block;
  useEffect(() => {
    const node = previewViewport.current;
    if (!node) return;
    const measure = () => setViewportWidth(node.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [previewMedium]);
  const previewZoom = zoom === 'fit' ? (viewportWidth ? Math.min(1, Math.max(.01, (viewportWidth - 8) / (pageBlock.trimWidth * 96 / 25.4))) : undefined) : Number(zoom) / 100;
  const fit = useColophonFit(project, volume, true, previewMedium === 'epub' ? 'print' : previewMedium);
  const overflow = fit.overflow;
  const { jurisdiction, rights } = project.content.colophon;
  const pendingLicence = jurisdiction !== 'legacy' && rights.mode === 'cc' && !rights.licenseConfirmed;
  // 從出版交付中心過來時直接列印
  useEffect(() => {
    if (takeAction('colophon-print')) void print();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const id = project.id;
  const multi = project.volumes.length > 1;
  const interiorOn = project.interior?.front.colophon ?? true;
  const pro = useState(false);
  return (
    <div className="workbench info-bench is-colophon">
      <ProjectHeader project={project} title="出版資訊" />
      <InfoNav project={project} current="colophon" form={form} />
      <aside className="cp-rules" aria-label="出版地區與規則">
        <div className="panel-scroll" ref={form}>
          <h1 className="info-panel-title">版權頁</h1>
          {multi && <p className="note">目前顯示「{volumeName(project, volume)}」</p>}
          <div className="cp-form">
            <ColophonFields project={project} volume={volume} part="region" pro={pro} />
            <CompliancePanel project={project} />
          </div>
        </div>
      </aside>
      <section className="canvas info-canvas" aria-label="版權頁預覽">
        <div className="cp-preview">
          <div className="cp-toolbar">
            <ColophonDetailSeg project={project} />
            <select className="input cp-medium" aria-label="預覽出版形式" title="預覽出版形式" value={previewMedium} onChange={e=>setPreviewMedium(e.target.value as ColophonMedium)}><option value="print">印刷版</option><option value="pdf">PDF 電子版</option><option value="epub">EPUB 電子版</option></select>
            {previewMedium !== 'epub' && <div className="cp-zoom-tools">
              <label htmlFor="cp-preview-zoom">預覽縮放</label>
              <select id="cp-preview-zoom" className="input" value={zoom} onChange={e => setZoom(e.target.value)}>
                <option value="fit">適合寬度</option>{[25,50,75,100,125,150,200].map(n => <option key={n} value={String(n)}>{n}%</option>)}
              </select>
              {zoom === 'fit' && <span className="num muted">{previewZoom === undefined ? '—' : Math.round(previewZoom * 100) + '%'}</span>}
            </div>}
            <span className="cp-size num muted">{previewMedium === 'epub' ? '流式排版' : `${pageBlock.trimWidth} × ${pageBlock.trimHeight} mm`}</span>
          </div>
          {previewMedium === 'epub' ? <div className="cp-epub-preview">
            <p className="note">電子書沒有固定紙張頁數。以下草稿文字隨編輯更新；完成正式出版檢查後可預覽打包成品。</p>
            <details><summary>EPUB 版權頁草稿文字</summary><pre className="cp-epub-draft">{colophonPlain(colophonText(project, volume, 'epub', true))}</pre></details>
            <EpubExport project={project} volume={volume} colophonOnly />
          </div> : <>
          {pendingLicence && <p className="note" role="status">授權草稿預覽：Creative Commons 授權尚未確認，確認前不可複製或正式輸出。</p>}
          <div className="cp-preview-viewport" ref={previewViewport}>
          <div className="cp-preview-pages" data-pages={fit.pages.length} data-fonts-ready={fit.fontsReady}>
            {fit.pages.map((html, i) => (
              <div className="cp-preview-page" key={i} style={{ width: `${pageBlock.trimWidth * (previewZoom ?? 1)}mm`, height: `${pageBlock.trimHeight * (previewZoom ?? 1)}mm` }}>
                <div className="cp-page" data-page={i + 1} style={{ width: `${pageBlock.trimWidth}mm`, height: `${pageBlock.trimHeight}mm`, transform: `scale(${previewZoom ?? 1})` }}
                  dangerouslySetInnerHTML={{ __html: html }} />
              </div>
            ))}
          </div>
          </div>
          <ColophonFitReport fit={fit} />
          {overflow && <p className="dialog-alert" role="alert">版權頁文字超出版心。請精簡文字或調整版式。</p>}
          {previewMedium === 'print' ? <ColophonButtons project={project} volume={volume} /> : <p className="note">此為 PDF 電子版欄位及權利聲明預覽。正式電子書請從出版交付輸出。</p>}
          </>}
        </div>
      </section>
      <aside className="panel panel-edit cp-inspector" aria-label="版權頁資料">
        <div className="panel-scroll">
          <ColophonOutputGroup project={project} />
          <div className="cp-form">
            <ColophonFields project={project} volume={volume} part="data" pro={pro} previewMedium={previewMedium} />
            <p className="note cp-links">
              書名、作者與出版社在出版資訊的<a href={routeHref(projectRoute(id, 'info', 'book'))}>「書目」</a>、ISBN 與定價在<a href={routeHref(projectRoute(id, 'info', 'book'))}>「書目」的書號與定價</a>。
              內文排版{interiorOn ? '會把這一頁排在扉頁背面' : <>目前<a href={routeHref(projectRoute(id, 'layout', 'pages'))}>關閉了版權頁</a></>}。
            </p>
          </div>
        </div>
      </aside>
      <ColophonPrintRoot project={project} volume={volume} />
    </div>
  );
}

export function useColophonOverflow(project: Project, volume: number, enabled = true, draftPreview = false, medium: 'print' | 'pdf' = 'print'): boolean {
  const [fit, setFit] = useState<{ project: Project; volume: number; overflow: boolean }>();
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const measure = () => {
      if (active) setFit({ project, volume, overflow: colophonOverflows(project, volume, draftPreview, medium) });
    };
    measure();
    void loadColophonFonts(project, volume, draftPreview, medium).catch(() => undefined).then(measure);
    return () => { active = false; };
  }, [project, volume, enabled, draftPreview, medium]);
  return enabled && fit?.project === project && fit.volume === volume && fit.overflow;
}

function Select<T extends string>({ name, label, value, choices, onChange, hint }: {
  name: string; label: string; value: T; choices: ReadonlyArray<{ id: T; label: string }>;
  onChange: (value: T) => void; hint?: string;
}) {
  return (
    <Field name={name} label={label} hint={hint}>
      {(id) => <select id={id} name={name} className="input" value={value} aria-describedby={id + '-hint'}
        onChange={(e) => { const choice = choices.find(({ id }) => id === e.target.value); if (choice) onChange(choice.id); }}>
        {choices.map((choice) => <option value={choice.id} key={choice.id}>{choice.label}</option>)}
      </select>}
    </Field>
  );
}

const LICENSE_MODES = [
  { id: 'reserved', label: '標準版權聲明（保留權利）' },
  { id: 'cc', label: 'Creative Commons 開放授權' },
  { id: 'custom', label: '自訂版權聲明' },
  { id: 'records', label: '依權利紀錄生成（分範圍管理）' },
] as const;

const MARK_MODES = [
  { id: 'none', label: '不顯示' }, { id: 'mono', label: '單色' }, { id: 'color', label: '彩色' },
] as const;

const LAYOUT_FIELDS = [
  { id: 'fontSize', label: '字號', step: 0.5, unit: 'pt' },
  { id: 'leading', label: '行距', step: 0.05, unit: '倍' },
  { id: 'paragraphGap', label: '段距', step: 0.5, unit: 'mm' },
  { id: 'marginTop', label: '上邊距', step: 1, unit: 'mm' },
  { id: 'marginSide', label: '左右邊距', step: 1, unit: 'mm' },
  { id: 'marginBottom', label: '下邊距', step: 1, unit: 'mm' },
] as const;

export function CurrencyInput({ name, label = '定價幣別', price, value, onChange }: {
  name: string; label?: string; price: string; value: string | undefined; onChange: (value: string | undefined) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const typed = (draft ?? value ?? '').trim().toUpperCase();
  const valid = !typed || /^[A-Z]{3}$/.test(typed);
  const source = currencyOf(price);
  return <Field name={name} label={label} hint={value ? '人工覆寫' : source ? '自動帶入：' + source : '輸入 ISO 4217 代碼，例如 HKD、CNY、USD。'} error={valid ? null : '請輸入三個英文字母'}>
    {(id) => <input id={id} name={name} className="input num" value={draft ?? value ?? ''} maxLength={3}
      placeholder={source || 'HKD'} aria-describedby={id + '-hint'} aria-invalid={!valid}
      onChange={(e) => {
        const next = e.target.value.toUpperCase();
        setDraft(next);
        if (!next || /^[A-Z]{3}$/.test(next)) onChange(next || undefined);
      }}
      onBlur={() => setDraft(null)} />}
  </Field>;
}

/** 書目、製作、授權與版式沿用同一份書稿資料。 */
export function ColophonFields({ project, volume = 0, part = 'all', pro, previewMedium = 'print' }: { project: Project; volume?: number; part?: 'all' | 'region' | 'data'; pro?: [boolean, (v: boolean) => void]; previewMedium?: ColophonMedium }) {
  const edit = useEditor((s) => s.edit);
  const multi = project.volumes.length > 1;
  const book = bookOf(project, volume);
  const v = book.volumeIndex;
  const vol = project.volumes[v]!;
  const col = project.content.colophon;
  const { catalog, rights, layout } = col;
  const masterPreset = colophonMasterPreset(layout.master, book.block.trimWidth, book.block.trimHeight);
  const masterPresetMatched = matchesColophonMasterPreset(layout, masterPreset);
  const { profile, sources } = publicationRules(col.jurisdiction);
  const legacy = col.jurisdiction === 'legacy';
  const editionTerm = profile?.edition?.terms['zh-Hant'] ?? '排印編排版權';
  const issues = publishingIssues(col);
  const own = useState(false);
  const [professional, setProfessional] = pro ?? own;
  const auto = copyrightDefaults(project);
  const lang = colophonLang(project);
  const authors = authorNames(project.content).join(isCjk(lang) ? '、' : ', ');
  const [importError, setImportError] = useState(false);
  const print = volumePrintSpec(project, v);
  const set = <K extends keyof Colophon>(key: K, value: Colophon[K]) => edit('content.colophon.' + key, (p) => {
    const c = p.content.colophon;
    c[key] = value;
    if (key === 'language') c.followBook = false;
    if (key === 'jurisdiction') {
      c.catalog.confirmed = false;
      c.rights.editionPdfConfirmed = false;
    }
    if (key === 'date') c.rights.editionPdfConfirmed = false;
  });
  const setCatalog = <K extends keyof Colophon['catalog']>(key: K, value: Colophon['catalog'][K]) =>
    edit('content.colophon.catalog.' + key, (p) => { p.content.colophon.catalog[key] = value; });
  const setRights = <K extends keyof Colophon['rights']>(key: K, value: Colophon['rights'][K]) =>
    edit('content.colophon.rights.' + key, (p) => {
      const colophon = p.content.colophon;
      const next = colophon.rights;
      next[key] = value;
      if (key === 'editionHolder' || key === 'editionYear' || key === 'editionUsesPublisher' || key === 'publisher' || key === 'mode') next.editionPdfConfirmed = false;
      if (key === 'mode' && value === 'custom' && !colophon.notice.trim()) {
        colophon.notice = standardCopyrightStatement(colophonLang(p), colophon.jurisdiction === 'legacy' ? undefined : colophon.jurisdiction);
      }
      if (key === 'mode' || key === 'cc') next.licenseConfirmed = false;
    });
  const setLayout = <K extends keyof Colophon['layout']>(key: K, value: Colophon['layout'][K]) =>
    edit('content.colophon.layout.' + key, (p) => { p.content.colophon.layout[key] = value; });
  const setVol = <K extends 'wordCount' | 'format' | 'pagesPerSheet' | 'printRun' | 'printerOverride' | 'printingPlaceOverride' | 'printingOverride'>(key: K, value: Volume[K]) =>
    edit('volumes.' + v + '.' + key, (p) => { p.volumes[v]![key] = value; });
  const deposit = vol.legalDeposit ?? defaultLegalDeposit();
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Hong_Kong', dateStyle: 'short' }).format();
  const setDeposit = <K extends keyof LegalDepositRecord>(key: K, value: LegalDepositRecord[K]) =>
    edit('volumes.' + v + '.legalDeposit.' + key, (p) => {
      const target = p.volumes[v]!;
      const next = target.legalDeposit ?? defaultLegalDeposit();
      next[key] = value;
      target.legalDeposit = next;
    });
  const hasRole = (role: string) => project.content.contributors.some((c) => c.roles.some((r) => r.role === role && !r.review));
  const fromContributors = { editor: hasRole('responsible-editor'), designer: hasRole('cover-designer') };
  const autoHint = (manual: string, fallback: string) => manual ? '人工覆寫' : fallback ? '自動帶入：' + fallback : '未填寫';
  return (
    <>
      {part !== 'data' && <>
      <Group title="出版地區與規則">
        <Select name="colophon.jurisdiction" label="出版法域" value={col.jurisdiction} choices={JURISDICTION_CHOICES} onChange={(value) => set('jurisdiction', value)}
          hint="決定版權聲明採用的法律用語與條文。" />
        <MarketsField project={project} />
        <label className="toggle toggle-field">
          <input type="checkbox" checked={professional} onChange={(e) => setProfessional(e.target.checked)} /> <span>顯示專業出版欄位</span>
        </label>
        {professional && <>
          <TextInput name="colophon.firstPublishedPlace" label="首次出版地" value={col.firstPublishedPlace ?? ''} onChange={(value) => set('firstPublishedPlace', value)} />
          <TextInput name="colophon.printingPlace" label="印刷地" value={col.printingPlace ?? ''} onChange={(value) => set('printingPlace', value)} />
          <TextInput name="colophon.contractLaw" label="出版合同適用法律" value={col.contractLaw ?? ''} onChange={(value) => set('contractLaw', value)} />
          {sources.map((source) => <p className="field-hint" key={source.url}>
            <a href={source.url} target="_blank" rel="noreferrer">{source.name} {source.provision}</a> · 核查日期 {source.reviewed}
          </p>)}
          {profile?.deposit && <p className="field-hint">
            {profile.deposit.conditions} 期限為 {profile.deposit.months} 個月，交付 {profile.deposit.copies} 份至{profile.deposit.agency}。
          </p>}
        </>}
        {sources.length > 0 && <p className="field-hint">已核查本配置列出的規則，其他出版要求需逐項核對。</p>}
        {issues.length > 0 && <ul className="note">{issues.map((issue) => <li key={issue}>{issue}</li>)}</ul>}
      </Group>
      {professional && profile?.deposit && <Group title="書刊註冊與法定送存">
        <p className="field-hint">{multi ? volumeName(project, v) + ' · ' : ''}{profile.deposit.agency}</p>
        <Select name="volumes.legalDeposit.status" label="送存狀態" value={deposit.status} choices={DEPOSIT_STATES} onChange={(value) => setDeposit('status', value)} />
        <div className="field-pair">
          {(['due', 'submitted'] as const).map((key) => <Field key={key} name={'volumes.legalDeposit.' + key}
            label={key === 'due' ? '核定送存期限' : '送存日期'}>
            {(id) => <input id={id} className="input" type="date" value={deposit[key]} onChange={(e) => setDeposit(key, e.target.value)} />}
          </Field>)}
          <NumberInput name="volumes.legalDeposit.copies" label="已送存份數" value={deposit.copies} min={0} max={999} step={1} unit="份"
            onChange={(value) => setDeposit('copies', Math.round(value))} />
          <TextInput name="volumes.legalDeposit.receipt" label="註冊確認或豁免依據" value={deposit.receipt} onChange={(value) => setDeposit('receipt', value)} />
        </div>
        {depositIssues(deposit, profile.deposit.copies, today).map((issue) => <p className="note is-warn" key={issue}>{issue}</p>)}
      </Group>}
      </>}
      {part !== 'region' && <>
      <ColophonLanguageGroup project={project} />
      <Group title="書目編目">
        <label className="toggle toggle-field">
          <input type="checkbox" name="colophon.followBook" checked={col.followBook === true} onChange={(e) => edit('content.colophon.followBook', (p) => {
            p.content.colophon.followBook = e.target.checked;
            if (!e.target.checked) p.content.colophon.language = lang;
          })} /> <span>版權頁語言跟隨書籍語言（{languageLabel(bookLanguageOf(project))}）</span>
        </label>
        <div className="field-pair">
          <Select name="colophon.language" label="版權頁語言" value={lang} choices={PUBLICATION_LANGUAGES} onChange={(value) => set('language', value)} />
          <Select name="colophon.catalog.mode" label="編目模式" value={catalog.mode} choices={CATALOG_MODES} onChange={(value) => setCatalog('mode', value)} />
        </div>
        {catalog.mode === 'publisher' && <p className="field-hint">主題詞與中圖分類號在<a href={routeHref(projectRoute(project.id, 'info', 'book'))}>「書目」的分類與主題</a>填寫。</p>}
        {catalog.mode === 'official' && <>
          {!legacy && <label className="toggle toggle-field">
            <input type="checkbox" checked={catalog.confirmed === true} disabled={!catalog.confirmed && !officialCatalogReady(col)}
              onChange={(e) => setCatalog('confirmed', e.target.checked)} /> <span>確認核發來源與編目原文</span>
          </label>}
          {!legacy && catalog.confirmed ? <pre className="note" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{catalog.text}</pre> : <>
          <TextArea name="colophon.catalog.text" label="官方 CIP 原文" rows={5} value={catalog.text} onChange={(value) => setCatalog('text', value)} hint="貼上或匯入核發機構提供的編目原文。" />
          <Field name="colophon.catalog.file" label="匯入 CIP 原文（UTF-8 文字檔）" error={importError ? '無法讀取檔案，請確認文字編碼。' : null}>
            {(id) => <input id={id} type="file" className="input" accept=".txt,text/plain" aria-describedby={id + '-hint'} onChange={async (event) => {
              const input = event.currentTarget;
              const file = input.files?.[0];
              input.value = '';
              if (!file) return;
              try {
                const text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
                edit('content.colophon.catalog.text', (p) => {
                  if (p.id === project.id && !p.content.colophon.catalog.confirmed) p.content.colophon.catalog.text = text;
                });
                setImportError(false);
              } catch { setImportError(true); }
            }} />}
          </Field>
          <div className="field-pair">
            <TextInput name="colophon.catalog.agency" label="編目機構" value={catalog.agency} onChange={(value) => setCatalog('agency', value)} />
            <TextInput name="colophon.cipNumber" label="CIP 核字號" value={col.cipNumber} onChange={(value) => set('cipNumber', value)} />
          </div>
          <TextInput name="colophon.catalog.source" label="來源資訊" value={catalog.source} onChange={(value) => setCatalog('source', value)} />
          </>}
        </>}
        {catalog.mode === 'custom' && <>
          <TextInput name="colophon.catalog.customTitle" label="編目標題" value={catalog.customTitle} onChange={(value) => setCatalog('customTitle', value)} />
          <TextArea name="colophon.catalog.customText" label="自訂編目原文" rows={5} value={catalog.customText} onChange={(value) => setCatalog('customText', value)} />
        </>}
      </Group>
      <Group title="出版製作">
        {/* 貢獻者已有責任編輯／封面設計時，版權頁直接用貢獻者資料，不再重複填寫 */}
        {(!fromContributors.editor || !fromContributors.designer) && <div className="field-pair">
          {!fromContributors.editor && <TextInput name="colophon.editor" label="責任編輯" value={col.editor} onChange={(value) => set('editor', value)} />}
          {!fromContributors.designer && <TextInput name="colophon.designer" label="封面設計" value={col.designer} onChange={(value) => set('designer', value)} />}
        </div>}
        {(fromContributors.editor || fromContributors.designer) && <p className="field-hint">{[fromContributors.editor ? '責任編輯' : '', fromContributors.designer ? '封面設計' : ''].filter(Boolean).join('、')}取自<a href={routeHref(projectRoute(project.id, 'info', 'book'))}>貢獻者</a>資料。</p>}
        <TextInput name="colophon.printer" label="預設承印單位" value={col.printer} onChange={(value) => set('printer', value)} />
        <TextInput name="volumes.printerOverride" label="本冊承印單位（選填）" value={vol.printerOverride ?? ''} placeholder={col.printer} onChange={value=>setVol('printerOverride',value||undefined)} />
        <TextInput name="volumes.printingPlaceOverride" label="本冊印刷地（選填）" value={vol.printingPlaceOverride ?? ''} placeholder={col.printingPlace} onChange={value=>setVol('printingPlaceOverride',value||undefined)} />
        <TextInput name="volumes.printRun" label="本冊印數（選填）" value={vol.printRun ?? ''} placeholder="例如：500 冊" onChange={value=>setVol('printRun',value||undefined)} hint="按實際印製紀錄填寫，不會輸出至電子版。" />
        <NumberInput name="colophon.sheetsPerSheet" label="全書預設開數" value={col.sheetsPerSheet} min={1} max={128} step={1} unit="開" onChange={(value) => set('sheetsPerSheet', Math.round(value))} />
        <div className="field-pair" key={vol.id}>
          {(['format', 'pagesPerSheet'] as const).map((key) => (
            <Field key={key} name={'volumes.' + key} label={key === 'format' ? '本冊開數' : '本冊每印張頁數'}
              hint={vol[key] ? '人工覆寫' : '自動帶入：' + print[key]}>
              {(id) => <input type="number" id={id} className="input num" min={1} max={key === 'format' ? 128 : 256} step={1}
                value={vol[key] ?? ''} placeholder={String(print[key])} aria-describedby={id + '-hint'}
                onChange={(e) => {
                  if (!e.target.value) setVol(key, undefined);
                  else if (e.target.validity.valid) setVol(key, e.target.valueAsNumber);
                }} />}
            </Field>
          ))}
          <TextInput name="volumes.wordCount" label={multi ? '本冊字數（' + volumeName(project, v) + '）' : '字數'}
            value={multi ? vol.wordCount ?? '' : vol.wordCount ?? col.wordCount}
            onChange={(value) => { if (multi || vol.wordCount !== undefined) setVol('wordCount', value); else set('wordCount', value); }} />
          {multi && <TextInput name="colophon.wordCount" label="全套字數" value={col.wordCount} onChange={(value) => set('wordCount', value)} />}

        </div>
        <p className="field-hint">自動帶入：{book.block.trimWidth} × {book.block.trimHeight} mm，{book.block.pages || '—'} 頁，{print.sheets === null ? '—' : Math.round(print.sheets * 100) / 100} 印張。</p>
        <div className="field-pair">
          <TextInput name="colophon.edition" label="版次" value={col.edition} onChange={(value) => set('edition', value)} />
          <TextInput name="colophon.printing" label="預設印次" value={col.printing} onChange={(value) => set('printing', value)} />
          <TextInput name="volumes.printingOverride" label="本冊印次（選填）" value={vol.printingOverride ?? ''} placeholder={col.printing} onChange={value=>setVol('printingOverride',value||undefined)} />
        </div>
      </Group>
      <IsbnAssignmentsGroup project={project} />
      <PublicationTypeGroup project={project} />
      <Group title="版權授權">
        <TextInput name="colophon.rights.publisher" label="法定出版者（版權頁）" value={rights.publisher} placeholder={auto.publisher} hint={autoHint(rights.publisher, auto.publisher)} onChange={(value) => setRights('publisher', value)} />
        <TextInput name="colophon.imprint" label="出版品牌" value={col.imprint ?? ''} placeholder="Panorama Scholarly Books" onChange={(value) => set('imprint', value)} />
        <TextArea name="colophon.publisherAddress" label="出版者公開地址" rows={2} value={col.publisherAddress ?? ''} onChange={value=>set('publisherAddress',value)} />
        <TextInput name="colophon.publisherEmail" label="出版者公開聯絡電郵" value={col.publisherEmail ?? ''} onChange={value=>set('publisherEmail',value)} hint="只填供讀者聯絡的公開地址；留空不印出。" />
        {rights.mode !== 'records' && <LegacyRightsPanel project={project} />}
        {rights.mode !== 'records' && !rights.legacyDisabled && <>
        <div className="cp-rights-record">
          <TextInput name="colophon.rights.workYear" label="作品著作權年份" value={rights.workYear} placeholder={auto.year} hint={rights.workYear.trim() ? '人工覆寫；清空即恢復自動同步。' : '自動同步：' + auto.year + '（出版年份優先）'} onChange={(value) => setRights('workYear', value)} />
          <div className="cp-rights-holder">
            <TextInput name="colophon.rights.workHolder" label="作品著作權人" value={rights.workHolder} onChange={(value) => setRights('workHolder', value)} hint="填寫權利人後即顯示作品版權。" />
            {authors && <button type="button" className="btn btn-quiet btn-sm cp-field-action" onClick={() => setRights('workHolder', authors)}>以作者名單填入權利人欄位</button>}
          </div>
        </div>
        {(legacy || profile?.edition) && <>
        <div className="cp-rights-record">
          <TextInput name="colophon.rights.editionYear" label="版本首次出版年份" value={rights.editionYear} placeholder={auto.year} hint={rights.editionYear.trim() ? '人工覆寫；清空即恢復自動同步。' : '自動同步：' + auto.year + '（出版年份優先）'} onChange={(value) => setRights('editionYear', value)} />
          <div className="cp-rights-holder">
            <TextInput name="colophon.rights.editionHolder" label={editionTerm + '持有人'} value={rights.editionHolder} placeholder={legacy && rights.editionUsesPublisher ? rights.publisher || auto.publisher : undefined}
              hint={autoHint(rights.editionHolder, legacy && rights.editionUsesPublisher ? rights.publisher || auto.publisher : '')} onChange={(value) => setRights('editionHolder', value)} />
            {!legacy && (rights.publisher.trim() || auto.publisher) && <button type="button" className="btn btn-quiet btn-sm cp-field-action"
              onClick={() => setRights('editionHolder', rights.publisher.trim() || auto.publisher)}>以法定出版者填入版本權利人欄位</button>}
          </div>
        </div>
        <label className="toggle toggle-field"><input type="checkbox" checked={rights.editionPdfConfirmed === true} onChange={e=>setRights('editionPdfConfirmed',e.target.checked)} /><span>已核實本版式設計版權亦適用固定版式 PDF 電子版</span></label>
        <p className="field-hint">未確認時僅在紙本顯示；不自動延伸至重排式 EPUB。權利人或年份改動後須重新確認。</p>
        {legacy && <label className="toggle toggle-field">
          <input type="checkbox" checked={rights.editionUsesPublisher} onChange={(e) => setRights('editionUsesPublisher', e.target.checked)} /> <span>由版權頁出版社持有排印編排版權</span>
        </label>}
        </>}
        </>}
        <Select name="colophon.rights.mode" label="版權聲明方式" value={rights.mode} choices={LICENSE_MODES} onChange={(value) => setRights('mode', value)} />
        {rights.mode === 'records' && <RightsRecordsEditor project={project} />}
        {rights.mode === 'reserved' && <Field name="colophon.rights.standard" label="標準聲明正文"
          hint={legacy || copyrightRecordReady(rights.workHolder, effectiveCopyrightYear(col, rights.workYear))
            ? '聲明隨版權頁語言更新。需要修改條款時，可選擇「自訂版權聲明」。'
            : '標準條款已顯示；填妥權利人即可使用自動年份生成作品版權行。'}>
          {(id) => <textarea id={id} className="input" rows={5} readOnly value={standardCopyrightStatement(lang, legacy ? undefined : col.jurisdiction)}
            lang={lang} aria-describedby={id + '-hint'} />}
        </Field>}
        {rights.mode === 'cc' && <Select name="colophon.rights.cc" label="Creative Commons 授權" value={rights.cc}
          choices={CC_LICENSES.map((id) => ({ id, label: id === 'CC0' ? 'CC0 1.0' : 'CC ' + id + ' 4.0' }))} onChange={(value) => setRights('cc', value)} />}
        {rights.mode === 'cc' && <Field name="colophon.rights.ccStatement" label="Creative Commons 聲明正文"
          hint={legacy || rights.licenseConfirmed ? '正文隨所選授權及版權頁語言更新。' : '右側顯示授權草稿；確認授權適用後才可正式輸出。'}>
          {(id) => <textarea id={id} className="input" rows={5} readOnly value={creativeCommonsStatement(lang, rights.cc)}
            lang={lang} aria-describedby={id + '-hint'} />}
        </Field>}
        {!legacy && rights.mode === 'cc' && <label className="toggle toggle-field">
          <input type="checkbox" checked={rights.licenseConfirmed === true} onChange={(e) => setRights('licenseConfirmed', e.target.checked)} /> <span>確認作品內容適用此 Creative Commons 授權</span>
        </label>}
        {rights.mode === 'custom' && <>
          <TextArea name="colophon.notice" label="自訂版權聲明" rows={6} value={col.notice}
            hint="此欄替換利用與授權條款。已填妥的權利人、年份及授權網址由上方權利欄位和下方網址欄排印。空白行可分段。"
            onChange={(value) => set('notice', value)} />
          {!col.notice.trim() && <button type="button" className="btn btn-outline btn-sm"
            onClick={() => set('notice', standardCopyrightStatement(lang, legacy ? undefined : col.jurisdiction))}>帶入標準聲明供修改</button>}
        </>}
        <TextInput name="colophon.rights.url" label="版權與授權網址" value={rights.url}
          placeholder={legacy && rights.mode !== 'custom' ? auto.url : undefined} onChange={(value) => setRights('url', value)} />
        {col.jurisdiction === 'HK' && <button type="button" className="btn btn-outline btn-sm"
          onClick={() => setRights('url', PSG_PERMISSIONS)}>使用 PSG 版權與授權政策網址</button>}
      </Group>
      <OriginalWorkGroup project={project} />
      {professional && !legacy && <SupplementalRights project={project} />}
      {part === 'all' && <ColophonOutputGroup project={project} />}
      <Group title="版式設定">
        <Select<ColophonMasterId> name="colophon.layout.master" label="專業排印母版" value={colophonMasterOf(layout.master).id} choices={COLOPHON_MASTERS}
          hint={colophonMasterOf(layout.master).description}
          onChange={value => setLayout('master', value)} />
        {previewMedium === 'epub' ? <p className="field-hint">EPUB 採閱讀器重排，不以固定紙張縮圖或頁數比較母版；選擇母版後可重新產生正式 EPUB 預覽。</p> : <ColophonMasterPicker project={project} volume={v} medium={previewMedium} onChange={id => setLayout('master', id)} />}
        <p className="field-hint">母版推薦參數（依目前分冊 {book.block.trimWidth} × {book.block.trimHeight} mm）：{masterPreset.fontSize} pt、行距 {masterPreset.leading} 倍、上／側／下邊距 {masterPreset.marginTop}／{masterPreset.marginSide}／{masterPreset.marginBottom} mm。</p>
        <p className="field-hint" role="status">{masterPresetMatched ? '目前排印數值與母版推薦相同。' : '目前保留原有或自訂排印數值。'} 切換母版不自動覆蓋數值。</p>
        <button type="button" className="btn btn-quiet btn-sm" disabled={masterPresetMatched}
          onClick={() => edit('content.colophon.layout.master-preset', p => {
            const c = p.content.colophon;
            const b = bookOf(p, v).block;
            c.layout = applyColophonMasterPreset(c.layout, colophonMasterPreset(c.layout.master, b.trimWidth, b.trimHeight));
          })}>套用母版推薦參數</button>
        <p className="field-hint">套用只更新字號、行距、段距、區塊與欄位間距及邊距，適用於本書稿所有分冊；不更改手動字體、出版資訊、授權、分隔線或自動適配設定。可使用編輯器撤銷。</p>
        <Select<ColophonAlignment> name="colophon.layout.alignment" label="段落對齊方式" value={colophonAlignmentOf(layout.alignment)} choices={COLOPHON_ALIGNMENTS}
          hint="智能對齊只處理長段落；署名、書號、網址及末行不強制拉伸。自然對齊依語言方向，跟隨母版保留母版構圖。" onChange={value=>setLayout('alignment',value)} />
        <ColophonPresetManager project={project} volume={v} />
        <label className="toggle toggle-field"><input type="checkbox" checked={layout.autoJurisdictionTemplate === true} onChange={e=>setLayout('autoJurisdictionTemplate',e.target.checked)} /><span>依出版法域自動選擇出版資訊順序</span></label>
        <Select name="colophon.layout.template" label="出版資訊區塊順序" value={publicationTemplate(col)} choices={COLOPHON_TEMPLATES}
          onChange={(value) => edit('content.colophon.layout.template',p=>{p.content.colophon.layout.template=value;p.content.colophon.layout.autoJurisdictionTemplate=false;})} />
        <p className="field-hint">自動模式：香港學術出版、中國內地出版、其他國際出版。只調整資訊區塊順序，不替代法律核查。手動選擇後即固定；專業排印母版獨立設定。</p>
        <div className="field-pair">
          {LAYOUT_FIELDS.map(({ id, label, step, unit }) => <NumberInput key={id} name={'colophon.layout.' + id} label={label}
            value={layout[id]} min={COLOPHON_LAYOUT_RANGE[id][0]} max={COLOPHON_LAYOUT_RANGE[id][1]} step={step} unit={unit} onChange={(value) => setLayout(id, value)} />)}
        </div>
        <ColophonFitFields project={project} />
        <label className="toggle toggle-field">
          <input type="checkbox" checked={layout.rules} onChange={(e) => setLayout('rules', e.target.checked)} /> <span>顯示分隔線</span>
        </label>
        <Select name="colophon.mark" label="全景印務標誌" value={col.mark ? layout.markTone : 'none'} choices={MARK_MODES}
          onChange={(value) => edit('content.colophon.mark', (p) => {
            p.content.colophon.mark = value !== 'none';
            if (value !== 'none') p.content.colophon.layout.markTone = value;
          })} />
      </Group>
      </>}
    </>
  );
}

const GRANTS = [
  { id: 'unspecified', label: '未指定' }, { id: 'non-exclusive', label: '非專有' }, { id: 'exclusive', label: '專有' },
] as const;

function SupplementalRights({ project }: { project: Project }) {
  const edit = useEditor((state) => state.edit);
  const rights = project.content.colophon.rights.supplemental ?? [];
  const interior = interiorOf(project);
  const targets: { id: string; label: string; target?: SupplementalRight['target'] }[] = [
    { id: 'colophon', label: '版權頁', target: undefined },
    ...interior.chapters.map((chapter) => ({
      id: 'chapter:' + chapter.id,
      label: '章節 · ' + [volumeName(project, chapter.volume), chapterTitle(chapter.md) || '未命名章節'].filter(Boolean).join(' · '),
      target: { kind: 'chapter' as const, id: chapter.id },
    })),
    ...interior.images.map((image) => ({
      id: 'image:' + image.id, label: '圖說 · ' + image.name, target: { kind: 'image' as const, id: image.id },
    })),
  ];
  const change = (right: SupplementalRight) => edit('content.colophon.rights.supplemental.' + right.id, (p) => {
    p.content.colophon.rights.supplemental = (p.content.colophon.rights.supplemental ?? []).map((item) =>
      item.id === right.id ? right : item);
  });
  return <Group title="分章、第三方材料與補充權利">
    <p className="field-hint">依材料或合同記錄權利。可將已確認的公開聲明放在版權頁、章首或插圖圖說。</p>
    {rights.map((right) => {
      const name = 'colophon.rights.supplemental.' + right.id;
      const targetId = right.target ? right.target.kind + ':' + right.target.id : 'colophon';
      const targetExists = targets.some(({ id }) => id === targetId);
      const choices = targetExists ? targets : [{ id: targetId, label: '原章節或圖片已移除' }, ...targets];
      const set = <K extends keyof SupplementalRight>(key: K, value: SupplementalRight[K]) =>
        change({ ...right, [key]: value, confirmed: false });
      return <fieldset key={right.id}>
        <legend>{right.subject || '補充權利紀錄'}</legend>
        <div className="field-pair">
          <Select name={name + '.type'} label="權利類型" value={right.type} choices={SUPPLEMENTAL_RIGHTS} onChange={(value) => set('type', value)} />
          <Select name={name + '.medium'} label="適用出版形式" value={right.medium} choices={RIGHTS_MEDIA} onChange={(value) => set('medium', value)} />
          <TextInput name={name + '.subject'} label="章節或材料" value={right.subject} onChange={(value) => set('subject', value)} />
          <TextInput name={name + '.holder'} label="權利人" value={right.holder} onChange={(value) => set('holder', value)} />
          <TextInput name={name + '.basis'} label="授權來源或合同依據" value={right.basis} onChange={(value) => set('basis', value)} />
          <TextInput name={name + '.territory'} label="授權地區" value={right.territory} onChange={(value) => set('territory', value)} />
          <TextInput name={name + '.language'} label="授權語言" value={right.language} onChange={(value) => set('language', value)} />
          {(['start', 'end'] as const).map((key) => <Field key={key} name={name + '.' + key} label={key === 'start' ? '授權生效日期' : '授權屆滿日期'}>
            {(id) => <input id={id} className="input" type="date" value={right[key]} onChange={(e) => set(key, e.target.value)} />}
          </Field>)}
          <Select name={name + '.grant'} label="授權性質" value={right.grant} choices={GRANTS} onChange={(value) => set('grant', value)} />
        </div>
        <label className="toggle toggle-field">
          <input type="checkbox" checked={right.sublicense} onChange={(e) => set('sublicense', e.target.checked)} /> <span>允許轉授權</span>
        </label>
        <Select name={name + '.target'} label="聲明位置" value={targetId} choices={choices}
          onChange={(id) => set('target', targets.find((choice) => choice.id === id)?.target)} />
        <TextArea name={name + '.publicText'} label="公開聲明" value={right.publicText} onChange={(value) => set('publicText', value)}
          hint="可填寫版權署名、材料來源或開放許可排除範圍。連結插圖後，同一圖片的每次引用都會附上聲明。" />
        <label className="toggle toggle-field">
          <input type="checkbox" checked={right.confirmed} disabled={!right.confirmed && (!targetExists || !supplementalRightReady(right))}
            onChange={(e) => change({ ...right, confirmed: e.target.checked })} /> <span>確認權利紀錄與公開聲明</span>
        </label>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => edit(name, (p) => {
          p.content.colophon.rights.supplemental = (p.content.colophon.rights.supplemental ?? []).filter((item) => item.id !== right.id);
        })}>移除權利紀錄</button>
      </fieldset>;
    })}
    <button type="button" className="btn btn-outline btn-sm" onClick={() => edit('content.colophon.rights.supplemental', (p) => {
      const next = p.content.colophon.rights.supplemental ?? [];
      p.content.colophon.rights.supplemental = [...next, emptySupplementalRight(uid())];
    })}>新增權利紀錄</button>
  </Group>;
}
