// Something the <video> can really play, so the player and picture-in-picture run for real: 42 minutes of silence as a WAV
// (made here, no binary in the repo, no codec needed), with byte ranges so seeking and resume points work.
import { JF, type Handler } from './net';

const RATE = 3000; // Chromium's minimum
const SECONDS = 42 * 60;
const wav = (() => {
  const n = RATE * SECONDS;
  const b = Buffer.alloc(44 + n, 128);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + n, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); // PCM
  b.writeUInt16LE(1, 22); // mono
  b.writeUInt32LE(RATE, 24);
  b.writeUInt32LE(RATE, 28);
  b.writeUInt16LE(1, 32);
  b.writeUInt16LE(8, 34);
  b.write('data', 36);
  b.writeUInt32LE(n, 40);
  return b;
})();

/** GET /Videos/<id>/stream. `file`: other content than the silent WAV (screenshots). */
export function streams(file?: { body: Buffer; contentType: string }): Handler {
  const { body, contentType } = file ?? { body: wav, contentType: 'audio/wav' };
  return (url, req) => {
    if (url.origin !== JF || req.method() !== 'GET' || !/^\/Videos\/[^/]+\/stream$/.test(url.pathname)) return;
    const m = /^bytes=(\d+)-(\d*)$/.exec(req.headers().range ?? '');
    if (!m) return { body, contentType, headers: { 'accept-ranges': 'bytes' } };
    const from = Number(m[1]);
    const to = Math.min(m[2] ? Number(m[2]) : Infinity, body.length - 1);
    if (from >= body.length) return { status: 416, headers: { 'content-range': `bytes */${body.length}` } };
    return { status: 206, body: body.subarray(from, to + 1), contentType, headers: { 'accept-ranges': 'bytes', 'content-range': `bytes ${from}-${to}/${body.length}` } };
  };
}
