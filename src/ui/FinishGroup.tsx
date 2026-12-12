import { useMemo, useState } from 'react';
import type { FinishProcess, FinishTarget, Project } from '../core/types';
import {
  comboIssues, elKeyOf, elTarget, excludes, expandLegacyFinishes, FINISH_PROCESSES, finishesOf, finishTargets, isElTarget, isLegacyTarget, processLabel, supportsElements, targetSelector,
} from '../template/finishes';
import { draftSettings, finishSettingsOf, GOLD_PRESETS, SILVER_PRESETS, SPOT_NAME } from '../finish/model';
import type { FinishSettings } from '../finish/model';
import { finishLabel, finishTargetLabel, GROUP_LABEL, GROUP_ORDER } from '../finish/elements';
import type { FinishElement } from '../finish/elements';
import { LOOK_LABEL, planPreset, presetFor } from '../finish/presets';
import { useFinishView } from '../finish/viewStore';
import { NumberInput, RangeInput } from './fields';
import { useEditor } from './store';

type Mode = 'none' | 'preset' | 'custom';

const LIGHTS: [number, string][] = [[315, '左上'], [0, '正上'], [45, '右上'], [270, '左'], [90, '右'], [225, '左下'], [180, '正下'], [135, '右下']];

/** 封面上符合某個選擇器的元素鍵（舊版分類轉逐元素用）。 */
function keysMatching(selector: string): string[] {
  const root = document.getElementById('canvas-jacket');
  if (!root) return [];
  const out = new Set<string>();
  try {
    root.querySelectorAll<HTMLElement>(selector).forEach((el) => {
      const k = el.dataset.el ?? el.dataset.fx ?? el.dataset.ghostOf;
      if (k && !el.hasAttribute('data-layer')) out.add(k);
    });
  } catch { /* 無效選擇器 */ }
  return [...out];
}

/**
 * 「樣式」裡的特殊工藝（PSG Print Finish Engine）：
 * 不使用／母版推薦／自訂三種做法，逐元素勾選燙金、燙銀、局部 UV、擊凸、壓凹（可組合），
 * 另有螢幕模擬的材質與光源、印製用的專色與疊印設定。
 */
export function FinishGroup({ project }: { project: Project }) {
  const edit = useEditor((s) => s.edit);
  const style = project.style;
  const f = finishesOf(style);
  const st = finishSettingsOf(style);
  const elements = useFinishView((s) => s.elements);
  const setView = useFinishView((s) => s.setView);
  const engine = supportsElements(style.template);
  const keys = Object.keys(f).filter((k) => f[k as FinishTarget]?.length) as FinishTarget[];
  const [mode, setMode] = useState<Mode>(keys.length ? 'custom' : 'none');
  const available = useMemo(() => new Set(elements.filter((e) => !e.hidden).map((e) => e.key)), [elements]);
  const legacyKeys = engine ? keys.filter(isLegacyTarget) : [];
  const missing = keys.filter((k) => isElTarget(k) && elements.length > 0 && !elements.some((e) => e.key === elKeyOf(k)));

  const setSettings = (tag: string, fn: (s: FinishSettings) => void) => edit(`style.finishSettings.${tag}`, (d) => {
    const cur: FinishSettings = draftSettings(d.style.finishSettings);
    fn(cur);
    d.style.finishSettings = cur;
  });

  /** 舊版分類轉成逐元素鍵（第一次逐元素修改時自動進行；設定的效果不變，整層的「無色凹凸」也一併帶到各元素）。 */
  const expandLegacy = (finishes: Partial<Record<FinishTarget, FinishProcess[]>>, blind: readonly string[] | undefined) =>
    expandLegacyFinishes(finishes, blind, (t) => {
      const sel = targetSelector(style.template, t);
      return sel ? keysMatching(sel) : [];
    });

  /** 在同一個修改（同一步復原）裡，把舊版分類連同無色設定展開。 */
  const expandInDraft = (d: Project) => {
    const before = d.style.finishSettings?.blind ?? [];
    const res = expandLegacy({ ...(d.style.finishes ?? {}) }, before);
    d.style.finishes = res.finishes;
    if (res.blind.join() !== before.join()) {
      const s: FinishSettings = draftSettings(d.style.finishSettings);
      if (res.blind.length) s.blind = res.blind;
      else delete s.blind;
      d.style.finishSettings = s;
    }
  };

  const toggle = (t: FinishTarget, p: FinishProcess) => edit(`style.finishes.${t}`, (d) => {
    if (engine && isElTarget(t)) expandInDraft(d);
    const cur = { ...(d.style.finishes ?? {}) };
    const list = cur[t] ?? [];
    const next = list.includes(p) ? list.filter((x) => x !== p) : [...list.filter((x) => x !== excludes(list, p)), p];
    if (next.length) cur[t] = next;
    else delete cur[t];
    d.style.finishes = cur;
  });

  const toggleBlind = (t: FinishTarget) => edit('style.finishSettings.blind', (d) => {
    if (engine && isElTarget(t)) expandInDraft(d);
    const s: FinishSettings = draftSettings(d.style.finishSettings);
    const b = new Set(s.blind ?? []);
    if (b.has(t)) b.delete(t);
    else b.add(t);
    if (b.size) s.blind = [...b];
    else delete s.blind;
    d.style.finishSettings = s;
  });

  const clearAll = () => edit('style.finishes', (d) => { d.style.finishes = {}; });
  const removeKeys = (ks: FinishTarget[]) => edit('style.finishes', (d) => {
    const cur = { ...(d.style.finishes ?? {}) };
    ks.forEach((k) => delete cur[k]);
    d.style.finishes = cur;
  });

  const preset = engine ? presetFor(style.template) : null;
  const plan = preset ? planPreset(preset, available) : null;
  const applyPreset = () => {
    if (!preset || !plan) return;
    edit('style.finishes', (d) => {
      d.style.finishes = Object.fromEntries(plan.items.map((i) => [elTarget(i.key), i.processes]));
      if (preset.material) {
        const cur: FinishSettings = draftSettings(d.style.finishSettings);
        if (preset.material.gold) cur.sim.gold.preset = preset.material.gold;
        if (preset.material.silver) cur.sim.silver.preset = preset.material.silver;
        d.style.finishSettings = cur;
      }
    });
    setMode('custom');
    setView('effect');
  };

  const issues = comboIssues(style);
  const legacyTargets = engine ? [] : finishTargets(style.template);
  const labelOf = (t: FinishTarget) => (isElTarget(t) ? finishLabel(t.slice(3)) : FINISH_TARGETS_LABEL(style.template, t));
  // 舊版分類設定在畫面上以逐元素顯示（與修改時展開的結果相同），勾選框才不會和實際加工相反
  const view = engine && legacyKeys.length ? expandLegacy(f, st.blind) : { finishes: f, blind: st.blind ?? [] };
  const shown = view.finishes;
  const row = (t: FinishTarget, label: string, hidden?: boolean) => {
    const list = shown[t] ?? [];
    const relief = list.includes('emboss') || list.includes('deboss');
    const inked = list.some((p) => p === 'gold' || p === 'silver' || p === 'uv');
    return (
      <tr key={t} data-finish-row={t}>
        <th scope="row">{label}{hidden && <span className="finish-note">已隱藏，不上版</span>}</th>
        {FINISH_PROCESSES.map((p) => (
          <td key={p.id}>
            <input type="checkbox" aria-label={`${label}${p.label}`} checked={list.includes(p.id)} onChange={() => toggle(t, p.id)}
              disabled={!!excludes(list, p.id) && !list.includes(p.id)} />
          </td>
        ))}
        <td>
          <input type="checkbox" aria-label={`${label}無色凹凸`} title="無色擊凸／壓凹：不印墨，只有凹凸" checked={view.blind.includes(t)} disabled={!relief || inked} onChange={() => toggleBlind(t)} />
        </td>
      </tr>
    );
  };
  const head = (
    <thead>
      <tr>
        <th scope="col">元素</th>
        {FINISH_PROCESSES.map((p) => <th key={p.id} scope="col"><span className="finish-dot" style={{ background: p.color }} />{p.label}</th>)}
        <th scope="col" title="不印墨，只有凹凸">無色</th>
      </tr>
    </thead>
  );
  const used = FINISH_PROCESSES.map((p) => p.id).filter((p) => keys.some((k) => f[k]?.includes(p)));

  return (
    <fieldset className="group finish-group">
      <legend className="group-title">特殊工藝</legend>
      <div className="segmented segmented-wrap" role="radiogroup" aria-label="特殊工藝做法">
        {([['none', '不使用特殊工藝'], ...(preset ? [['preset', '母版推薦工藝']] : []), ['custom', '自訂特殊工藝']] as [Mode, string][]).map(([id, label]) => (
          <button key={id} type="button" role="radio" aria-checked={mode === id} className="segment" onClick={() => setMode(id)}>{label}</button>
        ))}
      </div>

      {mode === 'none' && (
        <p className="field-hint">
          {keys.length ? `這本書目前設定了 ${keys.length} 項特殊工藝，仍會輸出分版。要停用請按「清除全部工藝」。` : '不輸出特殊工藝分版。需要燙金、燙銀、局部 UV、擊凸或壓凹時，選「母版推薦工藝」或「自訂特殊工藝」。'}
        </p>
      )}

      {mode === 'preset' && preset && plan && (
        <div className="finish-preset" aria-live="polite">
          <p className="field-hint">這款母版的設計推薦：{preset.looks.map((l) => LOOK_LABEL[l]).join('＋')}。推薦只是建議，套用前不會改動書稿；套用後可以逐項調整或復原。</p>
          <ul className="finish-plan">
            {preset.items.map((it, i) => {
              const hit = plan.items.filter((x) => x.processes.includes(it.process) && it.keys.includes(x.key));
              return (
                <li key={i}>
                  <strong>{processLabel(it.process)}{it.process === 'gold' && preset.material?.gold && preset.material.gold !== 'bright' ? `（${GOLD_PRESETS.find((g) => g.id === preset.material?.gold)?.label}）` : ''}</strong>
                  ：{hit.length ? hit.map((x) => finishLabel(x.key)).join('、') : <span className="finish-note">這本書的封面沒有對應元素，不加工</span>}
                  {it.note && <span className="field-hint"> {it.note}</span>}
                </li>
              );
            })}
          </ul>
          {!elements.length && <p className="field-hint">封面還在載入，元素清單稍後出現。</p>}
          <button type="button" className="btn btn-sm" disabled={!plan.items.length} onClick={applyPreset}>
            {keys.length ? `套用推薦方案（取代目前 ${keys.length} 項設定）` : '套用推薦方案'}
          </button>
        </div>
      )}

      {mode === 'custom' && (
        <>
          <p className="field-hint">逐元素勾選工藝，可組合（例如燙金加擊凸）；擊凸與壓凹互斥。加工範圍是元素實際的字形、線條或圖形，不含外框。畫布工具列切到「工藝效果」看模擬，「加工分版」看每一版的遮罩。</p>
          {legacyKeys.length > 0 && (
            <p className="field-hint" role="note">
              這本書沿用舊版分類設定（{legacyKeys.map((k) => labelOf(k)).join('、')}），已逐元素套用；修改任一元素時會自動轉為逐元素設定。
            </p>
          )}
          {engine ? (
            GROUP_ORDER.map((g) => {
              const els = elements.filter((e: FinishElement) => e.group === g);
              if (!els.length) return null;
              const body = (
                <table className="finish-table">
                  {head}
                  <tbody>{els.map((e) => row(elTarget(e.key), e.label, e.hidden))}</tbody>
                </table>
              );
              const any = els.some((e) => shown[elTarget(e.key)]?.length);
              return g === 'back' ? (
                <details key={g} className="finish-fold" open={any}>
                  <summary>{GROUP_LABEL[g]}</summary>
                  {body}
                </details>
              ) : (
                <div key={g} className="finish-block">
                  <p className="finish-block-title">{GROUP_LABEL[g]}</p>
                  {body}
                </div>
              );
            })
          ) : (
            <table className="finish-table">
              {head}
              <tbody>{legacyTargets.map((t) => row(t.id, t.label))}</tbody>
            </table>
          )}
          {engine && !elements.length && <p className="field-hint">封面還在載入，元素清單稍後出現。</p>}
        </>
      )}

      {missing.length > 0 && (
        <div className="finish-warn" role="status">
          <p className="field-hint">以下設定在這款母版沒有對應元素，不會進入正式加工輸出：{missing.map((k) => labelOf(k)).join('、')}</p>
          <button type="button" className="btn btn-quiet btn-sm" onClick={() => removeKeys(missing)}>移除這些設定</button>
        </div>
      )}
      {issues.length > 0 && (
        <ul className="finish-issues">
          {issues.map((x, i) => <li key={i} data-severity={x.severity}>{x.target ? `${labelOf(x.target)}：` : ''}{x.message}</li>)}
        </ul>
      )}
      {keys.length > 0 && <button type="button" className="btn btn-quiet btn-sm" onClick={clearAll}>清除全部工藝</button>}

      {used.length > 0 && (
        <details className="finish-fold">
          <summary>材質與光源（螢幕模擬）</summary>
          <p className="field-hint">只影響畫布的「工藝效果」與效果校樣，不進入正式印刷檔。實際色澤以印廠打樣為準。</p>
          {used.includes('gold') && (
            <div className="finish-row">
              <label className="field-label" htmlFor="fx-gold">燙金材質</label>
              <select id="fx-gold" className="input input-sm" value={st.sim.gold.preset} onChange={(e) => setSettings('sim.gold', (s) => { s.sim.gold.preset = e.target.value as never; })}>
                {GOLD_PRESETS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
              </select>
              {st.sim.gold.preset === 'custom' && <input type="color" className="swatch" aria-label="自訂金色" value={st.sim.gold.color ?? '#c8a03a'} onChange={(e) => setSettings('sim.gold.color', (s) => { s.sim.gold.color = e.target.value; })} />}
              <RangeInput name="fx-gold-reflect" label="燙金反光度" value={st.sim.gold.reflect} min={0} max={100} onChange={(v) => setSettings('sim.gold.reflect', (s) => { s.sim.gold.reflect = v; })} />
            </div>
          )}
          {used.includes('silver') && (
            <div className="finish-row">
              <label className="field-label" htmlFor="fx-silver">燙銀材質</label>
              <select id="fx-silver" className="input input-sm" value={st.sim.silver.preset} onChange={(e) => setSettings('sim.silver', (s) => { s.sim.silver.preset = e.target.value as never; })}>
                {SILVER_PRESETS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
              </select>
              {st.sim.silver.preset === 'custom' && <input type="color" className="swatch" aria-label="自訂銀色" value={st.sim.silver.color ?? '#b6bec7'} onChange={(e) => setSettings('sim.silver.color', (s) => { s.sim.silver.color = e.target.value; })} />}
              <RangeInput name="fx-silver-reflect" label="燙銀鏡面程度" value={st.sim.silver.reflect} min={0} max={100} onChange={(v) => setSettings('sim.silver.reflect', (s) => { s.sim.silver.reflect = v; })} />
            </div>
          )}
          {used.includes('uv') && <RangeInput name="fx-uv" label="局部 UV 光澤" value={st.sim.uvGloss} min={0} max={100} onChange={(v) => setSettings('sim.uvGloss', (s) => { s.sim.uvGloss = v; })} />}
          {(used.includes('emboss') || used.includes('deboss')) && <RangeInput name="fx-relief" label="凹凸深度" value={st.sim.relief} min={0} max={100} onChange={(v) => setSettings('sim.relief', (s) => { s.sim.relief = v; })} />}
          <div className="finish-row">
            <label className="field-label" htmlFor="fx-light">光源方向</label>
            <select id="fx-light" className="input input-sm" value={st.sim.lightAngle} onChange={(e) => setSettings('sim.lightAngle', (s) => { s.sim.lightAngle = Number(e.target.value); })}>
              {LIGHTS.map(([a, l]) => <option key={a} value={a}>{l}</option>)}
              {!LIGHTS.some(([a]) => a === st.sim.lightAngle) && <option value={st.sim.lightAngle}>{st.sim.lightAngle}°</option>}
            </select>
            <label className="field-label" htmlFor="fx-elev">光源高度</label>
            <select id="fx-elev" className="input input-sm" value={st.sim.lightElevation} onChange={(e) => setSettings('sim.lightElevation', (s) => { s.sim.lightElevation = Number(e.target.value); })}>
              {[[25, '低（凹凸明顯）'], [42, '中'], [60, '高（柔和）']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              {![25, 42, 60].includes(st.sim.lightElevation) && <option value={st.sim.lightElevation}>{st.sim.lightElevation}°</option>}
            </select>
          </div>
        </details>
      )}

      {used.length > 0 && (
        <details className="finish-fold">
          <summary>印製設定（專色、疊印、主印版）</summary>
          <p className="field-hint">進入正式分版與交付包。專色名稱只用英文字母、數字與底線；疊印、鏤空與工序請依印廠要求設定。</p>
          <table className="finish-table finish-prod">
            <thead><tr><th scope="col">工藝</th><th scope="col">專色名稱</th><th scope="col">色調</th><th scope="col">疊印</th><th scope="col">主印版加工處</th></tr></thead>
            <tbody>
              {used.map((p) => {
                const sp = st.prod.spot[p];
                return (
                  <tr key={p}>
                    <th scope="row">{processLabel(p)}</th>
                    <td><SpotName value={sp.name} label={`${processLabel(p)}專色名稱`} onChange={(v) => setSettings(`prod.spot.${p}.name`, (s) => { s.prod.spot[p].name = v; })} /></td>
                    <td><input className="input input-sm num" type="number" min={1} max={100} aria-label={`${processLabel(p)}色調`} value={sp.tint} onChange={(e) => { const v = e.target.valueAsNumber; if (v >= 1 && v <= 100) setSettings(`prod.spot.${p}.tint`, (s) => { s.prod.spot[p].tint = v; }); }} /></td>
                    <td><input type="checkbox" aria-label={`${processLabel(p)}疊印`} checked={sp.overprint} onChange={(e) => setSettings(`prod.spot.${p}.overprint`, (s) => { s.prod.spot[p].overprint = e.target.checked; })} /></td>
                    <td>
                      <select className="input input-sm" aria-label={`${processLabel(p)}主印版加工處`} value={st.prod.underprint[p] ?? 'keep'} onChange={(e) => setSettings(`prod.underprint.${p}`, (s) => { s.prod.underprint[p] = e.target.value as 'keep' | 'knockout'; })}>
                        <option value="keep">照印</option>
                        <option value="knockout">鏤空留白</option>
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="field-label">工序順序</p>
          <ol className="finish-order">
            {st.prod.order.filter((p) => used.includes(p)).map((p, i, arr) => (
              <li key={p}>
                {processLabel(p)}
                <button type="button" className="btn btn-quiet btn-sm" aria-label={`${processLabel(p)}往前`} disabled={i === 0} onClick={() => setSettings('prod.order', (s) => {
                  const a = s.prod.order.filter((x) => x !== p);
                  a.splice(a.indexOf(arr[i - 1]!), 0, p);
                  s.prod.order = a;
                })}>↑</button>
              </li>
            ))}
          </ol>
          <p className="field-label">印前檢查門檻（建議值，可依印廠要求調整）</p>
          <div className="finish-thresholds">
            <NumberInput name="fx-th-text" label="燙印、UV 最小字級" unit="pt" min={2} max={24} step={0.5} value={st.prod.thresholds.minTextPt} onChange={(v) => setSettings('prod.thresholds.minTextPt', (s) => { s.prod.thresholds.minTextPt = v; })} />
            <NumberInput name="fx-th-line" label="燙印、UV 最細線" unit="mm" min={0.05} max={3} step={0.05} value={st.prod.thresholds.minLineMm} onChange={(v) => setSettings('prod.thresholds.minLineMm', (s) => { s.prod.thresholds.minLineMm = v; })} />
            <NumberInput name="fx-th-rtext" label="凹凸最小字級" unit="pt" min={2} max={36} step={0.5} value={st.prod.thresholds.reliefMinTextPt} onChange={(v) => setSettings('prod.thresholds.reliefMinTextPt', (s) => { s.prod.thresholds.reliefMinTextPt = v; })} />
            <NumberInput name="fx-th-rline" label="凹凸最細線" unit="mm" min={0.05} max={5} step={0.05} value={st.prod.thresholds.reliefMinLineMm} onChange={(v) => setSettings('prod.thresholds.reliefMinLineMm', (s) => { s.prod.thresholds.reliefMinLineMm = v; })} />
            <NumberInput name="fx-th-trim" label="距裁切線" unit="mm" min={0} max={20} step={0.5} value={st.prod.thresholds.trimMm} onChange={(v) => setSettings('prod.thresholds.trimMm', (s) => { s.prod.thresholds.trimMm = v; })} />
            <NumberInput name="fx-th-fold" label="距折線、書槽" unit="mm" min={0} max={20} step={0.5} value={st.prod.thresholds.foldMm} onChange={(v) => setSettings('prod.thresholds.foldMm', (s) => { s.prod.thresholds.foldMm = v; })} />
            <NumberInput name="fx-th-dpi" label="點陣圖最低解析度" unit="dpi" min={72} max={2400} step={10} value={st.prod.thresholds.minDpi} onChange={(v) => setSettings('prod.thresholds.minDpi', (s) => { s.prod.thresholds.minDpi = v; })} />
          </div>
        </details>
      )}
    </fieldset>
  );
}

function FINISH_TARGETS_LABEL(template: string, t: FinishTarget): string {
  return finishTargets(template).find((x) => x.id === t)?.label ?? finishTargetLabel(t);
}

/** 專色名稱：只接受英數與底線、字母開頭（PDF 色名與 RIP 都能辨識）。 */
function SpotName({ value, label, onChange }: { value: string; label: string; onChange: (v: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const bad = draft !== null && !SPOT_NAME.test(draft);
  return (
    <input className={`input input-sm mono${bad ? ' is-invalid' : ''}`} aria-label={label} aria-invalid={bad || undefined} spellCheck={false} value={draft ?? value}
      onChange={(e) => { setDraft(e.target.value); if (SPOT_NAME.test(e.target.value)) onChange(e.target.value); }} onBlur={() => setDraft(null)} />
  );
}
