import { describe, expect, it } from 'vitest';
import { aabbSize, makeQ, partAABB, quatFromEuler, unionAABB, type Part } from './model';
import { sampleWorkbench } from './sample';
import { applyStretch, planStretch, stretchDelta } from './stretch';
import { Store } from './store';

const byName = (parts: Part[], name: string): Part => parts.find((p) => p.name === name)!;

describe('planStretch', () => {
  it('raises a bench: legs grow, the top rises, the shelf stays', () => {
    const parts = sampleWorkbench();
    const before = unionAABB(parts);
    const plan = planStretch(parts, 2, 6)!;
    expect(plan.grow.map((g) => g.part.name).sort()).toEqual([
      'Leg LB',
      'Leg LF',
      'Leg RB',
      'Leg RF',
    ]);
    expect(plan.move.map((p) => p.name).sort()).toEqual([
      'Apron back',
      'Apron front',
      'Apron left',
      'Apron right',
      'Top',
    ]);
    expect(plan.whole).toEqual([]);
    applyStretch(plan);
    const after = unionAABB(parts);
    expect(after.min[2]).toBe(before.min[2]);
    expect(aabbSize(after)[2]).toBe(aabbSize(before)[2] + 6);
    expect(byName(parts, 'Leg LF').len).toBe(33.25 + 6);
    expect(partAABB(byName(parts, 'Top')).max[2]).toBe(34 + 6);
    expect(partAABB(byName(parts, 'Shelf')).min[2]).toBe(8 + 3.5);
  });

  it('widens a bench: the top and the long aprons grow, the right legs move', () => {
    const parts = sampleWorkbench();
    applyStretch(planStretch(parts, 0, 12)!);
    expect(byName(parts, 'Top').len).toBe(60);
    expect(byName(parts, 'Apron front').len).toBe(57);
    expect(byName(parts, 'Apron left').len).toBe(17);
    expect(partAABB(byName(parts, 'Leg RF')).max[0]).toBe(24 + 12);
    expect(partAABB(byName(parts, 'Leg LF')).min[0]).toBe(-24);
  });

  it('grows a sheet across its width and a reference box up', () => {
    const sheet: Part = {
      id: 1,
      stock: 'ply34',
      len: 48,
      w: 24,
      pos: [0, 0, 0],
      q: makeQ([]),
      name: 's',
    };
    const box: Part = {
      id: 2,
      stock: 'ref',
      len: 10,
      w: 10,
      t: 20,
      pos: [0, 0, 10],
      q: makeQ([]),
      name: 'r',
    };
    applyStretch(planStretch([sheet], 1, 6)!);
    expect(sheet.w).toBe(30);
    expect(sheet.pos[1]).toBe(3);
    applyStretch(planStretch([box], 2, 5)!);
    expect(box.t).toBe(25);
    expect(partAABB(box).min[2]).toBe(0);
  });

  it('moves a tilted part whole instead of stretching it', () => {
    const brace: Part = {
      id: 1,
      stock: '2x4',
      len: 40,
      pos: [0, 0, 20],
      q: quatFromEuler([0, 45, 0]),
      name: 'brace',
    };
    const post: Part = {
      id: 2,
      stock: '2x4',
      len: 40,
      pos: [30, 0, 20],
      q: makeQ(['y']),
      name: 'post',
    };
    const plan = planStretch([brace, post], 2, 10)!;
    expect(plan.whole).toEqual([brace]);
    expect(plan.grow.map((g) => g.part)).toEqual([post]);
    applyStretch(plan);
    expect(brace.len).toBe(40);
    expect(brace.pos[2]).toBe(20); // its centre sat on the plane, so it stays
  });

  it('refuses a stretch that would make a part vanish', () => {
    const parts = sampleWorkbench();
    expect(planStretch(parts, 2, -34)).toBeNull();
    expect(planStretch(parts, 2, -20)).not.toBeNull();
  });

  it('keeps cuts and markers in place on a part that grows at end A', () => {
    // Length along −X: end A sits at +X, so the part grows at its A end.
    const p: Part = {
      id: 1,
      stock: '2x4',
      len: 48,
      pos: [0, 0, 0],
      q: makeQ(['z', 'z']),
      name: 'p',
      cuts: [{ kind: 'dado', face: 'top', at: 12, width: 0.75, depth: 0.375 }],
      fasteners: [{ kind: 'screw', face: 'top', at: [6, 1] }],
    };
    const post: Part = {
      id: 2,
      stock: '2x4',
      len: 10,
      pos: [-30, 0, 0],
      q: makeQ(['y']),
      name: 'post',
    };
    const dadoBefore = partAABB(p).min[0] + 48 - 12; // world X of the dado's near edge
    applyStretch(planStretch([p, post], 0, 8)!);
    expect(p.len).toBe(56);
    expect(p.cuts![0]).toMatchObject({ at: 20 });
    expect(p.fasteners![0]!.at).toEqual([14, 1]);
    expect(partAABB(p).min[0] + 56 - 20).toBe(dadoBefore);
  });

  it('stretchDelta is the change that reaches a size', () => {
    expect(stretchDelta(sampleWorkbench(), 2, 40)).toBe(6);
  });
});

describe('Store.stretchSelected', () => {
  it('stretches the selection as one undoable step and refills a fitted array', () => {
    const s = new Store();
    const plate = s.addPart('2x4', [0, 0, 0]);
    plate.len = 96;
    const stud = s.addPart('2x4', [-48 + 0.75, 0, 0], makeQ(['y']));
    stud.len = 40;
    stud.pos[2] = 1.5 + 20;
    s.select([stud.id]);
    s.setArray({ axis: 'x', fit: 96, spacing: 16, mode: 'center' });
    const studs = () => s.parts.filter((p) => p.stock === '2x4' && p.len === 40).length;
    expect(studs()).toBe(6);
    s.selectAll();
    expect(s.stretchSelected(0, 128)).not.toBeNull();
    expect(plate.len).toBe(128);
    expect(studs()).toBe(8);
    expect(aabbSize(unionAABB(s.parts))[0]).toBe(128);
    s.undo();
    expect(s.partById(plate.id)!.len).toBe(96);
    expect(studs()).toBe(6);
  });

  it('returns null and changes nothing when a part would vanish', () => {
    const s = new Store();
    s.replaceParts(sampleWorkbench());
    s.clearHistory();
    s.selectAll();
    expect(s.stretchSelected(2, 0.5)).toBeNull();
    expect(aabbSize(unionAABB(s.parts))[2]).toBe(34);
    expect(s.canUndo).toBe(false);
  });
});
