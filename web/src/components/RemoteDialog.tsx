// Settings → Phone remote: pairing code + QR for the phone page (web/remote.html), and the list of paired phones.
// Portal + data-scope like UiServerDialog. B closes it. A new code is fetched on open and every time it expires.
import { signal } from '@preact/signals';
import { useEffect, useRef, useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import qrcode from 'qrcode-generator';
import { Icon } from './icons';
import { focusEl, focusFirst } from '../lib/focus';
import { pushHandler } from '../lib/input';
import { dialogClosed, newCode, remoteEvent, remotes, unpair } from '../lib/remote';
import { relDay, fmtTime, dayKey, fmtDayDate } from '../lib/clock';
import { lang, t, tOpt } from '../lib/i18n';
import '../styles/remote-pair.css';

const open = signal<{ invoker: HTMLElement | null } | null>(null);

export function openRemoteDialog() {
  open.value = { invoker: document.activeElement as HTMLElement | null };
}

function close() {
  const inv = open.value?.invoker;
  open.value = null;
  dialogClosed();
  if (inv?.isConnected) focusEl(inv);
}

export function RemoteDialog() {
  return open.value ? createPortal(<Pair />, document.getElementById('app') ?? document.body) : null;
}

/** Phone page address. On the public mount the document base is /jellyshell/, so a relative URL keeps the prefix. */
export const remotePageUrl = () => new URL('remote', document.baseURI).href;

function qrSvg(text: string) {
  const q = qrcode(0, 'M');
  q.addData(text);
  q.make();
  return q.createSvgTag({ cellSize: 4, margin: 4, scalable: true });
}

const seenLabel = (s: number) => {
  const k = dayKey(s * 1000);
  return `${relDay(k) ?? fmtDayDate(k)} ${fmtTime(s * 1000)}`;
};

function Pair() {
  const [code, setCode] = useState<{ code: string; until: number } | null>(null);
  const [err, setErr] = useState<'' | 'pair.signIn' | 'pair.off' | 'pair.unreachable'>('');
  const [now, setNow] = useState(Date.now());
  const ref = useRef<HTMLDivElement>(null);
  const since = useRef(Date.now());

  const refresh = () => {
    setErr('');
    newCode()
      .then((c) => setCode({ code: c.code, until: Date.now() + c.ttlMs }))
      .catch((e) => setErr(e?.status === 401 ? 'pair.signIn' : e?.status === 404 ? 'pair.off' : 'pair.unreachable'));
  };
  useEffect(() => {
    refresh();
    requestAnimationFrame(() => focusEl(ref.current?.querySelector<HTMLElement>('[data-fkey="rp-close"]')) || focusFirst(ref.current));
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    const off = pushHandler((ev) => {
      if (ev.action === 'back' || ev.action === 'menu') {
        if (!ev.repeat) close();
        return true;
      }
      return false;
    });
    return () => {
      window.clearInterval(timer);
      off();
    };
  }, []);
  useEffect(() => {
    if (code && now > code.until) refresh();
  }, [now]);
  // A phone just paired: the code is spent, get a fresh one (for a second phone).
  useEffect(() => {
    const e = remoteEvent.value;
    if (e?.kind === 'paired' && e.at > since.current) {
      since.current = e.at;
      refresh();
    }
  }, [remoteEvent.value]);

  const url = remotePageUrl();
  // The language rides along, so the phone's pairing screen opens in it too (remote/i18n.ts). English adds nothing.
  const qrUrl = code ? `${url}#${code.code}${lang.value === 'en' ? '' : '-' + lang.value}` : url;
  const left = code ? Math.max(0, Math.floor((code.until - now) / 1000)) : 0;
  const list = remotes.value ?? [];
  const justPaired = remoteEvent.value?.kind === 'paired' && now - remoteEvent.value.at < 6000 ? remoteEvent.value : null;

  return (
    <div class="rp-wrap" data-backdrop>
      <div class="rp login-panel" data-scope ref={ref}>
        <h2>
          <Icon name="phone" /> {t('set.phoneRemote')}
        </h2>
        <div class="rp-body">
          <div class="rp-qr" dangerouslySetInnerHTML={{ __html: qrSvg(qrUrl) }} />
          <div class="rp-side">
            <p class="rp-hint">{t('pair.scan')}</p>
            <div class="rp-url">{url.replace(/^https?:\/\//, '')}</div>
            <p class="rp-hint">{t('pair.enterCode')}</p>
            <div class={'rp-code' + (code ? '' : ' wait')}>{code ? `${code.code.slice(0, 3)} ${code.code.slice(3)}` : err ? '— — —' : '· · ·'}</div>
            <div class="rp-ttl">{err ? t(err) : code ? t('pair.newIn', { time: `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` }) : t('pair.getting')}</div>
            {justPaired && (
              <div class="rp-ok" role="status">
                <Icon name="check" /> {t('pair.connected', { name: justPaired.name ? devName(justPaired.name) : t('pair.phone') })}
              </div>
            )}
            <p class="rp-tip">{isConsole() ? t('pair.tipConsole') : t('pair.tipTv')}</p>
            <div class="btn-row rp-btns">
              <div class="btn focusable" tabIndex={-1} data-fkey="rp-close" onClick={close}>
                {t('common.done')}
              </div>
              <div class="btn focusable" tabIndex={-1} data-fkey="rp-new" onClick={refresh}>
                <Icon name="restart" /> {t('pair.newCode')}
              </div>
            </div>
          </div>
        </div>
        {list.length > 0 && (
          <div class="rp-list">
            <h3>{t('pair.phones')}</h3>
            {list.map((r) => (
              <div class="rp-row focusable" tabIndex={-1} key={r.id} data-fkey={'rp-' + r.id} onClick={() => unpair(r.id).catch(() => {})}>
                <Icon name="phone" />
                <span class="rp-name">{devName(r.name)}</span>
                <span class="rp-seen">{t('pair.lastUsed', { when: seenLabel(r.seen) })}</span>
                <span class="rp-act">
                  <Icon name="trash" /> {t('pair.remove')}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

const isConsole = () => /Xbox/i.test(navigator.userAgent) || !!(window as any).chrome?.webview;
/** Phones name themselves in English when pairing ("Android phone"); "iPhone" and the like stay. */
const devName = (n: string) => tOpt('dev.' + n) ?? n;
