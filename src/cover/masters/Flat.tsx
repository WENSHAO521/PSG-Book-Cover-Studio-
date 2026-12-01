import { useMemo } from 'react';
import type { ReactNode } from 'react';
import type { Book } from '../../core/types';
import { designScale, geoFromSpec, sampleSpec } from '../engine/geometry';
import { EditCtx, FONT_STACKS, PanelCtx, ScaleCtx, StdBack, StdFlapB, StdFlapF, StdSpine } from './kit';
import type { ElemEdits } from '../engine/edits';
import type { Ctx, CoverText, Geo, MasterDef, Pal, Part } from './types';

/**
 * 樣張庫的展開面幾何：基準 170×240 mm、書脊 28 mm、勒口 80 mm，
 * 精裝走正式的 effectiveSpec（一般精裝預設：2.5 mm 灰板、3 mm 飄口、8 mm 書槽、15 mm 包邊、3 mm 退讓）。
 */
export function geo(part: Part, W = 170, H = 240, S = 28, F = 80): Geo {
  return geoFromSpec(sampleSpec(part, W, H, S, F), part);
}

export function ctxOf(def: MasterDef, g: Geo, t: CoverText, o: { noArt?: boolean; vol?: number; vols?: number; uid: string; book?: Book; pal?: Pal; edits?: ElemEdits }): Ctx {
  return { g, t, p: o.pal ?? def.pal, noArt: !!o.noArt, vol: o.vol ?? 0, vols: o.vols ?? 1, uid: o.uid, ...(o.book ? { book: o.book } : {}), ...(o.edits ? { edits: o.edits } : {}) };
}

/** 一張完整展開面：結構層、圖像層（SVG，毫米座標）＋五個版面的真實文字。 */
export function Flat({ def, c }: { def: MasterDef; c: Ctx }) {
  const { g } = c;
  const b = g.b;
  const W = g.total + 2 * b;
  const H = g.H + 2 * b;
  // 面板兩側是裁切線還是折線，供安全區檢查使用
  const edge = (key: string, side: 'l' | 'r') => {
    const first = g.F > 0 ? 'backFlap' : 'back';
    const last = g.Ff > 0 ? 'frontFlap' : 'front';
    return (side === 'l' && key === first) || (side === 'r' && key === last) ? 'trim' : 'fold';
  };
  const panel = (key: string, x: number, w: number, node: ReactNode) =>
 w > 0 ? (
      <div className="cm-panel" data-panel={key} data-w={w} data-left={edge(key, 'l')} data-right={edge(key, 'r')} data-hinge={g.hinge || undefined}
        style={{ left: x + b + 'mm', top: b + 'mm', width: w + 'mm', height: g.H + 'mm' }}>
        {def.whole ? null : <PanelCtx.Provider value={key}>{node}</PanelCtx.Provider>}
      </div>
    ) : null;
  const name = `${String(def.no).padStart(2, '0')} ${def.zh}`;
  // 簡體書稿換成 SC 字型優先（樣張庫與繁體書稿用預設的 TC 堆疊）
  const sc = c.book?.style.script === 'sc';
  const fonts = sc ? { '--cm-serif': FONT_STACKS.sc.serif, '--cm-sans': FONT_STACKS.sc.sans, '--cm-kai': FONT_STACKS.sc.kai } : {};
  const edit = useMemo(() => (c.edits ? { t: c.t, edits: c.edits } : null), [c.edits, c.t]);
  return (
    <EditCtx.Provider value={edit}>
    <ScaleCtx.Provider value={designScale(g)}>
    <div className="cm-flat" data-master={def.id} data-script={c.book?.style.script} lang={c.book ? (sc ? 'zh-Hans' : 'zh-Hant') : undefined} style={{ ...fonts, width: W + 'mm', height: H + 'mm', background: def.whole && c.book ? c.book.style.palette.paper : c.p.paper, color: c.p.ink }}>
      <svg className="cm-svg" width={W + 'mm'} height={H + 'mm'} viewBox={`${-b} ${-b} ${W} ${H}`}>
        <g className="cm-base">{def.base?.(c)}</g>
        {!c.noArt && <g className="cm-deco">{def.deco?.(c)}</g>}
      </svg>
      {(def.htmlBase || def.htmlDeco) && (
        <div className="cm-layer" style={{ left: b + 'mm', top: b + 'mm', width: g.total + 'mm', height: g.H + 'mm' }}>
          {def.htmlBase && <div className="cm-base" style={{ display: 'contents' }}>{def.htmlBase(c)}</div>}
          {!c.noArt && def.htmlDeco && <div className="cm-deco" style={{ display: 'contents' }}>{def.htmlDeco(c)}</div>}
        </div>
      )}
      {panel('backFlap', g.x.bf, g.F, def.flapB ? def.flapB(c) : <StdFlapB c={c} name={name} />)}
      {panel('back', g.x.back, g.W, def.back ? def.back(c) : <StdBack c={c} />)}
      {panel('spine', g.x.spine, g.S, def.spine ? def.spine(c) : <StdSpine c={c} />)}
      {panel('front', g.x.front, g.W, def.front(c))}
      {panel('frontFlap', g.x.ff, g.Ff, def.flapF ? def.flapF(c) : <StdFlapF c={c} />)}
    </div>
    </ScaleCtx.Provider>
    </EditCtx.Provider>
  );
}

/** 摺線、裁切線、精裝書槽與包邊的檢視輔助線（不屬於印刷內容）。 */
export function Guides({ g }: { g: Geo }) {
  const b = g.b;
  const W = g.total + 2 * b;
  const H = g.H + 2 * b;
  const xs = [g.x.back, g.x.spine, g.x.front, g.x.ff].filter((x) => x > 0 && x < g.total);
  if (g.F > 0) xs.push(g.x.back);
  if (g.Ff > 0) xs.push(g.x.ff);
  const hinge = g.hinge ? [g.x.spine - g.hinge, g.x.front + g.hinge] : [];
  return (
    <svg className="cm-guides" width={W + 'mm'} height={H + 'mm'} viewBox={`${-b} ${-b} ${W} ${H}`}>
      <rect x={0} y={0} width={g.total} height={g.H} fill="none" stroke="#e0218a" strokeWidth={0.2} />
      {[...new Set(xs)].map((x) => (
        <line key={x} x1={x} x2={x} y1={-b} y2={g.H + b} stroke="#00a0e0" strokeWidth={0.2} strokeDasharray="1.5 1" />
      ))}
      {hinge.map((x) => (
        <line key={'h' + x} x1={x} x2={x} y1={-b} y2={g.H + b} stroke="#00a0e0" strokeWidth={0.15} strokeDasharray="0.6 0.6" />
      ))}
      {g.part === 'case' && <path d={`M${-b} ${-b}H${g.total + b}V${g.H + b}H${-b}Z M0 0V${g.H}H${g.total}V0Z`} fill="rgba(0,0,0,.16)" fillRule="evenodd" />}
    </svg>
  );
}
