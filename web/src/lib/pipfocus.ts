// Picture-in-picture with a TV remote: the D-pad's way to the buttons on the PiP window (components/PipWindow.tsx).
//
// The buttons are deliberately NOT `.focusable`: the window floats over the page, so to the spatial engine they would look
// like neighbours of whatever card is underneath, and moving through a row would fall into them. Fixed rules instead:
//  - entering PiP puts focus on "Full screen": the way back is on screen and one OK away;
//  - Up / Left / Back from the buttons = back to the page, on the element focus came from;
//  - Right or Down on the page, where nothing is left in that direction (end of a row, end of the page) = the buttons.
//    Only on a fresh press: holding the key down stops at the edge as always.
// So they can be reached from every page, and never by accident in the middle of one. While a dialog, sheet or panel is
// open ([data-scope]) they are out of reach, like the page under it.
// The window is opaque, so a page element that gets focus under it is scrolled up into view (clearOfPip). With a gamepad nothing here runs (Menu = full screen).
import { current, focusEl, focusFirst, focusKey, restoreIn, reveal, scopeRoot } from './focus';
import type { Dir } from './focus';
import type { ActionEvent } from './input';
import { onRemote } from './inputkind';
import { pip, setFocusOwner } from './router';

const buttons = () => Array.from(document.querySelectorAll<HTMLElement>('.pip-win:not(.leaving) .pip-act'));
/** The PiP button that has focus, if any. */
export const pipFocused = () => (document.activeElement?.closest<HTMLElement>('.pip-act') ?? null);

/** Page element focus came from (and its key, for when the page re-rendered meanwhile). */
let origin: { el: HTMLElement; key?: string } | null = null;
const pageEl = () => document.querySelector<HTMLElement>('.page.active');

// Opening a page or the player while a PiP button has focus: B there returns to the page element, not to the button.
setFocusOwner(() => (pipFocused() ? origin?.el ?? null : (document.activeElement as HTMLElement | null)));

/** Can the D-pad go to the PiP buttons right now? */
export const pipReachable = () => pip.peek() && onRemote() && scopeRoot() === document.body && buttons().length > 0;

export function focusPip(key?: string) {
  if (!pipReachable()) return false;
  const cur = current();
  if (cur) origin = { el: cur, key: cur.dataset.fkey };
  const all = buttons();
  return focusEl(all.find((b) => b.dataset.fkey === key) ?? all[0], { noReveal: true });
}

/** From the PiP buttons back to the page: the element focus came from, else the page's remembered / first one. */
export function leavePip() {
  const o = origin;
  const page = pageEl();
  const ok =
    (o?.el.isConnected && focusEl(o.el) && current() === o.el) ||
    (!!page && ((!!o?.key && focusKey(o.key, page)) || restoreIn(page.querySelector('[data-group]') ?? page) || focusFirst(page)));
  if (ok) clearOfPip();
  return ok;
}

/** Where `el` will be once the row / page scrolls that are still animating have arrived (lib/focus.ts keeps the targets). */
function settledRect(el: HTMLElement) {
  const r = el.getBoundingClientRect();
  const left = (sel: string, key: 'tx' | 'ty') => {
    const track = el.closest(sel)?.firstElementChild as HTMLElement | null | undefined;
    if (!track) return 0;
    const t = getComputedStyle(track).transform;
    const m = t && t !== 'none' ? new DOMMatrixReadOnly(t) : null;
    return -Number(track.dataset[key] || 0) - (m ? (key === 'tx' ? m.m41 : m.m42) : 0);
  };
  const dx = left('[data-hscroll]', 'tx');
  const dy = left('[data-vscroll]', 'ty');
  return { right: r.right + dx, bottom: r.bottom + dy };
}

/** The focused page element is (partly) under the PiP window: scroll the page until its row ends above the window. */
function clearOfPip() {
  const el = current();
  const win = document.querySelector<HTMLElement>('.pip-win:not(.leaving)');
  const v = el?.closest<HTMLElement>('.page [data-vscroll]');
  if (!pip.peek() || !el || !win || !v || !onRemote()) return;
  const w = win.getBoundingClientRect();
  const r = settledRect(el);
  if (r.right <= w.left || r.bottom <= w.top) return;
  const keep = v.dataset.marginbottom;
  v.dataset.marginbottom = String(v.getBoundingClientRect().bottom - w.top + 12); // reveal() keeps this much free below
  reveal(el);
  if (keep === undefined) delete v.dataset.marginbottom;
  else v.dataset.marginbottom = keep;
}

/**
 * Right / Down on the page (App.tsx, after the pages' own handlers): `move` as usual, and at the edge go to the PiP
 * buttons. Right at the edge otherwise falls back to the tab bar up on top ([data-lastresort]): the window is nearer.
 */
export function moveOrPip(dir: Dir, e: ActionEvent, move: (dir: Dir, quiet?: boolean) => boolean) {
  if ((dir !== 'right' && dir !== 'down') || e.repeat || !pipReachable()) {
    move(dir);
    return pip.peek() ? clearOfPip() : undefined;
  }
  const from = current();
  const wasInBar = !!from?.closest('[data-lastresort]');
  if (move(dir, true) && (wasInBar || !current()?.closest('[data-lastresort]'))) return clearOfPip();
  if (from && current() !== from) focusEl(from, { noReveal: true });
  focusPip();
}

/** Keys while a PiP button has focus (lib/pip.ts interceptor). true = consumed. */
export function pipKey(e: ActionEvent): boolean {
  const cur = pipFocused();
  if (!cur || scopeRoot() !== document.body) return false;
  const all = Array.from(document.querySelectorAll<HTMLElement>('.pip-act'));
  const i = all.indexOf(cur);
  switch (e.action) {
    case 'left':
    case 'right':
    case 'up':
    case 'down':
    case 'select':
    case 'back':
      if (e.repeat || !buttons().length) return true; // still held from the way in, or already growing to full screen
      if (e.action === 'select') cur.click();
      else if (e.action === 'right') focusEl(all[i + 1], { noReveal: true });
      else if (e.action === 'left' && i > 0) focusEl(all[i - 1], { noReveal: true });
      else if (e.action !== 'down') leavePip();
      return true;
  }
  return false;
}

/** The window is gone, and with it the extra room at the end of the page (pip.css): scroll back if the page used it. */
export function settlePage() {
  requestAnimationFrame(() => {
    const el = current();
    if (!pip.peek() && el?.closest('.page')) reveal(el);
  });
}

/** Just entered PiP: once the page has its focus back (App.tsx restores it after the player route is popped), take it over. */
export function claimPipFocus() {
  let raf = 0;
  let left = 30;
  let settled = 0;
  const tick = () => {
    raf = 0;
    if (!pip.peek() || !onRemote() || pipFocused()) return;
    // Two more frames after the page got it: its own initial-focus callbacks run then and would take it away again.
    if (current()) settled++;
    if (settled < 3 && --left > 0) raf = requestAnimationFrame(tick);
    else focusPip();
  };
  raf = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(raf);
}

/** The next episode starts in PiP: its new window takes focus over on the same button (null = focus was on the page). */
let handOver: string | null | undefined;
export const keepPipFocus = () => void (handOver = pipFocused()?.dataset.fkey ?? null);
/** undefined = no window before this one: PiP was just entered. */
export function takePipFocus() {
  const key = handOver;
  handOver = undefined;
  return key;
}
