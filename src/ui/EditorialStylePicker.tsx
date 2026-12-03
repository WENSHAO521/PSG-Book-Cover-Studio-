import { memo, useMemo, useRef, useState, type CSSProperties } from 'react';
import { chapterTitle, specialChapterRole } from '../core/interior';
import { chapterRole } from '../core/structure';
import type { Interior, InteriorLayout, Project } from '../core/types';
import { bookClass, bookLang, bookVars, chapterNumberLabel, PX_PER_MM } from '../interior/engine';
import {
  HEADING_FORMAT_LABEL, HEADING_FORMATS, KIND_LABEL, MASTER, NUMBER_FORMAT_LABEL, NUMBER_FORMATS, numberingOf, presetsOf, RESET_LABEL, RESET_SCOPES,
  applyStyle, renderLayout, resolveSlot, setStyleProp, type StyleKind, type StyleScope,
} from '../interior/styles';
import { layoutWithPreset, styleSampleHTML } from '../interior/styles/thumb';
import { Field, TextInput } from './fields';
import { Fold } from './Fold';
import { useLazyMount } from './useLazyMount';

type EditInterior = (key: string, recipe: (it: Interior, p: Project) => void) => void;
type Size = { width: number; height: number };
type Scope = Exclude<StyleScope, { level: 'chapters' }>;

/** 這幾類加在書本根節點上，只有全書一層。 */
const BOOK_ONLY = new Set<StyleKind>(['running', 'paragraph', 'character', 'object']);

const SOURCE_LABEL: Record<string, string> = { system: '系統預設', master: '母版', book: '全書', volume: '本冊', pageType: '頁面類型', chapter: '本章', local: '局部' };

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
    : interior.chapters.filter((c) => c.kind === 'body' && (kind === 'part' ? chapterRole(c) === 'part' : kind === 'chapter' ? chapterRole(c) !== 'part' : true));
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
export function EditorialStylePicker({ project, interior, kind, size, edit, title, hint }: { project: Project; interior: Interior; kind: StyleKind; size: Size; edit: EditInterior; title?: string; hint?: string }) {
  const [scope, setScope] = useState<Scope>({ level: 'book' });
  const source = useMemo(() => ({ layout: renderLayout(interior), styles: interior.styles, images: interior.images }), [interior]);
  // 縮圖用全書設定為底（本冊、本章的差異只在被選中的那款上）
  const resolved = resolveSlot(interior, kind, ctxOf(scope));
  const own = storedAt(interior, scope, kind);
  const vertical = interior.layout.direction === 'vertical';
  const options = [MASTER, ...presetsOf(kind).map((p) => p.id).sort(), ...(interior.styles?.custom ?? []).filter((c) => c.kind === kind).map((c) => c.id)];
  const nameOf = (id: string) => (id === MASTER ? '母版設計' : presetsOf(kind).find((p) => p.id === id)?.name['zh-Hant'] ?? interior.styles?.custom?.find((c) => c.id === id)?.name ?? id);
  const pick = (id: string) => edit(`styles.${kind}`, (it) => applyStyle(it, scope, kind, id));
  const thumbW = 96;
  return (
    <Fold id={`styles.${kind}`} title={title ?? `${KIND_LABEL[kind]}樣式`}>
      {hint && <p className="field-hint">{hint}</p>}
      {!BOOK_ONLY.has(kind) && <ScopePicker project={project} interior={interior} kind={kind} scope={scope} onScope={setScope} />}
      <p className="field-hint es-current">
        目前：{nameOf(resolved.preset)}（{SOURCE_LABEL[resolved.presetSource] ?? resolved.presetSource}）
        {scope.level !== 'book' && own?.preset !== undefined && (
          <> · <button type="button" className="link-btn" onClick={() => edit(`styles.${kind}`, (it) => applyStyle(it, scope, kind, undefined))}>改回沿用全書</button></>
        )}
      </p>
      {resolved.warnings.map((w) => <p key={w} className="field-hint" role="status">{w}</p>)}
      {vertical && kind !== 'part' && <p className="field-hint">直排書的章首與標題沿用母版直排設計；這裡的樣式在橫排時生效。</p>}
      <div className="gallery es-gallery" role="radiogroup" aria-label={`${KIND_LABEL[kind]}樣式`}>
        {options.map((id) => {
          const def = presetsOf(kind).find((p) => p.id === id);
          return (
            <button key={id} type="button" role="radio" aria-checked={resolved.preset === id} className="gallery-item ip-tpl es-item" onClick={() => pick(id)}
              title={def ? `${def.id} ${def.name['zh-Hant']}：${def.design}${def.suits.length ? `\n適用：${def.suits.join('、')}` : ''}` : id === MASTER ? '沿用正文母版自己的設計' : undefined}>
              <StyleThumb interior={source} kind={kind} preset={id} size={size} width={thumbW} />
              <span className="gallery-name">{nameOf(id)}{def && <span className="es-id">{def.id}</span>}</span>
            </button>
          );
        })}
      </div>
      {kind === 'toc' && <TocOptions interior={interior} scope={scope} edit={edit} />}
    </Fold>
  );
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
        {select('folio', '頁碼位置', FOLIO_LABEL)}
      </div>
      {select('columns', '欄數', { '1': '單欄', '2': '雙欄（長目錄省頁）' })}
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

/** 統一編號系統：章號格式、自訂格式、前後綴、起始號、重新起算、節標題編號。 */
export function NumberingFold({ project, interior, edit }: { project: Project; interior: Interior; edit: EditInterior }) {
  const [scope, setScope] = useState<Scope>({ level: 'book' });
  const layout = renderLayout(interior);
  const spec = numberingOf(layout, ctxOf(scope));
  const set = (key: string, v: string | number | undefined) => edit(`styles.numbering.${key}`, (it) => {
    if (scope.level === 'book' && key === 'format' && typeof v === 'string' && ['cn', 'arabic', 'none'].includes(v)) {
      // 與舊的章號設定同步，讓舊程式路徑（目錄、書眉）一致
      it.layout.chapterNumbering = v as InteriorLayout['chapterNumbering'];
    }
    setStyleProp(it, scope, 'numbering', key, v === undefined ? undefined : { m: 'set', v });
  });
  const sample = [1, 2, 12].map((n) => chapterNumberLabel(layout, n, ctxOf(scope))).filter(Boolean).join('、') || '（不印章號）';
  return (
    <Fold id="styles.numbering" title="編號系統">
      <p className="field-hint">章號格式、起始號與重新起算方式。「沿用章號設定」時照上面的章號選項。</p>
      <ScopePicker project={project} interior={interior} kind="numbering" scope={scope} onScope={setScope} />
      <Field name="styles.numbering.format" label="章號格式" hint={`示例：${sample}`}>
        {(id) => (
          <select id={id} className="input" value={spec.format} onChange={(e) => set('format', e.target.value)}>
            {NUMBER_FORMATS.map((f) => <option key={f} value={f}>{NUMBER_FORMAT_LABEL[f]}</option>)}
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
