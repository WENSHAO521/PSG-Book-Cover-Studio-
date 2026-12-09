import { useEffect, useId, useMemo, useRef, useState, type ReactNode, type MouseEventHandler } from 'react';
import { createPortal } from 'react-dom';
import { bookLanguageOf } from '../core/project';
import { LANGUAGES, type LanguageTag } from '../core/languages';
import { fontRecommendationRank, fontSuitability, preferredFontScript } from '../core/fontRecommendation';
import { useEditor } from './store';
import { readFontStudioPrefs, writeFontStudioPrefs, type FontBrowseView, type FontDensity } from '../core/fontStudioPrefs';
import {
  FONT_CATEGORIES, FONT_SCRIPTS, FONT_USES, familyOf, isCustomFontId, libraryFont, searchLibrary, snapToWeights,
  type FontCategory, type FontScript, type FontUse, type LibraryFont, type SlotFont,
} from '../core/fontLibrary';
import { ensureFont, isFontRequested } from '../core/fontLoader';
import { covers, embedding, customFontMeta, type CustomFontMeta } from '../core/customFonts';
import { checkTextFonts } from '../core/fonts';
import { slotStack } from '../cover/masters/kit';
import { DialogHeader } from './DialogHeader';
import { importFontFile, loadCustomFonts, removeFont, updateFontMeta, useCustomFonts } from './customFontStore';
import { useFontCssLoaded } from './fontCss';
import { OnlineFontCatalog } from './OnlineFontCatalog';
import { PinnedOnlineFonts, type PinnedFontSelection } from './PinnedOnlineFonts';
import type {FaceGroup} from '../interior/fontFaces';
import { isOnlineFontId } from '../core/onlineFontIdentity';
import { OnlineFontRecovery } from './OnlineFontRecovery';

/**
 * 字體庫瀏覽器：經典學術、現代學術、人文典藏、楷書手寫、書法藝術、國際多語言、自訂字體七類，
 * 共用字體工作站：依分類、文字及用途篩選，預覽當前元素的文字；選取與正式套用分離，自訂字體在這裡匯入與管理。
 * 預覽卡片捲進畫面才載入該字體（lazy 字體的樣式表也在那時才插入），開啟對話框不會一次下載整個字體庫。
 */

const FAV_KEY = 'psg-font-favorites';
const RECENT_KEY = 'psg-font-recent';
function loadIds(key: string): string[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(raw) ? [...new Set(raw.filter((id): id is string => typeof id === 'string'))] : [];
  } catch { return []; }
}
function saveIds(key: string, ids: string[]) {
  try { localStorage.setItem(key, JSON.stringify(ids)); } catch { /* 無痕模式 */ }
}
const loadFavs = () => new Set(loadIds(FAV_KEY));
const saveFavs = (ids: Set<string>) => saveIds(FAV_KEY,[...ids]);

const SCRIPT_SAMPLE: Partial<Record<FontScript, string>> = {
  ja: '日本語の書物　永遠', ko: '한국의 책과 출판', latin: 'The Art of the Book', arabic: 'فنّ الكتاب', hebrew: 'אמנות הספר', indic: 'पुस्तक कला', sea: 'ศิลปะหนังสือ',
  deva:'पुस्तक कला', beng:'বইয়ের শিল্প', taml:'நூல் கலை', mlym:'പുസ്തക കല', khmr:'សិល្បៈសៀវភៅ', mymr:'စာအုပ်အနုပညာ', tibt:'དཔེ་དེབ།',
};

/** 自訂字體涵蓋的文字（由覆蓋率摘要推得） */
export function customScripts(m: CustomFontMeta): FontScript[] {
  const c = m.coverage;
  const ok = (k: string, r = 0.6) => !!c[k] && c[k]![0] / c[k]![1] >= r;
  const out: FontScript[] = [];
  if (ok('中文常用')) out.push('hant', 'hans');
  if (ok('日文假名')) out.push('ja');
  if (ok('韓文')) out.push('ko');
  if (ok('西文')) out.push('latin');
  if (ok('阿拉伯文')) out.push('arabic');
  if (ok('希伯來文')) out.push('hebrew');
  return out.length ? out : ['other'];
}

interface Entry { id: string; label: string; native?: string; category: FontCategory; scripts: FontScript[]; weights: number[]; variable: boolean; license: string; note?: string; rtl?: boolean; lib?: LibraryFont; custom?: CustomFontMeta }

const fromLib = (f: LibraryFont): Entry => ({ id: f.id, label: f.label, native: f.native, category: f.category, scripts: f.scripts, weights: f.weights, variable: !!f.axes?.length, license: f.license.id === 'IPA-1.0' ? 'IPA 1.0' : 'OFL 1.1', note: f.note, rtl: f.dir === 'rtl', lib: f });
const fromCustom = (m: CustomFontMeta): Entry => ({ id: m.id, label: m.name, native: m.version ? `版本 ${m.version}` : undefined, category: 'custom', scripts: customScripts(m), weights: m.weights, variable: !!m.axes?.length, license: m.licenseConfirmed ? '已確認授權' : '自訂', note: m.source, custom: m });

const weightText = (e: Entry) => (e.variable ? `可變 ${e.weights[0]}–${e.weights[e.weights.length - 1]}` : e.weights.join('／'));

/** Actual available proof weight; do not synthesize unavailable faces. */
const proofWeight = (e: Entry) => snapToWeights(400,e.weights.length ? e.weights : [400],(e.lib?.axes ?? e.custom?.axes)?.find(a=>a.tag==='wght'));
type ProofState = { key: string; status: 'ready' | 'unavailable'; missing: string[] };

/** Shared lazy proof for cards and the selected font. Coverage is only reported
 * once the declared face exists and loading succeeds, never from fallback text. */
function useFontProof(e: Entry, text: string, enabled: boolean, weight: number) {
  const cssReady = useFontCssLoaded();
  const key = JSON.stringify([e.id,text,weight]);
  const [result,setResult] = useState<ProofState>();
  useEffect(() => {
    if (!enabled || (!cssReady && !e.custom)) return;
    let live = true;
    void (async () => {
      let next: ProofState = { key,status:'unavailable',missing:[] };
      try {
        await ensureFont(e.id);
        const fam = familyOf(e.id);
        if (fam && document.fonts?.load) {
          await document.fonts.load(weight + ' 24px "' + fam + '"',text);
          const declared = Array.from(document.fonts).some(face=>face.family.replace(/^["']|["']$/g,'')===fam);
          if (declared) {
            const report = {notLoaded:new Set<string>(),uncovered:new Set<string>()};
            checkTextFonts(document.fonts,[fam],weight,'normal',text,report);
            const missing = e.custom
              ? [...new Set(text.replace(/\s+/g,''))].filter(ch=>!covers(e.custom!.ranges,ch.codePointAt(0)!))
              : [...report.uncovered];
            next = {key,status:report.notLoaded.size ? 'unavailable' : 'ready',missing};
          }
        }
      } catch { /* a failed face is explicitly marked unavailable */ }
      if (live) setResult(next);
    })();
    return () => { live=false; };
  },[enabled,cssReady,e.id,e.custom,text,weight,key]);
  return result?.key===key ? result : undefined;
}

function FontCard({ e, text, selected, applied, fav, onFav, onPick }: { e: Entry; text: string; selected: boolean; applied: boolean; fav: boolean; onFav: () => void; onPick: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [seen,setSeen] = useState(() => !e.lib || e.lib.load==='eager' || isFontRequested(e.id));
  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return;
    if (typeof IntersectionObserver==='undefined') { setSeen(true); return; }
    const io = new IntersectionObserver(xs=>{ if (xs.some(x=>x.isIntersecting)) { setSeen(true); io.disconnect(); } },{rootMargin:'200px'});
    io.observe(el);
    return ()=>io.disconnect();
  },[seen]);
  const weight = proofWeight(e);
  const proof = useFontProof(e,text,seen,weight);
  return <div ref={ref} className={'fl-card'+(selected?' is-on':'')}>
    <button type="button" className="fl-pick" aria-pressed={selected} aria-label={'選取 '+e.label} onClick={onPick}>
      <span className="fl-preview" dir="auto" style={{fontFamily:seen?slotStack(e.id):undefined,fontWeight:weight,fontSynthesis:'none'}}>{text}</span>
      <span className="fl-name">{e.label}{applied && <span className="fl-current">使用中</span>}
        {e.native && e.native!==e.label && <small>{e.native}</small>}</span>
      <span className="fl-meta">
        <span>{e.variable?'可變字體':weightText(e)}</span>
        <span>{e.license}</span>
        {proof?.status==='ready' && proof.missing.length>0 && <span className="fl-miss" title={proof.missing.join(' ')}>缺 {proof.missing.length} 字</span>}
        {seen && !proof && <span className="fl-loading">載入中</span>}
        {proof?.status==='unavailable' && <span className="fl-miss">預覽未就緒（可能使用後備字體）</span>}
      </span>
    </button>
    <button type="button" className={'fl-fav'+(fav?' is-on':'')} aria-pressed={fav} aria-label={fav?'取消收藏 '+e.label:'收藏 '+e.label} title={fav?'取消收藏':'收藏'} onClick={onFav}>{fav?'★':'☆'}</button>
  </div>;
}

/** Metadata and preview only; weight/size/direction here do not modify a book. */
function FontDetails({e,text,targetScript,targetLabel,actions,suggested=false}: {e:Entry;text:string;targetScript?:FontScript;targetLabel?:string;actions?:ReactNode;suggested?:boolean}) {
  const [weight,setWeight] = useState(()=>proofWeight(e));
  const [size,setSize] = useState(42);
  const [vertical,setVertical] = useState(false);
  const proof = useFontProof(e,text,true,weight);
  const rights = e.custom ? embedding(e.custom.fsType) : undefined;
  const suitability=fontSuitability(e.lib,targetScript);
  return <>
    <div className="fl-detail-identity">
      {suggested&&<p className="fl-detail-suggestion">推薦試看 · 尚未選取</p>}
      <h3 className="fl-detail-name">{e.label}</h3>
      {e.native && e.native!==e.label && <p className="fl-detail-sub">{e.native}</p>}
      {actions}
    </div>
    <div className="fl-detail-sample" data-vertical={vertical} dir="auto"
      style={{fontFamily:slotStack(e.id),fontWeight:weight,fontSize:size,fontSynthesis:'none'}}>{text}</div>
    <div className="fl-detail-controls">
      <label>預覽字重<select className="input" value={weight} onChange={ev=>setWeight(Number(ev.target.value))}>
        {(e.weights.length?e.weights:[400]).map(w=><option key={w} value={w}>{w}</option>)}
      </select></label>
      <label className="fl-size-control"><span>預覽大小 <output className="num">{size} px</output></span><input aria-label="預覽大小" type="range" className="range" min={20} max={72} step={2} value={size} onChange={ev=>setSize(ev.target.valueAsNumber)}/></label>
      <div className="segmented fl-direction" role="group" aria-label="預覽方向">
        <button type="button" className="segment" aria-pressed={!vertical} onClick={()=>setVertical(false)}>橫排</button>
        <button type="button" className="segment" aria-pressed={vertical} onClick={()=>setVertical(true)}>直排試看</button>
      </div>
      <p className="field-hint">僅調整預覽；套用後的實際字重及可變軸仍在原編輯欄設定。</p>
    </div>
    <dl className="fl-dl fl-detail-meta">
      {targetLabel&&<><dt>目標語言／文字</dt><dd>{targetLabel}</dd></>}
      <dt>語言適用性</dt><dd className={suitability==='other'||suitability==='covered'?'fl-language-note':undefined}>{suitability==='preferred'?'登錄主要文字相符':suitability==='covered'?'登錄包含目標文字，地區字形需核對':suitability==='other'?'非主要適用文字，建議人工核對':'缺少足夠資料，需人工核對'}</dd>
      <dt>字形檢查</dt><dd role="status">{!proof?'正在載入…':proof.status!=='ready'?'尚未確認字形':proof.missing.length?<span className="fl-miss">缺 {proof.missing.length} 字：{proof.missing.slice(0,24).join(' ')}</span>:'目前預覽文字未發現缺字'}</dd>
      <dt>授權</dt><dd>{e.lib?<a href={e.lib.license.url} target="_blank" rel="noreferrer">{e.lib.license.name}</a>:e.custom?.license||e.license}</dd>
      <dt>PDF 內嵌</dt><dd>{rights?rights.label:e.lib?.license.pdfEmbed?'授權允許':'未確認'}</dd>
    </dl>
    <p className="field-hint">收錄文字與字形覆蓋不等於地區字形、正字法或出版規範已驗證。</p>
    {e.custom&&!e.custom.licenseConfirmed && <p className="fl-miss">自訂字體尚未確認授權，正式輸出仍須通過原有授權檢查。</p>}
    <details className="fold fl-technical">
      <summary className="fold-title">完整字體及授權資訊</summary>
      <div className="fold-body">
        <dl className="fl-dl">
          <dt>分類</dt><dd>{FONT_CATEGORIES.find(c=>c.id===e.category)?.name}</dd>
          <dt>登錄文字</dt><dd>{e.scripts.map(id=>FONT_SCRIPTS.find(s=>s.id===id)?.name??id).join('、')}</dd>
          <dt>可用字重</dt><dd>{weightText(e)}</dd>
          {e.variable&&<><dt>可變軸</dt><dd>{(e.lib?.axes??e.custom?.axes??[]).map(a=>a.name+' '+a.min+'–'+a.max).join('；')}</dd></>}
          {e.lib&&<><dt>來源</dt><dd><a href={e.lib.source.url} target="_blank" rel="noreferrer">{e.lib.source.name}</a></dd></>}
        </dl>
        {e.lib?.license.note&&<p className="field-hint">{e.lib.license.note}</p>}
        {e.note&&<p className="field-hint">{e.note}</p>}
      </div>
    </details>
  </>;
}

/** 自訂字體：匯入與管理。 */
function CustomFonts({ onPick, value }: { onPick: (id: string) => void; value?: string }) {
  const list = useCustomFonts();
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<string>('');
  const [open, setOpen] = useState<string | null>(null);
  const onFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    const notes: string[] = [];
    for (const f of [...files]) {
      try {
        const { meta, duplicate } = await importFontFile(f);
        notes.push(duplicate ? `「${meta.name}」已經匯入過，沒有重複儲存` : `已匯入「${meta.name}」`);
        if (!duplicate) setOpen(meta.id);
      } catch (err) {
        notes.push((err as Error).message);
      }
    }
    setMsg(notes.join('；'));
    setBusy(false);
  };
  return (
    <div className="fl-custom">
      <input ref={fileInput} type="file" accept=".ttf,.otf,.woff,.woff2,font/ttf,font/otf,font/woff,font/woff2" multiple hidden disabled={busy} onChange={(ev) => { void onFiles(ev.target.files); ev.target.value = ''; }} />
      <button type="button" className="btn btn-outline fl-import" disabled={busy} onClick={()=>fileInput.current?.click()}>
        {busy ? '匯入中…' : '匯入字體（TTF、OTF、WOFF、WOFF2）'}
      </button>
      <p className="field-hint">字檔只存在這台電腦的瀏覽器（IndexedDB），不會上傳，也不會隨書稿檔分享。請確認擁有商業出版與 PDF 內嵌授權；商業字體不可分發給沒有授權的人。</p>
      {msg && <p className="note" role="status">{msg}</p>}
      {list.map((m) => {
        const em = embedding(m.fsType);
        return (
          <details key={m.id} className="fl-cf" open={open === m.id} onToggle={(ev) => setOpen((ev.target as HTMLDetailsElement).open ? m.id : open === m.id ? null : open)}>
            <summary><span className="fl-custom-name">{m.name}</span>{value === m.id && <span className="fl-lic">已選取</span>}{em.restricted && <span className="fl-miss">不可內嵌</span>}</summary>
            <dl className="fl-dl">
              <dt>字族</dt><dd>{m.family}{m.subfamily ? `（${m.subfamily}）` : ''}</dd>
              <dt>版本</dt><dd>{m.version ?? '—'}</dd>
              <dt>格式</dt><dd>{m.format.toUpperCase()}，{(m.bytes / 1024 / 1024).toFixed(1)} MB，{m.glyphs.toLocaleString()} 字形</dd>
              <dt>字重</dt><dd>{m.axes?.length ? `可變字體：${m.axes.map((a) => `${a.name} ${a.min}–${a.max}`).join('；')}` : m.weights.join('、')}{m.italic ? '，斜體' : ''}</dd>
              <dt>字符覆蓋</dt><dd>{Object.entries(m.coverage).map(([k, [a, b]]) => `${k} ${a}/${b}`).join('；') || '—'}</dd>
              <dt>內嵌權限</dt><dd className={em.restricted ? 'fl-miss' : undefined}>{em.label}</dd>
              {m.copyright && <><dt>著作權</dt><dd>{m.copyright}</dd></>}
            </dl>
            <div className="field"><label className="field-label" htmlFor={`cf-name-${m.id}`}>顯示名稱</label>
              <input id={`cf-name-${m.id}`} className="input" defaultValue={m.name} onBlur={(ev) => ev.target.value.trim() && ev.target.value !== m.name && void updateFontMeta(m.id, { name: ev.target.value.trim() })} /></div>
            <div className="field"><label className="field-label" htmlFor={`cf-src-${m.id}`}>來源（廠商、網址、購買紀錄）</label>
              <input id={`cf-src-${m.id}`} className="input" defaultValue={m.source ?? ''} onBlur={(ev) => ev.target.value !== (m.source ?? '') && void updateFontMeta(m.id, { source: ev.target.value.trim() })} /></div>
            <div className="field"><label className="field-label" htmlFor={`cf-lic-${m.id}`}>授權</label>
              <textarea id={`cf-lic-${m.id}`} className="input" rows={2} defaultValue={m.license ?? ''} onBlur={(ev) => ev.target.value !== (m.license ?? '') && void updateFontMeta(m.id, { license: ev.target.value.trim() })} /></div>
            <label className="toggle toggle-field">
              <input type="checkbox" checked={!!m.licenseConfirmed} onChange={(ev) => void updateFontMeta(m.id, { licenseConfirmed: ev.target.checked })} />
              <span>我確認擁有商業出版、網頁使用與 PDF 內嵌授權</span>
            </label>
            <label className="toggle toggle-field">
              <input type="checkbox" checked={!!m.backupAllowed} onChange={(ev) => void updateFontMeta(m.id, { backupAllowed: ev.target.checked })} />
              <span>授權允許將字檔備份到共用資料夾並在其他裝置使用</span>
            </label>
            <div className="dialog-actions">
              <button type="button" className="btn btn-outline" onClick={() => { if (confirm(`從這台電腦刪除「${m.name}」？用到它的書稿會提示缺少字體。`)) void removeFont(m.id); }}>刪除</button>
              <button type="button" className="btn btn-outline" disabled={em.restricted} onClick={() => onPick(m.id)}>選取字體</button>
            </div>
          </details>
        );
      })}
    </div>
  );
}

/** Equal sample, size and requested weight across every candidate.
 * A face without the requested weight is snapped to its actual supported weight. */
function ComparisonProof({e,text,size,requestedWeight,vertical,selected,onSelect,onRemove}:{
  e:Entry;text:string;size:number;requestedWeight:number;vertical:boolean;selected:boolean;onSelect:()=>void;onRemove:()=>void;
}) {
  const weight=snapToWeights(requestedWeight,e.weights.length?e.weights:[400],(e.lib?.axes??e.custom?.axes)?.find(a=>a.tag==='wght'));
  const proof=useFontProof(e,text,true,weight);
  return <article className={'fl-compare-card'+(selected?' is-on':'')} data-font-id={e.id}>
    <div className="fl-compare-head">
      <button type="button" className="btn btn-quiet btn-sm" aria-pressed={selected} onClick={onSelect}>{e.label}</button>
      <button type="button" className="icon-btn" aria-label={'移除比較 '+e.label} onClick={onRemove}>×</button>
    </div>
    <div className="fl-detail-sample fl-compare-sample" data-vertical={vertical} dir="auto" style={{fontFamily:slotStack(e.id),fontWeight:weight,fontSize:size,fontSynthesis:'none'}}>{text}</div>
    <div className="fl-meta"><span>實際字重 {weight}{weight!==requestedWeight?'（已吸附）':''}</span><span>{e.license}</span></div>
    <p className="field-hint" role="status">{!proof?'字體載入中…':proof.status!=='ready'?'字形尚未確認，可能顯示後備字體':proof.missing.length?'缺字 '+proof.missing.length+' 個（使用後備字體）：'+proof.missing.slice(0,20).join(' '):'目前文字未發現缺字'}</p>
  </article>;
}

export function FontLibraryDialog({ title, use, value, sample, sampleLabel = '預覽文字', scopeLabel, language, preferredScript, allowedIds, allowCustom = true, resetLabel = '不指定（照母版）', onPick, onPinnedPick, pinnedGroup, pinnedFamilyOnly, onClose }: {
  title: string;
  use: FontUse;
  value?: string;
  sample: string;
  sampleLabel?: string;
  scopeLabel?: string;
  language?: LanguageTag;
  preferredScript?: FontScript;
  /** A restricted consumer must supply its own exact persistable font IDs. */
  allowedIds?: readonly string[];
  allowCustom?: boolean;
  /** False disables resetting (e.g. applying a font to a text selection). */
  resetLabel?: string | false;
  onPick: (id: string | undefined) => void;
  onPinnedPick?: (slot: SlotFont,group:FaceGroup) => void;
  pinnedGroup?: FaceGroup;
  pinnedFamilyOnly?: boolean;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const detailRef = useRef<HTMLElement>(null);
  const browseRef = useRef<HTMLElement>(null);
  const titleId = useId();
  const bookLanguage=useEditor(s=>s.project?bookLanguageOf(s.project):undefined);
  const targetLanguage=language??bookLanguage;
  const targetScript=preferredScript??preferredFontScript(targetLanguage);
  const targetLabel=preferredScript?FONT_SCRIPTS.find(s=>s.id===preferredScript)?.name:targetLanguage?LANGUAGES[targetLanguage].name:undefined;
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    void loadCustomFonts();
  }, []);
  const [online,setOnline]=useState(()=>!!onPinnedPick&&isOnlineFontId(value));
  const [pinned,setPinned]=useState(()=>!!onPinnedPick&&isOnlineFontId(value));
  const [pinnedSelection,setPinnedSelection]=useState<PinnedFontSelection|null>(null);
  const [q,setQ] = useState('');
  const [cat,setCat] = useState<FontCategory|'all'|'favorites'|'recent'>(()=>allowCustom&&isCustomFontId(value)?'custom':'all');
  const [script,setScript] = useState<FontScript|'all'>('all');
  const [useF,setUseF] = useState<FontUse|'all'>(allowedIds?'all':use);
  const [text,setText] = useState(sample);
  const [prefs]=useState(readFontStudioPrefs);
  const [fullOverride,setFullOverride]=useState<boolean|undefined>(prefs.fullPreview);
  const fullPreview=fullOverride??Array.from(sample).length<=48;
  const [scriptExamples,setScriptExamples] = useState(false);
  const [view,setView] = useState<FontBrowseView|'compare'>(prefs.view);
  const [browseView,setBrowseView]=useState<FontBrowseView>(prefs.view);
  const [density,setDensity]=useState<FontDensity>(prefs.density);
  const switchView=(v:FontBrowseView|'compare')=>{setView(v);if(v!=='compare')setBrowseView(v);};
  const [comparison,setComparison]=useState<string[]>([]);
  const [compareSize,setCompareSize]=useState(prefs.compareSize);
  const [compareWeight,setCompareWeight]=useState(prefs.compareWeight);
  const [compareVertical,setCompareVertical]=useState(prefs.compareVertical);
  useEffect(()=>writeFontStudioPrefs({view:browseView,density,fullPreview:fullOverride,compareSize,compareWeight,compareVertical}),[browseView,density,fullOverride,compareSize,compareWeight,compareVertical]);
  const [candidate,setCandidate] = useState(value);
  const [favs,setFavs] = useState(loadFavs);
  const [recent,setRecent] = useState(()=>loadIds(RECENT_KEY));
  const customs = useCustomFonts();
  const entries = useMemo(()=>{
    const libs = cat==='custom'?[]:searchLibrary({text:q,category:cat==='recent'?'all':cat,script,use:useF,favorites:favs}).map(fromLib);
    const term=q.trim().toLowerCase();
    const cs = ['all','custom','favorites','recent'].includes(cat)?customs.map(fromCustom).filter(e=>(cat!=='favorites'||favs.has(e.id))&&(script==='all'||e.scripts.includes(script))&&(!term||e.label.toLowerCase().includes(term))):[];
    const all=[...(allowCustom?cs:[]),...libs].filter(e=>!allowedIds||allowedIds.includes(e.id));
    if(cat==='recent')return recent.flatMap(id=>all.filter(e=>e.id===id));
    const target=script==='all'?targetScript:script;
    return all.sort((a,b)=>fontRecommendationRank(a.lib,target,use)-fontRecommendationRank(b.lib,target,use));
  },[q,cat,script,useF,favs,customs,recent,allowCustom,allowedIds,targetScript,use]);
  const compareEntries=comparison.flatMap(id=>{
    const lib=libraryFont(id),custom=customs.find(m=>m.id===id);
    const entry=lib?fromLib(lib):custom?fromCustom(custom):undefined;
    return entry&&(!allowedIds||allowedIds.includes(id))&&(!entry.custom||(allowCustom&&!embedding(entry.custom.fsType).restricted))?[entry]:[];
  });
  const currentLib = libraryFont(candidate);
  const currentCustom = customs.find(m=>m.id===candidate);
  const selected = currentLib?fromLib(currentLib):currentCustom?fromCustom(currentCustom):undefined;
  const appliedName = isOnlineFontId(value)?`${value.split(':')[2]}（${value.split(':')[3]}）`:libraryFont(value)?.label ?? customs.find(m=>m.id===value)?.name ?? (value?'缺少字體':resetLabel==='不指定（照母版）'?'照母版':resetLabel===false?'未指定':resetLabel);
  const unavailable=(e:Entry)=> (!!e.custom && (!allowCustom || embedding(e.custom.fsType).restricted)) || (!!allowedIds && !allowedIds.includes(e.id));
  const restricted=!!selected&&unavailable(selected);
  // A suggested proof is NOT a selected font. The Apply button remains
  // disabled until a user explicitly selects it.
  const suggested=!candidate&&view!=='compare'&&cat!=='custom'?entries.find(e=>!unavailable(e)):undefined;
  const detail=selected??suggested;
  // A removed or newly restricted custom font must not consume a comparison slot.
  const availableComparison = compareEntries.map(e=>e.id);
  const toggleComparison=(id:string)=>setComparison(availableComparison.includes(id)?availableComparison.filter(x=>x!==id):availableComparison.length<3?[...availableComparison,id]:availableComparison);
  const showPanel=(panel:HTMLElement|null)=>{
    if (!panel) return;
    panel.focus({preventScroll:true});
    panel.scrollIntoView({block:'start',inline:'nearest',behavior:'instant'});
  };
  const toggleFav=(id:string)=>setFavs(old=>{const next=new Set(old);if(next.has(id))next.delete(id);else next.add(id);saveFavs(next);return next;});
  const apply=(id:string|undefined)=>{
    if (online || (id ? (!selected || selected.id!==id || restricted) : resetLabel===false)) return;
    if(id){
      const next=[id,...recent.filter(x=>x!==id)].slice(0,24);
      setRecent(next);saveIds(RECENT_KEY,next);
    }
    onPick(id);ref.current?.close();
  };
  const previewFor=(e:Entry)=>{
    if (!scriptExamples) return text.trim()||sample;
    const script=e.scripts.find(x=>SCRIPT_SAMPLE[x]);
    return e.scripts.includes('hant')||e.scripts.includes('hans')?sample:script?SCRIPT_SAMPLE[script]!:sample;
  };
  const categories: [typeof cat,string][]=[['all','全部字體'],['favorites','我的收藏'],['recent','最近使用'],...(allowCustom?[['custom','自訂字體'] as [typeof cat,string]]:[]),...FONT_CATEGORIES.filter(c=>c.id!=='custom').map(c=>[c.id,c.name] as [typeof cat,string])];
  return createPortal(<dialog ref={ref} className="dialog dialog-wide dialog-fonts" aria-labelledby={titleId} onClose={onClose}>
    <div className="dialog-body fl-shell">
      <DialogHeader id={titleId} title={title} closeLabel="關閉字體庫" onClose={()=>ref.current?.close()}/>
      <div className="fl-workspace">
        <nav className="fl-navigation" aria-label="字體分類">
          {categories.map(([id,name],i)=><div key={id} className="fl-nav-item">
            {(i===0||i===(allowCustom?4:3))&&<p className="fl-nav-heading">{i===0?'字體資源':'字體分類'}</p>}
            <button type="button" className="fl-nav-btn" aria-pressed={!online&&cat===id} onClick={()=>{setOnline(false);setPinned(false);setCat(id);if(view==='compare')switchView(browseView)}}>{name}</button>
          </div>)}
          {(!allowedIds||onPinnedPick)&&<div className="fl-nav-item"><p className="fl-nav-heading">線上資源</p><button type="button" className="fl-nav-btn" aria-pressed={online&&!pinned} onClick={()=>{setOnline(true);setPinned(false)}}>線上開源字體</button><button type="button" className="fl-nav-btn" aria-pressed={online&&pinned} onClick={()=>{setOnline(true);setPinned(true)}}>已固定的線上字體</button></div>}
        </nav>
        <section className="fl-browser" ref={browseRef} tabIndex={-1} aria-label="字體瀏覽">
          {online?(pinned?<PinnedOnlineFonts sample={text} value={value} group={pinnedGroup} familyOnly={pinnedFamilyOnly} onSelectionChange={onPinnedPick?setPinnedSelection:undefined}/>:<OnlineFontCatalog target={targetScript} onBack={()=>{setOnline(false);setPinned(false)}}/>):view==='compare'?<>
            <div className="fl-filterbar fl-compare-tools">
              <div className="fl-results-bar"><strong>並排比較 · {compareEntries.length}/3</strong><div className="fl-view-switch"><button type="button" className="btn btn-sm" onClick={()=>switchView(browseView)}>返回瀏覽</button></div></div>
              <label className="field"><span className="field-label">比較文字</span><input className="input" aria-label="比較文字" value={text} maxLength={240} onChange={ev=>setText(ev.target.value)}/></label>
              <div className="fl-compare-controls">
                <label>大小 <span className="num">{compareSize} px</span><input type="range" className="range" min={20} max={72} step={2} value={compareSize} onChange={ev=>setCompareSize(ev.target.valueAsNumber)}/></label>
                <label>目標字重<select className="input" value={compareWeight} onChange={ev=>setCompareWeight(Number(ev.target.value))}>{[300,400,500,600,700,800,900].map(w=><option key={w} value={w}>{w}</option>)}</select></label>
                <label className="toggle"><input type="checkbox" checked={compareVertical} onChange={ev=>setCompareVertical(ev.target.checked)}/>直排</label>
              </div>
              <p className="field-hint">所有候選使用相同文字與大小；不支援的字重自動吸附。預覽設定不修改書稿。</p>
            </div>
            <div className="fl-results"><div className="fl-comparison" role="group" aria-label="字體並排比較">
              {compareEntries.map(e=><ComparisonProof key={e.id} e={e} text={text.trim()||sample} size={compareSize} requestedWeight={compareWeight} vertical={compareVertical} selected={candidate===e.id} onSelect={()=>setCandidate(e.id)} onRemove={()=>toggleComparison(e.id)}/>)}
              {!compareEntries.length&&<p className="note">返回瀏覽，選取字體後從詳情加入比較（最多三款）。</p>}
            </div></div>
          </>:cat==='custom'?<div className="fl-results"><CustomFonts value={candidate} onPick={setCandidate}/></div>:<>
            <div className="fl-filterbar">
              <div className="fl-filters">
                <input className="input" type="search" placeholder="搜尋字體名稱" aria-label="搜尋字體名稱" value={q} onChange={e=>setQ(e.target.value)}/>
                <select className="input" aria-label="文字" value={script} onChange={e=>setScript(e.target.value as FontScript|'all')}>
                  <option value="all">所有文字</option>{FONT_SCRIPTS.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
                <select className="input" aria-label="用途" value={useF} onChange={e=>setUseF(e.target.value as FontUse|'all')}>
                  <option value="all">所有用途</option>{FONT_USES.map(u=><option key={u.id} value={u.id}>適合{u.name}</option>)}
                </select>
              </div>
              <div className="fl-sample-row">
                <label className="field"><span className="field-label">{sampleLabel}{text!==sample?'（自訂試看）':''}</span><input className="input" aria-label="預覽文字" value={text} maxLength={240} onChange={e=>{setText(e.target.value);setScriptExamples(false)}}/></label>
                <button className="btn btn-quiet btn-sm" type="button" onClick={()=>{setText(sample);setScriptExamples(false)}}>恢復原文</button>
              </div>
              <div className="fl-results-bar">
                <span className="num muted">{entries.length} 款字體{targetLabel&&script==='all'&&cat!=='recent'?' · '+targetLabel+'優先':''}</span>
                <label className="toggle"><input type="checkbox" checked={scriptExamples} onChange={e=>setScriptExamples(e.target.checked)}/><span>各語言示例</span></label>
                <label className="toggle"><input type="checkbox" checked={fullPreview} onChange={e=>setFullOverride(e.target.checked)}/><span>完整預覽</span></label>
                <div className="fl-browser-actions">
                  {view==='grid'&&<select className="input input-sm fl-density" aria-label="圖庫密度" value={density} onChange={e=>{const v=e.target.value;if(v==='compact'||v==='standard'||v==='large')setDensity(v)}}>
                    <option value="compact">緊湊</option><option value="standard">標準</option><option value="large">大圖</option>
                  </select>}
                  <div className="segmented fl-view-switch" role="group" aria-label="字體瀏覽模式">
                    <button type="button" className="segment" aria-pressed={view==='grid'} onClick={()=>switchView('grid')}>圖庫</button>
                    <button type="button" className="segment" aria-pressed={view==='list'} onClick={()=>switchView('list')}>列表</button>
                    <button type="button" className="segment" onClick={()=>setView('compare')}>比較（{compareEntries.length}）</button>
                  </div>
                </div>
              </div>
            </div>
            <div className="fl-results">
              {!fullPreview&&<p className="fl-preview-hint">精簡試看 · 長文字可能省略，勾選完整預覽可查看所有試看文字。</p>}
              <div className={'fl-grid'+(view==='list'?' fl-list':'')+(fullPreview?' fl-full':'')} data-density={density}>
                {entries.map(e=><FontCard key={e.id} e={e} text={previewFor(e)} selected={candidate===e.id} applied={value===e.id} fav={favs.has(e.id)} onFav={()=>toggleFav(e.id)} onPick={()=>setCandidate(e.id)}/>)}
                {!entries.length&&<div className="fl-empty" role="status"><strong>{cat==='favorites'?'沒有符合條件的收藏':cat==='recent'?'沒有符合條件的最近使用字體':'沒有符合條件的字體'}</strong><p className="field-hint">{cat==='favorites'?'按字體卡片的星號收藏。':cat==='recent'?'正式套用的字體會顯示在這裡。':'調整搜尋文字、文字篩選或用途。'}</p><button type="button" className="btn btn-outline btn-sm" onClick={()=>{setQ('');setCat('all');setScript('all');setUseF('all')}}>清除篩選，瀏覽全部</button></div>}
              </div>
            </div>
          </>}
        </section>
        <aside className="fl-detail" ref={detailRef} tabIndex={-1} aria-label="字體詳情">
          <div className="fl-detail-heading"><p className="fl-nav-heading">字體詳情</p><button type="button" className="btn btn-quiet btn-sm fl-narrow-action" onClick={()=>showPanel(browseRef.current)}>返回字體瀏覽</button></div>
          {online?<><p className="note">線上目錄與正式出版字體獨立。同步只取得公共字體資料，不傳送書稿或預覽文字。</p><p className="field-hint">{pinned&&onPinnedPick?'此入口可將已核查固定字體試用於書稿；正式輸出仍暫停。':'完成授權、固定版本、字檔與出版輸出核查後，才可開放正式套用。'}</p></>:detail?<FontDetails key={detail.id} e={detail} text={previewFor(detail)} targetScript={targetScript} targetLabel={targetLabel} suggested={!!suggested}
            actions={suggested?<button type="button" className="btn btn-outline btn-sm fl-suggest-select" onClick={()=>setCandidate(suggested.id)}>選取此字體</button>:selected&&!restricted?<div className="fl-compare-actions"><button type="button" className="btn btn-outline btn-sm" disabled={!availableComparison.includes(selected.id)&&availableComparison.length>=3} aria-pressed={availableComparison.includes(selected.id)} onClick={()=>toggleComparison(selected.id)}>{availableComparison.includes(selected.id)?'從比較移除':'加入比較'}</button><button type="button" className="btn btn-quiet btn-sm" onClick={()=>{setView('compare');if(window.matchMedia('(max-width:720px), (max-height:440px)').matches)showPanel(browseRef.current)}}>查看比較（{compareEntries.length}）</button></div>:undefined}/>:<p className="note">選取字體以查看字形、字重、文字覆蓋與授權，再確認套用。</p>}
          {!online&&restricted&&<p className="dialog-alert" role="alert">此字體不符合目前入口的使用或內嵌限制，請選擇其他字體。</p>}
        </aside>
      </div>
      <footer className="fl-footer dialog-actions">
        <div className="fl-selection"><span className="field-hint">{scopeLabel??('目前使用：'+appliedName)}</span><span>{online?(pinned&&onPinnedPick?(pinnedSelection?'已核對：'+pinnedSelection.label+'（僅預覽）':'選取固定字體並完成本機試看'):'線上目錄 · 不改變書稿'):selected?'已選取：'+selected.label:'尚未選取字體'}</span></div>
        {resetLabel!==false&&(!online||pinned)&&<button type="button" className="btn btn-quiet" onClick={()=>{if(online){onPick(undefined);ref.current?.close();}else apply(undefined);}}>{resetLabel}</button>}
        {!online&&detail&&<button type="button" className="btn btn-quiet fl-narrow-action" onClick={()=>showPanel(detailRef.current)}>查看詳情</button>}
        <button type="button" className="btn btn-outline" onClick={()=>ref.current?.close()}>取消</button>
        {!online?<button type="button" className="btn btn-primary" disabled={!selected||restricted} onClick={()=>apply(selected?.id)}>套用字體</button>:pinned&&onPinnedPick?<button type="button" className="btn btn-primary" disabled={!pinnedSelection} onClick={()=>{if(!pinnedSelection)return;onPinnedPick(pinnedSelection.slot,pinnedSelection.group);ref.current?.close();}}>套用至書稿預覽</button>:null}
      </footer>
    </div>
  </dialog>,document.body);
}

/** Shared font-library launcher; quick native selects remain native controls. */
export function FontPickerTrigger({label,value,expanded,onClick,onMouseDown,compact=false,labelledBy}:{label:string;value:string;expanded:boolean;onClick:()=>void;onMouseDown?:MouseEventHandler<HTMLButtonElement>;compact?:boolean;labelledBy?:string}){
  return <button type="button" className={compact?'input input-sm fl-slot-btn fl-slot-compact':'input fl-slot-btn'} aria-label={labelledBy?undefined:label} aria-labelledby={labelledBy} aria-haspopup="dialog" aria-expanded={expanded} onClick={onClick} onMouseDown={onMouseDown}>
    <span className="fl-slot-value" title={value}>{value}</span><svg className="fl-slot-chevron" aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
  </button>;
}

/** 共用字體欄：UI 字體顯示目前名稱，另提供選擇、清除與實際字重及可變軸。 */
export function SlotFontField({ label, use, value, sample, missingName, plain, language, preferredScript, allowedIds, allowCustom = true, allowPinned = false, pinnedGroup, onPinnedChange, defaultLabel = '照母版', onChange }: {
  label: string;
  /** 只選字族（字重由模板決定） */
  plain?: boolean;
  language?: LanguageTag;
  preferredScript?: FontScript;
  allowedIds?: readonly string[];
  allowCustom?: boolean;
  defaultLabel?: string;
  allowPinned?: boolean;
  pinnedGroup?: FaceGroup;
  onPinnedChange?: (slot:SlotFont,group:FaceGroup)=>void;
  use: FontUse;
  value?: SlotFont;
  sample: string;
  /** 書稿紀錄的名稱（本機沒有這款自訂字體時顯示） */
  missingName?: string;
  onChange: (v: SlotFont | undefined) => void;
}) {
  const [open, setOpen] = useState(false);
  useCustomFonts();
  const id = value?.font;
  const lib = libraryFont(id);
  const meta = id && !lib ? customFontMeta(id) : undefined;
  const onlineRef=isOnlineFontId(id);
  const missing = !!id && !lib && !meta && !onlineRef;
  const weights = lib?.weights ?? meta?.weights ?? [];
  const axes = (lib?.axes ?? meta?.axes ?? []).filter((a) => a.tag !== 'wght' && a.tag !== 'ital');
  const name = onlineRef ? `${id.split(':')[2]}（${id.split(':')[3]}）` : lib?.label ?? meta?.name ?? (missing ? `${missingName ?? '自訂字體'}（缺少）` : defaultLabel);
  const fid = useId();
  return (
    <div className={'field fl-slot' + (missing ? ' is-missing' : '')}>
      <span className="field-label" id={fid}>{label}</span>
      <div className="fl-slot-row">
        <FontPickerTrigger label={label} labelledBy={fid} value={name} expanded={open} onClick={()=>setOpen(true)}/>
        {id && <button type="button" className="icon-btn" aria-label={`清除${label}字體`} title={'清除（'+defaultLabel+'）'} onClick={() => onChange(undefined)}>×</button>}
      </div>
      {onlineRef&&<OnlineFontRecovery key={id+':'+(value?.onlinePin?.integrity??'')+':'+(value?.onlinePin?.manifestSha256??'')} id={id} pin={value?.onlinePin}/>}
      {onlineRef&&value?.weight&&!plain&&<p className="field-hint">固定字重：{value.weight}（在字體庫重新試看可更改）</p>}
      {missing && !onlineRef && <p className="field-hint fl-miss" role="alert">這台電腦沒有這款自訂字體，畫面暫以後備字體顯示。請到「自訂字體」重新匯入同一個字檔，或改選其他字體。</p>}
      {id && !missing && !plain && weights.length > 1 && (
        <select className="input" aria-label={`${label}字重`} value={value?.weight ?? ''} onChange={(e) => onChange({ ...value!, weight: e.target.value ? Number(e.target.value) : undefined })}>
          <option value="">字重：照母版（吸附到實有字重）</option>
          {weights.map((w) => <option key={w} value={w}>字重 {w}</option>)}
        </select>
      )}
      {id && !missing && !plain && axes.map((a) => (
        <label key={a.tag} className="range-row">
          <span className="field-hint">{a.name}（{a.tag}）</span>
          <input type="range" className="range" min={a.min} max={a.max} step={(a.max - a.min) / 100} value={value?.axes?.[a.tag] ?? a.default}
            onChange={(e) => onChange({ ...value!, axes: { ...value?.axes, [a.tag]: e.target.valueAsNumber } })} />
          <output className="num">{Math.round((value?.axes?.[a.tag] ?? a.default) * 10) / 10}</output>
        </label>
      ))}
      {open && <FontLibraryDialog title={`選擇字體：${label}`} use={use} value={id} sample={sample} language={language} preferredScript={preferredScript} allowedIds={allowedIds} allowCustom={allowCustom} resetLabel={'不指定（'+defaultLabel+'）'} onPick={(v) => { if (v === undefined || v !== id) onChange(v ? { font: v } : undefined); }} pinnedGroup={pinnedGroup} pinnedFamilyOnly={plain} onPinnedPick={allowPinned?(onPinnedChange??onChange):undefined} onClose={() => setOpen(false)} />}
    </div>
  );
}
