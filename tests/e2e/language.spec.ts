// Interface language (docs/i18n.md): English by default, switched in Settings and on the sign-in screen, live and kept.
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { JF, WEB, lockNetwork, pageServer } from './net';
import { authInit } from './mock-jellyfin';
import { NOW, mediaJellyfin, mediaPageServer } from './mock-media';

test.use({ locale: 'uk-UA' }); // the browser's own language must not matter

const APP = `${WEB}/?mode=tv&remote=e2e`;
async function open(context: BrowserContext, page: Page, cmds: unknown[], signedIn = true) {
  const cmd = pageServer(WEB, cmds);
  const urls: URL[] = [];
  const net = await lockNetwork(context, WEB, [
    (u, r) => (urls.push(u), u.pathname === '/api/cmd' || u.pathname === '/log' ? cmd(u, r) : undefined),
    mediaPageServer(WEB),
    mediaJellyfin(),
  ]);
  if (signedIn) await page.addInitScript(authInit, JF);
  await page.addInitScript((jf) => localStorage.setItem('jellyshell.server', jf), JF);
  await page.clock.setFixedTime(NOW);
  await page.goto(APP);
  return { ...net, urls };
}
const stored = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('jellyshell.settings.v1') || '{}').uiLang);
const htmlLang = (page: Page) => page.evaluate(() => document.documentElement.lang);
const focusedKey = (page: Page) => page.evaluate(() => (document.activeElement as HTMLElement | null)?.dataset.fkey);

test('Settings: switch to Українська with the D-pad, live, and still Ukrainian after a reload', async ({ context, page }) => {
  const { blocked } = await open(context, page, [{ tab: 'settings' }]);
  const row = page.locator('[data-fkey="set-uilang"]');
  await expect(row).toContainText('Language · Мова');
  await expect(row).toContainText('English');
  await expect(page.locator('.settings h1')).toHaveText('Settings');
  expect(await htmlLang(page)).toBe('en');
  await page.evaluate(() => ((window as unknown as { __same: boolean }).__same = true)); // gone if the page reloads

  await expect(page.locator('.set-row').first()).toBeFocused();
  for (let i = 0; i < 40 && (await focusedKey(page)) !== 'set-uilang'; i++) await page.keyboard.press('ArrowDown');
  await expect(row).toBeFocused();
  await page.keyboard.press('Enter');
  const options = page.locator('.dialog .opt');
  await expect(options).toHaveText(['English', 'Українська']);
  await expect(options.nth(0)).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(options.nth(1)).toBeFocused();
  await page.keyboard.press('Enter');

  await expect(page.locator('.settings h1')).toHaveText('Налаштування');
  await expect(row).toContainText('Українська');
  await expect(row).toBeFocused();
  await expect(page.locator('.tab').first()).toHaveText('Головна');
  expect(await htmlLang(page)).toBe('uk');
  expect(await stored(page)).toBe('uk');
  expect(await page.evaluate(() => (window as unknown as { __same?: boolean }).__same)).toBe(true);

  await page.reload();
  await expect(page.locator('.tab').first()).toHaveText('Головна');
  await expect(page.locator('.page.active .row-title, .page.active h2').first()).toHaveText('Продовжити перегляд');
  await expect(page.locator('.page.active .card').first()).toContainText('2 сезон, 3 серія');
  expect(await htmlLang(page)).toBe('uk');
  expect(blocked).toEqual([]);
});

test('Sign-in: the language switch is reachable with the D-pad and never takes the first focus', async ({ context, page }) => {
  const { blocked } = await open(context, page, [], false);
  await expect(page.locator('.login-panel')).toContainText('Quick Connect');
  expect(await htmlLang(page)).toBe('en');
  await expect.poll(() => focusedKey(page)).toBe('seg-qc');
  for (let i = 0; i < 8 && !(await focusedKey(page))?.startsWith('login-lang-'); i++) await page.keyboard.press('ArrowDown');
  expect(await focusedKey(page)).toMatch(/^login-lang-/);
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => focusedKey(page)).toBe('login-lang-uk');
  await page.keyboard.press('Enter');
  await expect(page.locator('.login-panel')).toContainText('Швидке підключення');
  expect(await focusedKey(page)).toBe('login-lang-uk');
  await page.reload();
  await expect(page.locator('.login-panel')).toContainText('Швидке підключення');
  await expect.poll(() => focusedKey(page)).toBe('seg-qc');
  expect(blocked).toEqual([]);
});

test('Seerr: `language` only goes where it means the language of the texts', async ({ context, page }) => {
  await page.addInitScript(() => localStorage.getItem('jellyshell.settings.v1') || localStorage.setItem('jellyshell.settings.v1', JSON.stringify({ uiLang: 'uk' })));
  const { urls, blocked } = await open(context, page, [{ tab: 'requests' }]);
  const row = (key: string) => page.locator(`.page.active [data-fkey^="${key}"]`).first();
  await expect(row('rq-trending-')).toBeVisible();
  await row('rq-movies-').focus();
  await expect.poll(() => urls.some((u) => /\/seerr\/movie\/60\d$/.test(u.pathname) && u.searchParams.get('language') === 'uk')).toBe(true); // card titles
  const q = (path: string) => urls.filter((u) => u.pathname === '/api/seerr' + path).map((u) => u.searchParams.get('language'));
  expect(q('/discover/trending')).toEqual(['uk']);
  expect(q('/discover/movies/upcoming')).toEqual(['uk']);
  expect(q('/discover/movies')).toEqual([null]); // there it would filter by original language
  expect(q('/discover/tv')).toEqual([null]);
  await expect(page.locator('body')).not.toContainText('WRONG LIST');
  expect(blocked).toEqual([]);
});

test('Dates and clock follow the language, the 12h / 24h setting and the time zone', async ({ context, page }) => {
  await page.addInitScript(() => localStorage.getItem('jellyshell.settings.v1') || localStorage.setItem('jellyshell.settings.v1', JSON.stringify({ uiLang: 'uk', clock: '12h', timeZone: 'America/New_York' })));
  await open(context, page, [{ tab: 'downloads' }]);
  await page.locator('[data-fkey="dl-sub-calendar"]').click();
  await expect(page.locator('.page.active')).toContainText('Вівторок, 29 грудня');
  await expect(page.locator('.page.active')).toContainText(/2:00\s*пп/); // 19:00 UTC, 12h
  await page.evaluate(() => localStorage.setItem('jellyshell.settings.v1', JSON.stringify({ ...JSON.parse(localStorage.getItem('jellyshell.settings.v1')!), clock: '24h' })));
  await page.reload();
  await expect(page.locator('.clock').first()).toHaveText('14:15');
});
