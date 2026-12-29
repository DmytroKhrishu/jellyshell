// Brightness / Contrast picker for HDR -> SDR tone mapping (Settings and the player's Picture button).
import { openPicker, dialog } from './Dialog';
import { picture, setPicture, BRIGHTNESS, CONTRAST, nearStep } from '../lib/picture';
import { t, tk } from '../lib/i18n';

/** Apply a new value (dialog pick or the phone remote): onChanged runs after the server accepted it (the player restarts
 *  its stream there). An open picture dialog is rebuilt so its tick follows the value. */
export async function applyPicture(v: { brightness?: number; contrast?: number }, onChanged?: () => void) {
  const req = setPicture(v); // optimistic: picture.value already holds the new value
  if (dialog.value) openPictureDialog(onChanged); // rebuild so the tick follows the new value
  const ok = await req;
  if (!ok && dialog.value) openPictureDialog(onChanged); // reverted
  if (ok) onChanged?.();
  return ok;
}

/** onChanged runs after the server accepted a new value (the player restarts its stream there). */
export function openPictureDialog(onChanged?: () => void) {
  const p = picture.value;
  if (!p) return;
  const pick = (v: { brightness?: number; contrast?: number }) => applyPicture(v, onChanged);
  openPicker(
    [
      {
        title: t('pic.brightness'),
        icon: 'brightness',
        note: t('pic.note'),
        options: BRIGHTNESS.map(([v, l]) => ({ label: tk(l), value: String(v), selected: v === nearStep(BRIGHTNESS, p.brightness) })),
        onPick: (v) => pick({ brightness: +v }),
      },
      {
        title: t('pic.contrast'),
        icon: 'contrast',
        options: CONTRAST.map(([v, l]) => ({ label: tk(l), value: String(v), selected: v === nearStep(CONTRAST, p.contrast) })),
        onPick: (v) => pick({ contrast: +v }),
      },
    ],
    false,
  );
}
