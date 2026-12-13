import { useRef, useState } from 'react';
import { caseDims, DEFAULT_HARDCOVER, HARDCOVER_PRESET_GROUPS, HARDCOVER_PRESETS, matchHardcoverPreset, parseHardcover, suggestedRoundExtra } from '../core/hardcover';
import type { Hardcover, Spec } from '../core/types';
import { download } from './download';
import { Field, NumberInput } from './fields';

/** 出版資訊「開本與裝幀」裡的精裝書殼設定：灰板、飄口、書槽、包邊、方脊或圓脊，可存成印廠參數檔。 */
export function HardcoverGroup({ spec, onChange }: { spec: Spec; onChange: (hc: Hardcover) => void }) {
  const hc = spec.hardcover ?? DEFAULT_HARDCOVER;
  const preset = matchHardcoverPreset(hc);
  const set = <K extends keyof Hardcover>(k: K, v: Hardcover[K]) => onChange({ ...hc, [k]: v });
  const file = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const d = caseDims(spec, hc);
  return (
    <fieldset className="group">
      <legend className="group-title">精裝書殼</legend>
      <label className="toggle toggle-field">
        <input type="checkbox" checked={hc.enabled} onChange={(e) => onChange({ ...hc, enabled: e.target.checked })} />
        <span>精裝（硬殼）</span>
      </label>
      {!hc.enabled ? (
        <p className="field-hint">平裝。打開後，封面改用書殼尺寸排版；{spec.binding === 'flapped' ? '帶勒口的設計當作護封，輸出時可再選書殼。' : '無勒口時直接輸出書殼。'}</p>
      ) : (
        <>
          <Field name="hc.preset" label="印廠參數">
            {(id) => (
              <select id={id} className="input" value={preset?.id ?? ''} onChange={(e) => { const p = HARDCOVER_PRESETS.find((x) => x.id === e.target.value); if (p) onChange({ enabled: true, ...p.values }); }}>
                <option value="" disabled hidden={!!preset}>自訂印廠參數</option>
                {HARDCOVER_PRESET_GROUPS.map(g => (
                  <optgroup key={g.id} label={g.label}>
                    {g.presets.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
                  </optgroup>
                ))}
              </select>
            )}
          </Field>
          <div className="field-pair">
            <NumberInput name="hc.board" label="灰板厚" value={hc.board} min={0.5} max={6} step={0.1} onChange={(v) => set('board', v)} />
            <NumberInput name="hc.square" label="飄口" value={hc.square} min={0} max={8} onChange={(v) => set('square', v)} hint="書殼比書芯多出的寬度" />
          </div>
          <div className="field-pair">
            <NumberInput name="hc.hinge" label="書槽" value={hc.hinge} min={0} max={20} onChange={(v) => set('hinge', v)} hint="書脊板與灰板的間隙" />
            <NumberInput name="hc.wrap" label="包邊" value={hc.wrap} min={5} max={30} onChange={(v) => set('wrap', v)} hint="折到灰板背面" />
          </div>
          <NumberInput name="hc.setback" label="灰板退讓" value={hc.setback} min={0} max={10} onChange={(v) => set('setback', v)} hint="灰板寬 = 書芯寬 − 退讓 + 飄口" />
          <Field name="hc.shape" label="書脊">
            {() => (
              <div className="segmented" role="radiogroup" aria-label="書脊">
                <button type="button" role="radio" aria-checked={hc.shape === 'square'} className="segment" onClick={() => onChange({ ...hc, shape: 'square' })}>方脊</button>
                <button type="button" role="radio" aria-checked={hc.shape === 'round'} className="segment" onClick={() => onChange({ ...hc, shape: 'round', roundExtra: hc.roundExtra || suggestedRoundExtra(spec.spine) })}>圓脊</button>
              </div>
            )}
          </Field>
          {hc.shape === 'round' && (
            <>
              <NumberInput name="hc.roundExtra" label="圓脊弧度補償" value={hc.roundExtra} min={0} max={20} step={0.1} onChange={(v) => set('roundExtra', v)} hint={`依書芯厚建議約 ${suggestedRoundExtra(spec.spine)} mm；請以印廠打樣為準。`} />
              <div className="row-actions-inline">
                <button type="button" className="btn btn-quiet btn-sm" disabled={hc.roundExtra === suggestedRoundExtra(spec.spine)}
                  onClick={() => set('roundExtra', suggestedRoundExtra(spec.spine))}>套用建議補償值</button>
              </div>
            </>
          )}
          <dl className="readout">
            <dt>灰板</dt><dd className="num">{d.boardWidth} × {d.boardHeight} mm</dd>
            <dt>書脊板</dt><dd className="num">{d.spine} mm（書芯 {spec.spine} + 灰板 2 × {hc.board}{hc.shape === 'round' ? ` + 圓脊 ${hc.roundExtra}` : ''}）</dd>
            <dt>書殼展開</dt><dd className="num">{d.width} × {d.height} mm，含包邊 {d.sheetWidth} × {d.sheetHeight} mm</dd>
            {spec.binding === 'flapped' && <><dt>護封</dt><dd className="num">每面 {d.panel} mm，書脊 {d.spine} mm，高 {d.boardHeight} mm，加勒口</dd></>}
          </dl>
          <div className="row-actions-inline">
            <button type="button" className="btn btn-quiet btn-sm" onClick={() => download('精裝參數.qjyw-case.json', JSON.stringify({ app: 'qjyw-hardcover', ...hc, enabled: undefined }, null, 2), 'application/json')}>下載參數檔</button>
            <button type="button" className="btn btn-quiet btn-sm" onClick={() => file.current?.click()}>讀入參數檔</button>
          </div>
          <input ref={file} type="file" accept=".json,application/json" hidden onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            try {
              const raw = JSON.parse(await f.text());
              const parsed = parseHardcover({ ...raw, enabled: true });
              if (!parsed) throw new Error();
              onChange(parsed);
              setMsg(`已套用 ${f.name}。`);
            } catch {
              setMsg('讀不懂這個參數檔。');
            }
          }} />
          {msg && <p className="field-hint" role="status">{msg}</p>}
          <p className="field-hint">尺寸是依常見做法推算的起點，請以印廠的刀模圖與打樣為準，必要時直接改上面的數值。</p>
        </>
      )}
    </fieldset>
  );
}
