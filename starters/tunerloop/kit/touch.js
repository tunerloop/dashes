// kit/touch.js: the app's kit/touch.js as forked with tunerloop-dash. Yours to change.
// A panel's touches as intents, so the dash never handles pointer events itself:
//   tap()                     a short touch that did not move
//   longPress()               held still for LONG_PRESS_MS (the box menu)
//   twoFingerTap()            a second finger down and both up quickly, neither moving (the units)
//   pinch(step)               two fingers spread (step -1) or pinched together (step 1) far enough
//                             (gesture.js pinchStep), once a pinch; also a trackpad pinch or Ctrl and
//                             the wheel on a computer
//   drag(axis, dx, dy)        moving, locked to one axis ('x' or 'y') from the first 8 px
//   release(axis, g, dx, dy)  the finger up after a drag; g is the gesture (gesture.js gesture:
//                             'next', 'prev', 'up', 'down' or '' when it was not far enough)
//   cancel()                  the drag is off (a second finger came down)
// busy() true: new touches are ignored (a page still sliding). Two fingers never make a tap or a swipe.
import { gesture, pinchStep, wheelScale } from './gesture.js';

const LONG_PRESS_MS = 500;
const WHEEL_END_MS = 300;    // a desktop pinch ends when the wheel has been still this long

export function listen(el, h) {
  let start = null, pressTimer = 0;
  // the fingers' distance apart: the first at (x, y) now, the second at second (x, y)
  const apart = (s) => Math.hypot(s.second.x - s.nx, s.second.y - s.ny);
  // two fingers moving: one step through the spans once they are far enough apart or together
  const pinchMoved = (s) => {
    const step = pinchStep(s.d0, apart(s), s.pinched);
    if (step) { s.pinched = true; h.pinch?.(step); }
  };
  el.addEventListener('contextmenu', (e) => e.preventDefault());   // Android's long-press menu
  el.addEventListener('pointerdown', (e) => {
    if (start && e.pointerId !== start.id && !start.long && !start.multi && performance.now() - start.t < 400) {   // a second finger
      start.multi = true; clearTimeout(pressTimer);
      start.second = { id: e.pointerId, x: e.clientX, y: e.clientY };
      start.d0 = apart(start);
      if (start.axis) h.cancel();
      return;
    }
    if (start || h.busy()) return;
    start = { x: e.clientX, y: e.clientY, nx: e.clientX, ny: e.clientY, t: performance.now(), id: e.pointerId, long: false, multi: false, axis: null, second: null, pinched: false };
    el.setPointerCapture(e.pointerId);
    clearTimeout(pressTimer);
    pressTimer = setTimeout(() => { if (start && !start.axis) { start.long = true; h.longPress(); } }, LONG_PRESS_MS);
  });
  el.addEventListener('pointermove', (e) => {
    if (!start || start.long) return;
    if (start.multi) {
      if (e.pointerId === start.id) { start.nx = e.clientX; start.ny = e.clientY; } else if (e.pointerId === start.second?.id) { start.second.x = e.clientX; start.second.y = e.clientY; } else return;
      if (start.second) pinchMoved(start);
      return;
    }
    if (e.pointerId !== start.id) return;
    start.nx = e.clientX; start.ny = e.clientY;
    const dx = e.clientX - start.x, dy = e.clientY - start.y;
    if (Math.hypot(dx, dy) >= 10) clearTimeout(pressTimer);
    if (!start.axis && Math.max(Math.abs(dx), Math.abs(dy)) >= 8) start.axis = Math.abs(dy) > Math.abs(dx) ? 'y' : 'x';
    if (start.axis) h.drag(start.axis, dx, dy);
  });
  const end = (e) => {
    if (start?.second && e.pointerId === start.second.id) { start.secondMoved = Math.abs(apart(start) - start.d0) >= 20; start.second = null; return; }   // the second finger up first: the pinch is over
    if (!start || e.pointerId !== start.id) return;
    clearTimeout(pressTimer);
    const s = start, dx = e.clientX - s.x, dy = e.clientY - s.y, ms = performance.now() - s.t;
    start = null;
    if (s.long) return;                              // the finger that opened the menu lifting
    if (s.multi) {
      const still = !s.pinched && !s.secondMoved && (!s.second || Math.abs(apart(s) - s.d0) < 20) && Math.hypot(dx, dy) < 20;
      if (still && ms < 600) h.twoFingerTap();
      return;
    }
    const g = e.type === 'pointercancel' ? '' : gesture(dx, dy, ms, el.clientWidth, el.clientHeight);
    if (s.axis) h.release(s.axis, g, dx, dy);
    else if (g === 'tap') h.tap();
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  // A computer's pinch: the wheel with ctrlKey (a trackpad pinch, or Ctrl held), added up until it
  // has been still a moment, one step a gesture like a finger pinch. Taken from the browser's zoom.
  let wheel = { sum: 0, done: false, timer: 0 };
  el.addEventListener('wheel', (e) => {
    if (!e.ctrlKey || !h.pinch) return;
    e.preventDefault();
    clearTimeout(wheel.timer);
    wheel.timer = setTimeout(() => { wheel = { sum: 0, done: false, timer: 0 }; }, WHEEL_END_MS);
    wheel.sum += e.deltaY * (e.deltaMode === 1 ? 33 : 1);   // lines (Firefox) to pixels
    const step = pinchStep(1, wheelScale(wheel.sum), wheel.done);
    if (step) { wheel.done = true; h.pinch(step); }
  }, { passive: false });
}
