import { COLOPHON_DETAILS, COLOPHON_FIELD_GROUPS, detailOf, essentialFields, FIT_LIMITS, fieldLabel, hiddenEssentials, presentation, type ColophonFieldKey, type FieldVisibility } from '../core/colophonFields';
import type { ColophonFit } from '../core/colophonPage';
import type { Colophon, Project } from '../core/types';
import { NumberInput } from './fields';
import { Group } from './Sections';
import { useEditor } from './store';

/**
 * 版權頁智能精簡：資訊輸出模式、逐欄顯示／隱藏、間距與自動版面適配。
 * 只改印出方式，書目與權利資料一律完整保存。
 */
/** 預覽上方的資訊輸出模式：精簡、標準、詳細。 */
export function ColophonDetailSeg({ project }: { project: Project }) {
  const edit = useEditor((s) => s.edit);
  const layout = project.content.colophon.layout;
  const detail = detailOf(layout);
  const set = (id: (typeof COLOPHON_DETAILS)[number]['id']) => edit('content.colophon.layout.detail', (p) => {
    if (id === 'standard') delete p.content.colophon.layout.detail; else p.content.colophon.layout.detail = id;
  });
  return (
    <div className="seg cpf-seg" role="radiogroup" aria-label="資訊輸出模式">
      {COLOPHON_DETAILS.map((d) => (
        <button key={d.id} type="button" role="radio" aria-checked={d.id === detail} aria-pressed={d.id === detail} title={d.note} onClick={() => set(d.id)}>{d.label}</button>
      ))}
    </div>
  );
}

export function ColophonOutputGroup({ project }: { project: Project }) {
  const edit = useEditor((s) => s.edit);
  const layout = project.content.colophon.layout;
  const own = layout.fields ?? {};
  // 「自動」會得到的結果（不計手動設定）
  const autoPres = presentation({ ...project, content: { ...project.content, colophon: { ...project.content.colophon, layout: { ...layout, fields: {} } } } });
  const autoVisible = (k: ColophonFieldKey) => autoPres.visible(k);
  const essential = essentialFields(project);
  const hidden = hiddenEssentials(project);
  const setLayout = <K extends keyof Colophon['layout']>(key: K, value: Colophon['layout'][K]) =>
    edit('content.colophon.layout.' + key, (p) => {
      if (value === undefined) delete p.content.colophon.layout[key];
      else p.content.colophon.layout[key] = value;
    });
  const setField = (key: ColophonFieldKey, value: FieldVisibility | 'auto') => edit('content.colophon.layout.fields.' + key, (p) => {
    const next = { ...(p.content.colophon.layout.fields ?? {}) };
    if (value === 'auto') delete next[key]; else next[key] = value;
    if (Object.keys(next).length) p.content.colophon.layout.fields = next; else delete p.content.colophon.layout.fields;
  });
  const overrides = Object.keys(own).length;
  return (
    <Group title="資訊輸出">
      <details className="cpf-fields" data-field-wrap="colophon-fields" open>
        <summary>逐欄顯示與隱藏{overrides ? `（已自訂 ${overrides} 項）` : ''}</summary>
        <p className="note">「自動」依輸出模式決定。隱藏只影響版權頁印出，資料仍保留在書稿、ONIX 與 EPUB；版權聲明不能隱藏。</p>
        {COLOPHON_FIELD_GROUPS.map((g) => (
          <div className="cpf-group" key={g.id}>
            <p className="cpf-group-title">{g.label}</p>
            {g.fields.map(([key, label]) => {
              const k = key as ColophonFieldKey;
              const v = own[k] ?? 'auto';
              const on = v === 'show' ? true : v === 'hide' ? false : autoVisible(k);
              return (
                <label className="cpf-row" key={k}>
                  <span>{label}{essential.has(k) ? <small className="cpf-req">必要</small> : null}{v !== 'auto' && <small className="cpf-own">已自訂</small>}</span>
                  <input type="checkbox" role="switch" className="cpf-switch" aria-label={label + '顯示方式'} checked={on}
                    onChange={(e) => setField(k, e.target.checked === autoVisible(k) ? 'auto' : e.target.checked ? 'show' : 'hide')} />
                </label>
              );
            })}
          </div>
        ))}
        {overrides > 0 && <button type="button" className="btn btn-quiet btn-sm" onClick={() => setLayout('fields', undefined)}>全部恢復自動</button>}
      </details>
      {hidden.length > 0 && <p className="dialog-alert" role="alert">已手動隱藏必要項目：{hidden.map(fieldLabel).join('、')}。正式出版前請確認此版本不需要印出。</p>}
    </Group>
  );
}

/** 版式設定裡的間距與自動適配選項。 */
export function ColophonFitFields({ project }: { project: Project }) {
  const edit = useEditor((s) => s.edit);
  const layout = project.content.colophon.layout;
  const setLayout = <K extends keyof Colophon['layout']>(key: K, value: Colophon['layout'][K]) =>
    edit('content.colophon.layout.' + key, (p) => {
      if (value === undefined) delete p.content.colophon.layout[key];
      else p.content.colophon.layout[key] = value;
    });
  return (
    <>
      <div className="field-pair">
        <NumberInput name="colophon.layout.blockGap" label="區塊間距" value={layout.blockGap ?? layout.paragraphGap} min={0} max={10} step={0.5} unit="mm"
          hint="CIP、欄位與聲明之間" onChange={(value) => setLayout('blockGap', value)} />
        <NumberInput name="colophon.layout.fieldGap" label="欄位間距" value={layout.fieldGap ?? 0.15} min={0} max={5} step={0.05} unit="mm"
          hint="每個欄位之間" onChange={(value) => setLayout('fieldGap', value)} />
      </div>
      <label className="toggle toggle-field">
        <input type="checkbox" name="colophon.layout.autoFit" checked={layout.autoFit !== false} onChange={(e) => setLayout('autoFit', e.target.checked ? undefined : false)} />
        <span>自動版面適配（溢出時先合併重複資訊，再縮間距，最後在可讀範圍內縮字號）</span>
      </label>
      {layout.autoFit !== false && (
        <NumberInput name="colophon.layout.minFontSize" label="最小字號" value={layout.minFontSize ?? FIT_LIMITS.minFontSize} min={FIT_LIMITS.minFontSize} max={16} step={0.25} unit="pt"
          hint={`自動縮字號的下限，不低於 ${FIT_LIMITS.minFontSize} pt`} onChange={(value) => setLayout('minFontSize', value)} />
      )}
      <label className="toggle toggle-field">
        <input type="checkbox" name="colophon.layout.allowSplit" checked={layout.allowSplit !== false} onChange={(e) => setLayout('allowSplit', e.target.checked ? undefined : false)} />
        <span>仍放不下時分為兩頁或更多頁（不截斷、不隱藏內容）</span>
      </label>
    </>
  );
}

/** 預覽下方：這次排版做了哪些處理。 */
export function ColophonFitReport({ fit }: { fit: ColophonFit }) {
  if (!fit.steps.length && !fit.overflow) return null;
  return (
    <div className="cpf-report" role="status" data-fit-pages={fit.pages.length} data-fit-overflow={fit.overflow}>
      <p className="cpf-report-title">{fit.overflow ? '版權頁仍超出版心' : '已自動適配版面'}</p>
      <ol>{fit.steps.map((s, i) => <li key={i} data-step={s.kind}>{s.message}</li>)}</ol>
      {fit.overflow && <p className="note">{overflowHint(fit)}</p>}
    </div>
  );
}

const overflowHint = (fit: ColophonFit) => fit.steps.some((s) => s.kind === 'split')
  ? '有單一項目比整頁還高，請調整版心、字號或成品尺寸；勿為排版而刪除必要出版及權利資訊。'
  : '已關閉分頁：請開啟「仍放不下時分為兩頁」、改用精簡版，或調整版式。';
