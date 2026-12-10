import { useState } from 'react';
import { PSG_PAPER_NAMES, PSG_REGION_NAMES, type PsgPaper, type PsgRegion } from '../icc/open-v2';
import { recommendIcc, type IccUsage } from '../icc/recommend';
import { loadProfile } from './icc';

/** 依國家／地區與紙種推薦 PSG 自建 ICC；封面 CMYK 輸出與交付頁（正文、封面）共用。 */
const KEY = 'qjyw-icc-recommend';
type Pick = { region: PsgRegion; paper: PsgPaper };
const DEFAULT: Pick = { region: 'INTL', paper: 'coated' };

export function readIccPick(): Pick {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Pick>;
    return {
      region: v.region && Object.hasOwn(PSG_REGION_NAMES, v.region) ? v.region : DEFAULT.region,
      paper: v.paper && Object.hasOwn(PSG_PAPER_NAMES, v.paper) ? v.paper : DEFAULT.paper,
    };
  } catch {
    return DEFAULT;
  }
}

export function IccRecommend({ usage, selected, onUse }: { usage: IccUsage; selected?: string; onUse?: (id: string) => void }) {
  const [pick, setPick] = useState<Pick>(readIccPick);
  const [error, setError] = useState('');
  const update = (p: Partial<Pick>) => {
    const next = { ...pick, ...p };
    setPick(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* 無痕模式 */ }
    const best = recommendIcc(next.region, next.paper, usage)[0];
    if (best && onUse) onUse(best.profile.id);
  };
  const papers = (Object.keys(PSG_PAPER_NAMES) as PsgPaper[]).filter(p => usage === 'ebook' ? p === 'screen' : p !== 'screen');
  const list = recommendIcc(pick.region, usage === 'ebook' ? 'screen' : pick.paper, usage);
  const save = async (id: string, file: string) => {
    setError('');
    try {
      const p = await loadProfile(id);
      if (!p) throw Error();
      const url = URL.createObjectURL(new Blob([p.bytes as BlobPart], { type: 'application/vnd.iccprofile' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = file;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setError('無法下載這個 ICC，請重新整理後再試。');
    }
  };
  return (
    <div className="icc-recommend" aria-label="ICC 推薦">
      <div className="icc-recommend-grid">
        <label className="field">
          <span className="field-label">印刷地區</span>
          <select aria-label="印刷地區" className="input" value={pick.region} onChange={e => update({ region: e.target.value as PsgRegion })}>
            {(Object.keys(PSG_REGION_NAMES) as PsgRegion[]).map(r => <option key={r} value={r}>{PSG_REGION_NAMES[r]}</option>)}
          </select>
        </label>
        {usage !== 'ebook' && <label className="field">
          <span className="field-label">紙張類型</span>
          <select aria-label="紙張類型" className="input" value={pick.paper === 'screen' ? 'coated' : pick.paper} onChange={e => update({ paper: e.target.value as PsgPaper })}>
            {papers.map(p => <option key={p} value={p}>{PSG_PAPER_NAMES[p]}</option>)}
          </select>
        </label>}
      </div>
      {list.length ? <ul className="icc-recommend-list">
        {list.map(r => (
          <li key={r.profile.id} className="icc-recommend-item">
            <p><strong>{r.profile.label}</strong>{r.level === 'alternative' ? '（替代建議）' : '（建議）'} · 總墨量 {r.profile.tac}% · 平均 ΔE00 {r.profile.fit.mean.toFixed(2)}</p>
            <p className="note">{r.reason}{r.profile.basis}。CC0 1.0，數位擬合與墨量檢查通過，尚未經實物印刷驗證。</p>
            {onUse
              ? <button type="button" className="btn btn-quiet btn-sm" disabled={selected === r.profile.id} onClick={() => onUse(r.profile.id)}>{selected === r.profile.id ? '已選用' : '使用這個設定檔'}</button>
              : <button type="button" className="btn btn-quiet btn-sm" onClick={() => void save(r.profile.id, r.profile.file)}>下載 ICC（給印廠或排版軟體）</button>}
          </li>
        ))}
      </ul> : <p className="note is-warn">這個組合還沒有通過驗證的 PSG 描述檔，請匯入印廠指定的 ICC。</p>}
      {error && <p className="note is-warn" role="alert">{error}</p>}
    </div>
  );
}
