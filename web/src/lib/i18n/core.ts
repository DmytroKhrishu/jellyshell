// Tiny typed i18n core (docs/i18n.md). No library: English is the source of every message and its key set; the other
// dictionaries are typed against it, so a missing or extra key fails `tsc`.
//
//   t('settings.title')                    plain string
//   t('detail.endsAt', { time })           {time} placeholders, checked by the compiler
//   t('n.seasons', { n: 5 })               plural message: the form is picked from `n` (Intl.PluralRules)
//
// `lang` is a signal: a component that calls t() while rendering subscribes to it and re-renders when the language
// changes. So never compute a label once at module level: keep ids there and call t() while rendering.
// This file has no app imports (the phone remote and the node tests use it too).
import { signal } from '@preact/signals';

export type Lang = 'en' | 'uk';
/** Every interface language, written in its own language. */
export const UI_LANGS: [Lang, string][] = [
  ['en', 'English'],
  ['uk', 'Українська'],
];
export const isLang = (v: unknown): v is Lang => UI_LANGS.some(([l]) => l === v);

export const lang = signal<Lang>('en');

/** Switch the interface language now (the app persists it in lib/settings.ts, the phone remote in remote/i18n.ts). */
export function setLang(l: Lang) {
  lang.value = l;
  if (typeof document !== 'undefined') document.documentElement.lang = l;
}

// ---------------- message types ----------------
export interface PluralEn {
  one: string;
  other: string;
}
/** Ukrainian: 1, 21 сезон · 2-4 сезони · 0, 5-20 сезонів · 1,5 сезону. */
export interface PluralUk {
  one: string;
  few: string;
  many: string;
  other: string;
}
export type Source = Record<string, string | PluralEn>;
/** A full translation of `S`: the same keys, strings for strings, plural forms for plurals. */
export type Translation<S extends Source> = { readonly [K in keyof S]: S[K] extends string ? string : PluralUk };

type Names<S extends string> = S extends `${string}{${infer N}}${infer R}` ? N | Names<R> : never;
type Arg = string | number;
export type Args<M> = M extends string
  ? [Names<M>] extends [never]
    ? []
    : [params: { [K in Names<M>]: Arg }]
  : M extends { other: infer O extends string }
    ? [params: { n: number } & { [K in Exclude<Names<O>, 'n'>]: Arg }]
    : never;

const rules: Partial<Record<Lang, Intl.PluralRules>> = {};
export const pluralForm = (l: Lang, n: number) => (rules[l] ??= new Intl.PluralRules(l)).select(n);

/** Numbers get the language's decimal mark (23.976 / 23,976); strings go in as they are. */
const show = (v: Arg) => (typeof v === 'number' && lang.value === 'uk' ? String(v).replace('.', ',') : String(v));
export const fill = (msg: string, params?: Record<string, Arg>) => (params ? msg.replace(/\{(\w+)\}/g, (m, k) => (k in params ? show(params[k]) : m)) : msg);

export function makeT<const S extends Source>(en: S, uk: Translation<S>) {
  const dicts: Record<Lang, Record<string, string | PluralEn | PluralUk>> = { en, uk };
  return function t<K extends keyof S & string>(key: K, ...args: Args<S[K]>): string {
    const params = args[0] as Record<string, Arg> | undefined;
    const l = lang.value;
    const msg = dicts[l][key] ?? en[key];
    if (typeof msg === 'string') return fill(msg, params);
    const form = pluralForm(l, Number(params?.n)) as keyof PluralUk;
    return fill((msg as PluralUk)[form] ?? msg.other, params);
  };
}

// ---------------- small text helpers ----------------
/** Decimal number: "7.8" / "7,8". */
export const num = (n: number, digits: number) => (lang.value === 'uk' ? n.toFixed(digits).replace('.', ',') : n.toFixed(digits));
export const capFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const lowFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
