// A box's pages: what a panel can show of one box, in order, a dot each, the panel pages first, then
// the full screen pages. A VDO dial box (oil temp, oil pressure, battery, head temp, the tach, speed,
// Lambda's dual dial): its dial, its graphs in the panel look (kit/gauge.js makeGlance; Lambda also the
// banks' compass and their balance by throttle), then its graphs full screen. A pinch on a graphs page steps it through its spans
// (kit/trend_views.js SPANS: the last 5 s, 15 s, 15 min, today, the last 30 days) instead of a page
// each: in the panel it starts on the last few seconds for a channel the ranges give glance.quickSecs
// (the tach: 15 s), else the 15 minutes; full screen on the 15 minutes. The G meter: the meter, then
// its compass in the panel and full screen, pinched out to the grip used today and over the last 30
// days. Any other box (All numbers): itself, then itself full screen. pageList() is pure;
// makePageView() builds one page's element, which the panels show, slide, feed readings (update) and
// pinch (zoom) like any other.
import { makeGlance } from './kit/gauge.js';
import { spansOf } from './kit/trend_views.js';
import { spanAfter } from './kit/gesture.js';
import { CHANNELS } from './kit/channels.js';
import { WHOLE } from './box_list.js';
import { makeBox } from './boxes.js';

const G_SPANS = [{ view: 'g', name: 'Compass', short: 'Trail' }, { view: 'gtoday', name: 'Today', short: 'Today' }, { view: 'gdays', name: 'Last 30 days', short: '30 days' }];   // kit/compass_views.js
const COMPASS_NAMES = { mix: 'Compass', balance: 'Balance' };   // a dial box's compass pages (box_list.js compass)
const GRID_PAGE = 9;   // All numbers: 3 by 3 a panel page (Steve, 2026-11-27)
const panel = (kind, name, more = {}) => ({ where: 'panel', kind, level: null, name, ...more });
const full = (kind, name, level, more = {}) => ({ where: 'full', kind, level, name, ...more });
// A dial box's panel graphs page starts on its quickSecs span when it has one.
const panelSpan = (spans, key) => spans.find((s) => s.secs && s.secs === CHANNELS[key]?.glance?.quickSecs)?.view ?? 'recent';

// Each kind of row (box_list.js row), from a box spec: [{ where, kind: 'box'|'graphs', level, view?,
// spans?, keys?, name }]. view: what a graphs page starts on; spans: what a pinch steps it through.
const ROWS = {
  dial: (spec) => {
    const spans = spansOf(spec.key);
    return [
      panel('box', 'Dial'),
      ...(spec.compass || []).map((view) => panel('graphs', COMPASS_NAMES[view], { view })),
      panel('graphs', 'Graphs', { view: panelSpan(spans, spec.key), spans }),
      full('graphs', 'Graphs', 0, { view: 'recent', spans }),
    ];
  },
  g: () => [panel('box', 'G meter'), panel('graphs', 'Compass', { view: 'g', spans: G_SPANS }), full('graphs', 'Compass', 0, { view: 'g', spans: G_SPANS })],
  grid: (spec) => {
    const parts = [];
    for (let i = 0; i < spec.keys.length; i += GRID_PAGE) parts.push(spec.keys.slice(i, i + GRID_PAGE));
    return [...parts.map((keys, i) => panel('box', parts.length > 1 ? `${spec.name} ${i + 1}` : spec.name, { keys })), full('box', spec.name, 0, { keys: spec.keys })];
  },
  one: (spec) => [panel('box', spec.name || ''), full('box', spec.name || '', 0)],
};
export const pageList = (spec) => (ROWS[spec.row] || ROWS.one)(spec);

// Hand a box its share of this frame's readings. ctx: { value, dt, smoothMs }.
export function feed(box, spec, ctx) {
  box.set(WHOLE.has(spec.kind) ? ctx.value : ctx.value?.[spec.key]);
  box.frame(ctx.dt, ctx.smoothMs);
}

// One page as an element: { el, page, box, name(), short(), span(), setSpan(view), zoom(step), update(ctx),
// rebuild(), destroy() }. Each view has its own box (boxes.js), so views never share an element.
// name(): the page's name, a graphs page's span name ("Last 15 min"); short(): the span's short
// name a pinch flies ("15 min", span_fly.js). setSpan() and zoom() (a pinch's
// step, kit/gesture.js pinchStep) say whether the span changed; a page without spans never changes.
export function makePageView(spec, page) {
  const el = document.createElement('div');
  el.className = `page page-${page.kind}`;
  el.hidden = true;
  const spans = page.spans || [];
  let view = page.view;
  const box = page.kind === 'graphs' ? makeGlance(spec.key, view) : makeBox(page.keys ? { ...spec, keys: page.keys } : spec);
  box.el.hidden = false;
  el.append(box.el);
  const setSpan = (v) => {
    if (v === view || !spans.some((s) => s.view === v)) return false;
    view = v;
    box.setView(v);
    return true;
  };
  return {
    el, page, box,
    name: () => spans.find((s) => s.view === view)?.name ?? page.name,
    short: () => spans.find((s) => s.view === view)?.short ?? page.name,
    span: () => (spans.length ? view : null),
    setSpan,
    zoom(step) {
      const i = spans.findIndex((s) => s.view === view);
      return i >= 0 && setSpan(spans[spanAfter(i, spans.length, step)].view);
    },
    update(ctx) { feed(box, spec, ctx); },
    rebuild() { box.rebuild?.(); },
    destroy() { box.destroy?.(); },
  };
}
