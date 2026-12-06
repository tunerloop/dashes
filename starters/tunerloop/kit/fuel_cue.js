// kit/fuel_cue.js: the app's kit/fuel_cue.js as forked with tunerloop-dash. Yours to change.
// The fuel coach box: one cue for the cell of the fuel table that would teach the most, from where the
// engine is now: the RPM to hold, which way to move the throttle, and a bar that fills while it is held
// ("3,000 rpm, a little more throttle, hold 5 s"). The cells come from the app (api.tune.fuel_next and
// fuel_axes: the hub's fuel correction from the ECU logs, read-only); the live reading is only the
// cursor. Holding a cell here marks it done for this drive: the numbers themselves come from the
// ECU log after the drive. The words change only when the cue does: nothing follows the needle.
import { num } from './channels.js';

const REACH = 2;            // cells: further than this from the target for AWAY_MS, and the nearest cell is picked instead
const AWAY_MS = 8000;
const WORD_MS = 500;        // a new throttle wording shows once it has lasted this long

function nearest(a, v) {
  if (!(v > a[0])) return 0;
  for (let i = 0; i < a.length - 1; i++) if (v < a[i + 1]) return (v - a[i]) / (a[i + 1] - a[i]) >= 0.5 ? i + 1 : i;
  return a.length - 1;
}
// The table cell the ECU weighs most at (rpm, tps), as the hub counts it.
export const cueCell = (axes, rpm, tps) => ({ row: nearest(axes.tps, tps), col: nearest(axes.rpm, rpm) });

// Which way to move the throttle to reach a cell.
export function throttleWords(cell, tps) {
  const d = cell.tps - tps;
  return Math.abs(d) < 2.5 ? 'hold the throttle' : `${Math.abs(d) < 10 ? 'a little ' : ''}${d > 0 ? 'more' : 'less'} throttle`;
}

// One step of the cue. st: { target, held (ms), away (ms), done: [keys] } ({} at first); tune: api.tune;
// r: the reading; dt: ms since the last step. Returns the next state; st.target is the cell to show
// (null: nothing to drive), st.inCell whether the engine is in it now.
export function cueStep(st, tune, r, dt) {
  const axes = tune?.fuel_axes, all = Array.isArray(tune?.fuel_next) ? tune.fuel_next : [];
  const done = st.done || [], key = (c) => `${c.rpm}/${c.tps}`;
  const open = axes ? all.filter((c) => !done.includes(key(c))) : [];
  if (!open.length) return { target: null, held: 0, away: 0, done, inCell: false };
  const rpm = num(r?.rpm), tps = num(r?.tps_pct), running = rpm !== null && tps !== null && rpm > 300;
  const at = running ? cueCell(axes, rpm, tps) : null;
  const where = (c) => ({ row: axes.tps.indexOf(c.tps), col: axes.rpm.indexOf(c.rpm) });
  const steps = (c) => { const w = where(c); return Math.abs(w.row - at.row) + Math.abs(w.col - at.col); };
  let target = st.target && open.find((c) => key(c) === key(st.target)) || null, away = st.away || 0, held = st.held || 0;
  if (target && at) away = steps(target) > REACH ? away + dt : 0;
  if (!target || away >= AWAY_MS) {
    target = at ? open.reduce((best, c) => (steps(c) < steps(best) ? c : best)) : open[0];
    away = 0; held = 0;
  }
  const inCell = !!at && steps(target) === 0;
  held = inCell ? held + dt : 0;
  if (held >= target.hold_s * 1000) return cueStep({ done: [...done, key(target)] }, tune, r, 0);
  return { target, held, away, done, inCell };
}

export function makeCue(getTune) {
  const el = document.createElement('div');
  el.className = 'box cue';
  el.innerHTML = `<div class="cue-k">Fuel coach</div><div class="cue-rpm"><span class="v">-</span><span class="u">rpm</span></div>
    <div class="cue-thr"></div><div class="cue-hold"><div class="cue-bar"><i></i></div><span class="cue-s"></span></div>`;
  const q = (s) => el.querySelector(s);
  const vEl = q('.cue-rpm .v'), tEl = q('.cue-thr'), sEl = q('.cue-s'), barEl = q('.cue-bar i');
  let st = {}, last = 0, words = '', want = '', wantFor = 0, reading = null;
  return {
    el,
    set(r) { reading = r; },
    frame() {
      const now = performance.now(), dt = last ? Math.min(250, now - last) : 16;
      last = now;
      st = cueStep(st, getTune(), reading, dt);
      const c = st.target;
      el.dataset.on = c ? '1' : '';
      el.dataset.in = st.inCell ? '1' : '';
      const rpmText = c ? c.rpm.toLocaleString('en-US') : '-';
      if (vEl.textContent !== rpmText) { vEl.textContent = rpmText; words = ''; }
      const tps = num(reading?.tps_pct);
      const next = c && tps !== null ? throttleWords(c, tps) : '';
      if (next !== want) { want = next; wantFor = 0; } else wantFor += dt;
      if (want !== words && (wantFor >= WORD_MS || !words || !want)) { words = want; tEl.textContent = words; }
      const hold = c ? `hold ${c.hold_s} s` : '';
      if (sEl.textContent !== hold) sEl.textContent = hold;
      barEl.style.width = `${c ? Math.min(100, st.held / (c.hold_s * 10)) : 0}%`;
    },
  };
}
