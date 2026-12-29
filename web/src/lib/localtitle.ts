// Localized titles for TMDB cards whose list can't be asked for in the interface language: /discover/movies and /discover/tv
// (there `language` filters by original language, see seerr.ts), "My Requests" and the franchise row (built by the page
// server in English). A card asks once it comes near the viewport; the title comes from the detail endpoint, which does take
// `language`. English never asks. At most 4 requests at a time, one per title, language and session.
import { signal } from '@preact/signals';
import { getDetail, titleOf } from './seerr';
import { lang } from './i18n';
import { log } from './log';

const cache = new Map<string, string>(); // "uk:movie:1726" -> title ('' = asked, keep the list's own title)
const queue: string[] = [];
const rev = signal(0);
let running = 0;

const keyOf = (type: string, id: number) => `${lang.value}:${type}:${id}`;

export function peekTitle(type: string, id: number): string | undefined {
  if (lang.value === 'en') return undefined;
  void rev.value; // subscribe
  return cache.get(keyOf(type, id)) || undefined;
}

export function wantTitle(type: string, id: number) {
  if (lang.value === 'en' || (type !== 'movie' && type !== 'tv')) return;
  const k = keyOf(type, id);
  if (cache.has(k)) return;
  cache.set(k, '');
  queue.push(k);
  pump();
}

function pump() {
  while (running < 4 && queue.length) {
    const k = queue.shift()!;
    const [l, type, id] = k.split(':');
    if (l !== lang.peek()) {
      cache.delete(k); // the language changed while it waited: ask again if it ever comes back
      continue;
    }
    running++;
    getDetail(type as 'movie' | 'tv', Number(id))
      .then(
        (d) => {
          cache.set(k, titleOf(d));
          rev.value++;
        },
        (e) => log('localized title failed', k, String(e?.message ?? e)),
      )
      .finally(() => {
        running--;
        pump();
      });
  }
}
