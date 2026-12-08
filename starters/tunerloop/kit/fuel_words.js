// kit/fuel_words.js: the app's kit/fuel_words.js as forked with tunerloop-dash. Yours to change.
// The fuel table's "drive here next", said and counted one way by the Fuel page (js/fuel_rules.js) and
// the dash's fuel coach (kit/fuel_cue.js): which cell the engine is in, an RPM as text, and the
// instruction "Pass through 4,000 RPM at 10% throttle, 3 s more". Pure.

// The table cell the ECU weighs most at (rpm, tps): the nearest on each axis, a tie going to the
// higher one (as the hub's reduceFrames does). axes: { rpm: [...], tps: [...] }.
function nearest(a, v) {
  if (!(v > a[0])) return 0;
  for (let i = 0; i < a.length - 1; i++) if (v < a[i + 1]) return (v - a[i]) / (a[i + 1] - a[i]) >= 0.5 ? i + 1 : i;
  return a.length - 1;
}
export const cellAt = (axes, rpm, tps) => ({ row: nearest(axes.tps, tps), col: nearest(axes.rpm, rpm) });

// An RPM as people write it: 4000 -> "4,000".
export const rpmText = (v) => Number(v).toLocaleString('en-US');

// The steady seconds a drive_next cell still lacks (the hub's driveNext need_s). Steady data adds up over
// separate visits, so it is never one long hold. An older hub sends only hold_s.
export const needSeconds = (c) => c.need_s ?? c.hold_s;

// The instruction for one drive_next cell, in its parts (the dash shows them on separate lines).
// left: the seconds still to go, when the caller counts them down itself.
export function passWords(c, left = needSeconds(c)) {
  return { lead: 'Pass through', rpm: rpmText(c.rpm), unit: 'RPM', at: `at ${c.tps}% throttle`, more: `${left} s more` };
}
// The same as one line; short: in fewer words, for a bar with no room for the whole line.
export function passText(c, short = false, left = needSeconds(c)) {
  const w = passWords(c, left);
  return short ? `${w.rpm} ${w.unit} at ${c.tps}%, ${left} s` : `${w.lead} ${w.rpm} ${w.unit} ${w.at}, ${w.more}`;
}
