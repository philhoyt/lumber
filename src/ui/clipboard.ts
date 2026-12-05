/**
 * Copy and paste between projects. Ctrl+C puts the selection on the clipboard as a clip
 * and keeps a copy in the browser, for when the clipboard cannot be read back; Ctrl+V
 * pastes the clip where its parts were and grabs them, so they follow the mouse into
 * place. Another project in the same browser, or another tab, sees the same clip.
 */
import { parseClip } from '../clip';
import type { Store } from '../store';
import { toast } from './toast';

const KEY = 'lumber.clip';

const storage = (): Storage | null => (typeof window === 'undefined' ? null : window.localStorage);

export async function copySelection(store: Store): Promise<boolean> {
  const clip = store.clipSelection();
  if (!clip) return false;
  const text = JSON.stringify(clip);
  try {
    storage()?.setItem(KEY, text);
  } catch {
    /* best effort: the clipboard may still have it */
  }
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    /* no clipboard access: the browser copy serves */
  }
  const n = clip.parts.length;
  toast(`Copied ${n} part${n === 1 ? '' : 's'}. Ctrl+V pastes, here or in another project.`);
  return true;
}

/** Paste the clip on the clipboard, or the last one copied here, and start a grab. */
export async function pasteClip(store: Store, grab: () => void): Promise<boolean> {
  let text: string | null = null;
  try {
    text = await navigator.clipboard.readText();
  } catch {
    /* denied or unavailable: fall back to the browser copy */
  }
  const clip = parseClip(text) ?? parseClip(storage()?.getItem(KEY));
  if (!clip) {
    toast('Nothing to paste: select parts and press Ctrl+C first.');
    return false;
  }
  store.pasteClip(clip);
  grab();
  return true;
}
