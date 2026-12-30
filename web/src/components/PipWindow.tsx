// Picture-in-picture window (lib/pip.ts has the rules). The Player renders this instead of its overlay while `pip` is on.
// Layout: a 16:9 video box, the progress line right under it, then a caption strip (title, close). The real video sits exactly on the box:
// on Xbox the native MediaPlayerElement is raised above the WebView to the box's rect, in browsers #mock-video is moved
// there (lib/bridge.ts mock). Anything drawn INSIDE the box is covered by the video, so the controls live in the strip.
// Gamepad / mouse / touch: not focusable, the D-pad keeps moving through the app; Menu (global intercept) or a click/tap =
// full screen, the round button closes. A TV remote has neither, so with one the strip gets two real buttons, "Full screen"
// and "Close video" (lib/pipfocus.ts has the focus rules).
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { playback, pip, pipLeaving, pipSubsSupported, sendPipSubs, sendVideoRect, videoBehind } from '../lib/pip';
import { claimPipFocus, focusPip, keepPipFocus, leavePip, pipFocused, settlePage, takePipFocus } from '../lib/pipfocus';
import { onRemote } from '../lib/inputkind';
import { dialog } from './Dialog';
import { Icon } from './icons';
import { t as tr } from '../lib/i18n';
import '../styles/pip.css';

export function PipWindow(p: { title: string; subtitle: string; subs: string; pct: number; loading: boolean; paused: boolean; onFull: () => void; onClose: () => void }) {
  const win = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  // The raised video covers everything under its rect (native: it sits above the whole WebView). While a dialog or
  // the context menu is up, park the video behind the (opaque) UI instead: sound keeps playing, the dialog stays readable.
  const covered = !!dialog.value;
  const coveredRef = useRef(covered);
  coveredRef.current = covered;
  const leaving = pipLeaving.value;
  const animated = pipSubsSupported(); // the shell animates the move (else it jumps: no delayed fade-in either)

  // Send the box's LAYOUT rect (offsets ignore CSS transforms). The video arrives raised at full size (Player goPip ->
  // raiseVideoFull); the first rect is sent once the browsing page under it has painted and moves it into the box
  // (animated where the shell can). Later sends (resize, dialog covered/uncovered) jump; repeats are dropped in lib/pip.ts.
  const resend = useRef<() => void>(() => {});
  useLayoutEffect(() => {
    const key0 = playback.peek()?.key;
    let started = false;
    const send = (anim = false) => {
      const w = win.current;
      const b = box.current;
      if (!w || !b || pipLeaving.peek()) return;
      if (coveredRef.current) return sendVideoRect(null);
      const r = { left: w.offsetLeft + w.clientLeft + b.offsetLeft, top: w.offsetTop + w.clientTop + b.offsetTop, width: b.offsetWidth, height: b.offsetHeight };
      const radius = parseFloat(getComputedStyle(b).borderTopLeftRadius) || 0;
      sendVideoRect({ getBoundingClientRect: () => r } as unknown as HTMLElement, radius, anim);
    };
    let raf = requestAnimationFrame(() => {
      raf = requestAnimationFrame(() => {
        raf = 0;
        started = true;
        send(true);
      });
    });
    resend.current = () => started && send();
    const kick = () => void (started && (raf ||= requestAnimationFrame(() => ((raf = 0), send()))));
    addEventListener('resize', kick, { passive: true });
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(kick) : null;
    if (ro && win.current) ro.observe(win.current);
    return () => {
      removeEventListener('resize', kick);
      ro?.disconnect();
      cancelAnimationFrame(raf);
      sendPipSubs('');
      // Next episode in PiP (lib/router.ts replacePlayer): a new Player's PipWindow takes over the same box; leave it.
      if (pip.peek() && playback.peek()) return keepPipFocus();
      if (!playback.peek() && pipFocused()) leavePip(); // closed (button, end of the video, error): back to the page
      const s = playback.peek();
      videoBehind(!!s && s.key === key0);
    };
  }, []);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) return void (first.current = false);
    resend.current(); // null while covered, the box again after
  }, [covered]);

  // Subtitles: the video covers this part of the page, so the shell draws the line over it (lib/pip.ts sendPipSubs).
  useEffect(() => sendPipSubs(p.subs), [p.subs]);

  useLayoutEffect(() => {
    document.documentElement.classList.add('pip');
    return () => document.documentElement.classList.remove('pip');
  }, []);

  const remote = onRemote();
  const firstKind = useRef(true);
  useLayoutEffect(() => {
    document.documentElement.classList.toggle('pip-remote', remote);
    return () => {
      document.documentElement.classList.remove('pip-remote');
      if (remote) settlePage();
    };
  }, [remote]);
  useEffect(() => {
    const mount = firstKind.current;
    firstKind.current = false;
    const from = mount ? takePipFocus() : null;
    if (!remote) {
      // A controller was picked up while a button had focus: the buttons are gone, the page gets the focus back.
      if (!mount && document.activeElement === document.body) leavePip();
    } else if (from === undefined) return claimPipFocus(); // just entered
    else if (from) focusPip(from); // next episode in PiP, the old window's button had focus
  }, [remote]);

  return (
    <div
      class={'pip-win' + (animated ? ' pip-anim' : '') + (leaving ? ' leaving' : '')}
      ref={win}
      onClick={p.onFull}
      title={tr('pl.fs')}
      role={remote ? 'group' : 'button'}
      aria-label={tr('pl.pipLabel', { title: p.title })}
    >
      <div class={'pip-box' + (covered ? ' covered' : '')} ref={box}>
        {p.loading && <div class="spinner" />}
      </div>
      <div class="pip-prog">
        <i style={{ transform: `scaleX(${p.pct})` }} />
      </div>
      <div class="pip-cap">
        <div class="pip-text">
          <div class="pip-title">{p.title}</div>
          {p.subtitle && <div class="pip-sub">{p.subtitle}</div>}
        </div>
        {!remote && (
          <div class="pip-hint" aria-hidden="true">
            <Icon name="menuBtn" />
            {tr('pl.fs')}
          </div>
        )}
        {!remote && (
          <button
            class="pip-close"
            aria-label={tr('pl.stop')}
            title={tr('pl.stop')}
            onClick={(e) => {
              e.stopPropagation();
              p.onClose();
            }}
          >
            <Icon name="close" stroke={2.4} />
          </button>
        )}
      </div>
      {remote && (
        <div class="pip-acts" onClick={(e) => e.stopPropagation()}>
          <div class="pip-act" tabIndex={-1} role="button" data-fkey="pip-full" onClick={p.onFull}>
            <Icon name="fullscreen" stroke={2.4} />
            {tr('pl.fs')}
          </div>
          <div class="pip-act" tabIndex={-1} role="button" data-fkey="pip-close" onClick={p.onClose}>
            <Icon name="close" stroke={2.4} />
            {tr('pl.pipClose')}
          </div>
        </div>
      )}
    </div>
  );
}
