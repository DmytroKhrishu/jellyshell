// The app's t() (docs/i18n.md). English is the source, `uk` is a complete dictionary, checked by the compiler.
// No app imports here: lib/settings.ts and the node tests use it.
import { capFirst, lang, makeT } from './core';
import { en } from './en';
import { uk } from './uk';

export { capFirst, isLang, lang, lowFirst, num, setLang, UI_LANGS } from './core';
export type { Lang } from './core';
export { en, uk };

export const t = makeT(en, uk);
const raw = t as unknown as (key: string, params?: Record<string, string>) => string; // for keys only known at run time

/** Keys of plain messages (no params): safe to look up from data with tk(). */
export type PlainKey = { [K in keyof typeof en]: (typeof en)[K] extends string ? ((typeof en)[K] extends `${string}{${string}` ? never : K) : never }[keyof typeof en];
/** t() for a key held in a variable (option lists, icons, tabs). */
export const tk = (key: PlainKey) => raw(key);
/** Message for an id that comes from data ("job.Director"), or undefined when there is none. */
export const tOpt = (key: string): string | undefined => (Object.hasOwn(en, key) ? raw(key) : undefined);

/** "Season 3" / "Specials" as Jellyfin names them by default. Real season names stay as the server has them. */
export function seasonName(name: string | null | undefined): string {
  if (!name || lang.value === 'en') return name ?? '';
  const m = /^Season (\d+)$/.exec(name);
  return m ? t('season.name', { n: m[1] }) : name === 'Specials' ? t('season.specials') : name;
}

// ---------- errors ----------
// Messages from the page server, the player and the shell arrive as English text. English shows them untouched; other
// languages look the known ones up by that text (the `srv.*` messages) and show unknown ones as they are.
let patterns: { key: string; re: RegExp; names: string[] }[] | null = null;
function known() {
  return (patterns ??= Object.entries(en)
    .filter(([k]) => k.startsWith('srv.'))
    .map(([key, msg]) => {
      const names: string[] = [];
      const src = (msg as string)
        .split(/\{(\w+)\}/)
        .map((p, i) => (i % 2 ? (names.push(p), '(.+)') : p.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')))
        .join('');
      return { key, re: new RegExp(`^${src}$`, 'i'), names };
    }));
}

/** Text of an error (or a server message) in the interface language, to follow a colon: "…: {err}". */
export function errText(e: unknown): string {
  const msg = typeof e === 'string' ? e : String((e as { message?: unknown } | null)?.message ?? e);
  if (lang.value === 'en') return msg;
  const http = /^(?:HTTP )?([1-5]\d\d)(?: .*)?$/.exec(msg); // "502 /api/…" (page server), "404 Not Found /Items/…" (Jellyfin)
  if (http) return t('srv.http', { code: http[1] });
  if (/^(NetworkError when attempting|Load failed$|The network connection was lost)/.test(msg)) return t('srv.fetch');
  for (const { key, re, names } of known()) {
    const m = re.exec(msg);
    if (m) return raw(key, Object.fromEntries(names.map((n, i) => [n, m[i + 1]])));
  }
  return msg;
}
/** The same, as a sentence of its own. */
export const errMsg = (e: unknown) => (lang.value === 'en' ? errText(e) : capFirst(errText(e)));
