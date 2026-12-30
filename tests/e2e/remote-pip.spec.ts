// Picture-in-picture with a plain TV remote (Android TV user agent; arrows, OK and Back only). It used to be a dead end: full
// screen needed Menu, the close button a mouse. Rules: web/src/lib/pipfocus.ts, docs/controller-ux.md.
import { expect, test, type Page } from '@playwright/test';
import { ANDROID_TV_UA, enterPip, expectFocus, expectFullScreen, holdAndroid, openTv, press, pressUntil, video } from './tv';
import { focusedKey, frames } from './util';

test.use({ userAgent: ANDROID_TV_UA });

const CARD = 'resume-SE2E3';
async function playFromHome(page: Page) {
  await expectFocus(page, 'hero-play');
  await pressUntil(page, 'ArrowDown', CARD);
  await press(page, 'Enter');
}
async function playFromSeries(page: Page) {
  await expectFocus(page, 'act-play');
  await expect(page.locator('[data-fkey="ep-SE2E3"]')).toBeVisible();
  await press(page, 'Enter');
}
const series = { cmds: [{ open: 'SHOW1' }] };

for (const [name, opts, play, back] of [
  ['Home', {}, playFromHome, CARD],
  ['a series page', series, playFromSeries, 'act-play'],
] as const) {
  test(`${name}: enter PiP, back to full screen, and Back returns to where playback started`, async ({ context, page }) => {
    const { blocked } = await openTv(context, page, opts);
    await play(page);
    await enterPip(page);
    await expect(page.locator('.pip-act')).toHaveText(['Full screen', 'Close video']);
    await expectFocus(page, 'pip-full', 'the way back to full screen has the focus');
    const before = await video(page);
    expect(before.src).toContain('/Videos/SE2E3/stream');
    await expect.poll(async () => (await video(page)).w, { message: 'the video sits in the corner' }).toBeLessThan(600);

    await press(page, 'Enter');
    await expectFullScreen(page);
    const after = await video(page);
    expect(after.src, 'the same playback goes on').toBe(before.src);
    expect(after.t).toBeGreaterThanOrEqual(before.t);
    await expect.poll(async () => (await video(page)).w).toBe(1920);

    await press(page, 'Escape'); // hides the controls
    await expect(page.locator('.player.ui')).toHaveCount(0);
    await press(page, 'Escape'); // leaves the player
    await expect(page.locator('.player')).toHaveCount(0);
    await expectFocus(page, back);
    expect(blocked).toEqual([]);
  });

  test(`${name}: enter PiP, browse, find the buttons again and close the video`, async ({ context, page }) => {
    await openTv(context, page, opts);
    await play(page);
    await enterPip(page);
    await expectFocus(page, 'pip-full');

    // Out of the buttons: back on the card / button playback started from. The video goes on.
    await press(page, 'ArrowUp');
    await expectFocus(page, back);
    await expect(page.locator('.pip-win')).toBeVisible();

    // Down through the page: every stop is a page element until nothing is left below, then the buttons.
    const seen = await pressUntil(page, 'ArrowDown', 'pip-full');
    expect(seen.length, `the rest of the page comes first: ${seen.join(' > ')}`).toBeGreaterThan(3);
    const last = seen.at(-2)!;
    await press(page, 'ArrowLeft');
    await expectFocus(page, last, 'Left returns to the card the buttons were entered from');
    await press(page, 'ArrowDown');
    await expectFocus(page, 'pip-full');
    await press(page, 'Escape');
    await expectFocus(page, last, 'so does Back');

    // Right: to the end of the row, then the buttons.
    const right = await pressUntil(page, 'ArrowRight', 'pip-full');
    const end = right.at(-2)!;
    await press(page, 'ArrowRight');
    await expectFocus(page, 'pip-close');
    await press(page, 'ArrowRight', 3);
    await press(page, 'ArrowDown', 3);
    await expectFocus(page, 'pip-close');
    await press(page, 'Enter');
    await expect(page.locator('.pip-win')).toHaveCount(0);
    expect((await video(page)).src, 'the video has stopped').toBeNull();
    await expectFocus(page, end, 'focus is back on the card');
    await expect
      .poll(() => page.evaluate(() => {
        const v = document.querySelector<HTMLElement>('.page.active [data-vscroll]')!;
        const t = v.firstElementChild as HTMLElement;
        return Number(t.dataset.ty || 0) <= Math.max(0, t.scrollHeight - v.clientHeight);
      }), { message: 'no empty space left at the end of the page' })
      .toBe(true);
    await press(page, 'ArrowLeft');
    expect(await focusedKey(page), 'and the page is alive').not.toBe(end);
  });
}

test('the buttons are reachable from Settings, Search and a movie grid', async ({ context, page }) => {
  await openTv(context, page);
  await playFromHome(page);
  await enterPip(page);
  await expectFocus(page, 'pip-full');
  await press(page, 'Escape');
  await pressUntil(page, 'ArrowUp', 'tab-home');
  for (const t of ['movies', 'shows', 'search', 'requests', 'downloads', 'settings']) {
    await pressUntil(page, 'ArrowRight', 'tab-' + t);
    await press(page, 'ArrowDown');
    await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest('.page.active'))).toBe(true);
    await frames(page);
    const from = await page.evaluate(() => (((window as any).__from = document.activeElement), true));
    expect(from).toBe(true);
    const seen = await pressUntil(page, 'ArrowRight', 'pip-full', 14);
    expect(seen.filter((k) => k?.startsWith('tab-')), 'without jumping up to the tab bar').toEqual([]);
    await press(page, 'ArrowUp');
    await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest('.page.active'))).toBe(true);
    await pressUntil(page, 'ArrowUp', 'tab-' + t);
  }
  await pressUntil(page, 'ArrowRight', 'pip-full', 4); // past the last tab
  await press(page, 'Escape');
  await expectFocus(page, 'tab-settings');
});

test('the focused element is never hidden behind the PiP window', async ({ context, page }) => {
  await openTv(context, page);
  await playFromHome(page);
  await enterPip(page);
  await expectFocus(page, 'pip-full');
  await press(page, 'ArrowUp');
  const covered = () =>
    page.evaluate(() => {
      const a = document.activeElement as HTMLElement;
      const w = document.querySelector('.pip-win')!.getBoundingClientRect();
      const r = (a.querySelector('.card-art') ?? a).getBoundingClientRect();
      return r.right > w.left + 1 && r.left < w.right && r.bottom > w.top + 1 && r.top < w.bottom ? a.dataset.fkey ?? a.textContent!.slice(0, 40) : null;
    });
  const check = async () => {
    await page.waitForTimeout(450); // the scroll animation
    expect(await covered()).toBeNull();
    const top = await page.evaluate(() => (document.activeElement!.querySelector('.card-art') ?? document.activeElement!).getBoundingClientRect().top);
    expect(top, 'and not pushed under the tab bar').toBeGreaterThan(70);
  };
  await pressUntil(page, 'ArrowDown', 'pip-full');
  await press(page, 'ArrowUp');
  await expectFocus(page, /^ls-/);
  for (let i = 0; i < 7; i++) {
    await check();
    await press(page, 'ArrowRight');
  }
  // Settings: rows wide enough to reach under the window.
  await press(page, 'Escape'); // leaves the row or the buttons
  await pressUntil(page, 'ArrowUp', 'tab-home');
  await pressUntil(page, 'ArrowRight', 'tab-settings');
  for (let i = 0; i < 14; i++) {
    await press(page, 'ArrowDown');
    await check();
  }
});

test('holding a key stops at the edge of the page instead of falling into the PiP window', async ({ context, page }) => {
  await openTv(context, page, series);
  await playFromSeries(page);
  await enterPip(page);
  await expectFocus(page, 'pip-full');
  await press(page, 'Escape');
  await expectFocus(page, 'act-play');
  await holdAndroid(page, 'ArrowDown', 2500);
  const inPage = () => page.evaluate(() => !!document.activeElement?.closest('.page.active .row .card'));
  expect(await inPage(), 'stopped on the last row').toBe(true);
  await press(page, 'ArrowDown'); // nothing below any more: a fresh press goes to the buttons
  await expectFocus(page, 'pip-full');
});

test('a dialog opened over PiP keeps the focus to itself', async ({ context, page }) => {
  await openTv(context, page);
  await playFromHome(page);
  await enterPip(page);
  await expectFocus(page, 'pip-full');
  await press(page, 'ArrowUp');
  await expectFocus(page, CARD);
  await holdAndroid(page, 'Enter', 900);
  await expect(page.locator('.dialog')).toBeVisible();
  for (const k of ['ArrowRight', 'ArrowDown', 'ArrowRight', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowRight'] as const) {
    await press(page, k);
    expect(await focusedKey(page)).toMatch(/^opt-/);
  }
  await press(page, 'Escape');
  await expectFocus(page, CARD);
  await expect(page.locator('.pip-win')).toBeVisible();
});

test('the video ends by itself in PiP: focus goes back to the page, or stays where it is', async ({ context, page }) => {
  const end = () => page.evaluate(() => document.getElementById('mock-video')!.dispatchEvent(new Event('ended')));
  await openTv(context, page, { cmds: [{ open: 'MOV3' }] });
  await expectFocus(page, 'act-play');
  await press(page, 'Enter');
  await enterPip(page);
  await expectFocus(page, 'pip-full');
  await end();
  await expect(page.locator('.pip-win')).toHaveCount(0);
  await expectFocus(page, 'act-play');

  await press(page, 'Enter');
  await enterPip(page);
  await expectFocus(page, 'pip-full');
  await press(page, 'ArrowUp');
  await press(page, 'ArrowRight');
  const at = await page.evaluateHandle(() => document.activeElement);
  await end();
  await expect(page.locator('.pip-win')).toHaveCount(0);
  await frames(page);
  expect(await page.evaluate((el) => document.activeElement === el, at)).toBe(true);
});

test('the next episode starts in PiP: focus stays on the same button, or on the page', async ({ context, page }) => {
  const end = () => page.evaluate(() => document.getElementById('mock-video')!.dispatchEvent(new Event('ended')));
  await openTv(context, page);
  await playFromHome(page);
  await enterPip(page);
  await expectFocus(page, 'pip-full');
  await press(page, 'ArrowRight');
  await expectFocus(page, 'pip-close');
  await end();
  await expect.poll(async () => (await video(page)).src).toContain('/Videos/SE2E4/stream');
  await expectFocus(page, 'pip-close');
  await press(page, 'Escape');
  await expectFocus(page, CARD);
  await expect(page.locator('.pip-sub')).toContainText('Episode 4');
  await page.waitForTimeout(500);
  await end();
  await expect.poll(async () => (await video(page)).src).toContain('/Videos/SE2E5/stream');
  await page.waitForTimeout(700);
  expect(await focusedKey(page), 'browsing is not interrupted').toBe(CARD);
});

test('hold OK (as the Android WebView reports it) opens the card menu; a tap still opens the card', async ({ context, page }) => {
  await openTv(context, page);
  await expectFocus(page, 'hero-play');
  await pressUntil(page, 'ArrowDown', /^lm-/);
  await holdAndroid(page, 'Enter', 900);
  await expect(page.locator('.dialog .opt').first()).toBeFocused();
  await expect(page.locator('.dialog')).toContainText('Open details');
  await press(page, 'Escape');
  await expectFocus(page, /^lm-/);
  await press(page, 'Enter');
  await expectFocus(page, 'act-play');
});
