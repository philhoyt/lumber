/**
 * A clip: parts and the groups they fill, lifted out of a model to put into this one or
 * another (the clipboard, a saved assembly, a duplicate). It carries the stock the parts
 * use, so a paste into a project without that stock adds it. The ids inside a clip are
 * the ones the parts had; `unpackClip` hands out fresh ones. Pure: the store packs and
 * unpacks, the UI moves the text around.
 */
import { parseDocument } from './document';
import { partName, type Group, type Part, type Quat, type Vec3 } from './model';
import type { Stock } from './stock';
import type { IdSource } from './templates';

export interface Clip {
  version: 2;
  clip: true;
  parts: Part[];
  groups: Group[];
  stock: Stock[];
}

/** A plain-data copy, so a clip shares nothing with the model it came from. */
const deep = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** The groups inside `id`, itself included. */
function groupsWithin(groups: readonly Group[], id: number): Set<number> {
  const ids = new Set<number>([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const g of groups)
      if (g.parent !== undefined && ids.has(g.parent) && !ids.has(g.id)) {
        ids.add(g.id);
        grew = true;
      }
  }
  return ids;
}

/**
 * Lift the parts with these ids out of a model: the parts, every group whose parts (down
 * through nested groups) are all among them, and the stock they use. A part taken out
 * of an array group on its own leaves the array (inside it the copy would be swept away
 * or double the run) for the group around it; a group whose parent is left behind becomes
 * a top-level group. A part keeps the id of a group left behind: `unpackClip` decides
 * whether that still means anything.
 */
export function packParts(
  parts: readonly Part[],
  groups: readonly Group[],
  ids: Iterable<number>,
  stock: readonly Stock[],
): Clip {
  const selected = new Set(ids);
  const list = parts.filter((p) => selected.has(p.id));
  const whole = groups.filter((g) => {
    const within = groupsWithin(groups, g.id);
    const members = parts.filter((p) => p.group !== undefined && within.has(p.group));
    return members.length > 0 && members.every((p) => selected.has(p.id));
  });
  const wholeIds = new Set(whole.map((g) => g.id));
  const outGroups = whole.map((g) => {
    const c: Group = { id: g.id, name: g.name };
    if (g.array) c.array = { ...g.array };
    if (g.parent !== undefined && wholeIds.has(g.parent)) c.parent = g.parent;
    return c;
  });
  const outParts = list.map((p) => {
    const c = deep(p);
    const g = p.group === undefined ? undefined : groups.find((x) => x.id === p.group);
    if (g?.array && !wholeIds.has(g.id)) {
      if (g.parent === undefined) delete c.group;
      else c.group = g.parent;
      delete c.arrayIndex;
    }
    return c;
  });
  const used = new Set(outParts.map((p) => p.stock));
  return {
    version: 2,
    clip: true,
    parts: outParts,
    groups: outGroups,
    stock: deep(stock.filter((s) => used.has(s.id))),
  };
}

/**
 * The clip's parts and groups with fresh ids from `ids`, moved by `offset`. A part named
 * by default (its stock and old id) is named for its new id; any other name is kept. A
 * part in a group the clip does not carry keeps that group when `foreign` is 'keep' (a
 * duplicate joins the group its original is in) and leaves it when 'drop' (a paste from
 * elsewhere, where the id means nothing).
 */
export function unpackClip(
  clip: Clip,
  ids: IdSource,
  offset: Vec3 = [0, 0, 0],
  foreign: 'keep' | 'drop' = 'drop',
): { parts: Part[]; groups: Group[] } {
  const groupMap = new Map<number, number>();
  for (const g of clip.groups) groupMap.set(g.id, ids.group());
  const groups = clip.groups.map((g) => {
    const c: Group = { id: groupMap.get(g.id)!, name: g.name };
    if (g.array) c.array = { ...g.array };
    const parent = g.parent === undefined ? undefined : groupMap.get(g.parent);
    if (parent !== undefined) c.parent = parent;
    return c;
  });
  const parts = clip.parts.map((p) => {
    const c = deep(p);
    const id = ids.part();
    if (c.name === partName(c.stock, c.id)) c.name = partName(c.stock, id);
    c.id = id;
    c.pos = [p.pos[0] + offset[0], p.pos[1] + offset[1], p.pos[2] + offset[2]];
    c.q = [...p.q] as Quat;
    const g = p.group === undefined ? undefined : groupMap.get(p.group);
    if (g !== undefined) c.group = g;
    else if (foreign === 'drop') delete c.group;
    return c;
  });
  return { parts, groups };
}

/** The clip's stock that a library lacks, to add before its parts go in. */
export function missingStock(clipStock: readonly Stock[], current: readonly Stock[]): Stock[] {
  const known = new Set(current.map((s) => s.id));
  return clipStock.filter((s) => !known.has(s.id));
}

/** A clip from text, or null for anything else (a share link, prose, a whole project). */
export function parseClip(text: string | null | undefined): Clip | null {
  if (!text) return null;
  let o: unknown;
  try {
    o = JSON.parse(text);
  } catch {
    return null;
  }
  if (!o || typeof o !== 'object' || (o as { clip?: unknown }).clip !== true) return null;
  const doc = parseDocument(o);
  if (!doc?.parts.length) return null;
  return {
    version: 2,
    clip: true,
    parts: doc.parts,
    groups: doc.groups ?? [],
    stock: doc.stock ?? [],
  };
}
