import { masterById } from '../cover/masters/registry';
import type { BookSeries, Project } from '../core/types';
import { useEditor } from './store';

/**
 * 書系色：B 書系色碼與 E 幾何的母版會用到（書系色標、色塊、書脊色帶），取代母版的強調色。
 * 封面不印書系名稱與編號；舊書稿存的名稱與編號保留在資料裡，不再顯示。
 */
export function BookSeriesPanel({ project }: { project: Project }) {
  const edit = useEditor((s) => s.edit);
  const def = masterById(project.style.template);
  if (!def?.layout) return null;
  const cur: BookSeries = project.style.bookSeries ?? { name: '' };
  const setColor = (v: string) => edit('style.bookSeries.color', (p) => {
    const next: BookSeries = { ...(p.style.bookSeries ?? { name: '' }) };
    if (v) next.color = v;
    else delete next.color;
    if (next.name.trim() || next.color || next.no) p.style.bookSeries = next;
    else delete p.style.bookSeries;
  });
  const color = cur.color ?? project.style.palette.accent;
  return (
    <fieldset className="group book-series">
      <legend className="group-title">書系色</legend>
      <p className="note">同一書系的書共用一個顏色，取代母版的強調色，用在書系色標、色塊和書脊色帶上。</p>
      <div className="field">
        <label className="field-label" htmlFor="bs-color">書系色</label>
        <div className="range-row">
          <input id="bs-color" type="color" className="swatch" value={color} onChange={(e) => setColor(e.target.value)} />
          <button type="button" className="btn btn-outline" disabled={!cur.color} onClick={() => setColor('')}>用母版強調色</button>
        </div>
      </div>
    </fieldset>
  );
}
