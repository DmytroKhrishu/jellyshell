// Dictionaries and the t() core (docs/i18n.md). `tsc` already rejects a missing or extra key; these tests also cover what
// types can't see: empty texts, lost placeholders, plural forms, wrong letters, and hardcoded text left in the sources.
import { expect, test } from '@playwright/test';
import { en, errMsg, errText, lang, seasonName, t, uk } from '../../web/src/lib/i18n';
import { remoteEn, remoteUk } from '../../web/src/remote/i18n';
import { leftovers } from './leftovers.mjs';

type Msg = string | Record<string, string>;
const dicts: [string, Record<string, Msg>, Record<string, Msg>][] = [
  ['app', en, uk],
  ['phone remote', remoteEn, remoteUk],
];
const forms = (m: Msg) => (typeof m === 'string' ? [m] : Object.values(m));
const names = (s: string) => [...new Set([...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort();

test.afterEach(() => void (lang.value = 'en'));

for (const [name, src, dst] of dicts) {
  test(`${name}: uk has exactly the English keys`, () => {
    expect(Object.keys(dst).sort()).toEqual(Object.keys(src).sort());
  });
  test(`${name}: every text is filled in and keeps its placeholders`, () => {
    for (const [k, m] of Object.entries(src)) {
      const want = names(forms(m).at(-1)!);
      if (typeof m !== 'string') expect(Object.keys(dst[k]).sort(), k).toEqual(['few', 'many', 'one', 'other']);
      for (const f of forms(dst[k])) {
        expect(f.trim(), k).not.toBe('');
        expect(names(f), k).toEqual(want);
      }
    }
  });
  test(`${name}: Ukrainian spelling and typography`, () => {
    for (const [k, m] of Object.entries(dst))
      for (const f of forms(m)) {
        expect(f, `${k}: Russian letters`).not.toMatch(/[ыэъё]/i);
        expect(f, `${k}: straight quotes or apostrophe`).not.toMatch(/['"]/);
        expect(f, `${k}: Latin and Cyrillic letters mixed in one word`).not.toMatch(/[a-z][а-яіїєґ]|[а-яіїєґ][a-z]/i);
      }
  });
}

test('plural forms', () => {
  const s = (n: number) => t('n.seasons', { n });
  expect([1, 2, 5].map(s)).toEqual(['1 season', '2 seasons', '5 seasons']);
  lang.value = 'uk';
  expect([1, 2, 4, 5, 11, 12, 14, 21, 22, 25, 111, 0].map(s)).toEqual([
    '1 сезон', '2 сезони', '4 сезони', '5 сезонів', '11 сезонів', '12 сезонів', '14 сезонів', '21 сезон', '22 сезони', '25 сезонів', '111 сезонів', '0 сезонів',
  ]);
  expect(s(1.5)).toBe('1,5 сезону');
});

test('season names: only the server defaults are translated', () => {
  expect(seasonName('Season 3')).toBe('Season 3');
  lang.value = 'uk';
  expect(seasonName('Season 3')).toBe('Сезон 3');
  expect(seasonName('Specials')).toBe('Спецвипуски');
  expect(seasonName('Book One: Water')).toBe('Book One: Water');
});

test('server messages: known ones are translated, English and unknown ones stay as sent', () => {
  const dup = en['srv.reqDup'];
  expect(errText(new Error(dup))).toBe(dup);
  expect(errMsg('502 /api/seerr/me')).toBe('502 /api/seerr/me');
  lang.value = 'uk';
  expect(errText(new Error(dup))).toBe(uk['srv.reqDup']);
  expect(errMsg('502 /api/seerr/me')).toBe('Помилка сервера 502');
  expect(errMsg('something new')).toBe('Something new');
});

test('no hardcoded text left in web/src', () => {
  // Names and button letters that are the same in every language.
  const allowed = [
    'App.tsx: Dash',
    'components/ServerSetup.tsx: Jelly',
    'components/ServerSetup.tsx: JellyShell',
    'components/ServerSetup.tsx: Shell',
    'lib/bridge.ts: Default',
    'pages/Login.tsx: Jelly',
    'pages/Login.tsx: Jellyfin',
    'pages/Login.tsx: Shell',
    'pages/Player.tsx: HLS',
    'pages/Settings.tsx: Dash',
    'pages/Settings.tsx: English',
    'pages/Settings.tsx: HDR',
    'pages/Settings.tsx: JellyShell …',
    'pages/Tmdb.tsx: IMDb',
    'remote/main.tsx: LB',
    'remote/main.tsx: LT',
    'remote/main.tsx: OK',
    'remote/main.tsx: RB',
    'remote/main.tsx: RT',
  ];
  expect([...new Set(leftovers().map((x: { file: string; text: string }) => `${x.file}: ${x.text}`))].sort()).toEqual(allowed);
});
