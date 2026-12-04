/**
 * Stretch: resize an assembly along a world axis the way a drafter stretches a drawing.
 * A plane cuts the selection across the middle of that axis. Parts that cross the plane
 * grow by the change (a leg when the height changes, a plate when the wall gets longer),
 * parts beyond it move by the change (the top of a bench rising with its legs), and
 * parts before it stay. Only `len`, `w`, `t` and `pos` ever change, so every part is
 * still a piece of stock and the cut list stays exact. Pure: the store applies it.
 */
import { faceFrame, fastenersOf } from './fastener';
import { localAxisDir } from './frame';
import {
  cutsOf,
  isSquare,
  localAxisAlong,
  MIN_LEN,
  partAABB,
  partDims,
  unionAABB,
  type AxisIndex,
  type Part,
} from './model';
import { stockById } from './stock';

/** Within this of the plane a part's face counts as on it, not across it. */
const EPS = 1 / 64;

export interface StretchPlan {
  axis: AxisIndex;
  delta: number;
  /** Where the plane sits along the axis. */
  plane: number;
  /** Parts that grow: the local dimension that runs along the axis, and whether its +end faces −axis. */
  grow: { part: Part; local: AxisIndex; flipped: boolean }[];
  /** Parts that move by `delta` whole. */
  move: Part[];
  /** Parts that cross the plane but cannot grow (tilted, a cylinder, a board's width): moved or kept by their centre. */
  whole: Part[];
}

/** Which local dimension a part can grow along: its length always, a sheet's or reference box's width, a reference box's height. */
function growable(p: Part, local: AxisIndex): boolean {
  const s = stockById(p.stock);
  if (s.shape === 'cylinder') return false;
  if (local === 0) return true;
  if (local === 1) return !!s.sheet || s.reference === true;
  return s.reference === true;
}

/**
 * Work out what a stretch of `delta` along `axis` does to `parts`, about the plane at
 * `plane` (the middle of their box when omitted). Array copies are left to regenerate.
 * Returns null when a part would shrink away.
 */
export function planStretch(
  parts: readonly Part[],
  axis: AxisIndex,
  delta: number,
  plane?: number,
): StretchPlan | null {
  const u = unionAABB(parts);
  const at = plane ?? (u.min[axis] + u.max[axis]) / 2;
  const plan: StretchPlan = { axis, delta, plane: at, grow: [], move: [], whole: [] };
  for (const p of parts) {
    if (p.arrayIndex) continue;
    const b = partAABB(p);
    if (b.min[axis] >= at - EPS) {
      plan.move.push(p);
      continue;
    }
    if (b.max[axis] <= at + EPS) continue;
    const local = localAxisAlong(p.q, axis);
    if (!isSquare(p.q) || !growable(p, local)) {
      plan.whole.push(p);
      continue;
    }
    if (partDims(p)[local] + delta < MIN_LEN) return null;
    plan.grow.push({ part: p, local, flipped: localAxisDir(p.q, local).getComponent(axis) < 0 });
  }
  return plan;
}

/** Carry out a plan on its parts. */
export function applyStretch(plan: StretchPlan): void {
  const { axis, delta, plane } = plan;
  for (const p of plan.move) p.pos[axis] += delta;
  for (const p of plan.whole) if (p.pos[axis] > plane) p.pos[axis] += delta;
  for (const { part: p, local, flipped } of plan.grow) {
    if (local === 0) p.len += delta;
    else if (local === 1) p.w = partDims(p)[1] + delta;
    else p.t = partDims(p)[2] + delta;
    p.pos[axis] += delta / 2;
    // The part grew at its +local end. When that end faces −axis, the features measured
    // from the −local end (end A, the front edge) have moved with the rest of the part.
    if (flipped) shiftFeatures(p, local, delta);
  }
}

/** Move the cuts and markers measured along a local axis by `d`. */
function shiftFeatures(p: Part, local: AxisIndex, d: number): void {
  for (const c of cutsOf(p)) {
    if ((c.kind === 'dado' || c.kind === 'notch') && local === 0) c.at += d;
    if (c.kind === 'groove' && local === 1) c.at += d;
  }
  for (const f of fastenersOf(p)) {
    const { u, v } = faceFrame(f.face);
    if (u === local) f.at[0] += d;
    if (v === local) f.at[1] += d;
  }
}

/** The stretch that sets the parts' size along an axis to `size`: the change needed. */
export function stretchDelta(parts: readonly Part[], axis: AxisIndex, size: number): number {
  const u = unionAABB(parts);
  return size - (u.max[axis] - u.min[axis]);
}
