// The app as the Android TV wrapper runs it (user agent marker, no ?mode=), driven with what a plain TV remote sends:
// arrows, Enter (OK) and Escape (Back). Shared by remote-pip.spec.ts and remote-hints.spec.ts.
import { expect, type BrowserContext, type Page } from '@playwright/test';
import { JF, WEB, lockNetwork, pageServer, type Handler } from './net';
import { authInit } from './mock-jellyfin';
import { mediaJellyfin, mediaPageServer } from './mock-media';
import { streams } from './mock-stream';
import { focusedKey, frames } from './util';

export const ANDROID_TV_UA = 'Mozilla/5.0 (Linux; Android 14; MiTV-AYFR0 Build/UTT1; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.0.0 Mobile Safari/537.36 JellyShellTV/1.0.1';
export type RemoteKey = 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight' | 'Enter' | 'Escape';

export async function openTv(context: BrowserContext, page: Page, o: { cmds?: unknown[]; lang?: 'en' | 'uk'; extra?: Handler[]; query?: string } = {}) {
  const cmd = pageServer(WEB, o.cmds ?? []);
  const net = await lockNetwork(context, WEB, [
    (u, r) => (u.pathname === '/api/cmd' || u.pathname === '/log' ? cmd(u, r) : undefined),
    ...(o.extra ?? []),
    streams(),
    mediaPageServer(WEB),
    mediaJellyfin(),
  ]);
  await page.addInitScript(authInit, JF);
  await page.addInitScript((uiLang) => localStorage.getItem('jellyshell.settings.v1') || localStorage.setItem('jellyshell.settings.v1', JSON.stringify({ uiLang })), o.lang ?? 'en');
  await page.goto(`${WEB}/?remote=e2e${o.query ?? ''}`);
  return net;
}

/** One press, then the frames the app needs to move focus (a person is far slower). */
export async function press(page: Page, key: RemoteKey, times = 1) {
  for (let i = 0; i < times; i++) {
    await page.keyboard.press(key);
    await frames(page);
  }
}
/** Press `key` until the focused element's data-fkey matches; returns every key visited on the way. */
export async function pressUntil(page: Page, key: RemoteKey, want: string | RegExp, max = 30) {
  const seen: (string | null)[] = [];
  const ok = (k: string | null) => !!k && (typeof want === 'string' ? k === want : want.test(k));
  for (let i = 0; i <= max; i++) {
    const k = await focusedKey(page);
    seen.push(k);
    if (ok(k)) return seen;
    if (i < max) await press(page, key);
  }
  throw new Error(`${key} x${max} never reached ${want}; visited: ${seen.join(' > ')}`);
}
export const expectFocus = (page: Page, key: string | RegExp, message?: string) => expect.poll(() => focusedKey(page), { message }).toMatch(key instanceof RegExp ? key : new RegExp(`^${key}$`));

/** Playing full screen, controls up, focus on Play / Pause. */
export async function expectFullScreen(page: Page) {
  await expect(page.locator('html')).toHaveClass(/(^| )playing( |$)/, { timeout: 15_000 });
  await expect(page.locator('.player.ui')).toBeVisible();
  await expect(page.locator('.pip-win')).toHaveCount(0);
  await expect(page.locator('.pp-play')).toBeFocused();
}
/** From the full-screen player to PiP through its button, by remote. */
export async function enterPip(page: Page) {
  await expectFullScreen(page);
  await pressUntil(page, 'ArrowRight', 'p-pip');
  await press(page, 'Enter');
  await expect(page.locator('.pip-win')).toBeVisible();
}
export const video = (page: Page) => page.evaluate(() => {
  const v = document.getElementById('mock-video') as HTMLVideoElement;
  return { src: v.getAttribute('src'), t: v.currentTime, paused: v.paused, w: v.getBoundingClientRect().width };
});

/** Hold a key like Android's WebView reports it: a stream of keydowns with `repeat` FALSE, then one keyup. */
export async function holdAndroid(page: Page, key: 'Enter' | 'ArrowRight' | 'ArrowDown', ms: number) {
  const vk = { Enter: 13, ArrowRight: 39, ArrowDown: 40 }[key];
  const cdp = await page.context().newCDPSession(page);
  const send = (type: 'rawKeyDown' | 'keyUp') => cdp.send('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, autoRepeat: false });
  const t0 = Date.now();
  await send('rawKeyDown');
  await page.waitForTimeout(400);
  while (Date.now() - t0 < ms) {
    await send('rawKeyDown');
    await page.waitForTimeout(50);
  }
  await send('keyUp');
  await cdp.detach();
  await frames(page);
}
