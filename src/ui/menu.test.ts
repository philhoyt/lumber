import { describe, expect, it, vi } from 'vitest';
import { Store } from '../store';
import {
  buildListMenu,
  buildMenu,
  menuTitle,
  stockGroups,
  stockSections,
  type MenuActions,
} from './menu';
import { clearRecentStock, noteStockUsed } from './recent';
import { getStock } from '../stock';

const actions = (): MenuActions => ({
  beginArray: vi.fn(),
  beginCenterBetween: vi.fn(),
  blockBetween: vi.fn(),
  beginGrab: vi.fn(),
  beginRotate: vi.fn(),
  beginSize: vi.fn(),
  duplicateAndGrab: vi.fn(),
  rig: { setView: vi.fn(), flipView: vi.fn() },
  toggleFasten: vi.fn(),
  toggleExplode: vi.fn(),
  toggleAssembly: vi.fn(),
});
const labels = (sections: ReturnType<typeof buildMenu>) =>
  sections.map((s) => s.map((i) => i.label));

describe('buildMenu', () => {
  it('offers stock, select all and views on empty space', () => {
    const store = new Store();
    const m = buildMenu({ x: 0, y: 0, partId: null, ground: [10, 5, 0] }, store, actions());
    expect(labels(m)).toEqual([
      ['Add stock', 'Select all', 'Fasteners'],
      ['View', 'Exploded view', 'Assembly steps', 'Fit all'],
    ]);
    // Add stock holds the groups; the 2x group holds the 2x4.
    const stock = m[0]![0]!.children!;
    expect(stock.map((s) => s.label)).toContain('2x lumber');
    const twoBy = stock.find((s) => s.label === '2x lumber')!.children!;
    twoBy.find((s) => s.label === '2x4')!.action!();
    expect(store.parts).toHaveLength(1);
    expect(store.parts[0]!.pos[0]).toBe(10);
  });

  it('offers the transforms and edits for a selection', () => {
    const store = new Store();
    store.addPart('2x4');
    const a = actions();
    const m = buildMenu({ x: 0, y: 0, partId: 1, ground: null }, store, a);
    expect(labels(m)).toEqual([
      ['Grab', 'Rotate', 'Set length', 'Fasteners'],
      [
        'Duplicate',
        'Array by dragging',
        'Drop',
        'Center between…',
        'Space evenly between…',
        'Mirror',
      ],
      ['Hide', 'Delete'],
      ['Add stock', 'Select all', 'View', 'Exploded view', 'Assembly steps'],
    ]);
    m[0]![1]!.action!();
    expect(a.beginRotate).toHaveBeenCalled();
    expect(m[0]![0]!.key).toBe('G');
  });

  it('adds Align for several parts and Show hidden when something is hidden', () => {
    const store = new Store();
    store.addPart('2x4');
    store.addPart('2x4');
    store.selectAll();
    expect(
      labels(buildMenu({ x: 0, y: 0, partId: 1, ground: null }, store, actions()))[1],
    ).toContain('Align');
    store.select([1]);
    store.hideSelected();
    store.select([2]);
    const m = buildMenu({ x: 0, y: 0, partId: 2, ground: null }, store, actions());
    expect(labels(m)[2]).toEqual(['Hide', 'Show hidden', 'Delete']);
  });

  it('titles the menu by the selection', () => {
    const store = new Store();
    expect(menuTitle(store)).toBe('Scene');
    store.addPart('2x4');
    expect(menuTitle(store)).toBe('2x4 1');
    store.addPart('2x6');
    store.selectAll();
    expect(menuTitle(store)).toBe('2 parts');
  });
});

describe('buildListMenu', () => {
  const list = () => ({ rename: vi.fn() });
  it('leads with the row actions, then the selection actions, without the scene tail', () => {
    const store = new Store();
    store.addPart('2x4');
    store.addPart('2x4');
    store.select([1]);
    const l = list();
    const m = buildListMenu({ kind: 'part', id: 1 }, store, actions(), l);
    expect(labels(m)[0]).toEqual(['Rename', 'Frame in view', 'Hide others']);
    expect(labels(m).at(-1)).toEqual(['Hide', 'Delete']);
    expect(labels(m).flat()).not.toContain('Add stock');
    m[0]![0]!.action!();
    expect(l.rename).toHaveBeenCalled();
    m[0]![2]!.action!();
    expect(store.parts.map((p) => !!p.hidden)).toEqual([false, true]);
  });
  it('offers the group for a part inside one, and Ungroup for the group row', () => {
    const store = new Store();
    store.addPart('2x4');
    store.addPart('2x4');
    store.selectAll();
    const g = store.groupSelected()!;
    store.select([1]);
    const m = buildListMenu({ kind: 'part', id: 1 }, store, actions(), list());
    expect(labels(m)[0]).toContain('Select its group');
    m[0]!.find((i) => i.label === 'Select its group')!.action!();
    expect(store.selected.size).toBe(2);
    const gm = buildListMenu({ kind: 'group', id: g.id }, store, actions(), list());
    expect(labels(gm).flat()).toContain('Ungroup');
    expect(labels(gm)[0]).not.toContain('Select its group');
  });
  it('only renames or shows a hidden part', () => {
    const store = new Store();
    store.addPart('2x4');
    store.select([1]);
    store.hideSelected();
    const m = buildListMenu({ kind: 'part', id: 1 }, store, actions(), list());
    expect(labels(m)).toEqual([['Rename'], ['Show']]);
    m[1]![0]!.action!();
    expect(store.parts[0]!.hidden).toBeFalsy();
  });
});

describe('stockGroups and stockSections', () => {
  it('sorts stock into 1x, 2x, 4x and sheet groups', () => {
    const g = stockGroups(getStock());
    expect(g.map((x) => x.label)).toEqual([
      '1x boards',
      '2x lumber',
      '4x posts',
      'Sheets',
      'Reference',
    ]);
    expect(g[1]!.items.map((s) => s.id)).toContain('2x6');
    expect(g[3]!.items.every((s) => !!s.sheet)).toBe(true);
  });
  it('offers recent stock first, then a submenu per group', () => {
    clearRecentStock();
    const store = new Store();
    let sections = stockSections(null, store);
    expect(sections).toHaveLength(1);
    expect(sections[0]!.map((i) => i.label)).toEqual([
      '1x boards',
      '2x lumber',
      '4x posts',
      'Sheets',
      'Reference',
    ]);
    expect(sections[0]![1]!.children!.some((i) => i.label === '2x4')).toBe(true);
    noteStockUsed('2x6');
    noteStockUsed('ply34');
    sections = stockSections(null, store);
    expect(sections).toHaveLength(2);
    expect(sections[0]!.map((i) => i.label)).toEqual(['3/4" plywood', '2x6']);
    sections[0]![1]!.action!();
    expect(store.parts[0]!.stock).toBe('2x6');
    clearRecentStock();
  });
  it('ends with the Assembly submenu when a template opener is given', () => {
    clearRecentStock();
    const store = new Store();
    const open = vi.fn();
    const sections = stockSections([10, 4, 0], store, open);
    expect(sections).toHaveLength(2);
    const assembly = sections[1]![0]!;
    expect(assembly.label).toBe('Assembly');
    expect(assembly.children!.map((i) => i.label)).toEqual([
      'Wall frame…',
      'Sheet box…',
      'Shelf unit…',
    ]);
    assembly.children![1]!.action!();
    expect(open).toHaveBeenCalledWith(expect.objectContaining({ label: 'Sheet box' }), [10, 4, 0]);
    // The right-click menu's Add stock submenu carries it too.
    const m = buildMenu({ x: 0, y: 0, partId: null, ground: null }, store, actions(), open);
    store.addPart('2x4');
    const saved = {
      saved: () => [{ id: 'a', name: 'Sawhorse', clip: store.clipSelection()! }],
      add: vi.fn(),
      save: vi.fn(),
    };
    store.selectAll();
    const withSaved = buildMenu(
      { x: 0, y: 0, partId: 1, ground: [4, 4, 0] },
      store,
      actions(),
      open,
      saved,
    );
    const sub = stockSections([4, 4, 0], store, open, saved)[1]![0]!;
    expect(sub.children!.at(-1)!.label).toBe('Sawhorse');
    sub.children!.at(-1)!.action!();
    expect(saved.add).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Sawhorse' }),
      [4, 4, 0],
    );
    const saveItem = withSaved.flat().find((i) => i.label === 'Save as assembly…')!;
    saveItem.action!();
    expect(saved.save).toHaveBeenCalled();
    expect(m[0]![0]!.children!.at(-1)!.label).toBe('Assembly');
  });
});
