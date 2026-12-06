// This dash's alarm rules, for the kit's engine and banner (kit/alarms.js, kit/alarm_banner.js). The
// temperature alarms sit at the starts of their channels' red and warn zones (ranges.js: the same
// lines the dials draw), so moving a zone moves its alarm. Values are base units.
import { CHANNELS, num } from './kit/channels.js';
import { leanest } from './kit/alarms.js';
import { oilMin } from './kit/oil.js';
import { LAMBDA_PARKED, FUEL_ACROSS } from './ranges.js';

// Running: over 600 rpm, so the spin-down after the key goes off (revs falling through a few hundred
// while the fuel pump and the voltage drop) isn't judged as a running engine. Idle is about 1000.
const running = (r) => (r.rpm ?? 0) > 600;
const lean = (r) => leanest(r, LAMBDA_PARKED);
// Fuel pressure across the injectors: the rail (a gauge reading) plus the manifold's vacuum taken off,
// with about 100 kPa of air outside; the rail itself without a MAP reading.
export const fuelAcross = (r) => (num(r.fuel_kpa) === null ? null : num(r.map_kpa) === null ? r.fuel_kpa : r.fuel_kpa - r.map_kpa + 100);

// A temperature's red and amber alarms, each clearing `back` degrees below.
function tooHot(id, key, text, back) {
  const at = (zone) => CHANNELS[key][zone][0][0];
  return [
    { id: `${id}-red`, sev: 'red', key, text, holdMs: 2000, on: (r) => num(r[key]) >= at('red'), off: (r) => !(num(r[key]) >= at('red') - back) },
    { id: `${id}-warn`, sev: 'warn', key, text, holdMs: 3000, on: (r) => num(r[key]) >= at('warn'), off: (r) => !(num(r[key]) >= at('warn') - back) },
  ];
}

// key: the channel the banner quotes (lean: how lean, for the mixture alarms); on(r) / off(r): true
// when the alarm should set / may clear.
export const ALARMS = [
  { id: 'oil-low', sev: 'red', key: 'oil_kpa', text: 'OIL PRESSURE LOW', holdMs: 1000,
    on: (r) => running(r) && r.rpm > 1000 && num(r.oil_kpa) !== null && r.oil_kpa < 70, off: (r) => !running(r) || r.oil_kpa > 85 },
  // the oil envelope (ranges.js OIL): about 10 psi (69 kPa) per 1000 rpm
  { id: 'oil-low-rpm', sev: 'warn', key: 'oil_kpa', text: 'OIL PRESSURE LOW FOR RPM', holdMs: 2000,
    on: (r) => running(r) && r.rpm > 1500 && num(r.oil_kpa) !== null && r.oil_kpa < oilMin(r.rpm), off: (r) => !running(r) || r.oil_kpa > oilMin(r.rpm) * 1.09 },
  ...tooHot('head', 'ect_c', 'HEAD TEMP HIGH', 5),
  ...tooHot('oilt', 'oil_temp_c', 'OIL TEMP HIGH', 3),
  // lean under load is what hurts an engine; light-throttle and overrun readings don't count
  { id: 'lean-red', sev: 'red', key: 'lambda', lean, text: 'LEAN UNDER LOAD', holdMs: 500,
    on: (r) => running(r) && (r.tps_pct ?? 0) > 50 && lean(r) > 0.08, off: (r) => !((r.tps_pct ?? 0) > 40 && lean(r) > 0.05) },
  { id: 'lean-warn', sev: 'warn', key: 'lambda', lean, text: 'LEAN UNDER LOAD', holdMs: 1000,
    on: (r) => running(r) && (r.tps_pct ?? 0) > 50 && lean(r) > 0.05, off: (r) => !((r.tps_pct ?? 0) > 40 && lean(r) > 0.03) },
  // fuel pressure across the injectors (FUEL_ACROSS): the regulator follows manifold vacuum, so the
  // rail drops to about 230 kPa (33 psi) on a closed-throttle lift-off with nothing wrong. The hold
  // rides out the pump building pressure at start (log11, 2026-12-05: under 260 for under a second).
  { id: 'fuel-low', sev: 'red', key: 'fuel_kpa', text: 'FUEL PRESSURE LOW', holdMs: 1500,
    on: (r) => running(r) && fuelAcross(r) !== null && fuelAcross(r) < FUEL_ACROSS.low, off: (r) => !running(r) || !(fuelAcross(r) <= FUEL_ACROSS.clear) },
  { id: 'batt-red', sev: 'red', key: 'battery_v', text: 'BATTERY', holdMs: 5000, on: (r) => running(r) && num(r.battery_v) !== null && (r.battery_v < 11.8 || r.battery_v > 15.2), off: (r) => !running(r) || (r.battery_v > 12.2 && r.battery_v < 15) },
  { id: 'charge', sev: 'warn', key: 'battery_v', text: 'NOT CHARGING', holdMs: 10000, on: (r) => running(r) && r.rpm > 1500 && num(r.battery_v) !== null && r.battery_v < 12.6, off: (r) => !running(r) || r.battery_v > 13 },
];
