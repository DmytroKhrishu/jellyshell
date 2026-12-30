// Button hints follow what the user holds (web/src/lib/inputkind.ts): with a plain TV remote no controller button is ever named,
// in text, tooltips or icons; with a gamepad everything reads as before. Every screen is reached by remote.
import { expect, test, type Page } from '@playwright/test';
import { ANDROID_TV_UA, enterPip, expectFocus, expectFullScreen, holdAndroid, openTv, press, pressUntil } from './tv';
import { JF, WEB, type Handler } from './net';
import { film } from './mock-media';
import { focusedKey, frames } from './util';

test.use({ userAgent: ANDROID_TV_UA });

/** Visible texts, tooltips and labels that name a controller button, and the button glyphs. */
const gamepadHints = (page: Page) =>
  page.evaluate(() => {
    const BUTTON = /(^|[^\p{L}\d])([BXY]|LB|RB|LT|RT|Menu|View)(?![\p{L}\d])|(Press|Натисніть) A(?!\p{L})|(^|· )A (download|—)/u;
    const out: string[] = [];
    const shown = (el: Element | null) => !!el && (el as HTMLElement).checkVisibility({ visibilityProperty: true, opacityProperty: true });
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) if (n.nodeValue!.trim() && BUTTON.test(n.nodeValue!.trim()) && shown(n.parentElement)) out.push(n.nodeValue!.trim());
    for (const el of document.querySelectorAll('[title], [aria-label], [placeholder]'))
      for (const a of ['title', 'aria-label', 'placeholder']) if (BUTTON.test(el.getAttribute(a) ?? '') && shown(el)) out.push(`${a}: ${el.getAttribute(a)}`);
    for (const el of document.querySelectorAll('.lucide-menu, .lucide-copy, .lucide-gamepad-2, .pip-hint')) if (shown(el)) out.push('icon: ' + el.getAttribute('class'));
    return out;
  });
/** Texts fade in, and at opacity 0 the detector skips them: look once the page's animations are over. */
const settled = (page: Page) =>
  page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().iterations === Infinity || !(a.effect as KeyframeEffect | null)?.target?.closest('.page.active, .player, .dialog, .sf, .epp, .pip-win')), undefined, { timeout: 5000 });
const clean = async (page: Page, where: string) => {
  await settled(page);
  expect(await gamepadHints(page), where).toEqual([]);
};
/** The same detector on a gamepad screen: proves that `clean` would notice. */
const seen = async (page: Page, hint: RegExp) => {
  await settled(page);
  expect((await gamepadHints(page)).join(' | ')).toMatch(hint);
};

// A film whose credits (and the "More Like This" shelf) are on screen from the resume point.
const MIN = 600_000_000;
const credits = { ...film, Id: 'CRED', Name: 'Credits Film', RunTimeTicks: 41 * MIN, UserData: { PlaybackPositionTicks: 39 * MIN, PlayedPercentage: 95 }, Chapters: [] };
const extra: Handler[] = [
  (u, r) => (u.origin === JF && u.pathname === '/Items/CRED' ? { json: credits } : u.pathname.startsWith('/UserPlayedItems/') ? { json: { Played: r.method() === 'POST' } } : undefined),
  (u) => (u.origin === JF && u.pathname === '/MediaSegments/CRED' ? { json: { Items: [] } } : undefined),
];
/** The subtitle search takes a moment, so its waiting text is seen. */
const slow = (h: Handler, re: RegExp, delayMs: number): Handler => (u, r) => {
  const m = re.test(u.pathname) ? h(u, r) : undefined;
  return m && { ...m, delayMs };
};

const L = {
  en: { type: 'Press OK to type', wait: 'Back to cancel', confirm: 'Press OK again', foot: 'OK download · Back close', hold: 'Hold OK', shelf: 'Back to hide' },
  uk: { type: 'Натисніть OK, щоб ввести текст', wait: '«Назад» — скасувати', confirm: 'Натисніть OK ще раз', foot: 'OK — завантажити · «Назад» — закрити', hold: 'Утримуйте OK', shelf: '«Назад» — сховати' },
};

for (const lang of ['en', 'uk'] as const) {
  test(`${lang}: no controller hint on Home, Search, Requests, Settings with a remote`, async ({ context, page }) => {
    await openTv(context, page, { lang, query: '&sides=1' });
    await expectFocus(page, 'hero-play');
    await clean(page, 'Home');
    await pressUntil(page, 'ArrowUp', 'tab-home');
    await pressUntil(page, 'ArrowRight', 'tab-search');
    await expect(page.locator('.page.active')).toContainText(L[lang].type);
    await clean(page, 'Search');
    await pressUntil(page, 'ArrowRight', 'tab-requests');
    await expect(page.locator('.page.active .rq-row').first()).toBeVisible();
    await expect(page.locator('.rq-hint')).toContainText('Test');
    await clean(page, 'Requests');
    await pressUntil(page, 'ArrowRight', 'tab-settings');
    await expect(page.locator('[data-fkey="set-creditsshelf"]')).toContainText(L[lang].shelf);
    await expect(page.locator('[data-fkey="set-startside"]')).toBeVisible();
    await clean(page, 'Settings');
  });

  test(`${lang}: no controller hint on a series page; hold OK marks the season`, async ({ context, page }) => {
    const { writes } = await openTv(context, page, { lang, extra, cmds: [{ open: 'SHOW1' }] });
    await expectFocus(page, 'act-play');
    await clean(page, 'series page');
    await expect(page.locator('[data-fkey="ep-SE2E3"]')).toBeVisible();
    await pressUntil(page, 'ArrowDown', 'season-SE2');
    await expect(page.locator('.season-hint.on')).toContainText(L[lang].hold);
    await expect(page.locator('.season-hint')).toHaveCSS('opacity', '1');
    await clean(page, 'season hint');
    await holdAndroid(page, 'Enter', 900);
    await expect.poll(() => writes.filter((w) => w.includes('/UserPlayedItems/'))).toEqual(['POST /UserPlayedItems/SE2?userId=test-user']);
    await expectFocus(page, 'season-SE2');
    await press(page, 'Enter'); // a tap still goes to the season's episodes
    await expectFocus(page, /^ep-SE2E/);
    expect(writes.filter((w) => w.includes('/UserPlayedItems/'))).toHaveLength(1);
  });

  test(`${lang}: no controller hint in the player, its panels, the subtitle finder and PiP`, async ({ context, page }) => {
    const { mediaPageServer } = await import('./mock-media');
    await openTv(context, page, { lang, extra: [...extra, slow(mediaPageServer(WEB), /^\/api\/subs\/search\//, 1500)] });
    await expectFocus(page, 'hero-play');
    await pressUntil(page, 'ArrowDown', 'resume-SE2E3');
    await press(page, 'Enter');
    await expectFullScreen(page);
    await clean(page, 'player');

    await pressUntil(page, 'ArrowRight', 'p-episodes');
    await press(page, 'Enter');
    await expect(page.locator('.epp-item').first()).toBeVisible();
    await expectFocus(page, 'epp-SE2E3');
    await clean(page, 'episodes panel');
    await pressUntil(page, 'ArrowUp', /^epp-s-/); // the season pills are the remote's LB / RB
    await press(page, 'Escape');
    await expectFocus(page, 'p-episodes');

    await pressUntil(page, 'ArrowLeft', 'p-tracks');
    await press(page, 'Enter');
    await expect(page.locator('.dialog')).toBeVisible();
    await clean(page, 'Audio & Subtitles');
    await press(page, 'ArrowRight');
    await pressUntil(page, 'ArrowDown', 'opt-find');
    await press(page, 'Enter');
    await expect(page.locator('.sf-state-sub')).toContainText(L[lang].wait);
    await clean(page, 'subtitle finder, searching');
    await expect(page.locator('.sf-item').first()).toBeFocused();
    await expect(page.locator('.sf-foot')).toHaveText(L[lang].foot);
    await press(page, 'Enter');
    await expect(page.locator('.sf-confirm')).toContainText(L[lang].confirm);
    await clean(page, 'subtitle finder, confirm');
    await press(page, 'Escape');
    await press(page, 'Escape');
    await expect(page.locator('.sf')).toHaveCount(0);

    await pressUntil(page, 'ArrowRight', 'p-pip');
    await press(page, 'Enter');
    await expectFocus(page, 'pip-full');
    await clean(page, 'PiP over Home');
  });

  test(`${lang}: the credits shelf by remote: hold OK = details`, async ({ context, page }) => {
    await openTv(context, page, { lang, extra, cmds: [{ playId: 'CRED' }] });
    await expect(page.locator('.cshelf.on')).toBeVisible({ timeout: 15_000 });
    await expectFullScreen(page);
    await press(page, 'Escape'); // hide the controls
    await press(page, 'ArrowDown');
    await expectFocus(page, /^cs-/);
    await expect(page.locator('.cs-hint-in')).toContainText(L[lang].hold);
    await expect(page.locator('.cs-hint-in')).toHaveCSS('opacity', '1');
    await clean(page, 'credits shelf');
    await pressUntil(page, 'ArrowRight', /^cs-MOV/); // a film in the library (OK alone would play it)
    const id = (await focusedKey(page))!.slice(3);
    await holdAndroid(page, 'Enter', 900);
    await expect(page.locator('.player')).toHaveCount(0);
    await expectFocus(page, 'act-play');
    expect(await page.locator('.page.active [data-group^="detail-"]').getAttribute('data-group')).toBe('detail-' + id);
  });
}

// ---------- gamepad ----------
/** A controller the test can press: navigator.getGamepads() with one standard pad. */
const padInit = () => {
  const pad = { id: 'Test pad', index: 0, mapping: 'standard', connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
  (window as any).__pad = pad;
  navigator.getGamepads = () => [pad as unknown as Gamepad];
};
async function padPress(page: Page, button: number) {
  await page.evaluate((b) => void ((window as any).__pad.buttons[b].pressed = true), button);
  await frames(page);
  await page.evaluate((b) => void ((window as any).__pad.buttons[b].pressed = false), button);
  await frames(page);
}

test('hints and PiP controls switch live between remote and gamepad', async ({ context, page }) => {
  await page.addInitScript(padInit);
  await openTv(context, page, { cmds: [{ tab: 'search' }] });
  const hint = page.locator('.page.active .muted').first();
  await expect(hint).toHaveText('Press OK to type');
  await padPress(page, 13); // D-pad down on a controller
  await expect(hint).toHaveText('Press A to type · Y jumps here from anywhere on this tab');
  await page.waitForTimeout(600);
  await press(page, 'ArrowUp');
  await expect(hint).toHaveText('Press OK to type');
  await press(page, 'ArrowUp');
  await pressUntil(page, 'ArrowLeft', 'tab-home');
  await press(page, 'ArrowDown');
  await pressUntil(page, 'ArrowDown', 'resume-SE2E3');
  await press(page, 'Enter');
  await enterPip(page);
  await expectFocus(page, 'pip-full');
  await expect(page.locator('.pip-hint')).toHaveCount(0);
  await padPress(page, 6); // LT
  await expect(page.locator('.pip-hint')).toContainText('Full screen');
  await expect(page.locator('.pip-act')).toHaveCount(0);
  await expectFocus(page, 'resume-SE2E3', 'the buttons are gone: focus is back on the page');
  await padPress(page, 9); // Menu = full screen
  await expectFullScreen(page);
  await padPress(page, 9); // Menu = PiP; with a pad the page has the focus at once
  await expect(page.locator('.pip-win')).toBeVisible();
  await expectFocus(page, 'resume-SE2E3');
});

test('a browser that turns the controller into key codes 195-218 counts as a gamepad too', async ({ context, page }) => {
  await openTv(context, page, { cmds: [{ tab: 'search' }] });
  const hint = page.locator('.page.active .muted').first();
  await expect(hint).toHaveText('Press OK to type');
  await page.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: 203, which: 203, bubbles: true } as KeyboardEventInit)));
  await expect(hint).toContainText('Press A to type');
  await page.waitForTimeout(600);
  await press(page, 'ArrowDown');
  await expect(hint).toHaveText('Press OK to type');
});

test.describe('Xbox', () => {
  test.use({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; Xbox; Xbox Series X) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 Edg/130.0.0.0' });

  test('gamepad hints are what they always were, and the PiP window takes no focus', async ({ context, page }) => {
    await openTv(context, page, { extra, cmds: [{ open: 'SHOW1' }], query: '&sides=1' });
    const key = (keyCode: number) => page.evaluate((kc) => {
      for (const type of ['keydown', 'keyup']) document.dispatchEvent(new KeyboardEvent(type, { keyCode: kc, which: kc, bubbles: true, cancelable: true } as KeyboardEventInit));
    }, keyCode).then(() => frames(page));
    const until = async (kc: number, want: RegExp) => {
      for (let i = 0; i < 30 && !want.test((await focusedKey(page)) ?? ''); i++) await key(kc);
      expect(await focusedKey(page)).toMatch(want);
    };
    const [A, B, X, Y, RB, UP, DOWN, RIGHT, MENU] = [195, 196, 197, 198, 199, 203, 204, 206, 207];

    await expectFocus(page, 'act-play');
    await expect(page.locator('[data-fkey="ep-SE2E3"]')).toBeVisible();
    await until(DOWN, /^season-SE2$/);
    await expect(page.locator('.season-hint-key')).toHaveText('X');
    await seen(page, /(^| )X( |$)/);
    await until(DOWN, /^ep-/);
    await key(A);
    await expect(page.locator('html')).toHaveClass(/(^| )playing( |$)/, { timeout: 15_000 });
    await expect(page.locator('.pp-play')).toBeFocused();
    await expect(page.locator('.pip-btn')).toHaveAttribute('title', 'Picture in picture (Menu)');
    await until(RIGHT, /^p-episodes$/);
    await key(A);
    await expect(page.locator('.epp-hint')).toHaveText('LB / RB to change season');
    await seen(page, /LB \/ RB.*Picture in picture \(Menu\)/);
    await key(B);
    await key(X);
    await until(RIGHT, /^opt-(-1|3|4)$/);
    await until(DOWN, /^opt-find$/);
    await key(A);
    await expect(page.locator('.sf-item').first()).toBeFocused();
    await expect(page.locator('.sf-foot')).toHaveText('A download · B close · LT/RT page');
    await seen(page, /A download/);
    await key(A);
    await expect(page.locator('.sf-confirm')).toHaveText('Replaces the current file. Press A again to confirm');
    await seen(page, /Press A again/);
    await key(B);
    await key(B);

    await key(MENU);
    await expect(page.locator('.pip-hint')).toBeVisible();
    await expect(page.locator('.pip-hint .lucide-menu')).toBeVisible();
    await seen(page, /icon: .*lucide-menu/);
    await expect(page.locator('.pip-act')).toHaveCount(0);
    await expectFocus(page, /^ep-/);
    for (let i = 0; i < 12; i++) await key(DOWN);
    for (let i = 0; i < 12; i++) await key(RIGHT);
    expect(await page.evaluate(() => !!document.activeElement?.closest('.page.active')), 'the D-pad stays on the page').toBe(true);
    await key(MENU);
    await expectFullScreen(page);
    await key(MENU);
    await expect(page.locator('.pip-win')).toBeVisible();

    await key(Y);
    await expect(page.locator('.page.active .muted').first()).toHaveText('Press A to type · Y jumps here from anywhere on this tab');
    await seen(page, /Press A to type/);
    await key(UP); // out of the text field
    await key(RB);
    await expect(page.locator('.rq-hint')).toHaveText('Requesting as Test · Y jumps to search');
    await seen(page, /Y jumps to search/);
    await key(RB);
    await key(RB);
    await expect(page.locator('[data-fkey="set-creditsshelf"]')).toContainText('Down to browse, B to hide.');
    await expect(page.locator('[data-fkey="set-startside"]')).toContainText('View button');
    await seen(page, /B to hide.*View button/);
  });
});

test.describe('LG webOS', () => {
  test.use({ userAgent: 'Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 WebAppManager' });
  test('counts as a remote', async ({ context, page }) => {
    await openTv(context, page, { cmds: [{ tab: 'search' }] });
    await expect(page.locator('.page.active .muted').first()).toHaveText('Press OK to type');
  });
});

test.describe('desktop', () => {
  test.use({ userAgent: undefined });
  test('keeps its texts, also after arrow keys', async ({ context, page }) => {
    await openTv(context, page, { cmds: [{ tab: 'search' }], query: '&mode=desktop' });
    const hint = page.locator('.page.active .muted').first();
    await expect(hint).toContainText('Press A to type');
    await press(page, 'ArrowUp');
    await press(page, 'ArrowDown');
    await expect(hint).toContainText('Press A to type');
  });
});
