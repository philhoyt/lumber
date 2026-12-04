/**
 * Assembly templates: the starting points for common builds, each a pure function from
 * a few sizes to parts and groups. A wall frame, a sheet-goods box and a shelf unit.
 * Every part is a piece of stock, placed on the floor around `at` (x, y), and the result
 * is one named group, so a click picks the whole thing and the Size fields stretch it:
 * the wall's studs are a fitted array that refills, the shelves a counted one that
 * spreads. The store adds the result (`Store.addAssembly`); the ids come from it.
 */
import { makeQ, type Axis, type Group, type Part, type Vec3 } from './model';
import { stockById } from './stock';

export interface TemplateResult {
  parts: Part[];
  groups: Group[];
}

/** Where the ids come from: the store's counters, or a fresh pair for tests. */
export interface IdSource {
  part(): number;
  group(): number;
}

export function localIds(): IdSource {
  let p = 1;
  let g = 1;
  return { part: () => p++, group: () => g++ };
}

export interface WallParams {
  /** Along X. */
  length: number;
  /** Floor to the top of the top plate. */
  height: number;
  /** Stud centre-to-centre. */
  spacing: number;
  /** Board stock for the plates and studs. */
  stock: string;
}

export interface BoxParams {
  /** Along X, Y, Z. */
  width: number;
  depth: number;
  height: number;
  /** Sheet stock. */
  stock: string;
}

export interface ShelfParams {
  width: number;
  depth: number;
  height: number;
  /** Shelves including the bottom and top ones. */
  shelves: number;
  stock: string;
}

export const WALL_DEFAULTS: WallParams = { length: 96, height: 96, spacing: 16, stock: '2x4' };
export const BOX_DEFAULTS: BoxParams = { width: 24, depth: 12, height: 30, stock: 'ply34' };
export const SHELF_DEFAULTS: ShelfParams = {
  width: 36,
  depth: 12,
  height: 72,
  shelves: 4,
  stock: 'ply34',
};

/** Builds parts around `at` with the ids from `ids`; the caller names the group. */
class Builder {
  readonly parts: Part[] = [];
  readonly groups: Group[] = [];
  constructor(
    private ids: IdSource,
    private at: Vec3,
  ) {}
  /** A part at `pos` relative to `at`, turned by the quarter turns in `seq`. */
  add(stock: string, len: number, seq: Axis[], pos: Vec3, name: string, w?: number): Part {
    const p: Part = {
      id: this.ids.part(),
      stock,
      len,
      pos: [this.at[0] + pos[0], this.at[1] + pos[1], pos[2]],
      q: makeQ(seq),
      name,
    };
    if (w !== undefined) p.w = w;
    this.parts.push(p);
    return p;
  }
  group(name: string, members: Part[], extra?: Partial<Group>): Group {
    const g: Group = { id: this.ids.group(), name, ...extra };
    this.groups.push(g);
    for (const p of members) p.group = g.id;
    return g;
  }
  result(): TemplateResult {
    return { parts: this.parts, groups: this.groups };
  }
}

/**
 * A stud wall standing along X, centred on `at`: a bottom and a top plate lying flat,
 * an end stud at each end, and the studs in between at `spacing` on centre from the
 * left end, a fitted array whose run is the length between the end studs' outer faces
 * less one stud, so the last stud never runs into the right end stud and stretching the
 * wall refills it.
 */
export function wallFrame(p: WallParams, at: Vec3 = [0, 0, 0], ids = localIds()): TemplateResult {
  const b = new Builder(ids, at);
  const s = stockById(p.stock);
  const t = s.t; // the stud's thickness along the wall, the plate's height
  const studLen = p.height - 2 * t;
  const half = p.length / 2;
  const bottom = b.add(p.stock, p.length, [], [0, 0, t / 2], 'Bottom plate');
  const top = b.add(p.stock, p.length, [], [0, 0, p.height - t / 2], 'Top plate');
  const z = t + studLen / 2;
  const first = b.add(p.stock, studLen, ['y'], [-half + t / 2, 0, z], 'Stud');
  const end = b.add(p.stock, studLen, ['y'], [half - t / 2, 0, z], 'End stud');
  const wall = b.group('Wall frame', [bottom, top, end]);
  first.arrayIndex = 0;
  b.group('Studs', [first], {
    parent: wall.id,
    array: { axis: 'x', fit: p.length - t, spacing: p.spacing, mode: 'center' },
  });
  return b.result();
}

/**
 * An open-fronted box of sheet goods: two full-height sides, a bottom and a top butted
 * between them, and a back between all four. The front is at −Y.
 */
export function sheetBox(p: BoxParams, at: Vec3 = [0, 0, 0], ids = localIds()): TemplateResult {
  const b = new Builder(ids, at);
  const t = stockById(p.stock).t;
  const inner = p.width - 2 * t;
  const parts = [
    b.add(p.stock, inner, [], [0, 0, t / 2], 'Bottom', p.depth),
    b.add(p.stock, inner, [], [0, 0, p.height - t / 2], 'Top', p.depth),
    b.add(p.stock, p.height, ['y'], [-(p.width - t) / 2, 0, p.height / 2], 'Side L', p.depth),
    b.add(p.stock, p.height, ['y'], [(p.width - t) / 2, 0, p.height / 2], 'Side R', p.depth),
    b.add(p.stock, inner, ['x'], [0, (p.depth - t) / 2, p.height / 2], 'Back', p.height - 2 * t),
  ];
  b.group('Sheet box', parts);
  return b.result();
}

/**
 * A shelf unit: two full-height sides and `shelves` shelves butted between them, spaced
 * evenly from the floor to the top, as a counted array so the count is one field.
 */
export function shelfUnit(p: ShelfParams, at: Vec3 = [0, 0, 0], ids = localIds()): TemplateResult {
  const b = new Builder(ids, at);
  const t = stockById(p.stock).t;
  const n = Math.max(1, Math.round(p.shelves));
  const sides = [
    b.add(p.stock, p.height, ['y'], [-(p.width - t) / 2, 0, p.height / 2], 'Side L', p.depth),
    b.add(p.stock, p.height, ['y'], [(p.width - t) / 2, 0, p.height / 2], 'Side R', p.depth),
  ];
  const shelf = b.add(p.stock, p.width - 2 * t, [], [0, 0, t / 2], 'Shelf', p.depth);
  const unit = b.group('Shelf unit', sides);
  shelf.arrayIndex = 0;
  b.group('Shelves', [shelf], {
    parent: unit.id,
    array: {
      axis: 'z',
      count: n,
      spacing: n > 1 ? (p.height - t) / (n - 1) : p.height,
      mode: 'center',
    },
  });
  return b.result();
}
