// Seerr + downloads client. Everything goes through the page server proxy (web-poc/arr_proxy.py);
// the browser only sends its Jellyfin token, which the server verifies and maps to the Seerr user.
import { auth, fmtHm } from './jellyfin';
import { noPageServer } from './uisource';
import { errText, lang, num, t, tk } from './i18n';

export class ProxyError extends Error {
  constructor(public status: number, msg: string) {
    super(msg);
  }
}

export async function call<T>(path: string, init: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  if (noPageServer()) throw new ProxyError(503, 'Requests need your home server'); // bundled: no fetch at all
  const a = auth.value;
  const res = await fetch(path.replace(/^\//, ''), { // page-relative: works under /jellyshell/ too
    method: init.method ?? (init.body !== undefined ? 'POST' : 'GET'),
    headers: {
      'X-Jellyfin-Token': a?.token ?? '',
      'X-Jellyfin-User': a?.userId ?? '',
      ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    signal: init.signal,
  });
  const txt = await res.text();
  let data: any = null;
  try {
    data = txt ? JSON.parse(txt) : null;
  } catch {
    /* non-JSON */
  }
  if (!res.ok) throw new ProxyError(res.status, data?.error || `${res.status} ${path}`);
  return data as T;
}

// ---------------- types ----------------
/** Seerr MediaStatus */
export const MS = { UNKNOWN: 1, PENDING: 2, PROCESSING: 3, PARTIAL: 4, AVAILABLE: 5, BLOCKLISTED: 6, DELETED: 7 } as const;
/** Seerr MediaRequestStatus */
export const RS = { PENDING: 1, APPROVED: 2, DECLINED: 3, FAILED: 4, COMPLETED: 5 } as const;

export interface MediaInfo {
  id?: number;
  status?: number;
  jellyfinMediaId?: string | null;
  requests?: { id: number; status: number; requestedBy?: { id: number; displayName?: string }; seasons?: { seasonNumber: number }[] }[];
  seasons?: { seasonNumber: number; status: number }[];
  downloadStatus?: unknown[];
}

export interface SItem {
  id: number; // tmdb id
  mediaType: 'movie' | 'tv' | 'person' | string;
  title?: string;
  name?: string;
  overview?: string;
  posterPath?: string | null;
  backdropPath?: string | null;
  releaseDate?: string;
  firstAirDate?: string;
  voteAverage?: number;
  mediaInfo?: MediaInfo;
  /** The list this came from has English titles only: the card looks the localized one up (lib/localtitle.ts). */
  enTitle?: boolean;
}

export interface SDetail extends SItem {
  genres?: { id: number; name: string }[];
  runtime?: number;
  episodeRunTime?: number[];
  numberOfSeasons?: number;
  numberOfEpisodes?: number;
  seasons?: { seasonNumber: number; episodeCount: number; name: string; airDate?: string | null; posterPath?: string | null }[];
  tagline?: string;
  status?: string;
  contentRatings?: { results?: { iso_3166_1: string; rating: string }[] };
  releases?: { results?: { iso_3166_1: string; release_dates: { certification: string }[] }[] };
  credits?: { cast?: Cast[] };
  relatedVideos?: { site: string; key: string; name: string; type: string; url?: string }[];
  networks?: { id: number; name: string }[];
}

export interface Cast {
  id: number; // tmdb person id
  name: string;
  character?: string;
  profilePath?: string | null;
}

export interface Ratings {
  rt?: { criticsScore?: number; audienceScore?: number; criticsRating?: string };
  imdb?: { criticsScore?: number };
}

export interface ServerOpts {
  id: number;
  name: string;
  isDefault: boolean;
  profiles: { id: number; name: string }[];
  rootFolders: { id: number; path: string; freeSpace?: number }[];
  languageProfiles: { id: number; name: string }[] | null;
  activeProfileId?: number;
  activeDirectory?: string;
  activeLanguageProfileId?: number | null;
  minimumAvailability?: MinAvail;
}
export type MinAvail = 'announced' | 'inCinemas' | 'released';
export const MIN_AVAILS: MinAvail[] = ['announced', 'inCinemas', 'released'];
export const minAvailLabel = (v: MinAvail) => tk(`req.min.${v}`);

export interface RequestBody {
  mediaType: 'movie' | 'tv';
  mediaId: number;
  seasons?: number[] | 'all';
  // Advanced (Seerr admin / Manage requests / Advanced requests only; the proxy enforces it):
  serverId?: number;
  profileId?: number;
  rootFolder?: string;
  minimumAvailability?: MinAvail;
}

export interface Page<T> {
  page: number;
  totalPages: number;
  totalResults: number;
  results: T[];
}

export interface Me {
  jellyfinUserId: string;
  jellyfinName: string;
  seerrUserId: number | null;
  displayName: string;
  attributed: boolean;
  /** May pick quality profile / release threshold (Seerr admin, Manage requests or Advanced requests). */
  advanced?: boolean;
}

export interface MyRequest {
  id: number;
  status: number;
  createdAt: string;
  mediaType: 'movie' | 'tv';
  tmdbId: number;
  mediaStatus: number;
  jellyfinMediaId?: string | null;
  seasons: number[];
  title: string;
  posterPath?: string | null;
  backdropPath?: string | null;
  year?: string;
}

// ---------------- api ----------------
const enc = encodeURIComponent;
/**
 * TMDB text language. Added only for a non-English interface (English requests stay as they were) and only to endpoints
 * where Seerr reads `language` as the language of the texts. NOT to:
 *  - /discover/movies and /discover/tv: there it filters by ORIGINAL language ("uk" = Ukrainian-made titles only);
 *  - ratings and Seerr's other endpoints without the parameter: its strict validation answers 400.
 * Anything that caches a response made with it must key the cache by language too.
 */
const loc = (sep: '?' | '&') => (lang.value === 'en' ? '' : `${sep}language=${lang.value}`);
const enTitles = (p: Page<SItem>): Page<SItem> => ({ ...p, results: p.results.map((x) => ({ ...x, enTitle: true })) });
export const discover = {
  trending: () => call<Page<SItem>>('/api/seerr/discover/trending?page=1' + loc('&')),
  movies: () => call<Page<SItem>>('/api/seerr/discover/movies?page=1').then(enTitles),
  tv: () => call<Page<SItem>>('/api/seerr/discover/tv?page=1').then(enTitles),
  upcoming: () => call<Page<SItem>>('/api/seerr/discover/movies/upcoming?page=1' + loc('&')),
};
export const searchTmdb = (q: string, signal?: AbortSignal) => call<Page<SItem>>(`/api/seerr/search?query=${enc(q)}&page=1${loc('&')}`, { signal });
export const getDetail = (type: 'movie' | 'tv', id: number) => call<SDetail>(`/api/seerr/${type}/${id}${loc('?')}`);
export const me = () => call<Me>('/api/seerr/me');
export const myRequests = () => call<{ user: Me; results: MyRequest[] }>('/api/seerr/myrequests');
export const createRequest = (body: RequestBody) =>
  call<{ request: { id: number; status: number }; attributedTo: string; attributed: boolean; minimumAvailability?: string }>('/api/seerr/request', { body });
export const deleteRequest = (id: number) => call<{ deleted: number }>(`/api/seerr/request/${id}`, { method: 'DELETE' });
export const requestOptions = (type: 'movie' | 'tv') => call<{ advanced: boolean; servers: ServerOpts[] }>(`/api/seerr/reqoptions?type=${type}`);
export const related = (type: 'movie' | 'tv', id: number, kind: 'recommendations' | 'similar') => call<Page<SItem>>(`/api/seerr/${type}/${id}/${kind}?page=1${loc('&')}`);
/** Person page. `local` = false: the English record (Jellyfin knows people by their TMDB default name). */
export const getPerson = <T>(id: number, local = true) => call<T>(`/api/seerr/person/${id}${local ? loc('?') : ''}`);
export const getPersonCredits = <T>(id: number) => call<T>(`/api/seerr/person/${id}/combined_credits${loc('?')}`);
export const ratings = (type: 'movie' | 'tv', id: number): Promise<Ratings> =>
  type === 'movie' ? call<Ratings>(`/api/seerr/movie/${id}/ratingscombined`) : call<Ratings['rt']>(`/api/seerr/tv/${id}/ratings`).then((rt) => ({ rt }));

// ---------------- helpers ----------------
export const tmdbImg = (path: string | null | undefined, size: 'w342' | 'w500' | 'w780' | 'w1280' | 'original' = 'w342') =>
  path ? `https://image.tmdb.org/t/p/${size}${path}` : null;

/** "1h 42m" / "45 min episodes" for a TMDB title. English always spells the hours ("0h 45m"), as it did before i18n. */
export function tmdbRuntime(d: SDetail | null | undefined) {
  if (d?.runtime) return lang.value === 'en' ? t('unit.hm', { h: Math.floor(d.runtime / 60), m: d.runtime % 60 }) : fmtHm(d.runtime);
  return d?.episodeRunTime?.[0] ? t('tmdb.epRuntime', { n: d.episodeRunTime[0] }) : '';
}

export const titleOf = (it: SItem) => it.title ?? it.name ?? '';
export const yearOf = (it: SItem) => (it.releaseDate || it.firstAirDate || '').slice(0, 4);

export type Avail = 'available' | 'partial' | 'processing' | 'pending' | 'none';
export function availability(mi?: MediaInfo): Avail {
  switch (mi?.status) {
    case MS.AVAILABLE:
      return 'available';
    case MS.PARTIAL:
      return 'partial';
    case MS.PROCESSING:
      return 'processing';
    case MS.PENDING:
      return 'pending';
  }
  return 'none';
}
export const availLabel = (a: Avail | 'failed' | 'library') => tk(`avail.${a}`);

export function requestStatusLabel(r: MyRequest): { label: string; tone: Avail | 'failed' } {
  if (r.status === RS.DECLINED) return { label: t('avail.declined'), tone: 'failed' };
  if (r.status === RS.FAILED) return { label: t('avail.failed'), tone: 'failed' };
  if (r.mediaStatus === MS.AVAILABLE) return { label: t('avail.available'), tone: 'available' };
  if (r.mediaStatus === MS.PARTIAL) return { label: t('avail.partial'), tone: 'partial' };
  if (r.status === RS.PENDING) return { label: t('avail.pending'), tone: 'pending' };
  return { label: t('avail.processing'), tone: 'processing' };
}

// ---------------- downloads ----------------
export interface DlItem {
  id: string;
  kind: 'movie' | 'episode';
  title: string;
  subtitle: string;
  poster: string | null;
  tmdbId?: number;
  status: 'downloading' | 'queued' | 'importing' | 'stalled' | 'failed';
  percent: number;
  size: number;
  sizeLeft: number;
  speed: number;
  eta: number | null;
  quality?: string;
  message?: string;
  /** Set by the proxy when the title already exists in the Jellyfin library. */
  jellyfinId?: string;
  jellyfinSeasonId?: string | null;
}
export interface Recent {
  id: string;
  kind: 'movie' | 'episode';
  title: string;
  subtitle: string;
  poster: string | null;
  date: string;
  quality?: string;
  jellyfinId?: string;
  jellyfinSeasonId?: string | null;
}
export interface Downloads {
  items: DlItem[];
  recent: Recent[];
  errors: string[];
  at: number;
}
export const getDownloads = (demo = false) => call<Downloads>('/api/downloads' + (demo ? '?demo=1' : ''));

// ---------------- release calendar ----------------
export interface CalEvent {
  id: string;
  kind: 'episode' | 'cinema' | 'digital' | 'physical';
  /** Release day "YYYY-MM-DD" (episodes: air time in the server zone; movies: Radarr's date). */
  date: string;
  /** Episodes: exact air time (UTC ISO). Movies: null (date-only). */
  at: string | null;
  title: string;
  subtitle: string;
  /** Episodes airing together (season drops) are one event. */
  count?: number;
  filesHave?: number;
  hasFile: boolean;
  monitored: boolean;
  poster: string | null;
  tmdbId?: number | null;
  tvdbId?: number | null;
  jellyfinId?: string;
  jellyfinSeasonId?: string | null;
}
export interface Calendar {
  events: CalEvent[];
  errors: string[];
  start: string;
  end: string;
}
export const getCalendar = (start: string, end: string, demo = false) =>
  call<Calendar>(`/api/calendar?start=${start}&end=${end}` + (demo ? '&demo=1' : ''));

/**
 * Episode text built by the page server ("S02E03 · Who Is Alive?", "S01E01–E08 · 8 episodes", "S01 · 8 episodes") in the
 * interface language. English and anything else (a movie's year) stay as sent.
 */
export function epText(s: string): string {
  if (lang.value === 'en') return s;
  const many = (x: string) => {
    const c = /^(\d+) episodes$/.exec(x);
    return c ? t('n.episodes', { n: +c[1] }) : x === 'TBA' ? t('tmdb.tba') : x;
  };
  const m = /^S(\d+)(?:E(\d+)(?:–E(\d+))?)?(?:( · | )(.*))?$/.exec(s);
  if (!m) return many(s);
  const [, sn, a, b, sep, rest] = m;
  const code = b ? t('ep.range', { s: +sn, a: +a, b: +b }) : a ? t('ep.code', { s: +sn, e: +a }) : t('ep.season', { s: +sn });
  return rest ? code + (sep === ' ' ? ' · ' : sep) + many(rest) : code;
}
/** "sonarr: upstream unreachable: X" (partial-data notes): keep the service name, translate the known reason. */
export const serviceError = (s: string) => {
  const m = /^([a-z]+(?: history)?): (.*)$/.exec(s);
  return m ? `${m[1]}: ${errText(m[2])}` : errText(s);
};

export function fmtBytes(n: number) {
  const u = t('unit.bytes').split(' ');
  if (!n) return `0 ${u[0]}`;
  const i = Math.min(u.length - 1, Math.floor(Math.log(n) / Math.log(1024)));
  return `${num(n / 1024 ** i, i >= 3 ? 1 : 0)} ${u[i]}`;
}
export function fmtEta(s: number | null | undefined) {
  if (s == null || s <= 0) return '—';
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h >= 24) return t('unit.dh', { d: Math.floor(h / 24), h: h % 24 });
  if (h) return t('unit.hm', { h, m });
  if (m) return t('unit.m', { m });
  return t('unit.s', { s: Math.max(1, Math.round(s)) });
}
export function fmtAgo(iso: string) {
  const d = (Date.now() - new Date(iso).getTime()) / 1000;
  if (d < 3600) return t('ago.min', { n: Math.max(1, Math.round(d / 60)) });
  if (d < 86400) return t('ago.hour', { n: Math.round(d / 3600) });
  return t('ago.day', { n: Math.round(d / 86400) });
}
