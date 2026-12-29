// Phone remote texts. Its own small dictionary, so the phone page doesn't carry the app's. Types and rules: lib/i18n/core.ts.
// Language: the phone follows the paired TV (its state carries `lang`), because the track, picture and episode labels it
// shows are written by the TV. Before pairing: the QR code's hint ("#123456-uk"), the switch on the pairing screen, or the
// JellyShell setting of this browser.
import { capFirst, isLang, lang, makeT, setLang } from '../lib/i18n/core';
import type { Lang, Source, Translation } from '../lib/i18n/core';

const LANG_KEY = 'jsr.lang';

export const remoteEn = {
  'title': 'JellyShell Remote',
  'on': 'On',
  'off': 'Off',
  'done': 'Done',
  'cancel': 'Cancel',
  // pairing
  'pair.title': 'Pair with your TV',
  'pair.text': 'On the TV open JellyShell → Settings → Phone remote, then enter the code shown there.',
  'pair.go': 'Pair',
  'pair.busy': 'Pairing…',
  'pair.failed': 'Could not pair',
  'pair.tip': 'Tip: Share → Add to Home Screen gives you a full-screen remote. The pairing carries over.',
  'err.code': 'That code is wrong or expired. Check the TV.',
  'err.tooMany': 'too many attempts, wait a minute',
  'err.paused': 'pairing paused, try again in a few minutes',
  'err.off': 'phone remote is off',
  'err.slow': 'slow down',
  'err.http': 'Error {code}',
  'err.net': 'No connection to the server',
  // pad
  'pad.hint': 'Swipe to move · tap for OK · hold for menu',
  'pad.swipe': 'Swipe pad',
  'pad.dpad': 'D-pad',
  'dir.up': 'Up',
  'dir.down': 'Down',
  'dir.left': 'Left',
  'dir.right': 'Right',
  'btn.back': 'Back',
  'btn.keyboard': 'Keyboard',
  'btn.view': 'View',
  'btn.menu': 'Menu',
  'btn.pp': 'Play / pause',
  // keyboard
  'kb.in': 'Typing in {label}',
  'kb.tv': 'Type on the TV',
  'kb.password': 'Password',
  'kb.placeholder': 'Search or type…',
  'kb.enter': 'Enter',
  'kb.selected': '{label} is selected. Tap to type',
  // header, menu
  'net.none': 'No connection',
  'net.offline': 'Offline',
  'net.notListening': "{host} isn't listening. Open JellyShell on it.",
  'nowPlaying': 'Now playing',
  'options': 'Options',
  'menu.paired': 'Paired with {host}',
  'menu.unpair': 'Unpair this {device}',
  'dev.device': 'device',
  'dev.Android phone': 'Android phone',
  // now playing panel
  'np.play': 'Play',
  'np.pause': 'Pause',
  'np.back': 'Back {n} seconds',
  'np.fwd': 'Forward {n} seconds',
  'np.audio': 'Audio',
  'np.subs': 'Subtitles',
  'np.subsOff': 'Off',
  'np.eps': 'Episodes',
  'np.epsN': { one: '{n} in this season', other: '{n} in this season' },
  'np.watched': 'Watched',
  'np.picture': 'Picture',
  'np.pictureTitle': 'Picture (HDR brightness)',
  'np.brightness': 'Brightness',
  'np.contrast': 'Contrast',
  'np.pictureNote': 'Changing it restarts the stream on the TV for a moment.',
  'np.custom': 'Custom',
  'np.timing': 'Timing {offset}',
  'np.sec': '{n} s',
  'np.earlier': 'Show earlier',
  'np.later': 'Show later',
  'np.reset': 'Reset timing',
  'np.next': 'Next: {label}',
  'np.boost': 'Audio boost',
  'np.db': '+{n} dB',
  'np.noBoost': 'Not on this TV',
  'np.night': 'Night mode',
  'skip.Intro': 'Skip Intro',
  'skip.Recap': 'Skip Recap',
  'skip.Preview': 'Skip Preview',
  // lock screen
  'lock.title': 'Lock screen controls',
  'lock.on': 'On: silent audio is playing on this phone',
  'lock.off': 'Pause from the lock screen. Plays silent audio here, so your music stops',
  'lock.resume': 'Tap Play here or on the lock screen to resume the controls',
  'lock.none': 'This browser has no lock screen media controls',
  'lock.failed': 'Could not start the lock screen controls ({name})',
} as const satisfies Source;

export const remoteUk: Translation<typeof remoteEn> = {
  'title': 'Пульт JellyShell',
  'on': 'Увімкнено',
  'off': 'Вимкнено',
  'done': 'Готово',
  'cancel': 'Скасувати',
  'pair.title': 'Під’єднайте телефон до телевізора',
  'pair.text': 'На телевізорі відкрийте JellyShell → Налаштування → Пульт у телефоні та введіть код, який там з’явиться.',
  'pair.go': 'Під’єднати',
  'pair.busy': 'Під’єднуємо…',
  'pair.failed': 'Не вдалося під’єднати',
  'pair.tip': 'Порада: Поділитися → На початковий екран — і пульт відкриватиметься на весь екран. Під’єднувати ще раз не потрібно.',
  'err.code': 'код неправильний або вже не діє. Перевірте його на телевізорі.',
  'err.tooMany': 'забагато спроб, зачекайте хвилину',
  'err.paused': 'під’єднання призупинено, спробуйте за кілька хвилин',
  'err.off': 'пульт у телефоні вимкнено на сервері',
  'err.slow': 'забагато запитів, зачекайте трохи',
  'err.http': 'Помилка {code}',
  'err.net': 'Немає зв’язку із сервером',
  'pad.hint': 'Проведіть пальцем — рух · торкніться — OK · утримуйте — меню',
  'pad.swipe': 'Керування жестами',
  'pad.dpad': 'Кнопки зі стрілками',
  'dir.up': 'Вгору',
  'dir.down': 'Вниз',
  'dir.left': 'Ліворуч',
  'dir.right': 'Праворуч',
  'btn.back': 'Назад',
  'btn.keyboard': 'Клавіатура',
  'btn.view': 'View',
  'btn.menu': 'Меню',
  'btn.pp': 'Відтворити / пауза',
  'kb.in': 'Введення: {label}',
  'kb.tv': 'Введення на телевізорі',
  'kb.password': 'Пароль',
  'kb.placeholder': 'Введіть текст…',
  'kb.enter': 'Ввести',
  'kb.selected': 'Вибрано поле «{label}». Торкніться, щоб увести текст',
  'net.none': 'Немає зв’язку',
  'net.offline': 'Не в мережі',
  'net.notListening': '{host} не відповідає. Відкрийте на ньому JellyShell.',
  'nowPlaying': 'Зараз відтворюється',
  'options': 'Параметри',
  'menu.paired': 'Під’єднано до: {host}',
  'menu.unpair': 'Від’єднати цей {device}',
  'dev.device': 'пристрій',
  'dev.Android phone': 'телефон Android',
  'np.play': 'Відтворити',
  'np.pause': 'Пауза',
  'np.back': 'Назад на {n} с',
  'np.fwd': 'Вперед на {n} с',
  'np.audio': 'Звук',
  'np.subs': 'Субтитри',
  'np.subsOff': 'Без субтитрів',
  'np.eps': 'Серії',
  'np.epsN': { one: '{n} серія в сезоні', few: '{n} серії в сезоні', many: '{n} серій у сезоні', other: '{n} серії в сезоні' },
  'np.watched': 'Переглянуто',
  'np.picture': 'Зображення',
  'np.pictureTitle': 'Зображення (яскравість HDR)',
  'np.brightness': 'Яскравість',
  'np.contrast': 'Контраст',
  'np.pictureNote': 'Після зміни відео на телевізорі на мить перезапуститься.',
  'np.custom': 'Своє',
  'np.timing': 'Зсув {offset}',
  'np.sec': '{n} с',
  'np.earlier': 'Показувати раніше',
  'np.later': 'Показувати пізніше',
  'np.reset': 'Скинути зсув',
  'np.next': 'Далі: {label}',
  'np.boost': 'Підсилення звуку',
  'np.db': '+{n} дБ',
  'np.noBoost': 'Недоступно на цьому екрані',
  'np.night': 'Нічний режим',
  'skip.Intro': 'Пропустити заставку',
  'skip.Recap': 'Пропустити короткий зміст',
  'skip.Preview': 'Пропустити анонс',
  'lock.title': 'Керування з екрана блокування',
  'lock.on': 'Увімкнено: телефон відтворює беззвучне аудіо',
  'lock.off': 'Пауза просто з екрана блокування. Телефон відтворюватиме беззвучне аудіо, тож ваша музика зупиниться',
  'lock.resume': 'Натисніть «Відтворити» тут або на екрані блокування, щоб повернути керування',
  'lock.none': 'Цей браузер не підтримує керування з екрана блокування',
  'lock.failed': 'Не вдалося ввімкнути керування з екрана блокування ({name})',
};

export const t = makeT(remoteEn, remoteUk);

/** Relay errors come as English text: English shows them untouched, other languages show the known ones translated. */
export function errMsg(e: unknown): string {
  const msg = String((e as { message?: unknown } | null)?.message ?? '');
  if (!msg) return t('pair.failed');
  if (lang.value === 'en') return msg;
  const http = /^Error (\d+)$/.exec(msg);
  if (http) return t('err.http', { code: http[1] });
  if (e instanceof TypeError) return t('err.net');
  const key = (['err.code', 'err.tooMany', 'err.paused', 'err.off', 'err.slow'] as const).find((k) => remoteEn[k] === msg);
  return key ? capFirst(t(key)) : msg;
}

export { lang };
export function chooseLang(l: unknown) {
  if (!isLang(l) || l === lang.value) return;
  setLang(l);
  localStorage.setItem(LANG_KEY, l);
}

function initial(): Lang {
  const hint = /-([a-z]{2})$/.exec(location.hash)?.[1];
  if (isLang(hint)) return hint;
  const saved = localStorage.getItem(LANG_KEY);
  if (isLang(saved)) return saved;
  try {
    const l = JSON.parse(localStorage.getItem('jellyshell.settings.v1') || '{}').uiLang;
    if (isLang(l)) return l;
  } catch {}
  return 'en';
}
if (typeof location !== 'undefined') {
  const l = initial();
  setLang(l);
  if (l !== 'en') localStorage.setItem(LANG_KEY, l);
}
