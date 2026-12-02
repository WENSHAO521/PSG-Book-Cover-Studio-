import { masterById } from '../cover/masters/registry';
import type { BookSeries, Project } from '../core/types';
import { useEditor } from './store';

/**
 * 書系：書系名稱、書系色與編號。B 書系色碼與 E 幾何的母版會用到（書系標、書脊色帶、巨大編號），
 * 其他版式母版忽略。整套書共用同一書系；編號留空時用卷次。
 */
export function BookSeriesPanel({ project }: { project: Project }) {
  const edit = useEditor((s) => s.edit);
  const def = masterById(project.style.template);
  if (!def?.layout) return null;
  const cur: BookSeries = project.style.bookSeries ?? { name: '' };
  const set = (k: keyof BookSeries, v: string) => edit(`style.bookSeries.${k}`, (p) => {
    const next: BookSeries = { ...(p.style.bookSeries ?? { name: '' }) };
    if (k === 'name') next.name = v.slice(0, 40);
    else if (v) next[k] = k === 'no' ? v.slice(0, 8) : v;
    else delete next[k];
    if (next.name.trim() || next.color || next.no) p.style.bookSeries = next;
    else delete p.style.bookSeries;
  });
  const color = cur.color ?? project.style.palette.accent;
  return (
    <fieldset className="group book-series">
      <legend className="group-title">書系</legend>
      <p className="note">同一書系的書共用一個顏色和標記。書系色會取代母版的強調色，用在書系標、色帶和書脊上；編號留空時用卷次（單冊為 01）。</p>
      <div className="field">
        <label className="field-label" htmlFor="bs-name">書系名稱</label>
        <input id="bs-name" className="input" type="text" maxLength={40} placeholder="例如：全景學術文庫" value={cur.name} onChange={(e) => set('name', e.target.value)} />
      </div>
      <div className="field">
        <label className="field-label" htmlFor="bs-no">書系編號</label>
        <input id="bs-no" className="input" type="text" maxLength={8} placeholder="例如：14" value={cur.no ?? ''} onChange={(e) => set('no', e.target.value)} />
      </div>
      <div className="field">
        <label className="field-label" htmlFor="bs-color">書系色</label>
        <div className="range-row">
          <input id="bs-color" type="color" className="swatch" value={color} onChange={(e) => set('color', e.target.value)} />
          <button type="button" className="btn btn-outline" disabled={!cur.color} onClick={() => set('color', '')}>用母版強調色</button>
        </div>
      </div>
    </fieldset>
  );
}
