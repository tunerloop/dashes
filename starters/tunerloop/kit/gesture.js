// kit/gesture.js: the app's kit/gesture.js as forked with tunerloop-dash. Yours to change.
// Touch decisions as plain functions (no DOM), for touch.js and any dash: which box is next, what a
// pointer's movement was, and which way a pinch steps a chart's span. Checked by tests/unit/gesture.test.js.

// The next box in a panel of n boxes, looping: dir 1 (swipe left) or -1 (swipe right).
export const cycle = (i, n, dir) => (n ? (((i + dir) % n) + n) % n : 0);

// A swipe or a tap from a pointer's movement: 'next', 'prev', 'up', 'down', 'tap' or '' (a drag that
// went neither way clearly, or not far enough). w, h: the panel's size. A swipe has to cover share of
// the panel that way (sideways: the width, up and down: the height), or flickShare within flickMs.
export function gesture(dx, dy, ms, w, h, { share = 0.4, flickShare = 0.2, flickMs = 200 } = {}) {
  if (Math.abs(dx) < 10 && Math.abs(dy) < 10 && ms < 400) return 'tap';
  const far = (d, size) => Math.abs(d) >= size * (ms <= flickMs ? flickShare : share);
  if (Math.abs(dx) > 1.5 * Math.abs(dy) && far(dx, w)) return dx < 0 ? 'next' : 'prev';
  if (Math.abs(dy) > 1.5 * Math.abs(dx) && far(dy, h)) return dy < 0 ? 'up' : 'down';
  return '';
}

// A pinch as one step through a chart's spans: -1 (fingers spread: a shorter span, the chart zooms in),
// 1 (pinched together: a longer span) or 0, from the distance between the two fingers when the second
// came down (d0) and now (d). The fingers have to move apart to ratio times as far, or together to
// 1 / ratio, so a pinch is a clear move, never a wobble. One step a pinch: once it has stepped (done),
// 0 until the fingers lift.
export function pinchStep(d0, d, done = false, { ratio = 1.4 } = {}) {
  if (done || !(d0 > 0) || !(d > 0)) return 0;
  return d >= d0 * ratio ? -1 : d <= d0 / ratio ? 1 : 0;
}
// A desktop pinch (a trackpad pinch, or Ctrl and the wheel: the browser sends both as a wheel with
// ctrlKey) as the fingers' distance from 1, from the wheel's deltaY added up over the gesture: 100 is
// one click of a mouse wheel, so one click is one step. For pinchStep(1, wheelScale(sum)).
export const wheelScale = (sum) => Math.exp(-sum / 100);
// The span a step lands on, spans shortest first: never past either end (no looping).
export const spanAfter = (i, n, step) => Math.max(0, Math.min(n - 1, i + step));
