import type { MasterSpec } from './specs';

/** Physical millimetres, measured from the top-left of the trimmed page. */
export interface GridRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type EditorialGridSpec = Pick<MasterSpec, 'cols' | 'sideW' | 'gutter'> & { modules?: readonly [number, number] };
export interface EditorialGridInput {
  /** Actual volume trim and effective manuscript margins, not recommended trim. */
  width: number;
  height: number;
  margins: { t: number; b: number; i: number; o: number };
  /** Supplied by the binding/page model, never inferred from printed folios. */
  outerEdge: 'left' | 'right';
  direction: 'horizontal' | 'vertical';
  /** Effective line height in typographic points (fontSize * leading). */
  lineHeightPt: number;
  /** Optional readability threshold decided by the calling layout policy. */
  minBodyWidthMm?: number;
}

export interface EditorialGrid {
  kind: EditorialGridSpec['cols'];
  content: GridRect;
  /** Physical left-to-right body flow; a sidebar is not a second body frame. */
  body: GridRect[];
  side?: { kind: 'side' | 'aside'; rect: GridRect };
  gutterMm: number;
  baselineStepMm: number;
}

export type GridError = 'unsupported-direction' | 'invalid-dimensions' | 'invalid-line-height'
  | 'invalid-gutter' | 'invalid-side-width' | 'insufficient-body-width' | 'invalid-modules';
export type GridResult = { ok: true; grid: EditorialGrid } | { ok: false; reason: GridError };

const finite = (n: number) => Number.isFinite(n);
const positive = (n: number) => finite(n) && n > 0;
const nonnegative = (n: number) => finite(n) && n >= 0;
const fail = (reason: GridError): GridResult => ({ ok: false, reason });

/**
 * Resolve declared horizontal grids without silently collapsing side/aside to one column.
 * Pure geometry only: this does not allocate sidebar content, paginate notes, or render pages.
 * Invalid or unsupported layouts must be surfaced by a future caller, never treated as success.
 */
export function resolveEditorialGrid(spec: EditorialGridSpec, input: EditorialGridInput): GridResult {
  if (input.direction !== 'horizontal') return fail('unsupported-direction');
  const { width, height, margins: m, outerEdge, lineHeightPt, minBodyWidthMm = 0 } = input;
  if (!positive(width) || !positive(height) || ![m.t, m.b, m.i, m.o, minBodyWidthMm].every(nonnegative)) {
    return fail('invalid-dimensions');
  }
  const w = width - m.i - m.o;
  const h = height - m.t - m.b;
  if (!positive(w) || !positive(h)) return fail('invalid-dimensions');
  const baselineStepMm = lineHeightPt * 25.4 / 72;
  if (!positive(lineHeightPt) || !positive(baselineStepMm)) return fail('invalid-line-height');
  const content: GridRect = { x: outerEdge === 'left' ? m.o : m.i, y: m.t, width: w, height: h };
  const rect = (x: number, frameWidth: number): GridRect => ({ x, y: content.y, width: frameWidth, height: h });
  const gutterMm = spec.cols === 1 ? 0 : spec.gutter;
  if (gutterMm === undefined || !nonnegative(gutterMm)) return fail('invalid-gutter');
  const usable = (n: number) => positive(n) && n >= minBodyWidthMm;
  const common = { kind: spec.cols, content, gutterMm, baselineStepMm };

  if (spec.cols === 1) {
    if (!usable(w)) return fail('insufficient-body-width');
    return { ok: true, grid: { ...common, body: [rect(content.x, w)] } };
  }
  if (spec.cols === 2) {
    const modules = spec.modules ?? [6, 6];
    if (!modules.every(n => Number.isInteger(n) && n > 0) || modules[0] + modules[1] !== 12) return fail('invalid-modules');
    // Twelve proportional width units with one inter-flow gutter. This is not
    // yet a twelve-independent-track grid with eleven gutters.
    const first = (w - gutterMm) * modules[0] / 12;
    const second = w - gutterMm - first;
    if (!usable(first) || !usable(second)) return fail('insufficient-body-width');
    // Left-to-right reading order is independent of binding parity.
    return { ok: true, grid: { ...common, body: [
      rect(content.x, first), rect(content.x + first + gutterMm, second),
    ] } };
  }
  const sideWidth = spec.sideW;
  if (sideWidth === undefined || !positive(sideWidth)) return fail('invalid-side-width');
  const bodyWidth = w - gutterMm - sideWidth;
  if (!usable(bodyWidth)) return fail('insufficient-body-width');
  const left = outerEdge === 'left';
  return { ok: true, grid: {
    ...common,
    body: [rect(left ? content.x + sideWidth + gutterMm : content.x, bodyWidth)],
    side: { kind: spec.cols, rect: rect(left ? content.x : content.x + bodyWidth + gutterMm, sideWidth) },
  } };
}

/** Zero-based, half-open track range. Each span includes internal gutters only. */
export interface ModuleSpan { start: number; count: number }
export interface ModularGrid extends EditorialGrid {
  tracks: GridRect[];
}
export type ModularGridResult = { ok: true; grid: ModularGrid } | { ok: false; reason: GridError };

export function moduleSpanRect(tracks: readonly GridRect[], span: ModuleSpan): GridRect | undefined {
  if (!Number.isInteger(span.start) || !Number.isInteger(span.count) || span.start < 0 || span.count < 1 || span.start + span.count > tracks.length) return;
  const first = tracks[span.start]!;
  const last = tracks[span.start + span.count - 1]!;
  return { x: first.x, y: first.y, width: last.x + last.width - first.x, height: first.height };
}

/** Twelve independent tracks and eleven physical gutters. The flow partition
 * must cover all tracks in order; other validated spans can be computed separately. */
export function resolveModularGrid(input: EditorialGridInput, gutterMm: number, flows: readonly [number, number]): ModularGridResult {
  const base = resolveEditorialGrid({ cols: 1 }, input);
  if (!base.ok) return base;
  if (!nonnegative(gutterMm)) return { ok: false, reason: 'invalid-gutter' };
  if (!flows.every(n => Number.isInteger(n) && n > 0) || flows[0] + flows[1] !== 12) return { ok: false, reason: 'invalid-modules' };
  const content = base.grid.content;
  const width = (content.width - 11 * gutterMm) / 12;
  if (!positive(width)) return { ok: false, reason: 'insufficient-body-width' };
  const tracks = Array.from({ length: 12 }, (_, i): GridRect => ({ ...content, x: content.x + i * (width + gutterMm), width }));
  const body = [moduleSpanRect(tracks, { start: 0, count: flows[0] })!, moduleSpanRect(tracks, { start: flows[0], count: flows[1] })!];
  if (body.some(rect => rect.width < (input.minBodyWidthMm ?? 0))) return { ok: false, reason: 'insufficient-body-width' };
  return { ok: true, grid: { ...base.grid, kind: 2, gutterMm, tracks, body } };
}

/** Extra distance needed to reach the next line-grid position. Units must
 * match (e.g. CSS px); tolerance avoids accumulating subpixel rounding. */
export function baselineAdvance(offset: number, step: number, tolerance = 0.08): number {
  if (!nonnegative(offset) || !positive(step) || !nonnegative(tolerance)) return 0;
  const nearest = Math.round(offset / step) * step;
  if (Math.abs(offset - nearest) <= tolerance) return 0;
  return Math.max(0, Math.ceil(offset / step) * step - offset);
}

/** A continuous logical image across two equal body panels. Binding margins
 * stay outside the image canvas; no bleed or gutter compensation is implied. */
export function spreadImageGeometry(panelWidth: number, maxHeight: number, pixels: {width:number;height:number}, percent = 100) {
  if (![panelWidth,maxHeight,pixels.width,pixels.height,percent].every(positive) || percent > 100) return;
  const scale = Math.min(2 * panelWidth * percent / 100 / pixels.width, maxHeight / pixels.height);
  const width = pixels.width * scale, height = pixels.height * scale;
  if (!positive(width) || !positive(height)) return;
  const offset = (2 * panelWidth - width) / 2;
  return {width,height,offset,left:offset,right:offset-panelWidth};
}

/** Vertical-rl: lines run top to bottom; line boxes advance right to left.
 * Two flow panels are upper/lower, not left/right. Binding parity only
 * mirrors the physical margins and never reverses the text flow. */
export function resolveVerticalGrid(input: EditorialGridInput, columns: 1 | 2, gutter: number) {
  if (input.direction !== 'vertical') return fail('unsupported-direction');
  const base = resolveEditorialGrid({cols:1},{...input,direction:'horizontal',minBodyWidthMm:0});
  if (!base.ok) return base;
  if ((columns!==1 && columns!==2) || !nonnegative(gutter)) return fail('invalid-gutter');
  const {content,baselineStepMm}=base.grid;
  const gap=columns===2?gutter:0;
  const height=(content.height-gap)/columns;
  const minimum=input.minBodyWidthMm??0;
  if(!nonnegative(minimum)||!positive(height)||height<minimum||content.width<baselineStepMm)return fail('insufficient-body-width');
  return {ok:true as const,grid:{...base.grid,kind:columns,gutterMm:gap,
    body:Array.from({length:columns},(_,i)=>({...content,y:content.y+i*(height+gap),height})),
    lineSlots:Math.floor(content.width/baselineStepMm)}};
}
