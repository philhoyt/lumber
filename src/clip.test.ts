import { describe, expect, it } from 'vitest';
import { AssemblyLibrary } from './assemblyLibrary';
import { missingStock, packParts, parseClip, unpackClip } from './clip';
import { partAABB, unionAABB } from './model';
import type { StorageLike } from './projects';
import { sampleWorkbench } from './sample';
import { getStock, stockById } from './stock';
import { Store } from './store';
import { localIds } from './templates';

const fakeStorage = (): StorageLike => {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
  };
};

describe('packParts and unpackClip', () => {
  it('lifts the selected parts, whole groups and the stock they use', () => {
    const s = new Store();
    s.replaceParts(sampleWorkbench());
    s.select(s.parts.filter((p) => p.name.startsWith('Leg')).map((p) => p.id));
    s.groupSelected('Legs');
    const legs = s.selectedParts();
    const clip = packParts(s.parts, s.groups, [...s.selected, s.parts[0]!.id], getStock());
    expect(clip.parts).toHaveLength(5);
    expect(clip.groups.map((g) => g.name)).toEqual(['Legs']);
    expect(clip.stock.map((x) => x.id).sort()).toEqual(['2x4', 'ply34']);
    // A clip shares nothing with the model.
    clip.parts[0]!.pos[0] = 999;
    expect(legs.some((p) => p.pos[0] === 999)).toBe(false);
  });

  it('leaves out a group that is only partly selected', () => {
    const s = new Store();
    s.replaceParts(sampleWorkbench());
    s.select(s.parts.filter((p) => p.name.startsWith('Leg')).map((p) => p.id));
    s.groupSelected('Legs');
    const one = s.parts.find((p) => p.name === 'Leg LF')!;
    const clip = packParts(s.parts, s.groups, [one.id], getStock());
    expect(clip.groups).toEqual([]);
    // The part remembers its group; a paste from elsewhere drops it, a duplicate keeps it.
    expect(clip.parts[0]!.group).toBe(s.groups[0]!.id);
    expect(unpackClip(clip, localIds()).parts[0]!.group).toBeUndefined();
    expect(unpackClip(clip, localIds(), [0, 0, 0], 'keep').parts[0]!.group).toBe(s.groups[0]!.id);
  });

  it('takes a piece of an array out of the array', () => {
    const s = new Store();
    const p = s.addPart('2x4');
    s.setArray({ axis: 'y', count: 3, spacing: 16, mode: 'center' });
    const copy = s.parts.find((x) => x.arrayIndex === 2)!;
    const clip = packParts(s.parts, s.groups, [copy.id], getStock());
    expect(clip.parts[0]!.arrayIndex).toBeUndefined();
    expect(clip.parts[0]!.group).toBeUndefined();
    // The whole array comes along with its parameters.
    const whole = packParts(s.parts, s.groups, [p.id, ...s.parts.map((x) => x.id)], getStock());
    expect(whole.groups[0]!.array?.count).toBe(3);
  });

  it('unpacks with fresh ids, remapped groups, an offset and default names renumbered', () => {
    const s = new Store();
    s.replaceParts(sampleWorkbench());
    s.selectAll();
    s.groupSelected('Bench');
    const clip = packParts(s.parts, s.groups, s.selected, getStock());
    const ids = localIds();
    for (let i = 0; i < 100; i++) ids.part();
    const r = unpackClip(clip, ids, [10, 0, 0]);
    expect(r.groups).toHaveLength(1);
    expect(r.groups[0]!.id).toBe(1);
    expect(r.parts.every((p) => p.group === 1 && p.id > 100)).toBe(true);
    expect(r.parts.find((p) => p.name === 'Top')!.pos[0]).toBe(10);
    const plain = unpackClip(
      {
        version: 2,
        clip: true,
        parts: [{ ...clip.parts[1]!, id: 7, name: '2x4 7' }],
        groups: [],
        stock: [],
      },
      localIds(),
    );
    expect(plain.parts[0]!.name).toBe('2x4 1');
  });

  it('parses only a clip, and finds the stock a library lacks', () => {
    const clip = packParts(sampleWorkbench(), [], [1, 2], getStock());
    const back = parseClip(JSON.stringify(clip))!;
    expect(back.parts).toHaveLength(2);
    expect(parseClip(JSON.stringify({ version: 2, parts: [] }))).toBeNull();
    expect(parseClip('not json')).toBeNull();
    expect(parseClip(null)).toBeNull();
    const custom = { ...stockById('2x4'), id: 'oak' };
    expect(missingStock([custom, stockById('2x4')], getStock()).map((x) => x.id)).toEqual(['oak']);
  });
});

describe('Store.pasteClip', () => {
  it('pastes where the parts were, or standing at a point, as one undo step', () => {
    const s = new Store();
    s.replaceParts(sampleWorkbench());
    s.selectAll();
    const clip = s.clipSelection()!;
    const n = s.parts.length;
    const added = s.pasteClip(clip);
    expect(s.parts).toHaveLength(2 * n);
    expect(s.selected.size).toBe(n);
    expect(unionAABB(added)).toEqual(unionAABB(clip.parts));
    const at = s.pasteClip(clip, [100, 50, 10]);
    const b = unionAABB(at);
    expect((b.min[0] + b.max[0]) / 2).toBe(100);
    expect(b.min[2]).toBe(10);
    s.undo();
    s.undo();
    expect(s.parts).toHaveLength(n);
  });

  it('adds stock the clip uses that this model lacks', () => {
    const a = new Store();
    const oak = a.addStock('board');
    a.updateStock(oak.id, { name: 'Oak', w: 5.5 });
    const p = a.addPart(oak.id);
    a.select([p.id]);
    const clip = a.clipSelection()!;
    const b = new Store();
    b.resetStock();
    expect(getStock().some((x) => x.id === oak.id)).toBe(false);
    const [pasted] = b.pasteClip(clip);
    expect(stockById(pasted!.stock).name).toBe('Oak');
    expect(partAABB(pasted!).max[1] - partAABB(pasted!).min[1]).toBe(5.5);
  });

  it('duplicates keep their groups and their names', () => {
    const s = new Store();
    s.replaceParts(sampleWorkbench());
    s.selectAll();
    s.groupSelected('Bench');
    s.duplicateSelected([0, 30, 0]);
    expect(s.groups.map((g) => g.name)).toEqual(['Bench', 'Bench']);
    expect(s.parts.filter((p) => p.name === 'Top')).toHaveLength(2);
    expect(s.selectedParts().every((p) => p.group === 2)).toBe(true);
  });
});

describe('AssemblyLibrary', () => {
  it('saves, lists newest first with unique names, renames, removes and reloads', () => {
    const storage = fakeStorage();
    const lib = new AssemblyLibrary(storage);
    const clip = packParts(sampleWorkbench(), [], [1], getStock());
    const a = lib.save('Bench', clip);
    const b = lib.save('Bench', clip);
    expect(lib.list().map((x) => x.name)).toEqual(['Bench 2', 'Bench']);
    lib.rename(b.id, 'Sawhorse');
    const again = new AssemblyLibrary(storage);
    expect(again.list().map((x) => x.name)).toEqual(['Sawhorse', 'Bench']);
    again.remove(a.id);
    expect(new AssemblyLibrary(storage).list()).toHaveLength(1);
    expect(new AssemblyLibrary(null).list()).toEqual([]);
  });
});
