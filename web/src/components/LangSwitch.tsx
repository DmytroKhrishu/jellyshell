// Interface language on the screens before Settings can be reached (sign-in, first-run server address).
// Each language is written in itself. Last in the panel, so it never takes the initial focus.
import { UI_LANGS } from '../lib/i18n';
import { settings, updateSettings } from '../lib/settings';

export function LangSwitch() {
  const cur = settings.value.uiLang;
  return (
    <div class="login-langs" data-group="login-langs">
      {UI_LANGS.map(([l, name]) => (
        <div key={l} lang={l} class={'pill focusable' + (l === cur ? ' selected' : '')} role="button" aria-pressed={l === cur} tabIndex={-1} data-fkey={'login-lang-' + l} onClick={() => updateSettings({ uiLang: l })}>
          {name}
        </div>
      ))}
    </div>
  );
}
