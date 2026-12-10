import { QjywMark } from '../template/QjywMark';
import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useEditor } from './store';
import { useFrameInput } from './useFrameInput';
import type { CoverPreviewKey } from './coverPreview';

/** 欄位外框：標籤、說明、與畫布選取同步的高亮。 */
export function Field({ name, label, hint, children, error }: { name: string; label: string; hint?: ReactNode; error?: string | null; children: (id: string) => ReactNode }) {
  const id = useId();
  const selected = useEditor((s) => s.selected === name);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!selected || !ref.current) return;
    ref.current.scrollIntoView({ block: 'nearest' });
    const input = ref.current.querySelector<HTMLElement>('input, textarea, select');
    if (input && !ref.current.contains(document.activeElement)) input.focus({ preventScroll: true });
  }, [selected]);
  return (
    <div ref={ref} className={`field${selected ? ' is-selected' : ''}${error ? ' has-error' : ''}`} data-field-wrap={name}>
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      {children(id)}
      <p className="field-hint" id={`${id}-hint`} role={error ? 'alert' : undefined}>
        {error ?? hint ?? ''}
      </p>
    </div>
  );
}

const useFocusSelect = (name: string) => {
  const select = useEditor((s) => s.select);
  return () => select(name);
};

export function TextInput({ name, label, value, onChange, hint, error, placeholder, mono }: {
  name: string; label: string; value: string; onChange: (v: string) => void; hint?: ReactNode; error?: string | null; placeholder?: string; mono?: boolean;
}) {
  const onFocus = useFocusSelect(name);
  return (
    <Field name={name} label={label} hint={hint} error={error}>
      {(id) => (
        <input
          id={id}
          name={name}
          className={mono ? 'input num' : 'input'}
          type="text"
          autoComplete="off"
          value={value}
          placeholder={placeholder}
          aria-invalid={error ? true : undefined}
          aria-describedby={`${id}-hint`}
          onFocus={onFocus}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </Field>
  );
}

export function TextArea({ name, label, value, onChange, hint, rows = 3 }: {
  name: string; label: string; value: string; onChange: (v: string) => void; hint?: ReactNode; rows?: number;
}) {
  const onFocus = useFocusSelect(name);
  return (
    <Field name={name} label={label} hint={hint}>
      {(id) => (
        <textarea id={id} name={name} className="input" rows={rows} value={value} aria-describedby={`${id}-hint`} onFocus={onFocus} onChange={(e) => onChange(e.target.value)} />
      )}
    </Field>
  );
}

export function NumberInput({ name, label, value, onChange, min, max, step = 0.5, unit = 'mm', hint }: {
  name: string; label: string; value: number; onChange: (v: number) => void; min: number; max: number; step?: number; unit?: string; hint?: ReactNode;
}) {
  const onFocus = useFocusSelect(name);
  // 輸入中保留原始字串，像把 240 改成 300 時的「3」「30」不會被擋掉；離開欄位時再夾到合法範圍
  const [draft, setDraft] = useState<string | null>(null);
  const deferred = name.startsWith('layout.');
  const input = useFrameInput(value, onChange, undefined, deferred ? 120 : 0);
  const clamp = (v: number) => Math.min(max, Math.max(min, v));
  return (
    <Field name={name} label={label} hint={hint}>
      {(id) => (
        <div className="input-unit">
          <input
            id={id}
            name={name}
            className="input num"
            type="number"
            inputMode="decimal"
            min={min}
            max={max}
            step={step}
            value={draft ?? (Number.isFinite(input.value) ? String(input.value) : '')}
            aria-describedby={`${id}-hint`}
            onFocus={onFocus}
            onChange={(e) => {
              setDraft(e.target.value);
              const v = e.target.valueAsNumber;
              if (Number.isFinite(v) && v >= min && v <= max) {
                if (deferred) input.update(v);
                else onChange(v);
              }
            }}
            onBlur={(e) => {
              const v = e.target.valueAsNumber;
              input.flush();
              if (Number.isFinite(v) && clamp(v) !== input.value) onChange(clamp(v));
              setDraft(null);
            }}
          />
          {unit && <span className="unit">{unit}</span>}
        </div>
      )}
    </Field>
  );
}

/** 百分比滑桿，旁邊顯示目前數值。 */
export function RangeInput({ name, label, value, onChange, min, max, step = 5, hint, coverPreview }: {
  name: string; label: string; value: number; onChange: (v: number) => void; min: number; max: number; step?: number; hint?: ReactNode; coverPreview?: CoverPreviewKey;
}) {
  const onFocus = useFocusSelect(name);
  const input = useFrameInput(value, onChange, coverPreview, name.startsWith('layout.art.') ? 140 : 0);
  return (
    <Field name={name} label={label} hint={hint}>
      {(id) => (
        <div className="range-row">
          <input id={id} name={name} type="range" className="range" min={min} max={max} step={step} value={input.value}
            aria-describedby={`${id}-hint`} onFocus={onFocus} onChange={(e) => input.update(e.target.valueAsNumber)}
            onBlur={input.flush} onPointerUp={input.flush} onPointerCancel={input.flush} onKeyUp={input.flush} />
          <output className="num" htmlFor={id}>{input.value}%</output>
        </div>
      )}
    </Field>
  );
}

/**
 * 把使用者貼上的顏色轉成 #rrggbb：接受 #8A2B22、8a2b22、#abc、rgb(138, 43, 34) 或 138 43 34。認不出回傳 null。
 */
export function parseColor(input: string): string | null {
  const s = input.trim().toLowerCase();
  const hex = s.replace(/^#/, '');
  if (/^[0-9a-f]{6}$/.test(hex)) return `#${hex}`;
  if (/^[0-9a-f]{3}$/.test(hex)) return `#${[...hex].map((c) => c + c).join('')}`;
  const nums = s.replace(/^rgba?\(|\)$/g, '').split(/[\s,，、]+/).filter(Boolean);
  if (nums.length === 3 && nums.every((n) => /^\d{1,3}$/.test(n) && Number(n) <= 255)) return `#${nums.map((n) => Number(n).toString(16).padStart(2, '0')).join('')}`;
  return null;
}

/** 色塊旁的色碼欄：直接打或貼上色碼就改色，不必在瀏覽器的 R/G/B 面板逐格輸入。 */
export function HexInput({ value, onChange, label, disabled }: { value: string; onChange: (hex: string) => void; label: string; disabled?: boolean }) {
  const [draft, setDraft] = useState<string | null>(null);
  const bad = draft !== null && draft.trim() !== '' && parseColor(draft) === null;
  return (
    <input className={`input hex-input num${bad ? ' is-invalid' : ''}`} aria-label={`${label}色碼`} aria-invalid={bad || undefined} disabled={disabled} spellCheck={false} autoComplete="off" placeholder="#RRGGBB"
      value={draft ?? value.toUpperCase()}
      onChange={(e) => { setDraft(e.target.value); const c = parseColor(e.target.value); if (c && c !== value.toLowerCase()) onChange(c); }}
      onFocus={(e) => e.target.select()}
      onBlur={() => setDraft(null)}
      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } if (e.key === 'Escape') { setDraft(null); (e.target as HTMLInputElement).blur(); } }} />
  );
}

/** One color editor for paper, accents, chapter styles and cover fields. */
export function ColorControl({ id, label, value, onChange, onHexChange, onBlur, disabled }: {
  id?: string; label: string; value: string; onChange: (v: string) => void;
  onHexChange?: (v: string) => void; onBlur?: () => void; disabled?: boolean;
}) {
  const color = parseColor(value) ?? '#ffffff';
  return (
    <div className="ui-color-control" role="group" aria-label={label}>
      <input id={id} type="color" className="swatch" aria-label={label + '選色器'} value={color}
        disabled={disabled} onChange={e => onChange(e.target.value)} onBlur={onBlur} />
      <HexInput label={label} value={color} onChange={onHexChange ?? onChange} disabled={disabled} />
    </div>
  );
}

/** 原生色彩選擇器保持即時顯示，合併同一畫格的輸入。 */
export function ColorInput({ label, value, onChange, coverPreview }: { label: string; value: string; onChange: (v: string) => void; coverPreview: CoverPreviewKey }) {
  const input = useFrameInput(value, onChange, coverPreview);
  return (
    <Field name="palette" label={label}>
      {(id) => (
        <ColorControl id={id} label={label} value={input.value} onChange={input.update} onBlur={input.flush} onHexChange={v => { input.update(v); input.flush(); }} />
      )}
    </Field>
  );
}

/** 共用排序控制器：支援不同清單的 DOM 與編輯布局。 */
export function useSortableRows<T extends HTMLElement>({ id, label, count, itemLabel, onMove }: {
  id: string; label: string; count: number; itemLabel?: (index: number) => string; onMove: (from: number, to: number) => void;
}) {
  const root = useRef<T>(null);
  const session = useRef<{ from: number; pointer: number; x: number; y: number; clientX: number; clientY: number; moved: boolean; handle: HTMLButtonElement; scroller: HTMLElement | null } | null>(null);
  const frame = useRef<number | null>(null);
  const [drag, setDrag] = useState<{ from: number; to: number | null } | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const target = (x: number, y: number) => {
    const row = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-sort-row]');
    if (!row || row.parentElement !== root.current) return null;
    const index = Number(row.dataset.sortRow);
    return Number.isInteger(index) && index >= 0 && index < count ? index : null;
  };
  const findScroller = (element: HTMLElement) => {
    for (let parent = element.parentElement; parent; parent = parent.parentElement) {
      if (/^(auto|scroll)$/.test(getComputedStyle(parent).overflowY) && parent.scrollHeight > parent.clientHeight + 1) return parent;
    }
    return null;
  };
  const updateTarget = (from: number, to: number | null) => {
    setDrag(previous => previous?.from === from && previous.to === to ? previous : { from, to });
  };
  const tick = () => {
    frame.current = null;
    const active = session.current;
    if (!active?.moved) return;
    const scroller = active.scroller;
    if (scroller) {
      const rect = scroller.getBoundingClientRect();
      const top = Math.max(0, rect.top);
      const bottom = Math.min(window.innerHeight, rect.bottom);
      const edge = Math.min(48, (bottom - top) / 3);
      const { clientX: x, clientY: y } = active;
      if (edge > 0 && x >= rect.left && x <= rect.right && y >= top && y <= bottom) {
        const speed = y < top + edge ? -Math.ceil(16 * (top + edge - y) / edge) :
          y > bottom - edge ? Math.ceil(16 * (y - bottom + edge) / edge) : 0;
        if (speed) scroller.scrollTop += speed;
      }
    }
    updateTarget(active.from, target(active.clientX, active.clientY));
    frame.current = requestAnimationFrame(tick);
  };
  const clear = () => {
    const active = session.current;
    session.current = null;
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
    if (active?.handle.hasPointerCapture(active.pointer)) active.handle.releasePointerCapture(active.pointer);
    setDrag(null);
  };
  useEffect(() => () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
    session.current = null;
  }, []);
  const reorder = (from: number, to: number, focus = false) => {
    if (from === to || from < 0 || from >= count || to < 0 || to >= count) return;
    onMove(from, to);
    setAnnouncement(`${itemLabel?.(from) ?? label + ' ' + (from + 1)} 已移至第 ${to + 1} 項`);
    if (focus) requestAnimationFrame(() => {
      const handle = root.current?.querySelector<HTMLButtonElement>(`[data-sort-row="${to}"] .sort-grip`);
      handle?.focus({ preventScroll: true });
      handle?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
  };
  const nameOf = (i: number) => itemLabel?.(i) ?? `${label} ${i + 1}`;
  const rowProps = (i: number) => ({
    'data-sort-row': i,
    'data-sort-source': drag?.from === i || undefined,
    'data-sort-over': drag && drag.to === i && drag.from !== i ? (i < drag.from ? 'before' : 'after') : undefined,
  });
  const grip = (i: number) => {
    const name = nameOf(i);
    return (
      <button type="button" className="icon-btn sort-grip" disabled={count < 2}
              aria-label={`排序 ${name}`} aria-describedby={`${id}-sort-help`} title="拖曳排序；方向鍵上移／下移"
              onPointerDown={(e) => {
                if (!e.isPrimary || e.button !== 0 || session.current) return;
                e.currentTarget.focus({ preventScroll: true });
                e.currentTarget.setPointerCapture(e.pointerId);
                session.current = { from: i, pointer: e.pointerId, x: e.clientX, y: e.clientY, clientX: e.clientX, clientY: e.clientY,
                  moved: false, handle: e.currentTarget, scroller: findScroller(e.currentTarget) };
              }}
              onPointerMove={(e) => {
                const active = session.current;
                if (!active || active.pointer !== e.pointerId) return;
                if (!active.moved && Math.hypot(e.clientX - active.x, e.clientY - active.y) < 5) return;
                active.moved = true;
                active.clientX = e.clientX;
                active.clientY = e.clientY;
                updateTarget(active.from, target(e.clientX, e.clientY));
                if (frame.current === null) frame.current = requestAnimationFrame(tick);
              }}
              onPointerUp={(e) => {
                const active = session.current;
                if (!active || active.pointer !== e.pointerId) return;
                const to = target(e.clientX, e.clientY);
                clear();
                if (active.moved && to !== null) reorder(active.from, to);
              }}
              onPointerCancel={(e) => { if (session.current?.pointer === e.pointerId) clear(); }}
              onLostPointerCapture={(e) => { if (session.current?.pointer === e.pointerId) clear(); }}
              onKeyDown={(e) => {
                if (session.current) {
                  if (e.key === 'Escape') { e.preventDefault(); clear(); setAnnouncement('已取消排序'); }
                  return;
                }
                const to = e.key === 'ArrowUp' ? i - 1 : e.key === 'ArrowDown' ? i + 1 : e.key === 'Home' ? 0 : e.key === 'End' ? count - 1 : null;
                if (to === null) return;
                e.preventDefault();
                reorder(i, to, true);
              }}>
              <Icon name="grip" />
            </button>
    );
  };
  const help = (<>
      <span className="sort-a11y" id={`${id}-sort-help`}>拖曳手柄調整順序，或聚焦手柄後按方向鍵、Home、End。</span>
      <span className="sort-a11y" role="status">{announcement}</span>
    </>);
  return { root, rowProps, grip, help };
}

/** 共用可排序內容清單：手柄／編輯區／刪除。 */
export function SortableRows<T>({ id, label, items, itemKey, itemLabel, onMove, onRemove, renderItem, children }: {
  id: string; label: string; items: readonly T[]; itemKey: (item: T, index: number) => string | number;
  itemLabel?: (index: number) => string; onMove: (from: number, to: number) => void; onRemove: (index: number) => void;
  renderItem: (item: T, index: number) => ReactNode; children?: ReactNode;
}) {
  const sort = useSortableRows<HTMLDivElement>({ id, label, count: items.length, itemLabel, onMove });
  return (
    <div className="list sortable-list" id={id} ref={sort.root} role="group" aria-label={label}>
      {items.map((item, i) => {
        const name = itemLabel?.(i) ?? `${label} ${i + 1}`;
        return (
          <div className="list-row sortable-row" key={itemKey(item, i)} {...sort.rowProps(i)}>
            {sort.grip(i)}
            {renderItem(item, i)}
            <button type="button" className="icon-btn" aria-label={`刪除${name}`} onClick={() => onRemove(i)}><Icon name="remove" /></button>
          </div>
        );
      })}
      {children}
      {sort.help}
    </div>
  );
}

/** 可增刪、排序的文字清單（段落、關鍵詞、資訊行）。 */
export function ListInput({ name, label, items, onChange, onReorder, addLabel, rows = 3, single, hint }: {
  name: string; label: string; items: string[]; onChange: (items: string[]) => void; onReorder?: (items: string[]) => void; addLabel: string; rows?: number; single?: boolean; hint?: ReactNode;
}) {
  const onFocus = useFocusSelect(name);
  const update = (i: number, v: string) => onChange(items.map((x, j) => (j === i ? v : x)));
  return (
    <Field name={name} label={label} hint={hint}>
      {(id) => (
        <SortableRows id={id} label={label} items={items} itemKey={(_, i) => i}
          onMove={(from, to) => (onReorder ?? onChange)(move(items, from, to))}
          onRemove={(i) => onChange(items.filter((_, j) => j !== i))}
          renderItem={(item, i) => single ? (
            <input className="input" name={`${name}-${i}`} aria-label={`${label} ${i + 1}`} value={item} onFocus={onFocus} onChange={(e) => update(i, e.target.value)} />
          ) : (
            <textarea className="input" name={`${name}-${i}`} aria-label={`${label} ${i + 1}`} rows={rows} value={item} onFocus={onFocus} onChange={(e) => update(i, e.target.value)} />
          )}>
          <button type="button" className="btn btn-quiet" onClick={() => onChange([...items, ''])}>{addLabel}</button>
        </SortableRows>
      )}
    </Field>
  );
}

export function RowActions({ index, count, label, onMove, onRemove }: { index: number; count: number; label: string; onMove: (to: number) => void; onRemove: () => void }) {
  return (
    <div className="row-actions">
      <button type="button" className="icon-btn" aria-label={`${label} 上移`} disabled={index === 0} onClick={() => onMove(index - 1)}>
        <Icon name="up" />
      </button>
      <button type="button" className="icon-btn" aria-label={`${label} 下移`} disabled={index === count - 1} onClick={() => onMove(index + 1)}>
        <Icon name="down" />
      </button>
      <button type="button" className="icon-btn" aria-label={`刪除${label}`} onClick={onRemove}>
        <Icon name="remove" />
      </button>
    </div>
  );
}

export function move<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length) return list;
  const next = list.slice();
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item as T);
  return next;
}

const PATHS: Record<string, string> = {
  up: 'M4 10l4-4 4 4',
  down: 'M4 6l4 4 4-4',
  remove: 'M4 4l8 8M12 4l-8 8',
  grip: 'M6 3.5v1M10 3.5v1M6 7.5v1M10 7.5v1M6 11.5v1M10 11.5v1',
  undo: 'M5 4L2 7l3 3M2 7h8a4 4 0 010 8H7',
  redo: 'M11 4l3 3-3 3M14 7H6a4 4 0 000 8h3',
  plus: 'M8 3v10M3 8h10',
  sun: 'M8 4.5a3.5 3.5 0 100 7 3.5 3.5 0 000-7zM8 1v1.5M8 13.5V15M1 8h1.5M13.5 8H15M3 3l1 1M12 12l1 1M13 3l-1 1M4 12l-1 1',
  moon: 'M13.8 10.2A6 6 0 015.8 2.2a6 6 0 108 8z',
  monitor: 'M2 3h12v8H2zM8 11v3M5 14h6',
  minus: 'M3 8h10',
  back: 'M10 3L5 8l5 5',
  check: 'M3 8.5l3 3 7-7',
  alert: 'M8 3v6M8 12v1',
  copy: 'M5 5h8v8H5zM3 11V3h8',
  chevron: 'M6 4l4 4-4 4',
  'chevrons-left': 'M8 4L4 8l4 4M12 4L8 8l4 4',
  'chevrons-right': 'M4 4l4 4-4 4M8 4l4 4-4 4',
  focus: 'M2 5V2h3M11 2h3v3M14 11v3h-3M5 14H2v-3',
  search: 'M7 2.5a4.5 4.5 0 100 9 4.5 4.5 0 000-9zM14 14l-3.8-3.8',
  star: 'M8 2l1.8 3.9 4.2.5-3.1 2.9.8 4.2L8 11.4l-3.7 2.1.8-4.2L2 6.4l4.2-.5z',
  history: 'M2.5 8a5.5 5.5 0 105.5-5.5A5.5 5.5 0 004 4.3M3.5 2v2.8h2.8M8 5v3.2l2 1.3',
};

export function Icon({ name }: { name: keyof typeof PATHS | string }) {
  return (
    <svg className="icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path transform="scale(1.5)" vectorEffect="non-scaling-stroke" strokeWidth="1.5" d={PATHS[name] ?? ''} />
    </svg>
  );
}

/** 網站標誌：攤平的書封（勒口、封底、書脊、封面、勒口），與分頁圖示同一個圖形。 */
export function LogoMark({ size = 28 }: { size?: number }) {
  return <QjywMark className="logo-mark" size={size} decorative />;
}

export function Wordmark() {
  return (
    <span className="wordmark-text">
      <LogoMark />
      <span className="wordmark-name">
        全景印務
      </span>
    </span>
  );
}
