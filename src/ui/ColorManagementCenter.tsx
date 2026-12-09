import {useMemo,useState} from 'react';
import {colorCatalog,REGION_NAMES,STATUS_NAMES,type ColorRegion,type ColorStatus} from '../icc/catalog';

const runUrl=(run:number)=>'https://github.com/WENSHAO521/PSG-Book-Cover-Studio-/actions/runs/'+run;
export function ColorManagementCenter(){
  const entries=useMemo(colorCatalog,[]);
  const [region,setRegion]=useState<ColorRegion|''>('');
  const [status,setStatus]=useState<ColorStatus|''>('');
  const visible=entries.filter(p=>(!region||p.region===region)&&(!status||p.status===status));
  return <details className="icc-center">
    <summary>色彩資源中心 <span className="icc-center-summary">{entries.length} 種印刷條件 · {entries.filter(p=>p.availableForTrial).length} 種可試印</span></summary>
    <div className="icc-center-body">
      <p className="note">所有開放 ICC 均為試印候選。數位分色與原始特性數據擬合不是印廠實物認證；未准入資源僅供查閱，不可在此啟用或下載。</p>
      <div className="icc-center-filters">
        <label className="field"><span className="field-label">印刷地區</span><select aria-label="印刷地區" className="input" value={region} onChange={e=>setRegion(e.target.value as ColorRegion|'')}><option value="">全部地區</option>{Object.entries(REGION_NAMES).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
        <label className="field"><span className="field-label">驗收狀態</span><select aria-label="驗收狀態" className="input" value={status} onChange={e=>setStatus(e.target.value as ColorStatus|'')}><option value="">全部狀態</option>{Object.entries(STATUS_NAMES).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
      </div>
      <p className="note" role="status">顯示 {visible.length} / {entries.length} 種印刷條件</p>
      <div className="icc-center-list">
        {visible.map(p=><details key={p.condition} className="icc-center-entry">
          <summary><span className="icc-center-name"><strong>{p.condition}</strong><span>{p.name}</span></span><span className="icc-center-meta">{REGION_NAMES[p.region]} · TAC {p.tac}% · {p.availableForTrial?'可試印':'未啟用'}</span></summary>
          <div className="icc-center-entry-body">
            <p className={p.status==='ink-limit-failed'?'note is-warn':'note'}>{STATUS_NAMES[p.status]}</p>
            <dl className="icc-center-spec"><dt>生成 Max K</dt><dd>{p.maxK}%</dd><dt>ICC 授權</dt><dd>{p.license}（Amethyst）</dd><dt>SHA-256</dt><dd className="icc-center-hash">{p.sha256}</dd>
              {p.fit&&<><dt>擬合色塊</dt><dd>{p.fit.count.toLocaleString()}</dd><dt>ΔE00 平均 / P95 / 最大</dt><dd>{p.fit.mean.toFixed(3)} / {p.fit.p95.toFixed(3)} / {p.fit.max.toFixed(3)}</dd></>}
            </dl>
            <div className="icc-center-links"><a href={p.source} target="_blank" rel="noopener noreferrer">上游來源</a>{p.digitalRun&&<a href={runUrl(p.digitalRun)} target="_blank" rel="noopener noreferrer">數位分色證據</a>}{p.fit&&<a href={runUrl(p.fit.run)} target="_blank" rel="noopener noreferrer">擬合證據</a>}{p.outputRun&&<a href={runUrl(p.outputRun)} target="_blank" rel="noopener noreferrer">PDF 驗收證據</a>}</div>
          </div>
        </details>)}
        {!visible.length&&<p className="note">沒有符合篩選條件的資源。</p>}
      </div>
    </div>
  </details>;
}
