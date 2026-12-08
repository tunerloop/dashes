// kit/fuel_cue.js: the app's kit/fuel_cue.js as forked with tunerloop-dash. Yours to change.
// The fuel coach box: one cue for the cell of the fuel table that would teach the most, in the Fuel
// page's own words (kit/fuel_words.js): "Pass through 3,000 RPM at 10% throttle, 3 s more", on four
// lines, with a bar for the seconds. The cells come from the app (api.tune.fuel_next and fuel_axes: the
// hub's fuel correction from the ECU logs, read-only); the live reading is only the cursor. Steady data
// adds up over separate visits, so the seconds count down whenever the engine is in the cell and stay
// where they are when it leaves; at none left the cell is done for this drive and the next one shows.
// The numbers themselves come from the ECU log after the drive. Nothing follows the needle: the target
// stays put, and the seconds only ever go down.
import { num } from './channels.js';
import { put } from './html.js';
import { cellAt, needSeconds, passWords } from './fuel_words.js';

const REACH = 2;            // cells: further than this from the target for AWAY_MS, and the nearest cell is picked instead
const AWAY_MS = 8000;

// One step of the cue. st: { target, away (ms), got: { cell: ms in it so far }, done: [cells] } ({} at
// first); tune: api.tune; r: the reading; dt: ms since the last step. Returns the next state: st.target
// is the cell to show (null: nothing to drive), st.inCell whether the engine is in it now, st.held the
// ms in it so far this drive, and st.left the whole seconds still to go.
export function cueStep(st, tune, r, dt) {
  const axes = tune?.fuel_axes, all = Array.isArray(tune?.fuel_next) ? tune.fuel_next : [];
  const done = st.done || [], got = st.got || {}, key = (c) => `${c.rpm}/${c.tps}`;
  const open = axes ? all.filter((c) => !done.includes(key(c))) : [];
  if (!open.length) return { target: null, held: 0, left: 0, away: 0, got, done, inCell: false };
  const rpm = num(r?.rpm), tps = num(r?.tps_pct), running = rpm !== null && tps !== null && rpm > 300;
  const at = running ? cellAt(axes, rpm, tps) : null;
  const where = (c) => ({ row: axes.tps.indexOf(c.tps), col: axes.rpm.indexOf(c.rpm) });
  const steps = (c) => { const w = where(c); return Math.abs(w.row - at.row) + Math.abs(w.col - at.col); };
  let target = st.target && open.find((c) => key(c) === key(st.target)) || null, away = st.away || 0;
  if (target && at) away = steps(target) > REACH ? away + dt : 0;
  if (!target || away >= AWAY_MS) {
    target = at ? open.reduce((best, c) => (steps(c) < steps(best) ? c : best)) : open[0];
    away = 0;
  }
  const inCell = !!at && steps(target) === 0, k = key(target), need = needSeconds(target) * 1000;
  const held = (got[k] || 0) + (inCell ? dt : 0);
  if (held >= need) return cueStep({ done: [...done, k], got }, tune, r, 0);
  return { target, held, left: Math.ceil((need - held) / 1000), away, got: inCell ? { ...got, [k]: held } : got, done, inCell };
}

export function makeCue(getTune) {
  const el = document.createElement('div');
  el.className = 'box cue';
  el.innerHTML = `<div class="cue-k"></div><div class="cue-rpm"><span class="v">-</span><span class="u">RPM</span></div>
    <div class="cue-thr"></div><div class="cue-hold"><div class="cue-bar"><i></i></div><span class="cue-s"></span></div>`;
  const q = (s) => el.querySelector(s);
  const kEl = q('.cue-k'), vEl = q('.cue-rpm .v'), tEl = q('.cue-thr'), sEl = q('.cue-s'), barEl = q('.cue-bar i');
  let st = {}, last = 0, reading = null;
  return {
    el,
    set(r) { reading = r; },
    frame() {
      const now = performance.now(), dt = last ? Math.min(250, now - last) : 16;
      last = now;
      st = cueStep(st, getTune(), reading, dt);
      const c = st.target, w = c ? passWords(c, st.left) : null;
      el.dataset.on = c ? '1' : '';
      el.dataset.in = st.inCell ? '1' : '';
      put(kEl, w ? w.lead : 'Fuel coach');
      put(vEl, w ? w.rpm : '-');
      put(tEl, w ? w.at : '');
      put(sEl, w ? w.more : '');
      barEl.style.width = `${c ? Math.min(100, st.held / (needSeconds(c) * 10)) : 0}%`;
    },
  };
}
