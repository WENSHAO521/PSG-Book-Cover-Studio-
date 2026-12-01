import type { FinishProcess, FinishTarget, Project } from '../core/types';
import { craftSuggestion, FINISH_PROCESSES, finishesOf, finishTargets } from '../template/finishes';
import { isEngineTemplate } from '../template/coverTemplates';
import { MASTER_SPECS, masterForTemplate } from '../template/masters';
import { useEditor } from './store';

/** 「樣式」裡的特殊工藝：每個封面元素可勾選一種或多種工藝（例如燙金加擊凸）。 */
export function FinishGroup({ project }: { project: Project }) {
  const edit = useEditor((s) => s.edit);
  const f = finishesOf(project.style);
  const toggle = (t: FinishTarget, p: FinishProcess) => edit(`style.finishes.${t}`, (d) => {
    const cur = { ...(d.style.finishes ?? {}) };
    const list = cur[t] ?? [];
    const next = list.includes(p) ? list.filter((x) => x !== p) : [...list, p];
    if (next.length) cur[t] = next;
    else delete cur[t];
    d.style.finishes = cur;
  });
  const targets = finishTargets(project.style.template);
  const any = targets.some((t) => f[t.id]?.length);
  const engine = isEngineTemplate(project.style.template);
  const master = engine ? masterForTemplate(project.style.template) : undefined;
  const craft = master ? MASTER_SPECS[master.id]?.craft : undefined;
  const hint = craft ? craftSuggestion(craft) : [];
  const hintOn = hint.length > 0 && hint.every((h) => f[h.target]?.includes(h.process));
  const applyHint = () => edit('style.finishes.suggest', (d) => {
    const cur = { ...(d.style.finishes ?? {}) };
    for (const h of hint) {
      const list = (cur[h.target] ?? []).filter((x) => !(h.process === 'emboss' && x === 'deboss') && !(h.process === 'deboss' && x === 'emboss'));
      cur[h.target] = list.includes(h.process) ? list : [...list, h.process];
    }
    d.style.finishes = cur;
  });
  return (
    <fieldset className="group">
      <legend className="group-title">特殊工藝</legend>
      <p className="field-hint">勾選要燙金、燙銀、上局部 UV、擊凸或壓凹的元素。輸出時每種工藝另出一張同尺寸的版（加工處 100% 黑），再加一張刀模版；開啟畫布的「輔助線」可看到加工範圍的虛線框。</p>
      {craft && (
        <p className="note">
          母版設計建議：{craft}
          {hint.length > 0 && !hintOn && (
            <> <button type="button" className="btn btn-quiet btn-sm" onClick={applyHint}>勾選{hint.map((h) => `${targets.find((t) => t.id === h.target)?.label ?? h.target}${FINISH_PROCESSES.find((p) => p.id === h.process)!.label}`).join('、')}</button></>
          )}
        </p>
      )}
      {engine && <p className="field-hint">框線、色塊與圖像層整層上版（整個展開面）；要只加工其中一部分，請在分版檔或與印廠另行處理。專業編輯隱藏的文字不上版。</p>}
      <table className="finish-table">
        <thead>
          <tr>
            <th scope="col">元素</th>
            {FINISH_PROCESSES.map((p) => <th key={p.id} scope="col"><span className="finish-dot" style={{ background: p.color }} />{p.label}</th>)}
          </tr>
        </thead>
        <tbody>
          {targets.map((t) => (
            <tr key={t.id}>
              <th scope="row">{t.label}</th>
              {FINISH_PROCESSES.map((p) => (
                <td key={p.id}>
                  <input type="checkbox" aria-label={`${t.label}${p.label}`} checked={!!f[t.id]?.includes(p.id)} onChange={() => toggle(t.id, p.id)}
                    disabled={(p.id === 'emboss' && !!f[t.id]?.includes('deboss')) || (p.id === 'deboss' && !!f[t.id]?.includes('emboss'))} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {any && (
        <button type="button" className="btn btn-quiet btn-sm" onClick={() => edit('style.finishes', (d) => { d.style.finishes = {}; })}>清除全部工藝</button>
      )}
      <p className="field-hint">燙金與燙銀的小字建議不小於 6 pt、線條不細於 0.2 mm；擊凸、壓凹避開書脊與折線。專色與疊印設定請依印廠要求在分版檔處理。</p>
    </fieldset>
  );
}
