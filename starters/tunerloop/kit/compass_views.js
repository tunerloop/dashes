// kit/compass_views.js: the app's kit/compass_views.js as forked with tunerloop-dash. Yours to change.
// The compass pages in the glance look (trend_views.js glanceHead: two big numbers over an amber
// window), for the dash's pages.js (kit/gauge.js makeGlance views 'mix' and 'g'):
//  - mixture (mix): both banks against the target. Up and down is the banks together (the fuel
//    table), left and right is them disagreeing (a leak or an injector on one side). Rings at 3, 6
//    and 9 %, the last 2 s as a trail, the last 30 s as a faint cloud, the dot now coloured by how far
//    off it is, and in a line what it means when something wants attention.
//  - balance: the banks against each other by throttle (hist.bands): a bar for each throttle band,
//    up where bank 2 is leaner, down where bank 1 is, the band the throttle is in now marked. A split
//    that changes with throttle is the throttle sync; one the same at every throttle is an injector or
//    a wideband.
//  - g: the phone's lateral and long g, rings at 0.5 and 1.0 g, the last 10 s as a fading trail, and
//    this drive's peaks marked on each axis (hist.peak).
//  - gtoday, gdays: the grip used, from the hub: each 15 minutes of today (each day of the last 30)
//    as a diamond out to its hardest accel, braking, left and right, newest brightest, the record
//    each way marked (drawGEnvelope, from the phone's 5 s rows: recorder.js).
// Both read the 25-a-second rings (hist.fast); the numbers on top are the newest, steadied over a
// moment so they read at a glance.
import { hist, FAST_HZ, TPS_BANDS, bandOf } from './hist.js';
import { CHANNELS } from './channels.js';
import { prep, themeOf, typeScale, font, text, line, signed } from './kit.js';
import { glanceHead } from './glance_frame.js';
import { trendData } from './trend_data.js';

const F = hist.fast, clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// The banks' error from the target, averaged over 0.4 s from sample k: [together, split] as
// fractions (0.05 = 5 % lean), or null while there is no reading or the injectors are cut.
export function bankErr(k, f = F, cut = hist.cut) {
  let n = 0, a = 0, b = 0;
  for (let q = k; q < k + 10; q++) {
    const t = f.lambda_target.at(q) || 1, x = f.lambda1.at(q), y = f.lambda2.at(q);
    if (cut.at(q) > 0.5 || Number.isNaN(x) || Number.isNaN(y)) continue;
    n++; a += x / t - 1; b += y / t - 1;
  }
  return n && cut.at(k) < 0.5 ? [(a + b) / (2 * n), (b - a) / n] : null;
}

// What a mixture error means, in a line, or '' when it's on target (like a race dash: only what
// needs attention). e: [together, split]; null is overrun.
export function mixVerdict(e) {
  if (!e) return 'Overrun, fuel cut';
  const which = (key) => (CHANNELS[key]?.note ? `, ${CHANNELS[key].note}` : '');
  if (Math.abs(e[1]) > 0.04) return e[1] > 0 ? `Bank 2 leaner: leak or injector${which('lambda2')}` : `Bank 1 leaner: leak or injector${which('lambda1')}`;
  if (Math.abs(e[0]) > 0.03) return e[0] > 0 ? 'Both lean: fuel table' : 'Both rich: fuel table';
  return '';
}

// Bank balance from hist.bands: each band's split (null until it has 2 s of readings), the idle
// band's, the mean of the bands from 3 % up (weighted by readings), and what it means in a line, or
// '' when nothing wants attention.
const BAND_MIN = 2 * FAST_HZ, OFF_IDLE = TPS_BANDS.indexOf(3);
export function balance(bands = hist.bands) {
  const split = bands.map((x) => (x.n >= BAND_MIN ? x.v : null));
  let s = 0, n = 0;
  bands.forEach((x, i) => { if (i >= OFF_IDLE && split[i] !== null) { const w = Math.min(x.n, 20 * FAST_HZ); s += x.v * w; n += w; } });
  const idle = split[0], off = n ? s / n : null, seen = split.filter((v) => v !== null);
  let say = '';
  if (idle !== null && off !== null && Math.abs(idle - off) > 0.04) say = 'Changes with throttle: throttle sync';
  else if (seen.length >= 2 && (seen.every((v) => v > 0.04) || seen.every((v) => v < -0.04))) say = 'Same at all throttle: injector or wideband';
  return { split, idle, off, say };
}

export function drawBalance(cv) {
  const c = prep(cv); if (!c) return;
  const [g, w, h] = c, T = themeOf(cv), Z = typeScale(w, h), pct = (x) => (x === null ? '-' : `${signed(x * 100, 1)}%`);
  const { split, idle, off, say } = balance(), now = bandOf(F.tps_pct.at(0));
  const { p, top } = glanceHead(cv, g, w, h, T, Z, [['Idle', pct(idle), 'bank 2 +'], ['Off idle', pct(off), 'bank 2 +']], ['+88.8%']);
  const W = windowAt(g, T, w, h, p, top), ink = T.chartLine || T.fg, fs = Math.max(10, Math.min(13, Z.lbl * 1.05)), f = small(T, Z);
  const x0 = W.x + fs * 2.6, x1 = W.x + W.w - fs * 0.6, y0 = W.y + fs * 1.8, y1 = W.y + W.h - fs * (say ? 3.6 : 2.4), cy = (y0 + y1) / 2, rng = 0.1;
  const Y = (v) => cy - clamp(v, -rng, rng) / rng * (y1 - y0) / 2, slot = (x1 - x0) / TPS_BANDS.length;
  for (const r of [-0.09, -0.06, -0.03, 0.03, 0.06, 0.09]) {                    // the scale, as the compass's rings
    line(g, x0, Y(r), x1, Y(r), T.grid);
    text(g, `${signed(r * 100, 0)}`, x0 - 4, Y(r) + fs * 0.35, font(T, Math.max(9, fs - 2), 600), T.label, 'right');
  }
  line(g, x0, cy, x1, cy, ink, 1.5);
  split.forEach((v, i) => {
    const bx = x0 + slot * i + slot * 0.18, bw = slot * 0.64, live = i === now;
    if (v === null) { g.globalAlpha = 0.5; line(g, bx + bw * 0.3, cy, bx + bw * 0.7, cy, T.label, 2); g.globalAlpha = 1; }
    else {
      const far = Math.abs(v), y = Y(v);
      g.save(); g.globalAlpha = live ? 1 : 0.55; g.fillStyle = far > 0.06 ? T.red : far > 0.03 ? (T.warn || ink) : ink;
      if (live) { g.shadowColor = ink; g.shadowBlur = T.chartGlow; }
      g.fillRect(bx, Math.min(y, cy), bw, Math.max(1.5, Math.abs(y - cy))); g.restore();
    }
    if (live) { g.fillStyle = ink; g.beginPath(); g.moveTo(bx + bw / 2, y1 + fs * 0.4); g.lineTo(bx + bw / 2 - 5, y1 + fs * 0.4 + 7); g.lineTo(bx + bw / 2 + 5, y1 + fs * 0.4 + 7); g.fill(); }
    text(g, i === TPS_BANDS.length - 1 ? `${TPS_BANDS[i]}+` : `${TPS_BANDS[i]}`, bx + bw / 2, y1 + fs * 1.9, f, live ? ink : T.label, 'center');
  });
  text(g, 'Bank 2 leaner', W.x + 5, W.y + fs + 3, f, T.label, 'left');
  text(g, 'Throttle %', W.x + W.w - 5, W.y + fs + 3, f, T.label, 'right');
  text(g, 'Bank 1 leaner', x0 + 4, y1 - 4, f, T.label, 'left');
  if (say) text(g, say, W.x + 5, W.y + W.h - 6, font(T, fs, 700), T.warn || ink, 'left');
}

// The window under the numbers, and the largest circle in it: { x, y, w, h, cx, cy, r }.
function windowAt(g, T, w, h, p, top) {
  const x = p, y = top, ww = w - 2 * p, hh = h - top - p;
  g.save(); g.beginPath(); g.roundRect(x, y, ww, hh, 8); g.fillStyle = T.chartBg; g.fill(); g.restore();
  const r = Math.max(10, Math.min(ww, hh) / 2 - Math.max(14, Math.min(ww, hh) * 0.08));
  return { x, y, w: ww, h: hh, cx: x + ww / 2, cy: y + hh / 2, r };
}
const small = (T, Z) => font(T, Math.max(10, Math.min(13, Z.lbl * 1.05)), 600);

export function drawMixCompass(cv) {
  const c = prep(cv); if (!c) return;
  const [g, w, h] = c, T = themeOf(cv), Z = typeScale(w, h), now = bankErr(0), pct = (x) => `${signed(x * 100, 1)}%`;
  const { p, top } = glanceHead(cv, g, w, h, T, Z, [['Together', now ? pct(now[0]) : '-', 'lean +'], ['Split', now ? pct(now[1]) : '-', 'bank 2 +']], ['+88.8%']);
  const W = windowAt(g, T, w, h, p, top), rng = 0.1, k = W.r / rng, ink = T.chartLine || T.fg;
  const P = (e) => [W.cx + clamp(e[1], -rng, rng) * k, W.cy - clamp(e[0], -rng, rng) * k];
  g.save(); g.beginPath(); g.arc(W.cx, W.cy, W.r, 0, 7); g.clip();
  for (const r of [0.03, 0.06, 0.09]) { g.strokeStyle = r === 0.03 ? ink : T.grid; g.globalAlpha = r === 0.03 ? 0.5 : 1; g.lineWidth = 1.5; g.beginPath(); g.arc(W.cx, W.cy, r * k, 0, 7); g.stroke(); }
  g.globalAlpha = 1;
  line(g, W.cx - W.r, W.cy, W.cx + W.r, W.cy, T.grid); line(g, W.cx, W.cy - W.r, W.cx, W.cy + W.r, T.grid);
  g.fillStyle = ink; g.globalAlpha = 0.22;                                   // the last 30 s
  for (let q = 0; q < F.lambda1.len - 10; q += 3) { const e = bankErr(q); if (e) { const [x, y] = P(e); g.fillRect(x - 1.5, y - 1.5, 3, 3); } }
  g.globalAlpha = 1;
  let prev = null;                                                            // the last 2 s
  for (let q = 2 * FAST_HZ; q >= 0; q -= 2) { const e = bankErr(q); if (!e) { prev = null; continue; } const pt = P(e); if (prev) line(g, prev[0], prev[1], pt[0], pt[1], ink, 2.5); prev = pt; }
  if (now) {
    const [x, y] = P(now), worst = Math.max(Math.abs(now[0]), Math.abs(now[1]) / 1.3);
    g.save(); g.shadowColor = ink; g.shadowBlur = T.chartGlow; g.fillStyle = worst > 0.06 ? T.red : worst > 0.03 ? (T.warn || ink) : ink;
    g.beginPath(); g.arc(x, y, Math.max(5, W.r * 0.07), 0, 7); g.fill(); g.restore();
  }
  g.restore();
  const f = small(T, Z), fs = Math.max(10, Math.min(13, Z.lbl * 1.05));
  for (const r of [0.03, 0.06, 0.09]) text(g, `${r * 100}%`, W.cx + r * k + 3, W.cy - 3, font(T, Math.max(9, fs - 2), 600), T.label, 'left');   // the rings' scale
  text(g, 'Both lean', W.cx, W.cy - W.r - 4, f, T.label, 'center');
  text(g, 'Both rich', W.cx, W.cy + W.r + fs + 2, f, T.label, 'center');
  text(g, 'Bank 1 leaner', W.x + 5, W.y + fs + 3, f, T.label, 'left');
  text(g, 'Bank 2 leaner', W.x + W.w - 5, W.y + fs + 3, f, T.label, 'right');
  const say = mixVerdict(now);
  if (say) text(g, say, W.x + 5, W.y + W.h - 6, font(T, fs, 700), now ? (T.warn || ink) : T.label, 'left');
}

export function drawGCompass(cv) {
  const c = prep(cv); if (!c) return;
  const [g, w, h] = c, T = themeOf(cv), Z = typeScale(w, h), steady = (ring) => { let s = 0, n = 0; for (let q = 0; q < 8; q++) { const x = ring.at(q); if (!Number.isNaN(x)) { s += x; n++; } } return n ? s / n : null; };
  const lat = steady(F.g_lat), lon = steady(F.g_long), gs = (x) => (x === null ? '-' : Math.abs(x).toFixed(2));
  const side = (x, neg, pos) => (x === null || Math.abs(x) < 0.05 ? 'g' : `g ${x < 0 ? neg : pos}`);
  const { p, top } = glanceHead(cv, g, w, h, T, Z, [['Lateral', gs(lat), side(lat, 'left', 'right')], ['Long', gs(lon), side(lon, 'braking', 'accel')]], ['8.88']);
  const W = windowAt(g, T, w, h, p, top), max = 1.2, k = W.r / max, ink = T.chartLine || T.fg;
  const P = (x, y) => [W.cx + clamp(x, -max, max) * k, W.cy - clamp(y, -max, max) * k];
  g.save(); g.beginPath(); g.arc(W.cx, W.cy, W.r, 0, 7); g.clip();
  for (const r of [0.5, 1]) { g.strokeStyle = T.grid; g.lineWidth = 1.5; g.beginPath(); g.arc(W.cx, W.cy, r * k, 0, 7); g.stroke(); }
  line(g, W.cx - W.r, W.cy, W.cx + W.r, W.cy, T.grid); line(g, W.cx, W.cy - W.r, W.cx, W.cy + W.r, T.grid);
  const span = 10 * FAST_HZ; let prev = null;                                // the last 10 s, fading
  for (let q = span; q >= 0; q -= 2) {
    const x = F.g_lat.at(q), y = F.g_long.at(q); if (Number.isNaN(x) || Number.isNaN(y)) { prev = null; continue; }
    const pt = P(x, y); if (prev) { g.globalAlpha = 0.12 + 0.88 * (1 - q / span); line(g, prev[0], prev[1], pt[0], pt[1], ink, 3); } prev = pt;
  }
  g.globalAlpha = 1;
  const pk = hist.peak;                                                       // this drive's peaks
  g.fillStyle = T.red; for (const [x, y] of [[-pk.l, 0], [pk.r, 0], [0, pk.a], [0, -pk.b]]) { if (!(Math.abs(x) + Math.abs(y))) continue; const [a, b] = P(x, y); g.beginPath(); g.arc(a, b, 3.5, 0, 7); g.fill(); }
  if (lat !== null && lon !== null) { const [x, y] = P(lat, lon); g.save(); g.shadowColor = ink; g.shadowBlur = T.chartGlow; g.fillStyle = ink; g.beginPath(); g.arc(x, y, Math.max(5, W.r * 0.07), 0, 7); g.fill(); g.restore(); }
  g.restore();
  const f = small(T, Z), fs = Math.max(10, Math.min(13, Z.lbl * 1.05));
  for (const r of [0.5, 1]) text(g, `${r.toFixed(1)} g`, W.cx + r * k + 3, W.cy - 3, font(T, Math.max(9, fs - 2), 600), T.label, 'left');   // the rings' scale
  text(g, 'Accel', W.cx, W.cy - W.r - 4, f, T.label, 'center');
  text(g, 'Braking', W.cx, W.cy + W.r + fs + 2, f, T.label, 'center');
  text(g, `Peaks  L ${pk.l.toFixed(2)}  R ${pk.r.toFixed(2)}`, W.x + 5, W.y + fs + 3, f, T.label, 'left');
  text(g, `A ${pk.a.toFixed(2)}  B ${pk.b.toFixed(2)}`, W.x + W.w - 5, W.y + fs + 3, f, T.label, 'right');
  text(g, '10 s trail', W.x + 5, W.y + W.h - 6, f, T.label, 'left');
}

// Each bucket's hardest g each way, from the four peak channels' rows (trend_data.js: today's 15
// minutes or the last 30 days): [{ at, a, b, l, r }] oldest first (all as g, 0 or more), and the
// record each way over them all.
export function gEnvelope(rowsOf) {
  const by = new Map(), get = (id) => { if (!by.has(id)) by.set(id, { at: id, a: 0, b: 0, l: 0, r: 0 }); return by.get(id); };
  const take = (key, side, pick) => { for (const x of rowsOf(key)) { const v = pick(x); if (Number.isFinite(v)) get(x.at ?? x.day)[side] = Math.max(0, v); } };
  take('g_long_max', 'a', (x) => x.max);
  take('g_long_min', 'b', (x) => -x.min);
  take('g_lat_max', 'r', (x) => x.max);
  take('g_lat_min', 'l', (x) => -x.min);
  const buckets = [...by.values()].sort((x, y) => (x.at < y.at ? -1 : 1));
  const peak = { a: 0, b: 0, l: 0, r: 0 };
  for (const k of Object.keys(peak)) peak[k] = Math.max(0, ...buckets.map((x) => x[k]));
  return { buckets, peak };
}

export function drawGEnvelope(cv, kind) {
  const c = prep(cv); if (!c) return;
  const [g, w, h] = c, T = themeOf(cv), Z = typeScale(w, h), gs = (x) => (x ? x.toFixed(2) : '-');
  const { buckets, peak } = gEnvelope((key) => trendData(kind, key).rows);
  const { p, top } = glanceHead(cv, g, w, h, T, Z, [['Corner', gs(Math.max(peak.l, peak.r)), 'g'], ['Braking', gs(peak.b), 'g']], ['8.88']);
  const W = windowAt(g, T, w, h, p, top), max = Math.max(1.2, ...Object.values(peak)) * 1.05, k = W.r / max, ink = T.chartLine || T.fg;
  const P = (x, y) => [W.cx + x * k, W.cy - y * k];
  g.save(); g.beginPath(); g.arc(W.cx, W.cy, W.r, 0, 7); g.clip();
  for (const r of [0.5, 1]) { g.strokeStyle = T.grid; g.lineWidth = 1.5; g.beginPath(); g.arc(W.cx, W.cy, r * k, 0, 7); g.stroke(); }
  line(g, W.cx - W.r, W.cy, W.cx + W.r, W.cy, T.grid); line(g, W.cx, W.cy - W.r, W.cx, W.cy + W.r, T.grid);
  buckets.forEach((x, i) => {                                                  // oldest faint, newest bright
    g.globalAlpha = 0.15 + 0.85 * ((i + 1) / buckets.length);
    g.strokeStyle = ink; g.lineWidth = 2; g.beginPath();
    [[0, x.a], [x.r, 0], [0, -x.b], [-x.l, 0]].forEach(([a, b], j) => { const [u, v] = P(a, b); if (j) g.lineTo(u, v); else g.moveTo(u, v); });
    g.closePath(); g.stroke();
  });
  g.globalAlpha = 1;
  g.fillStyle = T.red; for (const [x, y] of [[-peak.l, 0], [peak.r, 0], [0, peak.a], [0, -peak.b]]) { if (!(Math.abs(x) + Math.abs(y))) continue; const [a, b] = P(x, y); g.beginPath(); g.arc(a, b, 3.5, 0, 7); g.fill(); }
  g.restore();
  const f = small(T, Z), fs = Math.max(10, Math.min(13, Z.lbl * 1.05));
  for (const r of [0.5, 1]) text(g, `${r.toFixed(1)} g`, W.cx + r * k + 3, W.cy - 3, font(T, Math.max(9, fs - 2), 600), T.label, 'left');
  text(g, 'Accel', W.cx, W.cy - W.r - 4, f, T.label, 'center');
  text(g, 'Braking', W.cx, W.cy + W.r + fs + 2, f, T.label, 'center');
  text(g, `Most  L ${peak.l.toFixed(2)}  R ${peak.r.toFixed(2)}`, W.x + 5, W.y + fs + 3, f, T.label, 'left');
  text(g, `A ${peak.a.toFixed(2)}  B ${peak.b.toFixed(2)}`, W.x + W.w - 5, W.y + fs + 3, f, T.label, 'right');
  text(g, buckets.length ? (kind === 'today' ? 'Today, each 15 min' : 'Last 30 days, each day') : 'No g saved yet', W.x + 5, W.y + W.h - 6, f, T.label, 'left');
}
