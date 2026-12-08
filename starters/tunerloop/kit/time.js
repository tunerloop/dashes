// kit/time.js: the app's kit/time.js as forked with tunerloop-dash. Yours to change.
// Each row's time (its t) in ms, worked out once per rows array.
const times = new WeakMap();
export function rowTimes(rows) {
  let t = times.get(rows);
  if (!t) { t = rows.map((r) => new Date(r.t).getTime()); times.set(rows, t); }
  return t;
}

// "9:41 pm": clock times in 12-hour form, local time. seconds: "9:41:07 pm", for steps that happen
// within the same minute (a change approved and written seconds apart).
export function clock12(d, { seconds = false } = {}) {
  const t = new Date(d), two = (n) => String(n).padStart(2, '0');
  const h = t.getHours() % 12 || 12;
  return `${h}:${two(t.getMinutes())}${seconds ? `:${two(t.getSeconds())}` : ''} ${t.getHours() < 12 ? 'am' : 'pm'}`;
}

// Seconds as m:ss: 65 -> "1:05" (a round's clock on the Fuel page, a time to go on a graph).
export const mss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// A date and time as one short line: "Nov 26 2:52 pm" (no "at", as some browsers' toLocaleString adds).
export function dateTime(d, opts) {
  return `${new Date(d).toLocaleDateString([], { month: 'short', day: 'numeric' })} ${clock12(d, opts)}`;
}

// A promise that gives up after ms: it rejects with "<what> took over N s" when the answer hasn't come
// by then (a request that never answers would otherwise wait for ever).
export function within(promise, ms, what = 'request') {
  let timer;
  const late = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`${what} took over ${Math.round(ms / 1000)} s`)), ms); });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
}
