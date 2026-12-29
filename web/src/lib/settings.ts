import { signal, effect } from '@preact/signals';
import { isLang, setLang, t, tk } from './i18n';
import type { Lang } from './i18n';

export type HdrMode = 'off' | 'auto';
export interface Settings {
  uiLang: Lang; // interface language (lib/i18n); never taken from the browser locale
  hdr: HdrMode;
  matchFrameRate: boolean;
  audioLang: string; // '' = file default
  subLang: string; // 'off' | '' (forced/default only) | iso639-2
  reduceMotion: boolean;
  timeZone: string; // 'auto' = the page server's zone, else an IANA zone
  clock: '24h' | '12h';
  stillWatchingMin: number; // "Are you still watching?" idle limit for short items, 0 = off
  skipIntros: 'ask' | 'seen' | 'always'; // auto-skip intros: never / once the show's intro was watched once / always
  nextAutoplay: number; // Next Episode countdown in s once the credits start; 0 = off, -1 = wait for the end of the file
  creditsShelf: boolean; // movies: "More Like This" shelf while the end credits roll
}

const KEY = 'jellyshell.settings.v1';
const DEFAULTS: Settings = {
  uiLang: 'en',
  hdr: 'off',
  matchFrameRate: true,
  audioLang: '',
  subLang: 'off',
  reduceMotion: false,
  timeZone: 'auto',
  clock: '24h',
  stillWatchingMin: 60,
  skipIntros: 'seen',
  nextAutoplay: 5,
  creditsShelf: true,
};

function load(): Settings {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  } catch {
    return { ...DEFAULTS };
  }
}

export const settings = signal<Settings>(load());
effect(() => {
  localStorage.setItem(KEY, JSON.stringify(settings.value));
  document.documentElement.classList.toggle('reduce-motion', settings.value.reduceMotion);
  setLang(isLang(settings.value.uiLang) ? settings.value.uiLang : 'en');
});

export function updateSettings(p: Partial<Settings>) {
  settings.value = { ...settings.value, ...p };
}

/** Media languages offered for audio / subtitles (ISO 639-2/T). Names: `lang.*` messages. */
export const LANGS = ['eng', 'ukr', 'rus', 'ces', 'deu', 'fra', 'spa', 'ita', 'pol', 'jpn', 'kor'] as const;

export function langName(code?: string) {
  if (!code) return t('lang.unknown');
  const c = code === 'cze' ? 'ces' : code === 'ger' ? 'deu' : code === 'fre' ? 'fra' : code;
  const hit = LANGS.find((l) => l === c);
  return hit ? tk(`lang.${hit}`) : code.toUpperCase();
}
