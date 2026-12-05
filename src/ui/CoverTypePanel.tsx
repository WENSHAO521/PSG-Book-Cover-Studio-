import { useState } from 'react';
import { resolveType, TYPE_FIELDS, type CoverType } from '../cover/engine/coverType';
import { fitsLanguage, TITLE_FONTS, type TitleFontDef, type TypeFont } from '../cover/engine/titleFonts';
import { BOOK_LANGUAGES, bookLanguage, type BookLanguage } from '../interior/language';
import { masterById } from '../cover/masters/registry';
import type { Project } from '../core/types';
import { useEditor } from './store';

const BASE: TypeFont[] = ['serif', 'sans', 'kai'];
const SPECIAL: (TitleFontDef & { key: TypeFont })[] = TITLE_FONTS.filter((f) => !BASE.includes(f.key));
const langName = (l: BookLanguage) => BOOK_LANGUAGES.find((x) => x.id === l)?.name ?? l;
/** 特色字體依語言分組；本書語言排最前 */
const LANG_GROUPS: { title: string; langs: BookLanguage[] }[] = [
  { title: '中文', langs: ['zh-Hant', 'zh-Hans'] },
  { title: '日文', langs: ['ja'] },
  { title: '韓文', langs: ['ko'] },
  { title: '西文（英、德、法）', langs: ['en', 'de', 'fr'] },
];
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
  const lang: BookLanguage = project.interior ? bookLanguage(project.interior.layout) : 'zh-Hant';
  const groups = LANG_GROUPS.map((g) => ({ title: g.title, mine: g.langs.includes(lang), fonts: SPECIAL.filter((f) => g.langs.some((l) => fitsLanguage(f.key, l))) }))
    .sort((a, b) => Number(b.mine) - Number(a.mine));
  // 中文組只列本書文字（繁或簡）用得上的字體；本書不是中文時列全部中文字體
  const zh = groups.find((g) => g.title === '中文')!;
  if (lang === 'zh-Hant' || lang === 'zh-Hans') zh.fonts = zh.fonts.filter((f) => fitsLanguage(f.key, lang));
  return (
    <fieldset className="group cover-type">
      <legend className="group-title">字體與間距</legend>
      <p className="note">改一次，整本書的封面、書脊、封底與勒口一起套用；換母版也會保留。</p>
      <div className="field">
        <span className="field-label">書名字體</span>
        <div className="segmented" role="radiogroup" aria-label="書名字體">
          {BASE.map((f) => {
            const d = TITLE_FONTS.find((x) => x.key === f)!;
            return <button key={f} type="button" role="radio" aria-checked={ty.titleFont === f} className="segment" onClick={() => set('titleFont', f)}>{d.label}</button>;
          })}
        </div>
        <label className="field-label" htmlFor="ty.titleFontSpecial">特色字體</label>
        <select id="ty.titleFontSpecial" name="ty.titleFontSpecial" className="input" value={BASE.includes(ty.titleFont) ? '' : ty.titleFont}
          onChange={(e) => set('titleFont', (e.target.value || 'serif') as TypeFont)}>
          <option value="">（不用，跟著上面的宋、黑、楷）</option>
          {groups.map((g) => (
            <optgroup key={g.title} label={g.mine ? `${g.title}・本書語言` : g.title}>
              {g.fonts.map((f) => <option key={f.key} value={f.key}>{f.label}{f.native && f.native !== f.label ? `（${f.native}）` : ''}｜{f.note}</option>)}
            </optgroup>
          ))}
        </select>
        <p className="field-hint">宋、黑、楷跟著正文「版式」的書籍語言（目前：{langName(lang)}）自動換字族。特色字體都是 SIL OFL 開源字型，可商用、可內嵌 PDF；選了別的語言的字體，缺字會退回本書語言的宋體或黑體。</p>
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

