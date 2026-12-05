import { useState } from 'react';
import { resolveType, TYPE_FIELDS, type CoverType, type TypeFont } from '../cover/engine/coverType';
import { masterById } from '../cover/masters/registry';
import type { Project } from '../core/types';
import { useEditor } from './store';

const FONT_LABEL: Record<TypeFont, string> = { serif: '宋體', sans: '黑體', kai: '楷體', cactus: '明體', masa: '行書', bakudai: '毛筆' };
const GROUPS = [...new Set(TYPE_FIELDS.map((f) => f.group))];

/** 一個數值滑桿（拖動時即時預覽，放開才寫入一筆可復原的修改）。 */
function Slider({ id, label, value, min, max, step, unit, changed, onChange }: { id: string; label: string; value: number; min: number; max: number; step: number; unit: string; changed: boolean; onChange: (v: number) => void }) {
  const [draft, setDraft] = useState<number | null>(null);
  const v = draft ?? value;
  const commit = () => {
    if (draft !== null && draft !== value) onChange(draft);
    setDraft(null);
  };
  const digits = step < 0.1 ? 2 : step < 1 ? 1 : 0;
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>{label}{changed && <span className="ty-dot" title="已調整" aria-label="已調整"> ●</span>}</label>
      <div className="range-row">
        <input id={id} name={id} type="range" className="range" min={min} max={max} step={step} value={v}
          onChange={(e) => setDraft(e.target.valueAsNumber)} onPointerUp={commit} onKeyUp={commit} onBlur={commit} />
        <output className="num" htmlFor={id}>{v.toFixed(digits)}{unit && ' ' + unit}</output>
      </div>
    </div>
  );
}

/**
 * 字體與間距：封面樣式表的書稿覆寫（style.coverType）。整本書的封面、書脊、封底、勒口一起套用，換母版保留。
 * 只對統一骨架的母版生效。
 */
export function CoverTypePanel({ project }: { project: Project }) {
  const edit = useEditor((s) => s.edit);
  const def = masterById(project.style.template === 'classic' ? 'pcm-wenheng' : project.style.template);
  if (!def?.unified) return null;
  const own = project.style.coverType ?? {};
  const ty = resolveType(def.type, own);
  const set = <K extends keyof CoverType>(k: K, v: CoverType[K]) => edit(`style.coverType.${k}`, (p) => {
    const cur = { ...(p.style.coverType ?? {}) };
    const base = resolveType(def.type)[k];
    if (v === base) delete cur[k];
    else cur[k] = v;
    if (Object.keys(cur).length) p.style.coverType = cur;
    else delete p.style.coverType;
  });
  const n = Object.keys(own).length;
  return (
    <fieldset className="group cover-type">
      <legend className="group-title">字體與間距</legend>
      <p className="note">改一次，整本書的封面、書脊、封底與勒口一起套用；換母版也會保留。</p>
      <div className="field">
        <span className="field-label">書名字體</span>
        <div className="segmented" role="radiogroup" aria-label="書名字體">
          {(Object.keys(FONT_LABEL) as TypeFont[]).map((f) => (
            <button key={f} type="button" role="radio" aria-checked={ty.titleFont === f} className="segment" onClick={() => set('titleFont', f)}>{FONT_LABEL[f]}</button>
          ))}
        </div>
        <p className="field-hint">明體＝仙人掌明體，行書＝正風毛筆，毛筆＝莫大毛筆，都支援繁體。封面字族跟著正文「版式」的書籍語言：日文、韓文、西文書自動換成該語言的字體。</p>
      </div>
      <label className="toggle toggle-field">
        <input type="checkbox" name="ty.titleAccent2" checked={ty.titleAccent2} onChange={(e) => set('titleAccent2', e.target.checked)} />
        <span>書名第二行用強調色</span>
      </label>
      <label className="toggle toggle-field">
        <input type="checkbox" name="ty.pinyinUpper" checked={ty.pinyinUpper} onChange={(e) => set('pinyinUpper', e.target.checked)} />
        <span>拼音全部大寫</span>
      </label>
      {GROUPS.map((g) => (
        <details key={g} className="ty-group" open={g === '書名' || g === '封面間距'}>
          <summary>{g}</summary>
          {TYPE_FIELDS.filter((f) => f.group === g).map((f) => (
            <Slider key={f.key} id={`ty.${f.key}`} label={f.label} value={ty[f.key]} min={f.min} max={f.max} step={f.step} unit={f.unit}
              changed={own[f.key] !== undefined} onChange={(v) => set(f.key, v)} />
          ))}
        </details>
      ))}
      <button type="button" className="btn btn-outline" disabled={!n} onClick={() => edit('style.coverType.reset', (p) => { delete p.style.coverType; })}>
        {n ? `還原母版預設（已調整 ${n} 項）` : '目前為母版預設'}
      </button>
    </fieldset>
  );
}

