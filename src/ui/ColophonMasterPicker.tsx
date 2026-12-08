import { COLOPHON_MASTERS, colophonMasterOf, colophonMasterFamilies, colophonMasterFontKind, type ColophonMasterId } from '../core/colophonMasters';
import type { ColophonLayout } from '../core/types';

function SampleRecord({ english = false }: { english?: boolean }) {
  const rows = english ? [
    ['Title', 'Public Governance'], ['Author', 'Sample author'], ['Publisher', 'Panorama'], ['ISBN', 'Sample only'],
  ] : [
    ['書名', '公共治理研究'], ['作者', '示例作者'], ['出版者', '全景學術出版'], ['ISBN', '書號示意'],
  ];
  return <>
    <div className="cp-cip"><p className="cp-cip-head">{english ? 'Publication information' : '出版資訊'}</p><p>{english ? 'Academic monograph' : '學術專著 · 排印示例'}</p></div>
    <dl className="cp-rows">{rows.map(([key,value]) => <div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>
    <div className="cp-notice"><p>{english ? 'Illustrative text only.' : '排印示例，非正式權利聲明。'}</p></div>
  </>;
}

/** Samples use the actual master CSS, without touching real copyright data. */
export function ColophonMasterPicker({ layout, onChange }: { layout: ColophonLayout; onChange: (id: ColophonMasterId) => void }) {
  const selected = colophonMasterOf(layout.master).id;
  return <details className="cpm-picker">
    <summary>瀏覽八款排印母版</summary>
    <p className="field-hint">縮圖使用示例書目與正式母版規則；實際字體、頁數及內容以中央預覽為準。</p>
    <div className="cpm-grid" role="group" aria-label="專業排印母版圖庫">
      {COLOPHON_MASTERS.map(master => <div className="cpm-option" key={master.id} data-selected={selected === master.id}>
        <div className="cpm-thumb" aria-hidden="true">
          <div className="cpm-paper">
            <div className={'cp cp-master-' + master.id + (master.id === 'cp08' ? ' cp-bilingual cp-bilingual-stack' : '')} lang="zh-Hant" dir="ltr" style={{ fontFamily: colophonMasterFamilies(master.id,'zh-Hant').map(name => '"' + name + '"').join(',') + (colophonMasterFontKind(master.id) === 'sans' ? ',sans-serif' : ',serif') }}>
              {master.id === 'cp08' ? <><div className="cp-lang cp-lang-1" lang="zh-Hant"><SampleRecord /></div><div className="cp-lang cp-lang-2" lang="en"><SampleRecord english /></div></> : <SampleRecord />}
            </div>
          </div>
        </div>
        <button type="button" className="cpm-name" aria-pressed={selected === master.id} onClick={() => onChange(master.id)}>{master.label}</button>
        <span className="cpm-description">{master.description}</span>
      </div>)}
    </div>
  </details>;
}
