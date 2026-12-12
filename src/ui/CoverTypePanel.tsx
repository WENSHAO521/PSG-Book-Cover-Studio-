import { useState } from 'react';
import { creditLines } from '../core/contributors';
import { bookLanguageOf, creditLang } from '../core/project';
import { COVER_SLOTS, resolveType, TYPE_FIELDS, type CoverSlot, type CoverType, type SlotFont } from '../cover/engine/coverType';
import { fitsLanguage, libIdOf, TITLE_FONTS, typeFontOfLib, type TitleFontDef, type TypeFont } from '../cover/engine/titleFonts';
import { FONT_USES, isCustomFontId } from '../core/fontLibrary';
import { customFontMeta } from '../core/customFonts';
import { missingCustomFonts } from '../core/fontChecks';
import { FontLibraryDialog, FontPickerTrigger, SlotFontField } from './FontLibrary';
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
  const volume = useEditor((s) => s.volume);
  const [specialOpen,setSpecialOpen]=useState(false);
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
  const n = Object.keys(own).filter((key) => key !== 'bookShadow').length;
  // 各元素字體：自訂字體同時記下名稱，換電腦開啟時才知道缺哪一款
  const setSlot = (slot: CoverSlot, v: SlotFont | undefined) => edit(`style.coverType.fonts.${slot}`, (p) => {
    const cur = { ...(p.style.coverType ?? {}) };
    const fonts = { ...(cur.fonts ?? {}) };
    if (slot === 'title' && v && !v.weight && !v.axes && typeFontOfLib(v.font)) {
      // 書名選的是書名字體目錄裡有的字：照舊存 titleFont（母版的字重吸附、側欄字族規則都沿用）
      cur.titleFont = typeFontOfLib(v.font)!;
      delete fonts.title;
    } else if (v) fonts[slot] = v;
    else {
      delete fonts[slot];
      // 清除書名字體：連同書名字體鍵的覆寫一起拿掉，回到母版的書名字體
      if (slot === 'title') delete cur.titleFont;
    }
    if (Object.keys(fonts).length) cur.fonts = fonts; else delete cur.fonts;
    if (Object.keys(cur).length) p.style.coverType = cur; else delete p.style.coverType;
    if (v && isCustomFontId(v.font)) {
      const m = customFontMeta(v.font);
      if (m) p.style.fontRefs = { ...p.style.fontRefs, [v.font]: { name: m.name, family: m.family, ...(m.version ? { version: m.version } : {}) } };
    }
  });
  const titleSlot: SlotFont | undefined = ty.fonts?.title ?? (libIdOf(ty.titleFont) ? { font: libIdOf(ty.titleFont)! } : undefined);
  const content=project.content;
  const title=(content.titleLine1+content.titleLine2).trim()||'書名預覽';
  const lines=creditLines(content.contributors,{placement:'cover',lang:creditLang(content,bookLanguageOf(project),'cover'),volumeId:project.volumes[volume]?.id,settings:content.credits});
  const primary=lines.filter(l=>l.primary), secondary=lines.filter(l=>!l.primary);
  const sampleFor=(slot:CoverSlot):string=>{
    const name=(items:typeof lines)=>items.flatMap(l=>l.names).join('、');
    const role=(items:typeof lines)=>items.map(l=>l.role).filter(Boolean).join('、');
    const samples:Record<CoverSlot,string>={title,subtitle:content.subtitle,author:name(primary),role:role(primary),author2:name(secondary),role2:role(secondary),spine:content.spineTitle||title,flap:content.intro.find(t=>t.trim())||content.abstract.find(t=>t.trim())||''};
    return Array.from(samples[slot].trim()||FONT_USES.find(u=>u.id===slot)!.name).slice(0,120).join('');
  };
  const missing = missingCustomFonts(project);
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
        <span className="field-label" id="ty-title-special-label">特色字體</span>
        <FontPickerTrigger label="特色字體" labelledBy="ty-title-special-label" value={BASE.includes(ty.titleFont)?'不指定特色字體':TITLE_FONTS.find(f=>f.key===ty.titleFont)?.label??'特色字體'} expanded={specialOpen} onClick={()=>setSpecialOpen(true)}/>
        {specialOpen&&<FontLibraryDialog title="選擇字體：特色書名字體" use="title" sample={title}
          value={libIdOf(ty.titleFont)} allowedIds={[...new Set([...groups.flatMap(g=>g.fonts.flatMap(f=>{const id=libIdOf(f.key);return id?[id]:[]})),...(libIdOf(ty.titleFont)?[libIdOf(ty.titleFont)!]:[])])]}
          allowCustom={false} resetLabel="不指定特色字體（宋體）"
          onPick={id=>{const key=id?typeFontOfLib(id):'serif';if(key)set('titleFont',key)}} onClose={()=>setSpecialOpen(false)}/>}
        <p className="field-hint">宋、黑、楷跟著正文「版式」的書籍語言（目前：{langName(lang)}）自動換字族。特色字體的實際授權與內嵌條件可在字體詳情中查看；選了別的語言的字體，缺字會退回本書語言的宋體或黑體。</p>
      </div>
      <details className="ty-group" open={!!ty.fonts || missing.length > 0}>
        <summary>各元素字體（字體庫）</summary>
        <p className="field-hint">每個元素可以各自選字體庫、自訂字體或已固定的線上字體（僅書稿預覽），並選實際字重；不選就照母版。換母版也保留。</p>
        {missing.length > 0 && <p className="dialog-alert" role="alert">缺少自訂字體：{missing.map((m) => m.name).join('、')}。成品會改用後備字體，請重新匯入或替換。</p>}
        {COVER_SLOTS.map((slot) => (
          <SlotFontField key={slot} allowPinned label={FONT_USES.find((u) => u.id === slot)!.name} use={slot}
            value={slot === 'title' ? titleSlot : ty.fonts?.[slot]} sample={sampleFor(slot)}
            language={['author','role','author2','role2'].includes(slot)?creditLang(content,bookLanguageOf(project),'cover'):bookLanguageOf(project)}
            missingName={project.style.fontRefs?.[(slot === 'title' ? titleSlot : ty.fonts?.[slot])?.font ?? '']?.name}
            onChange={(v) => setSlot(slot, v)} />
        ))}
      </details>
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
      <button type="button" className="btn btn-outline" disabled={!n} onClick={() => edit('style.coverType.reset', (p) => {
        const shadow = p.style.coverType?.bookShadow;
        if (shadow) p.style.coverType = { bookShadow: shadow };
        else delete p.style.coverType;
      })}>
        {n ? `還原母版預設（已調整 ${n} 項）` : '目前為母版預設'}
      </button>
    </fieldset>
  );
}

