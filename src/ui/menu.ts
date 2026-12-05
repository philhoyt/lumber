/**
 * The right-click menu: every action on the selection, or on empty space, with Lucide
 * icons and the key beside each item. One level of submenus for stock, align and views.
 */
import { groundOnGrid } from '../snap';
import {
  AlignHorizontalDistributeCenter,
  BookmarkPlus,
  AlignHorizontalJustifyStart,
  AlignHorizontalSpaceAround,
  ArrowDownToLine,
  BetweenHorizontalStart,
  Boxes,
  Camera,
  ChevronRight,
  Copy,
  createElement,
  Drill,
  Expand,
  Eye,
  EyeOff,
  FlipHorizontal2,
  Focus,
  Grid3x3,
  ListOrdered,
  Maximize,
  Move3d,
  PenLine,
  Plus,
  RotateCw,
  Ruler,
  SquareDashedMousePointer,
  Trash2,
  type IconNode,
  Ungroup,
} from 'lucide';
import type { SavedAssembly } from '../assemblyLibrary';
import type { AlignMode, Axis, AxisIndex, Vec3 } from '../model';
import type { MenuContext, ViewName } from '../scene';
import { getStock, type Stock } from '../stock';
import type { Store } from '../store';
import { addStock, recentStock } from './recent';
import { TEMPLATES, type TemplateSpec } from './templateDialog';

/** Opens the template dialog for a spec, to build the assembly standing at `at`. */
export type TemplateOpener = (spec: TemplateSpec, at: Vec3) => void;

/** Saved assemblies for the menus: the list, adding one standing at a point, saving the selection. */
export interface AssemblyMenu {
  saved(): readonly SavedAssembly[];
  add(a: SavedAssembly, at: Vec3): void;
  save(): void;
}

export interface MenuItem {
  label: string;
  key?: string;
  icon?: IconNode;
  action?: () => void;
  children?: MenuItem[];
}

/** What the menu needs from the scene. */
export interface MenuActions {
  beginArray(): void;
  blockBetween(): void;
  beginCenterBetween(mode?: 'center' | 'space'): void;
  beginGrab(): void;
  beginRotate(): void;
  beginSize(): void;
  duplicateAndGrab(): void;
  /** The camera, for the view items. */
  rig: { setView(name: ViewName): void; flipView(): void };
  toggleFasten(): void;
  toggleExplode(): void;
  toggleAssembly(): void;
}

const VIEWS: [ViewName, string, string][] = [
  ['iso', 'Iso', ''],
  ['top', 'Top', '7'],
  ['bottom', 'Bottom', 'Ctrl+7'],
  ['front', 'Front', '1'],
  ['back', 'Back', 'Ctrl+1'],
  ['right', 'Right', '3'],
  ['left', 'Left', 'Ctrl+3'],
  ['fit', 'Fit all', 'Home'],
  ['selected', 'Frame selected', '.'],
];
const MIRROR: [Axis, string][] = [
  ['x', 'Left-right'],
  ['y', 'Front-back'],
  ['z', 'Top-bottom'],
];
const ALIGN: [AxisIndex, AlignMode, string][] = [
  [0, 'min', 'Left'],
  [0, 'center', 'Center X'],
  [0, 'max', 'Right'],
  [1, 'min', 'Front'],
  [1, 'center', 'Center Y'],
  [1, 'max', 'Back'],
  [2, 'min', 'Bottom'],
  [2, 'center', 'Center Z'],
  [2, 'max', 'Top'],
];

/** Stock sorted the way a yard lists it: 1x boards, 2x lumber, 4x posts, then sheets. */
export function stockGroups(stocks: readonly Stock[]): { label: string; items: Stock[] }[] {
  const groups = new Map<string, { label: string; order: number; items: Stock[] }>();
  for (const s of stocks) {
    const m = s.reference ? null : /^(\d+)x/i.exec(s.name);
    const key = s.reference ? 'reference' : s.sheet ? 'sheets' : m ? m[1]! : 'other';
    if (!groups.has(key)) {
      const n = m ? Number(m[1]) : 0;
      const label = s.reference
        ? 'Reference'
        : s.sheet
          ? 'Sheets'
          : m
            ? `${m[1]}x ${n === 1 ? 'boards' : n >= 4 ? 'posts' : 'lumber'}`
            : 'Other';
      const order = s.reference ? 2e6 : s.sheet ? 1e6 : m ? n : 1e5;
      groups.set(key, { label, order, items: [] });
    }
    groups.get(key)!.items.push(s);
  }
  return [...groups.values()]
    .sort((a, b) => a.order - b.order)
    .map(({ label, items }) => ({ label, items }));
}

/** An item that adds one stock as a full piece resting on the floor at `ground`. */
function stockItem(s: Stock, ground: Vec3 | null, store: Store): MenuItem {
  return {
    label: s.name,
    action: () => {
      addStock(store, s.id, groundOnGrid(ground ?? [0, 0, 0], store.settings.grid));
    },
  };
}

/** The Assembly submenu: one item per template, each opening the dialog, then the saved ones. */
export function assemblyItem(
  ground: Vec3 | null,
  store: Store,
  open: TemplateOpener,
  saved?: AssemblyMenu,
): MenuItem {
  const at = () => groundOnGrid(ground ?? [0, 0, 0], store.settings.grid);
  const children: MenuItem[] = TEMPLATES.map((spec) => ({
    label: `${spec.label}…`,
    action: () => open(spec, at()),
  }));
  for (const a of saved?.saved() ?? [])
    children.push({ label: a.name, action: () => saved!.add(a, at()) });
  return { label: 'Assembly', icon: Boxes, children };
}

/**
 * The add-stock menu as sections: the stock used lately, then a submenu per group, then
 * the assembly templates when there is a way to ask for their sizes. Flat (one section)
 * when the stock list is short enough not to need grouping.
 */
export function stockSections(
  ground: Vec3 | null,
  store: Store,
  openTemplate?: TemplateOpener,
  saved?: AssemblyMenu,
): MenuItem[][] {
  const stocks = getStock();
  const byId = new Map(stocks.map((s) => [s.id, s]));
  const recent = recentStock()
    .map((id) => byId.get(id))
    .filter((s): s is Stock => !!s)
    .map((s) => stockItem(s, ground, store));
  const groups = stockGroups(stocks);
  const rest: MenuItem[] =
    groups.length > 1 && stocks.length > 8
      ? groups.map((g) => ({
          label: g.label,
          children: g.items.map((s) => stockItem(s, ground, store)),
        }))
      : stocks.map((s) => stockItem(s, ground, store));
  const sections = recent.length ? [recent, rest] : [rest];
  if (openTemplate) sections.push([assemblyItem(ground, store, openTemplate, saved)]);
  return sections;
}

/** The same, flattened for a submenu: recents first, then the groups. */
export function stockItems(
  ground: Vec3 | null,
  store: Store,
  openTemplate?: TemplateOpener,
  saved?: AssemblyMenu,
): MenuItem[] {
  return stockSections(ground, store, openTemplate, saved).flat();
}

/** The menu's sections for a right click, as lists separated by rules. */
export function buildMenu(
  ctx: MenuContext,
  store: Store,
  scene: MenuActions,
  openTemplate?: TemplateOpener,
  saved?: AssemblyMenu,
): MenuItem[][] {
  const hasSelection = store.selected.size > 0;
  const hidden = store.parts.some((p) => p.hidden);
  const addStock: MenuItem = {
    label: 'Add stock',
    icon: Plus,
    children: stockItems(ctx.ground, store, openTemplate, saved),
  };
  const views: MenuItem = {
    label: 'View',
    icon: Camera,
    children: [
      ...VIEWS.map(([name, label, key]) => ({
        label,
        key,
        action: () => scene.rig.setView(name),
      })),
      { label: 'Opposite side', key: '9', action: () => scene.rig.flipView() },
    ],
  };
  const exploded: MenuItem = {
    label: 'Exploded view',
    key: 'E',
    icon: Expand,
    action: () => scene.toggleExplode(),
  };
  const assembly: MenuItem = {
    label: 'Assembly steps',
    key: 'Shift+E',
    icon: ListOrdered,
    action: () => scene.toggleAssembly(),
  };
  const selectAll: MenuItem = {
    label: 'Select all',
    key: 'A',
    icon: SquareDashedMousePointer,
    action: () => store.selectAll(),
  };
  const showAll: MenuItem = {
    label: 'Show hidden',
    key: 'Alt+H',
    icon: Eye,
    action: () => store.unhideAll(),
  };

  const fasteners: MenuItem = {
    label: 'Fasteners',
    key: 'F',
    icon: Drill,
    action: () => scene.toggleFasten(),
  };
  if (!hasSelection) {
    const first: MenuItem[] = [addStock, selectAll, fasteners];
    if (hidden) first.push(showAll);
    return [
      first,
      [
        views,
        exploded,
        assembly,
        { label: 'Fit all', key: 'Home', icon: Maximize, action: () => scene.rig.setView('fit') },
      ],
    ];
  }

  const edit: MenuItem[] = [
    { label: 'Grab', key: 'G', icon: Move3d, action: () => scene.beginGrab() },
    { label: 'Rotate', key: 'R', icon: RotateCw, action: () => scene.beginRotate() },
    { label: 'Set length', key: 'S', icon: Ruler, action: () => scene.beginSize() },
    fasteners,
  ];
  const arrange: MenuItem[] = [
    { label: 'Duplicate', key: 'Shift+D', icon: Copy, action: () => scene.duplicateAndGrab() },
    {
      label: 'Array by dragging',
      key: 'Shift+R',
      icon: Grid3x3,
      action: () => scene.beginArray(),
    },
    { label: 'Drop', key: 'Alt+G', icon: ArrowDownToLine, action: () => store.dropSelected() },
    {
      label: 'Center between…',
      key: 'C',
      icon: AlignHorizontalSpaceAround,
      action: () => scene.beginCenterBetween('center'),
    },
    {
      label: 'Space evenly between…',
      key: 'Shift+C',
      icon: AlignHorizontalDistributeCenter,
      action: () => scene.beginCenterBetween('space'),
    },
    {
      label: 'Mirror',
      key: 'Ctrl+M',
      icon: FlipHorizontal2,
      children: MIRROR.map(([axis, label]) => ({
        label,
        key: axis.toUpperCase(),
        action: () => store.mirrorSelected(axis),
      })),
    },
  ];
  if (store.selected.size > 1)
    arrange.splice(2, 0, {
      label: 'Align',
      icon: AlignHorizontalJustifyStart,
      children: ALIGN.map(([axis, mode, label]) => ({
        label,
        action: () => store.alignSelected(axis, mode),
      })),
    });
  if (store.selected.size === 2)
    arrange.push({
      label: 'Block between',
      key: 'B',
      icon: BetweenHorizontalStart,
      action: () => scene.blockBetween(),
    });
  const grouping: MenuItem[] = [];
  if (store.selected.size > 1 && !store.selectedGroup())
    grouping.push({
      label: 'Group',
      key: 'Ctrl+G',
      icon: Boxes,
      action: () => store.groupSelected(),
    });
  if (store.selectedParts().some((p) => p.group !== undefined))
    grouping.push({
      label: 'Ungroup',
      key: 'Ctrl+Shift+G',
      icon: Ungroup,
      action: () => store.ungroupSelected(),
    });
  if (saved)
    grouping.push({
      label: 'Save as assembly…',
      icon: BookmarkPlus,
      action: () => saved.save(),
    });
  const visibility: MenuItem[] = [
    { label: 'Hide', key: 'H', icon: EyeOff, action: () => store.hideSelected() },
  ];
  if (hidden) visibility.push(showAll);
  visibility.push({
    label: 'Delete',
    key: 'X',
    icon: Trash2,
    action: () => store.deleteSelected(),
  });
  const sections = [edit, arrange];
  if (grouping.length) sections.push(grouping);
  return [...sections, visibility, [addStock, selectAll, views, exploded, assembly]];
}

/** A row in the Parts list: one part, or a group. */
export type ListTarget = { kind: 'part'; id: number } | { kind: 'group'; id: number };

/** What a Parts-list menu needs from the list itself. */
export interface ListActions {
  /** Start renaming the row in place. */
  rename(): void;
}

/**
 * The menu for a right click on a Parts-list row. The row is selected first (the list
 * does that), so the selection's own actions follow the list's: rename, frame in the
 * view, hide everything else, pick the whole group a part belongs to.
 */
export function buildListMenu(
  target: ListTarget,
  store: Store,
  scene: MenuActions,
  list: ListActions,
): MenuItem[][] {
  const rename: MenuItem = {
    label: 'Rename',
    key: 'F2',
    icon: PenLine,
    action: () => list.rename(),
  };
  const part = target.kind === 'part' ? store.partById(target.id) : undefined;
  if (part?.hidden) {
    return [
      [rename],
      [{ label: 'Show', icon: Eye, action: () => store.setHidden([part.id], false) }],
    ];
  }
  const own: MenuItem[] = [
    rename,
    { label: 'Frame in view', key: '.', icon: Focus, action: () => scene.rig.setView('selected') },
  ];
  const others = store.parts.filter((p) => !store.selected.has(p.id) && !p.hidden);
  if (others.length)
    own.push({
      label: 'Hide others',
      icon: EyeOff,
      action: () =>
        store.setHidden(
          others.map((p) => p.id),
          true,
        ),
    });
  if (part?.group !== undefined && !store.selectedGroup())
    own.push({
      label: 'Select its group',
      icon: Boxes,
      action: () => store.select(store.assemblyOf(part.id)),
    });
  // The selection's actions, without the scene-wide tail (add stock, views...).
  const ctx: MenuContext = { x: 0, y: 0, partId: part?.id ?? null, ground: null };
  return [own, ...buildMenu(ctx, store, scene).slice(0, -1)];
}

/** A title for the menu: the part's name, or how many parts are selected. */
export function menuTitle(store: Store): string {
  const n = store.selected.size;
  const g = store.selectedGroup();
  if (g) return `${g.name} · ${n} part${n === 1 ? '' : 's'}`;
  if (n === 1) return store.selectedParts()[0]!.name;
  if (n > 1) return `${n} parts`;
  return 'Scene';
}

/** Draws the menu, keeps it on screen, and closes it on an outside click or Escape. */
export class ContextMenu {
  private root: HTMLElement | null = null;
  /** Open submenus, outermost first. */
  private subs: HTMLElement[] = [];

  constructor() {
    document.addEventListener(
      'pointerdown',
      (e) => {
        if (
          this.root &&
          !this.root.contains(e.target as Node) &&
          !this.subs.some((s) => s.contains(e.target as Node))
        )
          this.close();
      },
      { capture: true },
    );
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'Escape' && this.root) {
          this.close();
          e.stopImmediatePropagation();
        }
      },
      { capture: true },
    );
    window.addEventListener('blur', () => this.close());
    window.addEventListener('resize', () => this.close());
  }

  get isOpen(): boolean {
    return this.root !== null;
  }

  open(x: number, y: number, title: string, sections: MenuItem[][]): void {
    this.close();
    const el = document.createElement('div');
    el.className = 'cmenu';
    el.setAttribute('role', 'menu');
    const t = document.createElement('div');
    t.className = 'title';
    t.textContent = title;
    el.appendChild(t);
    sections.forEach((items, i) => {
      if (i) el.appendChild(document.createElement('hr'));
      for (const item of items) el.appendChild(this.itemEl(item, 0));
    });
    document.body.appendChild(el);
    this.root = el;
    place(el, x, y);
  }

  close(): void {
    this.closeSub();
    this.root?.remove();
    this.root = null;
  }

  /** Close the submenus from `depth` on (all of them by default). */
  private closeSub(depth = 0): void {
    for (const s of this.subs.splice(depth)) s.remove();
    const panels = [this.root, ...this.subs].slice(depth);
    for (const p of panels)
      p?.querySelectorAll('.item.open').forEach((i) => i.classList.remove('open'));
  }

  /** An item at `depth` (0 in the root menu, 1 in its submenu, and so on). */
  private itemEl(item: MenuItem, depth: number): HTMLElement {
    const el = document.createElement('div');
    el.className = 'item';
    el.setAttribute('role', 'menuitem');
    el.tabIndex = 0;
    const ic = document.createElement('span');
    ic.className = 'ic';
    if (item.icon)
      ic.appendChild(createElement(item.icon, { width: 14, height: 14, 'stroke-width': 2 }));
    const lbl = document.createElement('span');
    lbl.className = 'lbl';
    lbl.textContent = item.label;
    el.append(ic, lbl);
    if (item.children) {
      const chev = document.createElement('span');
      chev.className = 'key';
      chev.appendChild(createElement(ChevronRight, { width: 14, height: 14 }));
      el.appendChild(chev);
      const openSub = () => {
        if (el.classList.contains('open')) return;
        this.closeSub(depth);
        el.classList.add('open');
        const sub = document.createElement('div');
        sub.className = 'cmenu sub';
        sub.setAttribute('role', 'menu');
        for (const c of item.children!) sub.appendChild(this.itemEl(c, depth + 1));
        document.body.appendChild(sub);
        this.subs.push(sub);
        const r = el.getBoundingClientRect();
        place(sub, r.right + 2, r.top - 4, r.left - 2);
      };
      el.addEventListener('mouseenter', openSub);
      el.addEventListener('click', openSub);
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === 'ArrowRight') openSub();
      });
    } else {
      if (item.key) {
        const k = document.createElement('span');
        k.className = 'key';
        k.textContent = item.key;
        el.appendChild(k);
      }
      el.addEventListener('mouseenter', () => this.closeSub(depth));
      const run = () => {
        this.close();
        item.action?.();
      };
      el.addEventListener('click', run);
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') run();
      });
    }
    return el;
  }
}

/** Put a fixed element at (x, y), flipped or shifted so it stays inside the window. */
function place(el: HTMLElement, x: number, y: number, flipX?: number): void {
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  const r = el.getBoundingClientRect();
  if (r.right > innerWidth - 8) {
    // A submenu flips to the left of its parent item; a root menu slides left.
    const left = flipX !== undefined ? flipX - r.width : innerWidth - 8 - r.width;
    el.style.left = `${Math.max(8, left)}px`;
  }
  if (r.bottom > innerHeight - 8) el.style.top = `${Math.max(8, innerHeight - 8 - r.height)}px`;
}
