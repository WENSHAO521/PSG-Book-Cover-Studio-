import { memo, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { chapterTitle, specialChapterRole } from '../core/interior';
import { chapterRole, rolesOf } from '../core/structure';
import type { Interior, InteriorLayout, Project } from '../core/types';
import { bookClass, bookLang, bookVars, chapterNumberLabel, isVertical, PX_PER_MM } from '../interior/engine';
import {
  HEADING_FORMAT_LABEL, HEADING_FORMATS, KIND_LABEL, MASTER, NUMBER_FORMAT_LABEL, NUMBER_FORMATS, numberingOf, presetsOf, RESET_LABEL, RESET_SCOPES,
  applyStyle, deleteCustomStyle, exportCustomStyles, importCustomStyles, markRecent, presetById, renameCustomStyle, renderLayout, resolveSlot, saveAsCustomStyle,
  setStyleProp, styleReferences, toggleFavorite, type StyleKind, type StyleScope,
} from '../interior/styles';
import type { Source } from '../interior/styles/types';
import { isReprint, reprintConflicts } from '../core/edition';
import { download } from './download';
import { layoutWithPreset, styleSampleHTML } from '../interior/styles/thumb';
import { Field, TextInput, RangeInput } from './fields';
import { readInteriorImage } from './interiorFiles';
import { Fold } from './Fold';
import { useLazyMount } from './useLazyMount';

type EditInterior = (key: string, recipe: (it: Interior, p: Project) => void) => void;
type Size = { width: number; height: number };
type Scope = Exclude<StyleScope, { level: 'chapters' }>;

/** 這幾類加在書本根節點上，只有全書一層。 */
const BOOK_ONLY = new Set<StyleKind>(['running', 'paragraph', 'character', 'object']);

const SOURCE_LABEL: Record<Source, string> = { system: '系統預設', master: '母版', book: '全書', volume: '本冊', pageType: '頁面類型', chapter: '本章', local: '局部' };

/** 樣式縮圖：真的排一頁示範內容（同一套引擎與 CSS），縮小顯示。捲到附近才排。 */
const StyleThumb = memo(function StyleThumb({ interior, kind, preset, size, width }: { interior: Pick<Interior, 'layout' | 'styles' | 'images'>; kind: StyleKind; preset: string; size: Size; width: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useLazyMount(ref, '200px');
  const pageW = size.width * PX_PER_MM;
  const pageH = size.height * PX_PER_MM;
  const scale = width / pageW;
  const view = useMemo(() => {
    if (!shown) return null;
    const layout: InteriorLayout = layoutWithPreset(interior, kind, preset);
    return { layout, html: styleSampleHTML(layout, kind, interior.images) };
  }, [shown, interior, kind, preset]);
  return (
    <span ref={ref} className="ip-tpl-thumb es-thumb" style={{ width, height: pageH * scale }}>
      {view && (
        <span className={bookClass(view.layout)} lang={bookLang(view.layout)} style={{ ...(bookVars(view.layout, size) as CSSProperties), transform: `scale(${scale})` } as CSSProperties}
          dangerouslySetInnerHTML={{ __html: view.html }} />
      )}
    </span>
  );
});

/** 範圍選擇：全書、本冊、指定章節。 */
function ScopePicker({ project, interior, kind, scope, onScope }: { project: Project; interior: Interior; kind: StyleKind; scope: Scope; onScope: (s: Scope) => void }) {
  const toc = kind === 'toc';
  const chapters = toc ? [] : kind === 'matter'
    ? interior.chapters.filter((c) => c.kind !== 'body' || !!specialChapterRole(chapterTitle(c.md)))
    : interior.chapters.filter((c) => c.kind === 'body' && (kind === 'part' ? chapterRole(c, rolesOf(interior)) === 'part' : kind === 'chapter' ? chapterRole(c, rolesOf(interior)) !== 'part' : true));
  const value = scope.level === 'book' ? 'book' : scope.level === 'volume' ? `v:${scope.id}` : scope.level === 'pageType' ? `t:${scope.id}` : `c:${scope.id}`;
  return (
    <Field name={`styles.${kind}.scope`} label="套用範圍" hint={scope.level === 'book' ? '全書沒有另外設定的章節都用這款。' : '只改這個範圍，其他章節照全書設定。'}>
      {(id) => (
        <select id={id} className="input" value={value} onChange={(e) => {
          const v = e.target.value;
          onScope(v === 'book' ? { level: 'book' } : v.startsWith('v:') ? { level: 'volume', id: v.slice(2) } : v.startsWith('t:') ? { level: 'pageType', id: v.slice(2) as 'setToc' | 'volumeToc' } : { level: 'chapter', id: v.slice(2) });
        }}>
          <option value="book">{toc ? '全部目錄' : '全書'}</option>
          {toc && <option value="t:volumeToc">只改分冊目錄</option>}
          {toc && project.volumes.length > 1 && <option value="t:setToc">只改總目錄</option>}
          {project.volumes.length > 1 && project.volumes.map((v, i) => <option key={v.id} value={`v:${v.id}`}>{`第 ${i + 1} 冊`}</option>)}
          {chapters.length > 0 && (
            <optgroup label="單一章節">
              {chapters.map((c) => <option key={c.id} value={`c:${c.id}`}>{chapterTitle(c.md) || '未命名章節'}</option>)}
            </optgroup>
          )}
        </select>
      )}
    </Field>
  );
}

const ctxOf = (scope: Scope) => (scope.level === 'volume' ? { volumeId: scope.id } : scope.level === 'chapter' ? { chapterId: scope.id } : scope.level === 'pageType' ? { pageType: scope.id } : {});
const storedAt = (interior: Interior, scope: Scope, kind: StyleKind) => {
  const st = interior.styles;
  const map = scope.level === 'book' ? st?.book : scope.level === 'volume' ? st?.volumes?.[scope.id] : scope.level === 'pageType' ? st?.pageTypes?.[scope.id] : st?.chapters?.[scope.id];
  return map?.[kind];
};

/**
 * 樣式挑選器：一類子樣式（編首、章首、節標題、次級標題）的全部樣式，縮圖是真的排版結果。
 * 選範圍再點樣式；非全書範圍可以「改回繼承」。
 */
export function EditorialStylePicker({ project, interior, kind, size, edit, title, hint, lead, after, defaultOpen }: {
  project: Project; interior: Interior; kind: StyleKind; size: Size; edit: EditInterior; title?: string; hint?: string;
  /** 放在樣式縮圖前面的全書設定（起排、頁碼、書眉內容等），和樣式合成一組，不必在兩處找。 */
  lead?: ReactNode;
  /** 放在樣式縮圖後面的細項設定。 */
  after?: ReactNode;
  defaultOpen?: boolean;
}) {
  const [scope, setScope] = useState<Scope>({ level: 'book' });
  const source = useMemo(() => ({ layout: renderLayout(interior), styles: interior.styles, images: interior.images }), [interior]);
  // 縮圖用全書設定為底（本冊、本章的差異只在被選中的那款上）
  const scopeCtx = scope.level === 'chapter' ? { ...ctxOf(scope), volumeId: project.volumes[interior.chapters.find(c => c.id === scope.id)?.volume ?? 0]?.id } : ctxOf(scope);
  const resolved = resolveSlot(interior, kind, scopeCtx);
  const own = storedAt(interior, scope, kind);
  const vertical = isVertical(interior.layout);
  const favs = new Set(interior.styles?.favorites ?? []);
  const all = [...presetsOf(kind).map((p) => p.id).sort(), ...(interior.styles?.custom ?? []).filter((c) => c.kind === kind).map((c) => c.id)];
  // 收藏的排在母版設計之後、其他樣式之前
  const options = [MASTER, ...all.filter((id) => favs.has(id)), ...all.filter((id) => !favs.has(id))];
  const nameOf = (id: string) => (id === MASTER ? '母版設計' : presetsOf(kind).find((p) => p.id === id)?.name['zh-Hant'] ?? interior.styles?.custom?.find((c) => c.id === id)?.name ?? id);
  const limitOf = (id: string) => presetById(interior.styles?.custom?.find((c) => c.id === id)?.base ?? id)?.limits?.vertical;
  const unavailable = (id: string) => vertical && !!limitOf(id);
  const pick = (id: string) => { if (!unavailable(id)) edit(`styles.${kind}`, (it) => { applyStyle(it, scope, kind, id); markRecent(it, id); }); };
  const recent = (interior.styles?.recent ?? []).filter((id) => !unavailable(id) && id !== resolved.preset && id !== MASTER && all.includes(id)).slice(0, 5);
  const [naming, setNaming] = useState<string | null>(null);
  const isCustom = resolved.preset.startsWith('custom-');
  const thumbW = 96;
  return (
    <Fold id={`styles.${kind}`} title={title ?? `${KIND_LABEL[kind]}樣式`} defaultOpen={defaultOpen}>
      {lead && <div className="es-lead">{lead}</div>}
      {lead && <p className="field-label es-sub">樣式</p>}
      {hint && <p className="field-hint">{hint}</p>}
      {!BOOK_ONLY.has(kind) && <ScopePicker project={project} interior={interior} kind={kind} scope={scope} onScope={setScope} />}
      <p className="field-hint es-current">
        目前：{nameOf(resolved.preset)}（{SOURCE_LABEL[resolved.presetSource] ?? resolved.presetSource}）
        {scope.level !== 'book' && own?.preset !== undefined && (
          <> · <button type="button" className="link-btn" onClick={() => edit(`styles.${kind}`, (it) => applyStyle(it, scope, kind, undefined))}>改回沿用全書</button></>
        )}
      </p>
      {resolved.warnings.map((w) => <p key={w} className="field-hint" role="status">{w}</p>)}
      {vertical && <p className="field-hint">直排縮圖與正文使用同一排版方向；橫直排切換會保留原有樣式設定。</p>}
      <div className="gallery es-gallery" role="radiogroup" aria-label={`${KIND_LABEL[kind]}樣式`}>
        {options.map((id) => {
          const def = presetsOf(kind).find((p) => p.id === id);
          return (
            <button key={id} type="button" role="radio" aria-checked={resolved.preset === id} disabled={unavailable(id)} className="gallery-item ip-tpl es-item" onClick={() => pick(id)}
              title={unavailable(id) ? limitOf(id) : def ? `${def.id} ${def.name['zh-Hant']}：${def.design}${def.suits.length ? `\n適用：${def.suits.join('、')}` : ''}` : id === MASTER ? '沿用正文母版自己的設計' : undefined}>
              {unavailable(id) ? <span className="field-hint" style={{ minHeight: 96, display: 'grid', placeItems: 'center' }}>尚未適配直排</span> : <StyleThumb interior={source} kind={kind} preset={id} size={size} width={thumbW} />}
              <span className="gallery-name">{favs.has(id) && <span className="es-fav" aria-label="已收藏">★</span>}{nameOf(id)}{def ? <span className="es-id">{def.id}</span> : id !== MASTER && <span className="es-id">自訂</span>}</span>
            </button>
          );
        })}
      </div>
      {recent.length > 0 && (
        <p className="field-hint es-recent">最近使用：{recent.map((id, i) => <span key={id}>{i > 0 && '、'}<button type="button" className="link-btn" onClick={() => pick(id)}>{nameOf(id)}</button></span>)}</p>
      )}
      {resolved.preset !== MASTER && (
        <div className="es-actions">
          <button type="button" className="btn btn-quiet btn-sm" aria-pressed={favs.has(resolved.preset)} onClick={() => edit('styles.favorites', (it) => toggleFavorite(it, resolved.preset))}>
            {favs.has(resolved.preset) ? '★ 取消收藏' : '☆ 收藏這款'}
          </button>
          {naming === null
            ? <button type="button" className="btn btn-quiet btn-sm" onClick={() => setNaming(`${nameOf(resolved.preset)}・自訂`)}>另存為自訂樣式</button>
            : (
              <form className="es-saveas" onSubmit={(e) => {
                e.preventDefault();
                const name = naming.trim();
                if (name) edit(`styles.${kind}`, (it) => { const c = saveAsCustomStyle(it, scope, kind, name); if (c) markRecent(it, c.id); });
                setNaming(null);
              }}>
                <input className="input" aria-label="自訂樣式名稱" value={naming} maxLength={60} autoFocus onChange={(e) => setNaming(e.target.value)} />
                <button type="submit" className="btn btn-sm">儲存</button>
                <button type="button" className="btn btn-quiet btn-sm" onClick={() => setNaming(null)}>取消</button>
              </form>
            )}
        </div>
      )}
      {isCustom && <p className="field-hint">自訂樣式可在「樣式庫」改名、刪除、匯出。</p>}
      {kind === 'toc' && <TocOptions interior={interior} scope={scope} edit={edit} />}
      {kind === 'chapter' && vertical && (interior.styles?.custom?.find(c => c.id === resolved.preset)?.base ?? resolved.preset) === 'CH-11' && <VerticalImageOptions interior={interior} scope={scope} props={resolved.props} edit={edit} />}
      {after}
    </Fold>
  );
}

/** Native vertical image opening options use the exact selected scope. */
function VerticalImageOptions({ interior, scope, props, edit }: { interior: Interior; scope: Scope; props: ReturnType<typeof resolveSlot>['props']; edit: EditInterior }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (key: string, value: string | number) => edit('styles.chapter.' + key, it => setStyleProp(it, scope, 'chapter', key, { m: 'set', v: value }));
  const select = (key: string, label: string, values: [string,string][]) => <Field name={'styles.chapter.' + key} label={label}>{id => <select id={id} className="input" value={String(props[key]?.value ?? '')} onChange={e => set(key,e.target.value)}>{values.map(([v,t]) => <option key={v} value={v}>{t}</option>)}</select>}</Field>;
  const upload = async (file?: File) => {
    if (!file) return;
    setBusy(true); setError('');
    try {
      const im = await readInteriorImage(file);
      edit('styles.chapter.imageId', it => { it.images.push(im); setStyleProp(it, scope, 'chapter', 'imageId', { m: 'set', v: im.id }); });
    } catch (e) { setError(e instanceof Error ? e.message : '圖片讀取失敗'); }
    finally { setBusy(false); }
  };
  const imageId = String(props.imageId?.value ?? '');
  return <div className="es-after">
    <p className="field-label es-sub">映章 · 直排圖片章首</p>
    <p className="field-hint">圖片與章名在安全版心內獨立排版，正文另頁起排。單章圖片設定可覆寫共用圖片；電子書改用流式插圖，不使用固定底圖。</p>
    {select('image', '圖片位置', [['top','頂部'],['bottom','底部'],['side','左側'],['background','版心底圖']])}
    <Field name="styles.chapter.imageId" label="章首圖片">{id => <div className="btn-row"><select id={id} className="input" value={imageId} onChange={e => set('imageId', e.target.value)}>
      <option value="">不使用圖片</option>
      {imageId && !interior.images.some(im => im.id === imageId) && <option value={imageId}>圖片遺失</option>}
      {interior.images.map(im => <option key={im.id} value={im.id}>{im.name}</option>)}
    </select><label className="btn btn-outline btn-sm">{busy ? '讀取中…' : '上傳圖片'}<input type="file" hidden disabled={busy} accept="image/png,image/jpeg,image/svg+xml,image/webp" onChange={e => { void upload(e.target.files?.[0]); e.target.value = ''; }} /></label></div>}</Field>
    {error && <p role="alert" className="note is-warn">{error}</p>}
    {props.image?.value !== 'background' && <RangeInput name="styles.chapter.imageSize" label="圖片比例" value={Number(props.imageSize?.value ?? 40)} min={10} max={60} step={1} onChange={v => set('imageSize',v)} />}
    <RangeInput name="styles.chapter.imageOpacity" label="圖片不透明度" value={Number(props.imageOpacity?.value ?? 100)} min={5} max={100} step={1} onChange={v => set('imageOpacity',v)} />
    {select('imageFit', '圖片放法', [['contain','完整顯示'],['cover','填滿裁切']])}
    {select('align', '章名對齊', [['start','頂端'],['center','置中'],['end','下端']])}
    <RangeInput name="styles.chapter.top" label="章名起始位置" value={Math.min(35,Number(props.top?.value ?? 12))} min={5} max={35} step={1} onChange={v => set('top',v)} />
  </div>;
}

const LEADER_LABEL: Record<string, string> = { dots: '引導點', line: '細實線', none: '不拉線' };
const FOLIO_LABEL: Record<string, string> = { right: '靠右', after: '接在標題後', left: '頁碼在前' };

/** 目錄細項：引導線、頁碼位置、欄數、雙語。改的是目前選定的範圍。 */
function TocOptions({ interior, scope, edit }: { interior: Interior; scope: Scope; edit: EditInterior }) {
  const p = resolveSlot(interior, 'toc', ctxOf(scope)).props;
  const set = (key: string, v: string | boolean) => edit(`styles.toc.${key}`, (it) => setStyleProp(it, scope, 'toc', key, { m: 'set', v }));
  const select = (key: string, label: string, labels: Record<string, string>) => (
    <Field name={`styles.toc.${key}`} label={label}>
      {(id) => (
        <select id={id} className="input" value={String(p[key]?.value ?? '')} onChange={(e) => set(key, e.target.value)}>
          {Object.entries(labels).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
        </select>
      )}
    </Field>
  );
  const lang2 = interior.layout.language2;
  return (
    <>
      <div className="field-pair">
        {select('leader', '引導線', LEADER_LABEL)}
        {select('folio', '頁碼位置', isVertical(interior.layout) ? { right: '下端對齊', after: '緊跟標題', left: '上端對齊' } : FOLIO_LABEL)}
      </div>
      {select('columns', '欄數', { '1': '單欄', '2': isVertical(interior.layout) ? '上下兩欄' : '雙欄（長目錄省頁）' })}
      <div className="toggle-field">
        <label className="toggle">
          <input type="checkbox" checked={p.bilingual?.value === true} onChange={(e) => set('bilingual', e.target.checked)} />
          雙語目錄
        </label>
        <p className="field-hint">
          在標題後寫 {'{= 副語言標題}'}，例如「# 轉化鏈分析 {'{= The Delivery Chain}'}」，目錄就在下方加一行。不會自動翻譯。
          {lang2 ? '' : '在「版式」分頁設定副語言後，目錄標題也會加上副語言字樣。'}
        </p>
      </div>
    </>
  );
}

const LEGACY_FORMAT: Record<string, InteriorLayout['chapterNumbering']> = { cn: 'cn', arabic: 'arabic', chapter: 'en', none: 'none' };
const LEGACY_LABEL: Record<InteriorLayout['chapterNumbering'], string> = { cn: '第一章', arabic: '第 1 章', en: 'Chapter 1', none: '不印章號' };

/** 統一編號系統：章號格式、自訂格式、前後綴、起始號、重新起算、節標題編號。 */
export function NumberingFold({ project, interior, edit, children }: { project: Project; interior: Interior; edit: EditInterior; children?: ReactNode }) {
  const [scope, setScope] = useState<Scope>({ level: 'book' });
  const layout = renderLayout(interior);
  const spec = numberingOf(layout, ctxOf(scope));
  const set = (key: string, v: string | number | undefined) => edit(`styles.numbering.${key}`, (it) => {
    if (scope.level === 'book' && key === 'format' && typeof v === 'string' && LEGACY_FORMAT[v]) {
      // 與舊的章號設定同步，讓舊程式路徑（目錄、書眉）一致
      it.layout.chapterNumbering = LEGACY_FORMAT[v];
    }
    setStyleProp(it, scope, 'numbering', key, v === undefined ? undefined : { m: 'set', v });
    // 文獻再版下設了會加章號、節號的格式：出版模式改成自訂，標籤不說謊
    if (isReprint(it) && reprintConflicts(it.layout, it.styles).length) it.edition = { mode: 'custom' };
  });
  const sample = [1, 2, 12].map((n) => chapterNumberLabel(layout, n, ctxOf(scope))).filter(Boolean).join('、') || '（不印章號）';
  return (
    <Fold id="styles.numbering" title="章節編號">
      <p className="field-hint">章號格式、起始號、重新起算與小標編號都在這裡。</p>
      <ScopePicker project={project} interior={interior} kind="numbering" scope={scope} onScope={setScope} />
      <Field name="styles.numbering.format" label="章號格式" hint={`示例：${sample}`}>
        {(id) => (
          <select id={id} className="input" value={spec.format} onChange={(e) => set('format', e.target.value)}>
            {NUMBER_FORMATS.map((f) => <option key={f} value={f}>{f === 'auto' ? `預設（${LEGACY_LABEL[interior.layout.chapterNumbering] ?? '第一章'}）` : NUMBER_FORMAT_LABEL[f]}</option>)}
          </select>
        )}
      </Field>
      {spec.format === 'custom' && (
        <TextInput name="styles.numbering.pattern" label="自訂格式" value={spec.pattern} onChange={(v) => set('pattern', v)}
          hint="{n} 數字、{nn} 兩位數、{cn} 中文、{CN} 大寫、{roman} 羅馬數字；例如「第{cn}講」「Lecture {n}」" />
      )}
      <div className="field-pair">
        <TextInput name="styles.numbering.prefix" label="前綴" value={spec.prefix} onChange={(v) => set('prefix', v || undefined)} />
        <TextInput name="styles.numbering.suffix" label="後綴" value={spec.suffix} onChange={(v) => set('suffix', v || undefined)} />
      </div>
      <div className="field-pair">
        <Field name="styles.numbering.start" label="起始號">
          {(id) => <input id={id} className="input num" type="number" min={0} max={999} value={spec.start} onChange={(e) => set('start', Math.max(0, Math.min(999, Math.round(Number(e.target.value) || 0))))} />}
        </Field>
        <Field name="styles.numbering.reset" label="重新起算">
          {(id) => (
            <select id={id} className="input" value={spec.reset} onChange={(e) => set('reset', e.target.value)}>
              {RESET_SCOPES.map((r) => <option key={r} value={r}>{RESET_LABEL[r]}</option>)}
            </select>
          )}
        </Field>
      </div>
      {children}
      <Field name="styles.numbering.heading" label="節標題編號" hint="需開啟「小標自動編號」">
        {(id) => (
          <select id={id} className="input" value={spec.heading} onChange={(e) => set('heading', e.target.value)}>
            {HEADING_FORMATS.map((f) => <option key={f} value={f}>{HEADING_FORMAT_LABEL[f]}</option>)}
          </select>
        )}
      </Field>
    </Fold>
  );
}

/**
 * 樣式庫：這本書的自訂樣式。改名、收藏、刪除（仍被使用時拒絕並列出引用處），
 * 匯出成 JSON 給其他書用，或匯入別本書的樣式檔。
 */
export function StyleLibraryFold({ interior, edit }: { interior: Interior; edit: EditInterior }) {
  const list = interior.styles?.custom ?? [];
  const favs = new Set(interior.styles?.favorites ?? []);
  const [note, setNote] = useState<{ id?: string; text: string; refs?: string[] } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const baseName = (id: string) => (id === MASTER ? '母版設計' : presetById(id) ? `${presetById(id)!.id} ${presetById(id)!.name['zh-Hant']}` : id);
  const remove = (id: string) => {
    // 先在目前資料上檢查，避免 edit 內的結果拿不回來
    const refs = styleReferences(interior.styles, id);
    if (refs.length) { setNote({ id, text: '這款樣式仍在使用中，請先改用其他樣式。', refs }); return; }
    edit('styles.custom', (it) => { deleteCustomStyle(it, id); if (it.styles?.favorites?.includes(id)) toggleFavorite(it, id); if (it.styles?.recent) it.styles.recent = it.styles.recent.filter((x) => x !== id); });
    setNote(null);
  };
  const onFile = async (f: File | undefined) => {
    if (!f) return;
    const text = await f.text();
    // 先在副本上試一次，取得結果訊息；再用同樣的內容寫入書稿
    const probe = importCustomStyles(structuredClone({ layout: interior.layout, chapters: [], styles: interior.styles } as unknown as Interior), text);
    if (probe.added.length) edit('styles.custom', (it) => { importCustomStyles(it, text); });
    setNote({ text: probe.added.length ? `已匯入 ${probe.added.length} 款樣式。${probe.errors.join('')}` : probe.errors.join('') || '檔案裡沒有樣式。' });
    if (fileRef.current) fileRef.current.value = '';
  };
  return (
    <Fold id="styles.library" title="樣式庫">
      <p className="field-hint">在上面任一類樣式按「另存為自訂樣式」就會存到這裡。樣式檔可以帶到其他書使用。</p>
      {list.length === 0 && <p className="field-hint">還沒有自訂樣式。</p>}
      {list.length > 0 && (
        <ul className="es-library">
          {list.map((c) => (
            <li key={c.id} className="es-lib-row">
              <RenameInput label={`${KIND_LABEL[c.kind]}自訂樣式名稱`} value={c.name} onCommit={(v) => edit('styles.custom.name', (it) => { renameCustomStyle(it, c.id, v); })} />
              <span className="es-lib-meta">{KIND_LABEL[c.kind]}・以 {baseName(c.base)} 為底</span>
              <button type="button" className="btn btn-quiet btn-sm" aria-pressed={favs.has(c.id)} aria-label={favs.has(c.id) ? `取消收藏 ${c.name}` : `收藏 ${c.name}`}
                onClick={() => edit('styles.favorites', (it) => toggleFavorite(it, c.id))}>{favs.has(c.id) ? '★' : '☆'}</button>
              <button type="button" className="btn btn-quiet btn-sm" onClick={() => remove(c.id)}>刪除</button>
              {note?.id === c.id && (
                <p className="field-hint es-lib-note" role="alert">{note.text}{note.refs?.length ? `（${note.refs.join('；')}）` : ''}</p>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="es-actions">
        <button type="button" className="btn btn-outline btn-sm" disabled={!list.length} onClick={() => download('正文樣式.psg-styles.json', exportCustomStyles(list), 'application/json')}>匯出樣式檔</button>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => fileRef.current?.click()}>匯入樣式檔</button>
        <input ref={fileRef} type="file" accept=".json,application/json" hidden aria-label="選擇樣式檔" onChange={(e) => void onFile(e.target.files?.[0])} />
      </div>
      {note && !note.id && <p className="field-hint" role="status">{note.text}</p>}
    </Fold>
  );
}

/** 改名：打字時只改本地，離開欄位或按 Enter 才寫入；清空則恢復原名。 */
function RenameInput({ label, value, onCommit }: { label: string; value: string; onCommit: (v: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => { if (draft !== null && draft.trim() && draft.trim() !== value) onCommit(draft.trim()); setDraft(null); };
  return (
    <input className="input" aria-label={label} value={draft ?? value} maxLength={60} onChange={(e) => setDraft(e.target.value)} onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commit(); } else if (e.key === 'Escape') setDraft(null); }} />
  );
}
