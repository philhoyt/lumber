/**
 * The assembly template dialog: a short form (sizes, a count, a stock) with the
 * template's defaults filled in, OK builds the assembly at the point the add menu was
 * opened over. One dialog serves every template; the specs below say what each asks.
 */
import { X } from 'lucide';
import type { Vec3 } from '../model';
import type { Store } from '../store';
import { getStock, type Stock } from '../stock';
import {
  BOX_DEFAULTS,
  SHELF_DEFAULTS,
  WALL_DEFAULTS,
  sheetBox,
  shelfUnit,
  wallFrame,
  type IdSource,
  type TemplateResult,
} from '../templates';
import { fmt, parseLen } from '../units';
import { esc } from './dom';
import { icon } from './icons';

type FieldKind = 'len' | 'count' | 'board' | 'sheet';

interface FieldSpec {
  key: string;
  label: string;
  kind: FieldKind;
}

export interface TemplateSpec {
  /** The menu label. */
  label: string;
  fields: FieldSpec[];
  defaults: Record<string, number | string>;
  build(params: Record<string, number | string>, at: Vec3, ids: IdSource): TemplateResult;
}

const size = (key: string, label: string): FieldSpec => ({ key, label, kind: 'len' });

export const TEMPLATES: TemplateSpec[] = [
  {
    label: 'Wall frame',
    fields: [
      size('length', 'Length'),
      size('height', 'Height'),
      size('spacing', 'Stud spacing (o.c.)'),
      { key: 'stock', label: 'Lumber', kind: 'board' },
    ],
    defaults: { ...WALL_DEFAULTS },
    build: (p, at, ids) =>
      wallFrame(
        {
          length: p.length as number,
          height: p.height as number,
          spacing: p.spacing as number,
          stock: p.stock as string,
        },
        at,
        ids,
      ),
  },
  {
    label: 'Sheet box',
    fields: [
      size('width', 'Width'),
      size('depth', 'Depth'),
      size('height', 'Height'),
      { key: 'stock', label: 'Sheet', kind: 'sheet' },
    ],
    defaults: { ...BOX_DEFAULTS },
    build: (p, at, ids) =>
      sheetBox(
        {
          width: p.width as number,
          depth: p.depth as number,
          height: p.height as number,
          stock: p.stock as string,
        },
        at,
        ids,
      ),
  },
  {
    label: 'Shelf unit',
    fields: [
      size('width', 'Width'),
      size('depth', 'Depth'),
      size('height', 'Height'),
      { key: 'shelves', label: 'Shelves', kind: 'count' },
      { key: 'stock', label: 'Sheet', kind: 'sheet' },
    ],
    defaults: { ...SHELF_DEFAULTS },
    build: (p, at, ids) =>
      shelfUnit(
        {
          width: p.width as number,
          depth: p.depth as number,
          height: p.height as number,
          shelves: p.shelves as number,
          stock: p.stock as string,
        },
        at,
        ids,
      ),
  },
];

/** What each template was last built with, so the next one starts from there. */
const lastUsed = new Map<string, Record<string, number | string>>();

/** Read a form's values by the spec; null when a field does not parse. */
export function readParams(
  spec: TemplateSpec,
  value: (key: string) => string,
): Record<string, number | string> | null {
  const out: Record<string, number | string> = {};
  for (const f of spec.fields) {
    const raw = value(f.key);
    if (f.kind === 'board' || f.kind === 'sheet') {
      if (!getStock().some((s) => s.id === raw)) return null;
      out[f.key] = raw;
    } else if (f.kind === 'count') {
      const n = Math.round(Number(raw));
      if (!Number.isFinite(n) || n < 1 || n > 100) return null;
      out[f.key] = n;
    } else {
      const v = parseLen(raw);
      if (v === null || v <= 0) return null;
      out[f.key] = v;
    }
  }
  return out;
}

/** The stock a field may choose from: boards or sheets, never reference stand-ins. */
function choices(kind: 'board' | 'sheet'): Stock[] {
  return getStock().filter((s) => !s.reference && (kind === 'sheet') === !!s.sheet);
}

export class TemplateDialog {
  private dialog: HTMLDialogElement;
  private body: HTMLElement;
  private spec: TemplateSpec | null = null;
  private at: Vec3 = [0, 0, 0];

  constructor(
    host: HTMLElement,
    private store: Store,
  ) {
    this.dialog = document.createElement('dialog');
    this.dialog.className = 'stock-dlg tpl-dlg';
    this.dialog.innerHTML = `<form method="dialog"><div class="dlg-head"><h2 id="tplTitle"></h2><span class="spacer"></span><button type="button" class="icon ghost" id="tplClose" title="Close (Esc)"></button></div><div class="dlg-body"></div><div class="dlg-foot"><span class="muted" id="tplErr"></span><span class="spacer"></span><button type="button" class="ghost" id="tplCancel">Cancel</button><button type="submit" class="primary" id="tplOk">Add</button></div></form>`;
    host.appendChild(this.dialog);
    this.body = this.dialog.querySelector('.dlg-body')!;
    const close = this.dialog.querySelector<HTMLButtonElement>('#tplClose')!;
    close.appendChild(icon(X));
    close.onclick = () => this.dialog.close();
    this.dialog.querySelector<HTMLButtonElement>('#tplCancel')!.onclick = () => this.dialog.close();
    this.dialog.querySelector('form')!.addEventListener('submit', (e) => {
      if (!this.submit()) e.preventDefault();
    });
    this.dialog.addEventListener('click', (e) => {
      if (e.target === this.dialog) this.dialog.close();
    });
  }

  get open(): boolean {
    return this.dialog.open;
  }
  hide(): void {
    this.dialog.close();
  }

  /** Ask for a template's parameters, then build it standing on the floor at `at`. */
  show(spec: TemplateSpec, at: Vec3): void {
    this.spec = spec;
    this.at = at;
    this.dialog.querySelector('#tplTitle')!.textContent = spec.label;
    this.dialog.querySelector('#tplErr')!.textContent = '';
    const values = lastUsed.get(spec.label) ?? spec.defaults;
    let html = '<div class="tpl-form">';
    for (const f of spec.fields) {
      const v = values[f.key] ?? spec.defaults[f.key] ?? '';
      let input: string;
      if (f.kind === 'board' || f.kind === 'sheet') {
        const opts = choices(f.kind)
          .map(
            (s) =>
              `<option value="${esc(s.id)}"${s.id === v ? ' selected' : ''}>${esc(s.name)}</option>`,
          )
          .join('');
        input = `<select id="tpl-${f.key}">${opts}</select>`;
      } else if (f.kind === 'count') {
        input = `<input type="number" id="tpl-${f.key}" min="1" max="100" step="1" value="${String(v)}">`;
      } else {
        input = `<input type="text" class="len" id="tpl-${f.key}" value="${typeof v === 'number' ? fmt(v) : esc(v)}">`;
      }
      html += `<label for="tpl-${f.key}">${esc(f.label)}</label>${input}`;
    }
    html += '</div>';
    this.body.innerHTML = html;
    if (!this.dialog.open) this.dialog.showModal();
    const first = this.body.querySelector<HTMLInputElement>('input');
    first?.focus();
    first?.select();
  }

  /** Build from the form; false (and a note in the footer) when a field does not parse. */
  private submit(): boolean {
    const spec = this.spec;
    if (!spec) return true;
    const params = readParams(
      spec,
      (key) =>
        this.body.querySelector<HTMLInputElement | HTMLSelectElement>(`#tpl-${key}`)?.value ?? '',
    );
    if (!params) {
      this.dialog.querySelector('#tplErr')!.textContent =
        'Check the sizes: each must be a length above 0.';
      return false;
    }
    lastUsed.set(spec.label, params);
    const at = this.at;
    this.store.addAssembly((ids) => spec.build(params, at, ids));
    return true;
  }
}
