/**
 * Saved assemblies: clips kept by name in the browser, for the palette and the add
 * menus to put into any project. A sawhorse, a cabinet box, a bench you build often.
 * Storage is injected so tests use a fake; the app passes localStorage.
 */
import { parseClip, type Clip } from './clip';
import type { StorageLike } from './projects';

export interface SavedAssembly {
  id: string;
  name: string;
  clip: Clip;
}

const KEY = 'lumber.assemblies';

export class AssemblyLibrary {
  private items: SavedAssembly[] = [];
  private listeners = new Set<() => void>();

  constructor(private readonly storage: StorageLike | null) {
    this.load();
  }

  private load(): void {
    try {
      const v = JSON.parse(this.storage?.getItem(KEY) ?? '[]') as unknown;
      if (!Array.isArray(v)) return;
      for (const e of v as unknown[]) {
        if (!e || typeof e !== 'object') continue;
        const o = e as Partial<SavedAssembly>;
        const clip = parseClip(JSON.stringify(o.clip));
        if (typeof o.id === 'string' && typeof o.name === 'string' && clip)
          this.items.push({ id: o.id, name: o.name, clip });
      }
    } catch {
      this.items = [];
    }
  }

  private write(): void {
    try {
      this.storage?.setItem(KEY, JSON.stringify(this.items));
    } catch {
      /* best effort: the list lives on in memory */
    }
    for (const fn of this.listeners) fn();
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  list(): readonly SavedAssembly[] {
    return this.items;
  }

  byId(id: string): SavedAssembly | undefined {
    return this.items.find((a) => a.id === id);
  }

  /** Keep a clip under a name, made unique with a number when taken. Newest first. */
  save(name: string, clip: Clip): SavedAssembly {
    const base = name.trim() || 'Assembly';
    const taken = new Set(this.items.map((a) => a.name.toLowerCase()));
    let unique = base;
    for (let n = 2; taken.has(unique.toLowerCase()); n++) unique = `${base} ${n}`;
    const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const a: SavedAssembly = { id, name: unique, clip };
    this.items.unshift(a);
    this.write();
    return a;
  }

  rename(id: string, name: string): void {
    const a = this.byId(id);
    if (!a || !name.trim()) return;
    a.name = name.trim();
    this.write();
  }

  remove(id: string): void {
    const n = this.items.length;
    this.items = this.items.filter((a) => a.id !== id);
    if (this.items.length !== n) this.write();
  }
}
