// kit/span_fly.js: the app's kit/span_fly.js as forked with tunerloop-dash. Yours to change.
// A pinch's new span, said so it can't be missed (Steve, 2026-12-06): its name shows large in the
// middle of the panel, holds a moment, then flies and shrinks into the bottom left corner, onto the
// graph's own time label, and is gone. About 750 ms, transform and opacity only. One element per
// panel (el, the .spanfly the dash's surface holds): a pinch while it plays starts it again with the
// new name, so they never stack.
export const FLY_MS = 750;
const PAD = 6;   // dash.css .spanfly: left and bottom

export function flyLabel(el, text) {
  for (const a of el.getAnimations()) a.cancel();
  el.textContent = text;
  const host = el.parentElement;
  if (!host || typeof el.animate !== 'function') return null;
  const W = host.clientWidth, H = host.clientHeight, w = el.offsetWidth, h = el.offsetHeight;
  const big = Math.min(1, (W * 0.9) / Math.max(1, w));   // a long name on a narrow panel still fits
  const at = `translate(${(W - w * big) / 2 - PAD}px, ${-((H - h * big) / 2 - PAD)}px)`;
  const [to, px] = landing(host);
  const end = px / (parseFloat(getComputedStyle(el).fontSize) || 48);
  return el.animate([
    { transform: `${at} scale(${big * 0.7})`, opacity: 0 },
    { transform: `${at} scale(${big})`, opacity: 1, offset: 0.12 },
    { transform: `${at} scale(${big})`, opacity: 1, offset: 0.45, easing: 'cubic-bezier(0.55, 0, 0.25, 1)' },
    { transform: `${to} scale(${end})`, opacity: 0.9, offset: 0.92 },
    { transform: `${to} scale(${end})`, opacity: 0 },
  ], { duration: FLY_MS });
}

// Where it lands, and how big: on the time label of the biggest graph showing in the panel (kit.js
// trace keeps its spot on the canvas, timeAt: x, baseline, font size), else the panel's own corner.
function landing(host) {
  const hr = host.getBoundingClientRect();
  let best = null, area = 0;
  for (const cv of host.querySelectorAll('canvas[data-time-at]')) {
    const r = cv.getBoundingClientRect();
    if (cv.offsetParent && r.width * r.height > area) { best = [cv, r]; area = r.width * r.height; }
  }
  if (!best) return ['translate(0, 0)', 12];
  const [cv, r] = best, [x, y, fs] = cv.dataset.timeAt.split(',').map(Number);
  const descent = fs * 0.25;   // the element's bottom sits this far under its text's baseline
  return [`translate(${r.left - hr.left + x - PAD}px, ${-(hr.bottom - (r.top + y) - descent - PAD)}px)`, fs];
}
