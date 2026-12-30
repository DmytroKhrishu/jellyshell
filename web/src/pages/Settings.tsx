import { useEffect, useRef } from 'preact/hooks';
import { openPicker } from '../components/Dialog';
import { setBackdrop } from '../components/Backdrop';
import { auth, logout, VERSION, DEVICE_ID } from '../lib/jellyfin';
import { settings, updateSettings, LANGS, langName } from '../lib/settings';
import { t, tk, UI_LANGS } from '../lib/i18n';
import type { Lang } from '../lib/i18n';
import { useInitialFocus } from '../lib/useInitialFocus';
import { capabilities, capsSource, isNative } from '../lib/bridge';
import { audioBoost, BOOST_STEPS, boostAvailable, boostLabel, setBoost } from '../lib/audioboost';
import { picture, loadPicture, brightnessLabel, contrastLabel, CONTRAST, nearStep } from '../lib/picture';
import { openPictureDialog } from '../components/PictureDialog';
import { TIME_ZONES, activeTz, clientTz, serverTz, tzLabel, fmtTimeIn } from '../lib/clock';
import { sideInfo, setStartSide } from '../lib/sides';
import { NEXT_AUTOPLAY, autoplayLabel } from '../components/NextCountdown';
import { uiServers } from '../lib/uiservers';
import { openUiServerDialog, uiServerLabel, UiServerDialog } from '../components/UiServerDialog';
import { openRemoteDialog, RemoteDialog } from '../components/RemoteDialog';
import { remotes } from '../lib/remote';
import { noPageServer } from '../lib/uisource';
import { onRemote } from '../lib/inputkind';

// Values only: labels are read while rendering, so they follow the interface language.
const STILL_WATCHING = [0, 30, 60, 120, 180];
const stillLabel = (min: number) => (!min ? t('common.off') : min % 60 ? t('unit.min', { n: min }) : t('set.stillHours', { n: min / 60 }));
const SKIP_INTROS = ['ask', 'seen', 'always'] as const;
/** Recognisable whatever language the app is in, so it is not translated. */
const LANG_LABEL = 'Language · Мова';
const onOff = (v: boolean) => (v ? t('common.on') : t('common.off'));

function SetRow({ label, value, hint, onClick, fkey }: { label: string; value: string; hint?: string; onClick: () => void; fkey?: string }) {
  return (
    <div class="set-row focusable" tabIndex={-1} onClick={onClick} data-fkey={fkey}>
      <span>
        {label}
        {hint && <span class="hint">{hint}</span>}
      </span>
      <span class="val">{value}</span>
    </div>
  );
}

export function Settings({ active }: { active: boolean }) {
  const s = settings.value;
  const a = auth.value;
  const ref = useRef<HTMLDivElement>(null);
  const pic = picture.value;
  const remote = onRemote();
  useEffect(() => {
    if (active) loadPicture();
  }, [active]);
  useInitialFocus(ref, active, true);
  useEffect(() => {
    if (active) setBackdrop(null, 0.6, 0);
  }, [active]);

  const langPicker = (title: string, cur: string, extra: [string, string][], set: (v: string) => void) =>
    openPicker([{ title, options: [...extra, ...LANGS.map((l) => [l, langName(l)] as const)].map(([v, l]) => ({ label: l, value: v, selected: v === cur })), onPick: set }]);

  return (
    <div class="vscroll" ref={ref} data-vscroll data-margintop="10rem" data-marginbottom="5rem" data-group="settings">
      <div class="vtrack page-pad">
        <div class="settings">
          <h1 data-scrolltop>{t('set.title')}</h1>
          <div class="set-group">
            <h3>{t('set.playback')}</h3>
            <SetRow
              label="HDR"
              hint={t('set.hdrHint')}
              value={s.hdr === 'off' ? t('common.off') : t('set.auto')}
              onClick={() => updateSettings({ hdr: s.hdr === 'off' ? 'auto' : 'off' })}
            />
            {s.hdr === 'off' && pic?.canEdit && (
              <SetRow
                label={t('set.hdrPicture')}
                hint={t('set.hdrPictureHint')}
                value={brightnessLabel(pic.brightness) + (nearStep(CONTRAST, pic.contrast) !== 1 ? ' · ' + contrastLabel(pic.contrast) : '')}
                fkey="set-pic-b"
                onClick={() => openPictureDialog()}
              />
            )}
            <SetRow
              label={t('set.frameRate')}
              hint={t('set.frameRateHint')}
              value={onOff(s.matchFrameRate)}
              onClick={() => updateSettings({ matchFrameRate: !s.matchFrameRate })}
            />
            <SetRow
              label={t('set.audioLang')}
              value={s.audioLang ? langName(s.audioLang) : t('set.fileDefault')}
              onClick={() => langPicker(t('set.audioLangTitle'), s.audioLang, [['', t('set.fileDefault')]], (v) => updateSettings({ audioLang: v }))}
            />
            <SetRow
              label={t('track.subtitles')}
              value={s.subLang === 'off' ? t('set.subsForced') : s.subLang ? langName(s.subLang) : t('set.fileDefault')}
              onClick={() =>
                langPicker(t('set.subLangTitle'), s.subLang, [['off', t('set.subsForced')], ['', t('set.fileDefault')]], (v) => updateSettings({ subLang: v }))
              }
            />
            {boostAvailable() ? (
              <SetRow
                label={t('pl.boost')}
                hint={t('set.boostHint')}
                value={audioBoost.value.night ? t('set.boostNight', { boost: boostLabel(audioBoost.value.db) }) : boostLabel(audioBoost.value.db)}
                onClick={() =>
                  openPicker(
                    [
                      { title: t('pl.boost'), icon: 'boost', options: BOOST_STEPS.map((d) => ({ label: boostLabel(d), value: String(d), selected: d === audioBoost.value.db })), onPick: (v) => setBoost({ db: +v }) },
                      { title: t('pl.night'), icon: 'night', options: [{ label: t('common.off'), value: '0', selected: !audioBoost.value.night }, { label: t('common.on'), value: '1', selected: audioBoost.value.night }], onPick: (v) => setBoost({ night: v === '1' }) },
                    ],
                    false,
                  )
                }
              />
            ) : null}
            <SetRow
              label={t('set.skipIntros')}
              hint={t('set.skipIntrosHint')}
              value={tk(`set.skip.${SKIP_INTROS.find((v) => v === s.skipIntros) ?? 'seen'}`)}
              fkey="set-skipintros"
              onClick={() =>
                openPicker([{ title: t('set.skipIntros'), options: SKIP_INTROS.map((v) => ({ label: tk(`set.skip.${v}`), value: v, sub: tk(`set.skip.${v}Sub`), selected: v === s.skipIntros })), onPick: (v) => updateSettings({ skipIntros: v as any }) }])
              }
            />
            <SetRow
              label={t('set.autoplay')}
              hint={t('set.autoplayHint')}
              value={autoplayLabel(s.nextAutoplay)}
              fkey="set-nextautoplay"
              onClick={() =>
                openPicker([{ title: t('set.autoplay'), options: NEXT_AUTOPLAY.map((v) => ({ label: autoplayLabel(v), value: String(v), sub: v === 0 ? t('set.autoplayOffSub') : v === -1 ? t('set.autoplayEndSub') : undefined, selected: v === s.nextAutoplay })), onPick: (v) => updateSettings({ nextAutoplay: +v }) }])
              }
            />
            <SetRow
              label={t('set.shelf')}
              hint={t(remote ? 'set.shelfHintRemote' : 'set.shelfHint')}
              value={onOff(s.creditsShelf)}
              fkey="set-creditsshelf"
              onClick={() => updateSettings({ creditsShelf: !s.creditsShelf })}
            />
            <SetRow
              label={t('set.still')}
              hint={t('set.stillHint')}
              value={stillLabel(s.stillWatchingMin)}
              fkey="set-stillwatching"
              onClick={() => openPicker([{ title: t('set.still'), options: STILL_WATCHING.map((m) => ({ label: stillLabel(m), value: String(m), selected: m === s.stillWatchingMin })), onPick: (v) => updateSettings({ stillWatchingMin: +v }) }])}
            />
          </div>
          <div class="set-group">
            <h3>{t('set.interface')}</h3>
            <SetRow
              label={LANG_LABEL}
              hint={t('set.langHint')}
              value={UI_LANGS.find(([l]) => l === s.uiLang)?.[1] ?? 'English'}
              fkey="set-uilang"
              onClick={() => openPicker([{ title: LANG_LABEL, options: UI_LANGS.map(([l, name]) => ({ label: name, value: l, selected: l === s.uiLang })), onPick: (v) => updateSettings({ uiLang: v as Lang }) }])}
            />
            <SetRow label={t('set.motion')} hint={t('set.motionHint')} value={onOff(s.reduceMotion)} onClick={() => updateSettings({ reduceMotion: !s.reduceMotion })} />
            <SetRow
              label={t('set.tz')}
              hint={serverTz.value ? t('set.tzHintServer', { server: tzLabel(serverTz.value), device: tzLabel(clientTz) }) : t('set.tzHint', { device: tzLabel(clientTz) })}
              value={s.timeZone === 'auto' || !s.timeZone ? t('set.tzAuto', { zone: tzLabel(activeTz.value) }) : tzLabel(s.timeZone)}
              fkey="set-tz"
              onClick={() =>
                openPicker([
                  {
                    title: t('set.tz'),
                    options: [
                      { label: t('set.tzAutoServer'), value: 'auto', sub: serverTz.value ? tzLabel(serverTz.value) : undefined, selected: s.timeZone === 'auto' || !s.timeZone },
                      ...TIME_ZONES.map((z) => ({ label: tzLabel(z), value: z, sub: fmtTimeIn(z), selected: s.timeZone === z })),
                    ],
                    onPick: (v) => updateSettings({ timeZone: v }),
                  },
                ])
              }
            />
            <SetRow
              label={t('set.clock')}
              hint={t('set.clockHint')}
              value={s.clock === '12h' ? t('set.clock12') : t('set.clock24')}
              fkey="set-clock"
              onClick={() => updateSettings({ clock: s.clock === '12h' ? '24h' : '12h' })}
            />
            {sideInfo.value && (
              <SetRow
                label={t('set.openOn')}
                hint={t(remote ? 'set.openOnHintRemote' : 'set.openOnHint')}
                value={sideInfo.value.startSide === 'dash' ? 'Dash' : t('set.media')}
                fkey="set-startside"
                onClick={() => setStartSide(sideInfo.value?.startSide === 'dash' ? 'media' : 'dash')}
              />
            )}
          </div>
          {!noPageServer() && (
            <div class="set-group">
              <h3>{t('set.remote')}</h3>
              <SetRow
                label={t('set.phoneRemote')}
                hint={t('set.phoneRemoteHint')}
                value={remotes.value?.length ? t('set.paired', { n: remotes.value.length }) : t('set.pairPhone')}
                fkey="set-remote"
                onClick={() => openRemoteDialog()}
              />
            </div>
          )}
          <div class="set-group">
            <h3>{t('set.account')}</h3>
            {uiServers.value && (
              <SetRow
                label={t('set.jsServer')}
                hint={t('set.jsServerHint')}
                value={uiServerLabel('media')}
                fkey="set-uiserver"
                onClick={() => openUiServerDialog('media')}
              />
            )}
            {uiServers.value && (sideInfo.value || uiServers.value.dash || uiServers.value.defaults.dash) && (
              <SetRow label={t('set.dashServer')} hint={t(remote ? 'set.dashServerHintRemote' : 'set.dashServerHint')} value={uiServerLabel('dash')} fkey="set-dashserver" onClick={() => openUiServerDialog('dash')} />
            )}
            <SetRow label={t('set.server')} value={a?.serverName ? `${a.serverName} · ${a.server.replace(/^https?:\/\//, '')}` : a?.server ?? ''} onClick={() => {}} />
            <SetRow label={t('set.signedInAs')} value={a?.userName ?? ''} onClick={() => {}} />
            <SetRow
              label={t('set.signOut')}
              value=""
              onClick={() =>
                openPicker([
                  {
                    title: t('set.signOutAsk'),
                    options: [
                      { label: t('common.cancel'), value: 'no', selected: true },
                      { label: t('set.signOut'), value: 'yes' },
                    ],
                    onPick: (v) => v === 'yes' && logout(),
                  },
                ])
              }
            />
          </div>
          <div class="set-group">
            <h3>{t('set.about')}</h3>
            <SetRow
              label={`JellyShell ${VERSION}`}
              value={isNative ? t('set.shellXbox') : t('set.shellBrowser')}
              hint={t('set.codecs', { source: capsSource() === 'native' ? t('set.capsNative') : t('set.capsDefaults'), video: capabilities.video.join(', '), audio: capabilities.audioNative.join(', '), ffmpeg: capabilities.audioFfmpeg.join(', ') })}
              onClick={() => {}}
            />
            <SetRow label={t('set.deviceId')} value={DEVICE_ID.slice(0, 22)} onClick={() => {}} />
          </div>
        </div>
      </div>
      <UiServerDialog />
      <RemoteDialog />
    </div>
  );
}
