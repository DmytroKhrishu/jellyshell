// A fuller fake backend for the localization tests: a small library (Home, Library, a series, a film with tracks), and the
// page server's Seerr / downloads / calendar / remote answers. Seerr is as strict about `language` as the real one:
//   - trending, upcoming, search, details, recommendations, person: `language=uk` returns Ukrainian texts;
//   - /discover/movies and /discover/tv: `language` filters by ORIGINAL language, so a request with it gets the wrong list;
//   - ratings and everything else: an unknown parameter is a 400.
import { JF, type Handler, type Mock } from './net';

const MIN = 600_000_000;
const list = (Items: unknown[]) => ({ Items, TotalRecordCount: Items.length });
const svg = (seed: string, w: number, h: number): Mock => {
  let n = 0;
  for (const c of seed) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  return { contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="hsl(${n % 360} 45% 38%)"/><stop offset="1" stop-color="hsl(${(n + 60) % 360} 55% 16%)"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/></svg>` };
};

const img = { ImageTags: { Primary: 'p', Thumb: 't' }, BackdropImageTags: ['b'] };
const text = 'A title that only exists in tests. Its description stays exactly as the media server returns it.';
export const film = {
  Id: 'MOV1', Name: 'Mock Film', Type: 'Movie', ProductionYear: 2023, RunTimeTicks: 102 * MIN, Overview: text, OfficialRating: 'PG-13', CommunityRating: 7.8, CriticRating: 91,
  Genres: ['Action', 'Drama'], ProviderIds: { Tmdb: '101' }, People: [{ Id: 'P1', Name: 'Alex Mock', Role: 'Hero', Type: 'Actor' }, { Id: 'P2', Name: 'Sam Fake', Role: 'Villain', Type: 'Actor' }], ...img,
  UserData: { PlaybackPositionTicks: 41 * MIN, PlayedPercentage: 40 },
  Chapters: [{ StartPositionTicks: 0, Name: 'Chapter 1' }, { StartPositionTicks: 30 * MIN, Name: 'Chapter 2' }],
  MediaSources: [{ Id: 'MOV1', Container: 'mkv', Bitrate: 12_400_000, SupportsDirectPlay: true, MediaStreams: [
    { Type: 'Video', Index: 0, Codec: 'hevc', Width: 3840, Height: 2160, VideoRangeType: 'HDR10' },
    { Type: 'Audio', Index: 1, Codec: 'eac3', Channels: 6, Language: 'eng', IsDefault: true },
    { Type: 'Audio', Index: 2, Codec: 'aac', Channels: 2, Language: 'ukr' },
    { Type: 'Subtitle', Index: 3, Codec: 'srt', Language: 'eng', IsTextSubtitleStream: true, IsExternal: true, Path: '/x/a.en.srt' },
    { Type: 'Subtitle', Index: 4, Codec: 'srt', Language: 'ukr', IsForced: true, IsTextSubtitleStream: true },
    { Type: 'Subtitle', Index: 5, Codec: 'pgssub', Language: 'ger', IsTextSubtitleStream: false },
  ] }],
};
const movies = [film, ...Array.from({ length: 11 }, (_, i) => ({ ...film, Id: `MOV${i + 2}`, Name: `Film ${i + 2}`, ProductionYear: 2010 + i, UserData: { Played: i % 4 === 0 }, ProviderIds: { Tmdb: String(200 + i) } }))];
export const show = { Id: 'SHOW1', Name: 'Mock Show', Type: 'Series', ChildCount: 5, ProductionYear: 2020, Status: 'Continuing', OfficialRating: 'TV-14', CommunityRating: 8.4, Overview: text, Genres: ['Comedy', 'Crime'], ProviderIds: { Tmdb: '301' }, UserData: { UnplayedItemCount: 14 }, People: film.People, ...img };
const shows = [show, ...Array.from({ length: 7 }, (_, i) => ({ ...show, Id: `SHOW${i + 2}`, Name: `Show ${i + 2}`, ProviderIds: { Tmdb: String(400 + i) } }))];
const seasons = [1, 2, 3, 4, 0].map((n) => ({ Id: `SE${n}`, Name: n ? `Season ${n}` : 'Specials', Type: 'Season', IndexNumber: n, SeriesId: show.Id, UserData: { Played: n === 1 }, ImageTags: {} }));
const episode = (s: number, e: number) => ({
  Id: `SE${s}E${e}`, Name: `Episode ${e}`, Type: 'Episode', SeriesId: show.Id, SeriesName: show.Name, SeasonId: `SE${s}`, ParentIndexNumber: s, IndexNumber: e, RunTimeTicks: 42 * MIN, Overview: text, ...img,
  UserData: s === 2 && e === 3 ? { PlaybackPositionTicks: 12 * MIN, PlayedPercentage: 28 } : { Played: s < 2 || (s === 2 && e < 3) },
  MediaSources: [{ ...film.MediaSources[0], Id: `SE${s}E${e}` }],
});
const eps = (s: number) => Array.from({ length: 8 }, (_, i) => episode(s, i + 1));
const segments = [{ Type: 'Intro', StartTicks: 11 * MIN, EndTicks: 14 * MIN }];

export function mediaJellyfin(opts: { playback?: 'direct' | 'error' } = {}): Handler {
  return (url, req) => {
    if (url.origin === 'https://image.tmdb.org') return svg(url.pathname, 342, 513);
    if (url.origin !== JF) return;
    const p = url.pathname;
    const q = url.searchParams;
    const im = /^\/Items\/([^/]+)\/Images\/(\w+)/.exec(p);
    if (im) return im[2] === 'Backdrop' || im[2] === 'Thumb' || /E\d$/.test(im[1]) ? svg(im[1], 1280, 720) : svg(im[1], 400, 600);
    if (p === '/System/Info/Public') return { json: { ServerName: 'Mock', Version: '10.11.0', Id: 'mock' } };
    if (p === '/QuickConnect/Enabled') return { json: true };
    if (p === '/QuickConnect/Initiate') return { json: { Secret: 's', Code: '482913' } };
    if (p === '/QuickConnect/Connect') return { json: { Authenticated: false } };
    if (p === '/Users/AuthenticateByName') return { status: 401, json: {} };
    if (p === '/Items/Latest') return { json: q.get('IncludeItemTypes') === 'Movie' ? movies.slice(1) : shows };
    if (p === '/UserItems/Resume') return { json: list([episode(2, 3), film]) };
    if (p === '/Shows/NextUp') return { json: list(q.get('seriesId') ? [episode(2, 3)] : [{ ...episode(3, 4), Id: 'SE3E4' }, { ...episode(1, 7), Id: 'SE1E7', SeriesName: 'Show 2' }]) };
    if (/^\/Shows\/[^/]+\/Seasons$/.test(p)) return { json: list(seasons) };
    const from = /^SE(\d)E(\d)$/.exec(q.get('startItemId') ?? ''); // "this episode and the next one"
    if (from && p.endsWith('/Episodes')) return { json: list(eps(+from[1]).slice(+from[2] - 1, +from[2] + 1)) };
    if (/^\/Shows\/[^/]+\/Episodes$/.test(p)) return { json: list(eps(Number(q.get('seasonId')?.slice(2)) || 2)) };
    if (/\/Similar$/.test(p)) return { json: list(movies.slice(3, 8)) };
    if (/^\/MediaSegments\//.test(p)) return { json: { Items: segments } };
    if (/\/PlaybackInfo$/.test(p)) {
      if (opts.playback === 'error') return { json: { MediaSources: [], ErrorCode: 'NoCompatibleStream' } };
      return { json: { MediaSources: film.MediaSources, PlaySessionId: 'ps' } };
    }
    if (/\/Stream\.vtt$/.test(p)) return { contentType: 'text/vtt', body: 'WEBVTT\n\n00:00:00.000 --> 02:00:00.000\nA subtitle line' };
    if (p.startsWith('/Sessions/') || p.startsWith('/Videos/')) return { status: req.method() === 'GET' ? 404 : 204 };
    const m = /^\/Items\/([^/]+)$/.exec(p);
    if (m) {
      const e = /^SE(\d)E(\d)$/.exec(m[1]);
      const it = e ? episode(+e[1], +e[2]) : [...movies, ...shows].find((x) => x.Id === m[1]);
      if (it) return { json: it };
      if (m[1] === 'P1') return { json: { Id: 'P1', Name: 'Alex Mock', Type: 'Person', Overview: 'English biography. '.repeat(30), PremiereDate: '1970-05-31T23:00:00Z', ProviderIds: { Tmdb: '9001' }, ImageTags: {} } };
    }
    if (p === '/Persons') return { json: list(q.get('searchTerm') === 'Alex Mock' ? [{ Id: 'P1', Name: 'Alex Mock' }] : []) };
    if (p === '/Items') {
      if (q.get('searchTerm')) return { json: list([film, show, episode(2, 3)]) };
      const types = q.get('IncludeItemTypes') ?? '';
      return { json: list([...(types.includes('Movie') ? movies : []), ...(types.includes('Series') ? shows : [])]) };
    }
    return { status: 404, json: {} };
  };
}

const UK = (q: URLSearchParams) => q.get('language') === 'uk';
const sitem = (type: 'movie' | 'tv', id: number, uk: boolean, extra = {}) => {
  const t = (uk ? (type === 'tv' ? 'Серіал' : 'Фільм') : type === 'tv' ? 'Series' : 'Movie') + ' ' + id;
  return { id, mediaType: type, ...(type === 'tv' ? { name: t, firstAirDate: '2024-03-01' } : { title: t, releaseDate: '2025-02-01' }), posterPath: `/${type}${id}.jpg`, backdropPath: `/b${id}.jpg`, voteAverage: 7.4, overview: uk ? 'Український опис із TMDB.' : 'English overview from TMDB.', ...extra };
};
const page = (results: unknown[]) => ({ json: { page: 1, totalPages: 1, totalResults: results.length, results } });
const range = (from: number, n: number) => Array.from({ length: n }, (_, i) => from + i);
const statuses = [{}, { mediaInfo: { status: 3 } }, { mediaInfo: { status: 5 } }, { mediaInfo: { status: 4 } }, { mediaInfo: { status: 2 } }];
/** TMDB ids whose details have Ukrainian texts (everything else falls back to English, like TMDB). */
const mixed = (from: number, n: number, uk: boolean) => range(from, n).map((id, i) => sitem(i % 2 ? 'tv' : 'movie', id, uk, statuses[i % 5]));
const day = (n: number) => new Date(Date.UTC(2026, 11, 29 + n)).toISOString().slice(0, 10);

/** The page server. `now` in the tests is fixed to 2026-12-29 (see fixedNow). */
export function mediaPageServer(app: string): Handler {
  return (url, req) => {
    if (url.origin !== app) return;
    const p = url.pathname;
    const q = url.searchParams;
    const uk = UK(q);
    if (p === '/api/config') return { json: { timeZone: 'Europe/Prague', capabilities: { public: false, downloads: true, subtitleTools: true, requests: true, seerr: true, picture: true } } };
    if (p === '/api/picture') return { json: { brightness: 16, contrast: 1.15, canEdit: true } };
    if (p === '/api/remote/host') return { json: { remotes: [{ id: 'r1', name: 'Android phone', created: 1, seen: Date.UTC(2026, 11, 28, 18, 5) / 1000 }] } };
    if (p === '/api/remote/code') return { json: { code: '123456', ttlMs: 300_000 } };
    if (p === '/api/remote/state') return { json: { ok: true } };
    if (p === '/api/remote/poll') return { json: { seq: 0, cmds: [], remotes: 1 }, delayMs: 5000 };
    if (p.startsWith('/api/seerr/')) {
      const s = p.slice('/api/seerr'.length);
      if (s === '/discover/movies' || s === '/discover/tv') {
        const t = s.endsWith('tv') ? 'tv' : 'movie';
        return page(range(t === 'tv' ? 700 : 600, 8).map((id, i) => ({ ...sitem(t, id, false, statuses[i % 5]), ...(q.has('language') ? { title: 'WRONG LIST', name: 'WRONG LIST' } : {}) })));
      }
      if (s === '/discover/trending') return page(mixed(500, 10, uk));
      if (s === '/discover/movies/upcoming') return page(range(800, 8).map((id) => sitem('movie', id, uk)));
      if (s === '/search') return page(mixed(900, 4, uk));
      if (s === '/me' || s === '/myrequests') {
        const user = { jellyfinUserId: 'u', jellyfinName: 'Test', seerrUserId: 1, displayName: 'Test', attributed: true, advanced: true };
        if (s === '/me') return { json: user };
        return { json: { user, results: [[610, 'movie', 2, 5, []], [710, 'tv', 1, 2, [1, 2]], [611, 'movie', 3, 1, []], [711, 'tv', 2, 3, [3]]].map(([id, mt, status, ms, ss], i) => ({ id: i, status, mediaStatus: ms, mediaType: mt, tmdbId: id, seasons: ss, title: `${mt === 'tv' ? 'Series' : 'Movie'} ${id}`, year: '2025', posterPath: `/${id}.jpg` })) } };
      }
      if (s === '/dates') {
        const out: Record<string, unknown> = {};
        for (const id of (q.get('movie') ?? '').split(',').filter(Boolean)) {
          const n = +id % 4;
          out['movie:' + id] = { type: 'movie', id: +id, status: 'Released', releaseDate: '2025-02-01', releases: n === 0 ? { theatrical: { date: day(20), region: 'US', note: '' } } : n === 1 ? { theatrical: { date: day(-30), region: 'US', note: '' }, digital: { date: day(25), region: 'US', note: '' } } : n === 2 ? { digital: { date: day(-20), region: 'US', note: '' } } : { theatrical: { date: '2025-02-01', region: 'US', note: '' }, physical: { date: '2025-06-03', region: 'DE', note: '' } } };
        }
        for (const id of (q.get('tv') ?? '').split(',').filter(Boolean)) out['tv:' + id] = { type: 'tv', id: +id, status: +id % 2 ? 'Returning Series' : 'Ended', firstAirDate: '2020-03-01', lastAirDate: '2024-03-01', lastEpisode: { date: '2024-03-01', season: 4, episode: 8, name: 'Finale' }, nextEpisode: +id % 2 ? { date: day(9), season: 5, episode: 1, name: 'Return' } : null };
        return { json: out };
      }
      if (s === '/franchise') return { json: { results: [sitem('movie', 620, false), sitem('tv', 720, false)] } };
      if (s === '/reqoptions') return { json: { advanced: true, servers: [{ id: 1, name: 'Radarr', isDefault: true, profiles: [{ id: 1, name: 'HD-1080p' }, { id: 2, name: 'Ultra-HD' }], rootFolders: [{ id: 1, path: '/media/movies' }, { id: 2, path: '/media/other' }], languageProfiles: null, activeProfileId: 1, activeDirectory: '/media/movies', minimumAvailability: 'released' }] } };
      if (/ratings/.test(s)) return q.has('language') ? { status: 400, json: { error: "Unknown query parameter 'language'" } } : { json: { rt: { criticsScore: 88, audienceScore: 79 }, imdb: { criticsScore: 7.9 }, criticsScore: 88 } };
      const person = /^\/person\/(\d+)(\/combined_credits)?$/.exec(s);
      if (person?.[2]) return { json: { cast: mixed(500, 8, uk).map((x, i) => ({ ...x, character: 'Role ' + i, voteCount: 100 - i })), crew: [{ ...sitem('movie', 640, uk), job: 'Director', voteCount: 5 }] } };
      if (person) return { json: { id: 9001, name: uk ? 'Алекс Мок' : 'Alex Mock', knownForDepartment: 'Acting', birthday: '1970-06-01', placeOfBirth: 'Prague', biography: uk ? 'Українська біографія. '.repeat(6) : 'English biography. '.repeat(30), profilePath: '/p.jpg' } };
      const rel = /^\/(movie|tv)\/(\d+)\/(recommendations|similar)$/.exec(s);
      if (rel) return page(mixed(rel[3] === 'similar' ? 960 : 940, 6, uk));
      const det = /^\/(movie|tv)\/(\d+)$/.exec(s);
      if (det) {
        const tv = det[1] === 'tv';
        return { json: { ...sitem(tv ? 'tv' : 'movie', +det[2], uk), genres: [{ id: 1, name: uk ? 'Драма' : 'Drama' }], status: 'Released', tagline: uk ? 'Слоган фільму' : 'A tagline', credits: { cast: [{ id: 9001, name: 'Alex Mock', character: 'Hero' }] }, relatedVideos: [{ site: 'YouTube', key: 'x', type: 'Trailer', name: 'T' }],
          ...(tv ? { numberOfSeasons: 7, episodeRunTime: [45], seasons: range(1, 7).map((n) => ({ seasonNumber: n, episodeCount: [1, 3, 8, 22, 10, 5, 0][n - 1], name: uk ? `Сезон ${n}` : `Season ${n}`, airDate: n < 7 ? `202${n}-05-01` : null })), mediaInfo: { status: 4, seasons: [{ seasonNumber: 1, status: 5 }, { seasonNumber: 2, status: 3 }] } } : { runtime: 128 }) } };
      }
    }
    if (p === '/api/downloads') {
      const g = 1024 ** 3;
      const row = (id: string, status: string, subtitle: string, percent: number, extra = {}) => ({ id, kind: subtitle.startsWith('S') ? 'episode' : 'movie', title: 'Title ' + id, subtitle, poster: null, status, percent, size: 2.4 * g, sizeLeft: 2.4 * g * (1 - percent / 100), speed: status === 'downloading' ? 6_300_000 : 0, eta: 4000, quality: 'WEBDL-1080p', message: '', ...extra });
      return { json: { items: [row('1', 'downloading', 'S02E03 · A Title', 7.5, { jellyfinId: 'SHOW1' }), row('2', 'stalled', '2026', 41.7, { message: 'The download is stalled with no connections' }), row('3', 'queued', 'S01 · 8 episodes', 0), row('4', 'importing', '2026', 100), row('5', 'failed', '2026', 12)], recent: [{ id: 'a', kind: 'episode', title: 'Recent show', subtitle: 'S01E02 · A Title', poster: null, date: new Date(Date.UTC(2026, 11, 27)).toISOString(), quality: 'WEBDL-1080p' }], errors: ['sonarr: upstream error'], at: 0 } };
    }
    if (p === '/api/calendar') {
      const ev = (id: string, kind: string, n: number, subtitle: string, extra = {}) => ({ id, kind, date: day(n), at: kind === 'episode' ? day(n) + 'T19:00:00Z' : null, title: 'Release ' + id, subtitle, hasFile: false, monitored: true, poster: null, ...extra });
      return { json: { events: [ev('1', 'digital', -1, '2026'), ev('2', 'episode', 0, 'S01E02 · A Title', { hasFile: true }), ev('3', 'episode', 0, 'S01E01–E08 · 8 episodes', { count: 8, filesHave: 3 }), ev('4', 'cinema', 1, '2026'), ev('5', 'physical', 5, '2026')], errors: [], start: '', end: '' } };
    }
    if (/^\/api\/subs\/item\//.test(p)) return { json: { kind: 'movie', canManage: true, file: {}, subtitles: [{ language: 'en', name: 'English', external: true, path: '/x/a.en.srt', ours: true }], missing: [] } };
    if (/^\/api\/subs\/search\//.test(p)) return { json: { file: { sourceLabel: 'WEB-DL', group: 'GRP', resolution: '1080p', runtimeSeconds: 6120, fps: 23.976 }, seconds: 12.4, candidates: [{ provider: 'opensubtitles', subtitle: 'x', language: 'en', hi: true, forced: false, score: 94, releases: ['Mock.Film.2023.WEB-DL.GRP', 'b'], matches: [], dontMatches: [], groupMatch: true, sourceMatch: true, replaces: true, fps: 23.976 }, { provider: 'subdl', subtitle: 'y', language: 'en', hi: false, forced: true, score: 60, releases: [], matches: [], dontMatches: [], groupMatch: false, sourceMatch: false, replaces: false }] } };
    if (/^\/api\/subs\/series\//.test(p)) return { json: { language: 'en', languages: [{ code2: 'en', code3: 'eng', name: 'English' }, { code2: 'uk', code3: 'ukr', name: 'Ukrainian' }], seasons: [1, 2, 3, 4, 0].map((n) => ({ season: n, jellyfinId: 'SE' + n, episodes: 8, missing: n })), episodes: 40, missing: 10, job: null } };
    void req;
  };
}

/** Fixed "now" for the page (2026-12-29 20:15 in Prague), so dates and "Ends at" times are stable. */
export const NOW = Date.UTC(2026, 11, 29, 19, 15);
