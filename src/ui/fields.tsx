import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useEditor } from './store';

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
            value={draft ?? (Number.isFinite(value) ? String(value) : '')}
            aria-describedby={`${id}-hint`}
            onFocus={onFocus}
            onChange={(e) => {
              setDraft(e.target.value);
              const v = e.target.valueAsNumber;
              if (Number.isFinite(v) && v >= min && v <= max) onChange(v);
            }}
            onBlur={(e) => {
              const v = e.target.valueAsNumber;
              if (Number.isFinite(v) && clamp(v) !== value) onChange(clamp(v));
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
export function RangeInput({ name, label, value, onChange, min, max, step = 5, hint }: {
  name: string; label: string; value: number; onChange: (v: number) => void; min: number; max: number; step?: number; hint?: ReactNode;
}) {
  const onFocus = useFocusSelect(name);
  return (
    <Field name={name} label={label} hint={hint}>
      {(id) => (
        <div className="range-row">
          <input id={id} name={name} type="range" className="range" min={min} max={max} step={step} value={value}
            aria-describedby={`${id}-hint`} onFocus={onFocus} onChange={(e) => onChange(e.target.valueAsNumber)} />
          <output className="num" htmlFor={id}>{value}%</output>
        </div>
      )}
    </Field>
  );
}

/** 可增刪、排序的文字清單（段落、關鍵詞、資訊行）。 */
export function ListInput({ name, label, items, onChange, addLabel, rows = 3, single, hint }: {
  name: string; label: string; items: string[]; onChange: (items: string[]) => void; addLabel: string; rows?: number; single?: boolean; hint?: ReactNode;
}) {
  const onFocus = useFocusSelect(name);
  const update = (i: number, v: string) => onChange(items.map((x, j) => (j === i ? v : x)));
  return (
    <Field name={name} label={label} hint={hint}>
      {(id) => (
        <div className="list" id={id} role="group" aria-label={label}>
          {items.map((item, i) => (
            <div className="list-row" key={i}>
              {single ? (
                <input className="input" name={`${name}-${i}`} aria-label={`${label} ${i + 1}`} value={item} onFocus={onFocus} onChange={(e) => update(i, e.target.value)} />
              ) : (
                <textarea className="input" name={`${name}-${i}`} aria-label={`${label} ${i + 1}`} rows={rows} value={item} onFocus={onFocus} onChange={(e) => update(i, e.target.value)} />
              )}
              <RowActions index={i} count={items.length} label={`${label} ${i + 1}`} onMove={(to) => onChange(move(items, i, to))} onRemove={() => onChange(items.filter((_, j) => j !== i))} />
            </div>
          ))}
          <button type="button" className="btn btn-quiet" onClick={() => onChange([...items, ''])}>
            {addLabel}
          </button>
        </div>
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
  undo: 'M5 4L2 7l3 3M2 7h8a4 4 0 010 8H7',
  redo: 'M11 4l3 3-3 3M14 7H6a4 4 0 000 8h3',
  plus: 'M8 3v10M3 8h10',
  minus: 'M3 8h10',
  back: 'M10 3L5 8l5 5',
  check: 'M3 8.5l3 3 7-7',
  alert: 'M8 3v6M8 12v1',
  copy: 'M5 5h8v8H5zM3 11V3h8',
  chevron: 'M6 4l4 4-4 4',
  history: 'M2.5 8a5.5 5.5 0 105.5-5.5A5.5 5.5 0 004 4.3M3.5 2v2.8h2.8M8 5v3.2l2 1.3',
};

export function Icon({ name }: { name: keyof typeof PATHS | string }) {
  return (
    <svg className="icon" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" aria-hidden="true">
      <path d={PATHS[name] ?? ''} />
    </svg>
  );
}

/** 網站標誌：攤平的書封（勒口、封底、書脊、封面、勒口），與分頁圖示同一個圖形。 */
export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg className="logo-mark" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect className="lm-bg" width="64" height="64" rx="14" />
      <g transform="translate(0 2)">
        <rect className="lm-flap" x="7" y="16" width="6" height="28" />
        <rect className="lm-panel" x="14" y="16" width="15" height="28" />
        <rect className="lm-spine" x="30" y="16" width="5" height="28" />
        <rect className="lm-front" x="36" y="16" width="15" height="28" />
        <rect className="lm-flap" x="52" y="16" width="6" height="28" />
        <rect className="lm-title" x="39" y="22" width="9" height="3" />
        <rect className="lm-title" x="39" y="27" width="6" height="2" />
        <rect className="lm-code" x="17" y="35" width="6" height="5" />
      </g>
    </svg>
  );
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
