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
