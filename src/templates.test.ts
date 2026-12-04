import { describe, expect, it } from 'vitest';
import { aabbSize, partAABB, unionAABB, type Part } from './model';
import { findOverlaps } from './overlap';
import { Store } from './store';
import {
  BOX_DEFAULTS,
  SHELF_DEFAULTS,
  WALL_DEFAULTS,
  sheetBox,
  shelfUnit,
  wallFrame,
  type TemplateResult,
} from './templates';

const byName = (parts: Part[], name: string): Part => parts.find((p) => p.name === name)!;

/** Add a template to a store, which generates the array copies, and select all of it. */
function build(fn: (ids: { part(): number; group(): number }) => TemplateResult): Store {
  const s = new Store();
  s.addAssembly(fn);
  return s;
}

describe('wallFrame', () => {
  it('builds plates, end studs and a fitted stud array to the given size', () => {
    const s = build((ids) => wallFrame(WALL_DEFAULTS, [0, 0, 0], ids));
    const size = aabbSize(unionAABB(s.parts));
    expect(size).toEqual([96, 3.5, 96]);
    expect(unionAABB(s.parts).min[2]).toBe(0);
    expect(byName(s.parts, 'Bottom plate').len).toBe(96);
    expect(byName(s.parts, 'Top plate').len).toBe(96);
    expect(byName(s.parts, 'Stud').len).toBe(93);
    // Studs at 0, 16 .. 80 from the left end, plus the end stud: 7 uprights.
    const studs = s.parts.filter((p) => p.len === 93);
    expect(studs).toHaveLength(7);
    expect(studs.map((p) => partAABB(p).min[0]).sort((a, b) => a - b)).toEqual([
      -48,
      -32,
      -16,
      0,
      16,
      32,
      94.5 - 48,
    ]);
    expect(findOverlaps(s.parts).pairs).toEqual([]);
    // One assembly: the wall, with the stud array nested inside it.
    expect(s.groups.map((g) => g.name)).toEqual(['Wall frame', 'Studs']);
    expect(s.groups[1]!.parent).toBe(s.groups[0]!.id);
    expect(s.selected.size).toBe(s.parts.length);
    expect(s.assemblyOf(s.parts[0]!.id)).toHaveLength(s.parts.length);
  });

  it('stands at the point it was added and uses the given stock', () => {
    const s = build((ids) =>
      wallFrame({ length: 48, height: 36, spacing: 24, stock: '2x6' }, [100, 20, 0], ids),
    );
    const u = unionAABB(s.parts);
    expect([(u.min[0] + u.max[0]) / 2, (u.min[1] + u.max[1]) / 2, u.min[2]]).toEqual([100, 20, 0]);
    expect(aabbSize(u)).toEqual([48, 5.5, 36]);
    expect(s.parts.every((p) => p.stock === '2x6')).toBe(true);
    expect(findOverlaps(s.parts).pairs).toEqual([]);
  });

  it('never runs a stud into the end stud, whatever the length', () => {
    for (const length of [49.5, 66, 97.5, 98, 99, 111]) {
      const s = build((ids) => wallFrame({ ...WALL_DEFAULTS, length }, [0, 0, 0], ids));
      expect(findOverlaps(s.parts).pairs, `length ${String(length)}`).toEqual([]);
    }
  });

  it('refills the studs when the wall is stretched longer', () => {
    const s = build((ids) => wallFrame(WALL_DEFAULTS, [0, 0, 0], ids));
    expect(s.stretchSelected(0, 128)).not.toBeNull();
    expect(aabbSize(unionAABB(s.parts))[0]).toBe(128);
    expect(byName(s.parts, 'Top plate').len).toBe(128);
    expect(s.parts.filter((p) => p.len === 93)).toHaveLength(9); // 0 .. 112, and the end stud
    expect(partAABB(byName(s.parts, 'End stud')).max[0]).toBe(80); // the plane is at 0, so the right end moves
    expect(findOverlaps(s.parts).pairs).toEqual([]);
    // Taller: the studs grow, the top plate rises.
    expect(s.stretchSelected(2, 108)).not.toBeNull();
    expect(byName(s.parts, 'Stud').len).toBe(105);
    expect(partAABB(byName(s.parts, 'Top plate')).max[2]).toBe(108);
    expect(findOverlaps(s.parts).pairs).toEqual([]);
    s.undo();
    s.undo();
    expect(s.parts.filter((p) => p.len === 93)).toHaveLength(7);
  });
});

describe('sheetBox', () => {
  it('builds five sheet parts to the outside size, sides over the top and bottom', () => {
    const s = build((ids) => sheetBox(BOX_DEFAULTS, [0, 0, 0], ids));
    expect(s.parts).toHaveLength(5);
    expect(aabbSize(unionAABB(s.parts))).toEqual([24, 12, 30]);
    expect(s.parts.every((p) => p.stock === 'ply34')).toBe(true);
    expect(byName(s.parts, 'Side L').len).toBe(30);
    expect(byName(s.parts, 'Bottom').len).toBe(22.5);
    expect(byName(s.parts, 'Bottom').w).toBe(12);
    expect(byName(s.parts, 'Back').len).toBe(22.5);
    expect(byName(s.parts, 'Back').w).toBe(28.5);
    // The back is at +Y, the open front at −Y.
    expect(partAABB(byName(s.parts, 'Back')).max[1]).toBe(6);
    expect(findOverlaps(s.parts).pairs).toEqual([]);
    expect(s.groups.map((g) => g.name)).toEqual(['Sheet box']);
  });

  it('stretches on every axis and stays tight', () => {
    const s = build((ids) => sheetBox({ ...BOX_DEFAULTS, stock: 'ply12' }, [0, 0, 0], ids));
    s.stretchSelected(0, 36);
    s.stretchSelected(1, 18);
    s.stretchSelected(2, 40);
    expect(aabbSize(unionAABB(s.parts))).toEqual([36, 18, 40]);
    expect(byName(s.parts, 'Top').len).toBe(35);
    expect(byName(s.parts, 'Side R').w).toBe(18);
    expect(byName(s.parts, 'Back').w).toBe(39);
    expect(findOverlaps(s.parts).pairs).toEqual([]);
  });
});

describe('shelfUnit', () => {
  it('builds two sides and evenly spaced shelves from the floor to the top', () => {
    const s = build((ids) => shelfUnit(SHELF_DEFAULTS, [0, 0, 0], ids));
    expect(aabbSize(unionAABB(s.parts))).toEqual([36, 12, 72]);
    const shelves = s.parts.filter((p) => p.name.startsWith('Shelf'));
    expect(shelves).toHaveLength(4);
    expect(shelves.every((p) => p.len === 34.5 && p.w === 12)).toBe(true);
    expect(shelves.map((p) => partAABB(p).min[2]).sort((a, b) => a - b)).toEqual([
      0, 23.75, 47.5, 71.25,
    ]);
    expect(findOverlaps(s.parts).pairs).toEqual([]);
    expect(s.groups.map((g) => g.name)).toEqual(['Shelf unit', 'Shelves']);
    expect(s.groups[1]!.array?.count).toBe(4);
  });

  it('spreads the shelves when the unit is stretched taller, and widens them', () => {
    const s = build((ids) => shelfUnit(SHELF_DEFAULTS, [0, 0, 0], ids));
    expect(s.stretchSelected(2, 84)).not.toBeNull();
    expect(byName(s.parts, 'Side L').len).toBe(84);
    const shelves = s.parts.filter((p) => p.name.startsWith('Shelf'));
    expect(shelves).toHaveLength(4);
    expect(shelves.map((p) => partAABB(p).max[2]).sort((a, b) => a - b)).toEqual([
      0.75, 28.5, 56.25, 84,
    ]);
    s.stretchSelected(0, 48);
    expect(shelves.every((p) => s.partById(p.id)?.len === 46.5 || p.arrayIndex)).toBe(true);
    expect(byName(s.parts, 'Shelf').len).toBe(46.5);
    expect(findOverlaps(s.parts).pairs).toEqual([]);
  });

  it('puts a single shelf on the floor', () => {
    const s = build((ids) => shelfUnit({ ...SHELF_DEFAULTS, shelves: 1 }, [0, 0, 0], ids));
    expect(s.parts.filter((p) => p.name.startsWith('Shelf'))).toHaveLength(1);
    expect(findOverlaps(s.parts).pairs).toEqual([]);
  });
});

describe('Store.addAssembly', () => {
  it('gives the parts fresh ids, selects the assembly and undoes as one step', () => {
    const s = new Store();
    s.addPart('2x4');
    s.addAssembly((ids) => sheetBox(BOX_DEFAULTS, [60, 0, 0], ids));
    expect(s.parts).toHaveLength(6);
    expect(new Set(s.parts.map((p) => p.id)).size).toBe(6);
    expect(s.selected.size).toBe(5);
    expect(s.selectedGroup()?.name).toBe('Sheet box');
    s.undo();
    expect(s.parts).toHaveLength(1);
    expect(s.groups).toHaveLength(0);
  });
});
