// HDR -> SDR picture controls. With HDR Off, Jellyfin tone-maps HDR10/DV/HLG on the server (QSV procamp + tonemap_vaapi);
// brightness/contrast are Jellyfin's VppTonemapping* values (server-wide, admin-only) via web-poc/picture_proxy.py.
// They affect NEW transcodes only, so the player restarts its stream at the current position after a change.
import { signal } from '@preact/signals';
import { auth } from './jellyfin';
import { log } from './log';
import { noPageServer } from './uisource';
import { tk } from './i18n';
import type { PlainKey } from './i18n';

export interface Picture {
  brightness: number;
  contrast: number;
  canEdit: boolean;
}

export const picture = signal<Picture | null>(null);

/** Measured mean luma on a 4K DV/HDR10 film: 40 / 56 / 77 / 102 for b = 0 / 16 / 32 / 48 (SDR content sits ~80-110). */
export const BRIGHTNESS: [number, PlainKey][] = [
  [8, 'pic.b8'],
  [16, 'pic.b16'],
  [28, 'pic.b28'],
  [40, 'pic.b40'],
  [52, 'pic.b52'],
];
export const CONTRAST: [number, PlainKey][] = [
  [1, 'pic.c1'],
  [1.15, 'pic.c1.15'],
  [1.3, 'pic.c1.3'],
];

const near = (list: [number, PlainKey][], v: number) => list.reduce((a, b) => (Math.abs(b[0] - v) < Math.abs(a[0] - v) ? b : a));
/** The step a saved value belongs to. */
export const nearStep = (list: [number, PlainKey][], v: number) => near(list, v)[0];
export const brightnessLabel = (v: number) => tk(near(BRIGHTNESS, v)[1]);
export const contrastLabel = (v: number) => tk(near(CONTRAST, v)[1]);
export const nextStep = (list: [number, PlainKey][], v: number) => list[(list.indexOf(near(list, v)) + 1) % list.length][0];

/** [value, label] pairs in the interface language (the phone remote shows these). */
export const stepLabels = (list: [number, PlainKey][]): [number, string][] => list.map(([v, k]) => [v, tk(k)]);

async function call(body?: Partial<Picture>): Promise<Picture> {
  const a = auth.value;
  const res = await fetch('api/picture', {
    method: body ? 'POST' : 'GET',
    cache: 'no-store',
    headers: { 'X-Jellyfin-Token': a?.token ?? '', 'X-Jellyfin-User': a?.userId ?? '', ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error || String(res.status));
  return data as Picture;
}

export async function loadPicture() {
  if (noPageServer()) return picture.value; // bundled: no api/picture (row + player button stay hidden)
  try {
    picture.value = await call();
  } catch (e: any) {
    log('picture load failed', String(e?.message ?? e));
  }
  return picture.value;
}

export async function setPicture(p: { brightness?: number; contrast?: number }) {
  const prev = picture.value;
  if (prev) picture.value = { ...prev, ...p }; // optimistic: the label updates at once
  try {
    picture.value = await call(p);
    log('picture set', picture.value);
    return true;
  } catch (e: any) {
    picture.value = prev;
    log('picture set failed', String(e?.message ?? e));
    return false;
  }
}
