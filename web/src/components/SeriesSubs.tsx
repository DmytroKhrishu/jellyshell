// "Download subtitles…" for a whole season or series (series detail page, admins only).
// The page server runs the job in the background (web-poc/subs_proxy.py, one episode at a time, only episodes
// that have no subtitle in that language, never replacing a file). This module shows the picker and a small
// non-focusable progress pill; the user keeps browsing. The pill lives in its own render root so no shared
// App.tsx edit is needed.
import { render } from 'preact';
import { signal } from '@preact/signals';
import { Item } from '../lib/jellyfin';
import { SeriesJob, SeriesPlan, seriesPlan, startSeriesSubs, seriesJob, cancelSeriesJob, lang2InText, lang2Name, LANG3TO2 } from '../lib/subs';
import { epText } from '../lib/seerr';
import { capFirst, errMsg, t } from '../lib/i18n';
import { settings } from '../lib/settings';
import { invalidate } from '../lib/datasync';
import { log } from '../lib/log';
import { Column, dialog, openPicker, showToast } from './Dialog';
import { Icon } from './icons';
import '../styles/series-subs.css';

export const subsJob = signal<SeriesJob | null>(null);
let pollTimer: number | undefined;

function prefLang() {
  return LANG3TO2[settings.value.subLang] ?? 'en'; // 'off' / '' (forced only) fall back to English
}

/** Open the picker for `series`; `seasonId` = the Jellyfin season shown on the page (the "This season" row). */
export function openSeriesSubs(series: Item, seasonId?: string, lang = prefLang()) {
  ensureHost();
  // Instant feedback: the plan takes a second (Sonarr + Bazarr + Jellyfin lookups).
  openPicker([{ title: t('ss.title'), icon: 'findSubs', options: [{ label: t('ss.checking'), value: 'wait', icon: 'busy', action: true, keep: true }], onPick: () => {} }]);
  const mine = dialog.value;
  seriesPlan(series.Id, lang)
    .then((plan) => {
      if (plan.job) track(plan.job);
      if (dialog.value !== mine) return; // closed (B) while loading
      openPicker(columns(series, seasonId, plan));
    })
    .catch((e) => {
      log('series subs plan failed', String(e));
      if (dialog.value === mine) {
        openPicker([{ title: t('ss.title'), icon: 'findSubs', note: errMsg(e), options: [], onPick: () => {} }]);
      }
    });
}

function columns(series: Item, seasonId: string | undefined, plan: SeriesPlan): Column[] {
  const langRow = plan.languages.find((l) => l.code2 === plan.language);
  const name = lang2InText(plan.language, langRow?.name);
  const job = subsJob.value && subsJob.value.state === 'running' ? subsJob.value : null;
  const season = plan.seasons.find((s) => s.jellyfinId === seasonId) ?? null;
  const cols: Column[] = [];
  if (job) {
    cols.push({
      title: t('ss.title'),
      icon: 'findSubs',
      note: t('ss.running', { what: job.season !== null ? t('ss.runningSeason', { series: job.seriesName, n: job.season }) : job.seriesName, done: job.done, total: job.total }) + (job.current ? ` · ${epText(job.current)}` : ''),
      options: [{ label: job.cancel ? t('ss.stopping') : t('ss.stop'), value: 'stop', action: true, icon: 'close' }],
      onPick: () => {
        cancelSeriesJob(job.id)
          .then((j) => {
            subsJob.value = j;
            showToast(t('ss.stoppingToast'));
          })
          .catch((e) => showToast(errMsg(e)));
      },
    });
    return cols;
  }
  const missingSub = (n: number, of: number) => (n ? t('ss.missing', { n, of }) : t('ss.allHave'));
  // Every season (Specials last), then Whole series. The season open on the page starts focused (.sel).
  const ordered = [...plan.seasons.filter((s) => s.season > 0), ...plan.seasons.filter((s) => s.season === 0)];
  cols.push({
    title: capFirst(t('ss.langTitle', { lang: name })),
    icon: 'findSubs',
    note: t('ss.note', { lang: name }),
    options: [
      ...ordered.map((s) => ({
        label: s.season === 0 ? t('season.specials') : t('season.name', { n: s.season }),
        value: 'season-' + s.season,
        sub: missingSub(s.missing, s.episodes),
        selected: s === season,
        action: true,
        icon: 'downloads' as const,
      })),
      { label: t('ss.whole'), value: 'all', sub: missingSub(plan.missing, plan.episodes), selected: !season, action: true, icon: 'downloads' as const },
    ],
    onPick: (v) => {
      const picked = v.startsWith('season-') ? plan.seasons.find((s) => 'season-' + s.season === v) : undefined;
      const s = picked ? picked.season : null;
      const n = picked ? picked.missing : plan.missing;
      if (!n) return showToast(t('ss.nothing', { lang: name }));
      startSeriesSubs(series.Id, s, plan.language)
        .then((j) => {
          track(j);
          showToast(t('ss.started', { lang: name, n: j.total }));
        })
        .catch((e) => showToast(errMsg(e), 5000));
    },
  });
  if (plan.languages.length > 1) {
    cols.push({
      title: t('ss.language'),
      icon: 'subtitles',
      // Action rows: a plain pick would close/overwrite the freshly reopened picker. Check icon marks the current one.
      options: plan.languages.map((l) => ({ label: lang2Name(l.code2, l.name), value: 'lang-' + l.code2, action: true, icon: l.code2 === plan.language ? ('check' as const) : ('subtitles' as const) })),
      onPick: (v) => openSeriesSubs(series, seasonId, v.slice(5)), // recount for that language
    });
  }
  return cols;
}

function track(j: SeriesJob) {
  subsJob.value = j;
  window.clearTimeout(pollTimer);
  if (j.state !== 'running') return;
  const tick = () => {
    seriesJob(j.id)
      .then((n) => {
        const prev = subsJob.value;
        subsJob.value = n;
        if (prev && n.created.length > prev.created.length) invalidate('series subs', 1500); // new tracks show up as they land
        if (n.state === 'running') pollTimer = window.setTimeout(tick, 3000);
        else finished(n);
      })
      .catch((e) => {
        log('series subs poll failed', String(e));
        if (e?.status === 404) subsJob.value = null; // page server restarted: the job is gone
        else pollTimer = window.setTimeout(tick, 6000);
      });
  };
  pollTimer = window.setTimeout(tick, 3000);
}

function finished(j: SeriesJob) {
  const parts = [t('ss.nDownloaded', { n: j.created.length })];
  const notFound = j.failed.length;
  if (notFound) parts.push(t('ss.nNotFound', { n: notFound }));
  if (j.skipped.length) parts.push(t('ss.nSkipped', { n: j.skipped.length }));
  showToast(t(j.state === 'cancelled' ? 'ss.doneStopped' : 'ss.done', { lang: lang2InText(j.language, j.languageName), parts: parts.join(', ') }), 7000);
  log('series subs done', j.id, j.state, { created: j.created, failed: j.failed, skipped: j.skipped });
  invalidate('series subs done', 1500);
  window.setTimeout(() => {
    if (subsJob.value?.id === j.id) subsJob.value = null;
  }, 1500);
}

function JobPill() {
  const j = subsJob.value;
  if (!j || j.state !== 'running') return null;
  return (
    <div class="ssub-pill" role="status">
      <Icon name="busy" class="ssub-spin" />
      <span>
        {t('ss.pill', { done: j.done, total: j.total })}
        <span class="ssub-sub">
          {j.seriesName}
          {j.season !== null ? ` · ${t('season.name', { n: j.season })}` : ''}
        </span>
      </span>
    </div>
  );
}

let host: HTMLElement | null = null;
function ensureHost() {
  if (host) return;
  host = document.createElement('div');
  host.id = 'series-subs-host';
  document.body.appendChild(host);
  render(<JobPill />, host);
}
