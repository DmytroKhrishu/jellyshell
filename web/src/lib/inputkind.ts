// What the user is holding: a game controller or a plain TV remote (D-pad, OK, Back and nothing else).
// The single source of truth for button hints ("Press A" / "Press OK") and for the remote-only controls (the buttons on the
// picture-in-picture window). Reactive: read inputKind.value / onRemote() while rendering and the hint follows the device.
//
//  - Xbox: always 'gamepad'.
//  - Android TV wrapper, other TV browsers (LG webOS, Samsung), html.mode-tv: 'remote' until a real controller is used
//    (Gamepad API press, or the key codes 195-218 some browsers turn it into). Plain arrows / Enter / Back switch back.
//  - Desktop and phone: always 'gamepad' = the texts they have always had.
import { computed, signal } from '@preact/signals';
import { isAndroidTV, isXbox, uiMode } from './mode';

export type InputKind = 'gamepad' | 'remote';

/** TV browsers with a pointer remote count as "desktop" for the layout (lib/mode.ts), but there is no controller either. */
const isTvBrowser = /Web0S|SMART-TV|SmartTV|HbbTV/i.test(navigator.userAgent);
const isTv = () => !isXbox && (isAndroidTV || isTvBrowser || uiMode.value === 'tv');

const lastUsed = signal<InputKind>('remote');
export const inputKind = computed<InputKind>(() => (isTv() ? lastUsed.value : 'gamepad'));
export const onRemote = () => inputKind.value === 'remote';

let padAt = -1e9;
/** A controller button or stick was used (lib/input.ts Gamepad API polling, or a 195-218 key below). */
export function noteGamepad() {
  padAt = performance.now();
  lastUsed.value = 'gamepad';
}

const REMOTE_KEYS = new Set([13, 27, 37, 38, 39, 40]);
// Window capture: runs before every key handler, so they already see the right kind.
addEventListener(
  'keydown',
  (e) => {
    if ((e as any).jsRemote) return; // typed by the phone remote (lib/remote.ts)
    if (e.keyCode >= 195 && e.keyCode <= 218) noteGamepad();
    // Some platforms report one controller press twice, as a pad button and as an arrow / Enter: the pad wins.
    else if (REMOTE_KEYS.has(e.keyCode) && performance.now() - padAt > 500) lastUsed.value = 'remote';
  },
  true,
);
