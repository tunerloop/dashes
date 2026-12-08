// kit/html.js: the app's kit/html.js as forked with tunerloop-dash. Yours to change.
// Text put into HTML: the one escape every page and box uses for names, labels and messages.
// A number for SVG markup, to a tenth.
export const f1 = (n) => n.toFixed(1);
export const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// A count with its noun: plural(1, 'cell', 'cells') -> '1 cell', plural(3, 'cell', 'cells') -> '3 cells'.
export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
// Text into an element only when it differs, so a redraw with the same words touches nothing (no flicker, no lost selection).
export const put = (el, t) => { if (el.textContent !== t) el.textContent = t; };
