// The board drawing, in the three looks (UI-07), as SVG text. Ported from the approved mockup.
// Positions are on the usual 15 x 15 grid with red's yard at the bottom left; the picture is turned for other colours.
import { COLOURS as NAMES, SAFE, START, squareOf } from '../rules.ts';

const turn = (x, y) => [y, 15 - x];
const TRACK = [];
const run = (c, r, dc, dr, n) => { for (let i = 0; i < n; i++) TRACK.push(turn(c + dc * i + .5, r + dr * i + .5)); };
run(1, 6, 1, 0, 5); run(6, 5, 0, -1, 6); run(7, 0, 1, 0, 1); run(8, 0, 0, 1, 6); run(9, 6, 1, 0, 6);
run(14, 7, 0, 1, 1); run(14, 8, -1, 0, 6); run(8, 9, 0, 1, 6); run(7, 14, -1, 0, 1); run(6, 14, 0, -1, 6);
run(5, 8, -1, 0, 6); run(0, 7, 0, -1, 2);
const five = f => [1, 2, 3, 4, 5].map(i => turn(...f(i)));
const COLUMN = {
  red: five(i => [i + .5, 7.5]), green: five(i => [7.5, i + .5]),
  yellow: five(i => [14.5 - i, 7.5]), blue: five(i => [7.5, 14.5 - i]),
};
const YARD = { red: turn(3, 3), green: turn(12, 3), yellow: turn(12, 12), blue: turn(3, 12) };
const DONE = { red: turn(6.6, 7.5), green: turn(7.5, 6.6), yellow: turn(8.4, 7.5), blue: turn(7.5, 8.4) };
const SOCKETS = [[-1.1, -.7], [1.1, -.7], [-1.1, 1.35], [1.1, 1.35]];

const el = (tag, a, inner = '') => `<${tag} ${Object.entries(a).map(([k, v]) => `${k}="${v}"`).join(' ')}>${inner}</${tag}>`;
const circle = (x, y, r, fill, extra = {}) => el('circle', { cx: x, cy: y, r, fill, ...extra });
const square = (x, y, s, fill, extra = {}) => el('rect', { x: x - s / 2, y: y - s / 2, width: s, height: s, fill, ...extra });
const poly = (pts, fill, extra = {}) => el('polygon', { points: pts.join(' '), fill, ...extra });
const path = (d, stroke, w, fill = 'none') => el('path', { d, stroke, 'stroke-width': w, fill, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
const text = (x, y, s, fill, size = .62) => el('text', { x, y, fill, 'font-size': size, 'font-weight': 800, 'text-anchor': 'middle' }, s);
const star = (x, y, n, R, r, fill, extra) => poly([...Array(n * 2)].map((_, i) => {
  const a = Math.PI * i / n - Math.PI / 2, d = i % 2 ? r : R;
  return `${(x + d * Math.cos(a)).toFixed(3)},${(y + d * Math.sin(a)).toFixed(3)}`;
}), fill, extra);
/* A shape per colour, so nothing depends on colour alone. */
function mark(n, x, y, r, fill) {
  if (n === 'red') return circle(x, y, r, fill);
  if (n === 'green') return square(x, y, r * 1.7, fill);
  if (n === 'yellow') return poly([`${x},${y - r * 1.15}`, `${x + r * 1.1},${y + r * .8}`, `${x - r * 1.1},${y + r * .8}`], fill);
  return poly([`${x},${y - r * 1.2}`, `${x + r * 1.2},${y}`, `${x},${y + r * 1.2}`, `${x - r * 1.2},${y}`], fill);
}
/* Arrow from a towards b, centred on a. */
function arrow([x, y], [bx, by], colour) {
  const a = Math.atan2(by - y, bx - x) * 180 / Math.PI;
  return el('g', { transform: `translate(${x} ${y}) rotate(${a})` }, path('M-.22 0H.2M0 -.2L.22 0 0 .2', colour, .11));
}
const triangles = C => NAMES.map((n, i) => {
  const c = [turn(6, 6), turn(9, 6), turn(9, 9), turn(6, 9)];
  const [a, b] = [[c[3], c[0]], [c[0], c[1]], [c[1], c[2]], [c[2], c[3]]][i];
  return poly([a.join(), '7.5,7.5', b.join()], C[n]);
}).join('');
const spin = (deg, inner) => el('g', { transform: `rotate(${deg} 7.5 7.5)` }, inner);
const escape = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
let seats = {};  // colour -> name, for this drawing
/* Each player's name, inside their own yard. */
const yardName = (n, colour, dy = -1.95) => {
  if (!seats[n]) return '';
  const [x, y] = YARD[n];
  const name = seats[n].length > 10 ? `${seats[n].slice(0, 9)}…` : seats[n];
  return text(x, y + dy, escape(name), colour);
};

/* A standing pawn. The shape on its head names the colour. */
const pawn = (body, dark, light, mk) => (n, x, y) =>
  el('ellipse', { cx: x, cy: y + .3, rx: .42, ry: .17, fill: '#0005' }) +
  path(`M${x - .36} ${y + .28}Q${x - .3} ${y - .1} ${x - .14} ${y - .28}H${x + .14}Q${x + .3} ${y - .1} ${x + .36} ${y + .28}Q${x} ${y + .46} ${x - .36} ${y + .28}Z`, dark, .07, body[n]) +
  circle(x, y - .42, .29, body[n], { stroke: dark, 'stroke-width': .07 }) +
  path(`M${x - .2} ${y + .2}Q${x - .18} ${y - .05} ${x - .08} ${y - .17}`, light, .06) +
  mark(n, x, y - .42, .13, mk(n));

/* ---------- the three looks ---------- */
export const LOOKS = {
  kingdoms: {
    label: 'Kingdoms', bg: '#14352c', fg: '#fdf3d8',
    C: { red: '#d8432f', green: '#2f9e54', yellow: '#f2b81e', blue: '#2e6fd0' },
    ground() {
      return square(7.5, 7.5, 15, '#8fbf5a');
    },
    road(x, y, i) { return circle(x, y, .55, '#b89466') + square(x, y, .86, i % 2 ? '#ecd9ab' : '#e3cc98', { rx: .28 }); },
    lane(n, x, y) { return square(x, y, .9, this.C[n], { rx: .16, stroke: '#fdf3d8', 'stroke-width': .07 }); },
    safe(x, y) { // a banyan tree
      return path(`M${x} ${y + .42}V${y}`, '#6b4423', .16) + circle(x - .2, y - .06, .24, '#2e7d3a') + circle(x + .2, y - .06, .24, '#2e7d3a') + circle(x, y - .25, .27, '#3c9648');
    },
    gate(n, x, y) { return square(x, y, .92, this.C[n], { rx: .2 }) + path(`M${x - .14} ${y + .3}V${y - .32}`, '#fff', .08) + poly([`${x - .1},${y - .32}`, `${x + .34},${y - .18}`, `${x - .1},${y - .02}`], '#fff'); },
    yard(n, [x, y]) { // a walled fort
      let s = square(x, y, 5.7, this.C[n], { rx: .6 });
      s += square(x, y + .35, 4, '#e9d6a6', { rx: .35 });
      for (const [a, b] of SOCKETS) s += circle(x + a, y + b, .7, '#c9ac74') + circle(x + a, y + b, .5, '#b5965c');
      return s + yardName(n, n === 'yellow' ? '#3a2a00' : '#fff');
    },
    centre(deg) { // moat and palace
      let s = circle(7.5, 7.5, 2, '#e3cc98') + spin(deg, triangles(this.C)) + circle(7.5, 7.5, .78, '#4aa9c9') + square(7.5, 7.65, .8, '#fdf3d8');
      s += path('M7.1 7.3V7.05h.2v.18h.1V7.05h.2v.18h.1V7.05h.2v.25', '#fdf3d8', .1) + path('M7.5 7.05V6.6', '#6b4423', .07) + poly(['7.5,6.6', '7.9,6.72', '7.5,6.86'], '#f2b81e');
      return s + path('M7.5 8.02V7.75', '#6b4423', .2);
    },
    pawn: pawn({ red: '#d8432f', green: '#2f9e54', yellow: '#f2b81e', blue: '#2e6fd0' }, '#2a1c10', '#fff8', n => n === 'yellow' ? '#2a1c10' : '#fff'),
    sound: { wave: 'triangle', base: 330, len: .09, chord: [392, 494, 587, 784] },
  },
  truck: {
    label: 'Truck art', bg: '#062f33', fg: '#fff4d6',
    C: { red: '#e8313a', green: '#009b5a', yellow: '#ffbf00', blue: '#1458d6' },
    ground() {
      return square(7.5, 7.5, 15, '#0a4a50');
    },
    road(x, y, i) { return square(x, y, .96, '#111') + square(x, y, .82, i % 2 ? '#fff4d6' : '#ffdcae', { rx: .08 }); },
    lane(n, x, y) { return square(x, y, .96, '#111') + square(x, y, .82, this.C[n], { rx: .08 }); },
    safe(x, y) { // a lotus
      let s = '';
      for (const a of [-60, -30, 0, 30, 60]) s += el('ellipse', { cx: x, cy: y - .08, rx: .11, ry: .32, fill: a % 60 ? '#ff7bac' : '#e2457f', stroke: '#111', 'stroke-width': .03, transform: `rotate(${a} ${x} ${y + .22})` });
      return s + path(`M${x - .3} ${y + .28}Q${x} ${y + .46} ${x + .3} ${y + .28}`, '#009b5a', .09);
    },
    gate(n, x, y) { return square(x, y, .96, '#111') + square(x, y, .82, this.C[n]) + star(x, y, 12, .38, .26, '#fff4d6') + mark(n, x, y, .13, this.C[n]); },
    yard(n, [x, y]) { // a painted tailgate panel
      let s = square(x, y, 5.9, '#111') + square(x, y, 5.65, this.C[n]) + square(x, y, 5.05, 'none', { stroke: '#fff4d6', 'stroke-width': .1 });
      for (const [a, b] of SOCKETS) s += circle(x + a, y + b, .74, '#fff4d6', { stroke: '#111', 'stroke-width': .08 });
      return s + yardName(n, n === 'yellow' ? '#111' : '#fff4d6', -1.65);
    },
    centre(deg) {
      let s = square(7.5, 7.5, 3, '#111') + spin(deg, triangles(this.C)) + star(7.5, 7.5, 16, .95, .62, '#fff4d6', { stroke: '#111', 'stroke-width': .05 });
      s += path('M6.85 7.5Q7.5 6.95 8.15 7.5Q7.5 8.05 6.85 7.5Z', '#111', .09, '#fff') + circle(7.5, 7.5, .23, '#1458d6') + circle(7.5, 7.5, .11, '#111');
      return s;
    },
    pawn: pawn({ red: '#e8313a', green: '#009b5a', yellow: '#ffbf00', blue: '#1458d6' }, '#111', '#fffa', () => '#fff4d6'),
    sound: { wave: 'square', base: 262, len: .07, chord: [330, 415, 494, 659] },
  },
  wood: {
    label: 'Channapatna wood', bg: '#3b2415', fg: '#fbe9c8',
    C: { red: '#b93a2b', green: '#2c7a4b', yellow: '#e5a21a', blue: '#2b5c9e' },
    ground() {
      let s = square(7.5, 7.5, 15, '#d9a866');
      for (let k = 0; k < 26; k++) s += path(`M0 ${k * .6}Q4 ${k * .6 + (k % 3 - 1) * .5} 8 ${k * .6}T15 ${k * .6 + (k % 2) * .3}`, '#c4904f', .05 + (k % 4) * .015);
      return s + square(7.5, 7.5, 14.7, 'none', { stroke: '#8a5a2c', 'stroke-width': .14, rx: .3 });
    },
    road(x, y) { return circle(x, y, .45, '#8a5a2c') + circle(x, y + .05, .38, '#b98449') + circle(x, y + .08, .32, '#e8c48a'); },
    lane(n, x, y) { return circle(x, y, .45, '#8a5a2c') + circle(x, y + .05, .38, this.C[n]) + path(`M${x - .22} ${y - .05}Q${x - .15} ${y - .24} ${x + .08} ${y - .25}`, '#fff8', .07); },
    safe(x, y) { return star(x, y, 8, .34, .14, '#7a4a20') + circle(x, y, .09, '#fbe9c8'); },
    gate(n, x, y) { return this.lane(n, x, y) + mark(n, x, y + .08, .15, '#fbe9c8'); },
    yard(n, [x, y]) { // a turned, lacquered bowl
      let s = circle(x, y, 2.9, '#8a5a2c') + circle(x, y, 2.72, this.C[n]);
      for (const r of [2.45, 2.3]) s += circle(x, y, r, 'none', { stroke: '#fbe9c8', 'stroke-width': .06 });
      s += path(`M${x - 2.4} ${y - .8}Q${x - 1.8} ${y - 2.2} ${x - .3} ${y - 2.55}`, '#fff6', .16);
      for (const [a, b] of SOCKETS) s += circle(x + a * .95, y + b * .9, .66, '#00000055') + circle(x + a * .95, y + b * .9 + .07, .56, '#e8c48a');
      return s + yardName(n, n === 'yellow' ? '#2a1a05' : '#fbe9c8', -1.65);
    },
    centre(deg) {
      let s = circle(7.5, 7.5, 1.65, '#8a5a2c');
      s += el('clipPath', { id: 'round' }, circle(7.5, 7.5, 1.5, '#000')) + el('g', { 'clip-path': 'url(#round)' }, spin(deg, triangles(this.C)));
      return s + circle(7.5, 7.5, .6, '#e8c48a', { stroke: '#8a5a2c', 'stroke-width': .1 }) + star(7.5, 7.5, 12, .46, .26, '#8a5a2c') + circle(7.5, 7.5, .14, '#fbe9c8');
    },
    pawn: pawn({ red: '#c4402f', green: '#32895a', yellow: '#efac22', blue: '#3069b2' }, '#4a2a10', '#fffc', () => '#fbe9c8'),
    sound: { wave: 'sine', base: 196, len: .12, chord: [262, 330, 392, 523] },
  },
};
/** How far the picture is turned, in degrees, so that this colour's yard is at the bottom left (UI-13). */
export const angle = colour => -90 * NAMES.indexOf(colour ?? 'red');

/** Where a point drawn for red lands after turning. */
export function turned([x, y], degrees) {
  const a = degrees * Math.PI / 180, dx = x - 7.5, dy = y - 7.5;
  return [7.5 + dx * Math.cos(a) - dy * Math.sin(a), 7.5 + dx * Math.sin(a) + dy * Math.cos(a)];
}

/** Where a token sits, on the untouched board. */
function place(key, colour, progress, i) {
  if (progress < 0) {
    const [a, b] = SOCKETS[i], [kx, ky] = key === 'wood' ? [.95, .9] : [1, 1];
    return [YARD[colour][0] + a * kx, YARD[colour][1] + b * ky + (key === 'kingdoms' ? .1 : 0)];
  }
  if (progress === 56) return [DONE[colour][0] + (i - 1.5) * .22, DONE[colour][1]];
  return progress > 50 ? COLUMN[colour][progress - 51] : TRACK[squareOf(colour, progress)];
}

/** Where a token appears on screen. Yards, names and pawns stay upright however the board is turned. */
export function spot(key, mine, colour, progress, i) {
  const deg = angle(mine);
  if (progress >= 0) return turned(place(key, colour, progress, i), deg);
  const [x, y] = place(key, colour, progress, i), [cx, cy] = YARD[colour], [tx, ty] = turned(YARD[colour], deg);
  return [tx + x - cx, ty + y - cy];
}

/**
 * options: key (look), mine (colour at the bottom left), names {colour: name}, turn, tokens {colour: [4]},
 * ready [token numbers of `turn` that can move], hop ("colour-token"), ring (mark whose turn).
 */
export function drawBoard({ key, mine, names, turn: who, tokens, ready = [], hop = '', ring = false }) {
  const L = LOOKS[key], C = L.C, deg = angle(mine);
  seats = names;
  const home = Object.fromEntries(NAMES.map(n => [n, turned(YARD[n], deg)]));
  const track = TRACK.map(p => turned(p, deg));
  const column = Object.fromEntries(NAMES.map(n => [n, COLUMN[n].map(p => turned(p, deg))]));
  let s = L.ground();
  track.forEach(([x, y], i) => {
    const owner = NAMES.find(n => START[n] === i);
    s += owner ? L.gate(owner, x, y) : L.road(x, y, i);
    if (!owner && SAFE.includes(i)) s += L.safe(x, y);
  });
  for (const n of NAMES) {
    column[n].forEach(([x, y]) => (s += L.lane(n, x, y)));
    s += arrow(track[squareOf(n, 50)], column[n][0], key === 'kingdoms' ? '#5a3a18' : C[n]);
  }
  s += L.centre(deg);
  // Yards are drawn where they end up, so names are never sideways.
  for (const n of NAMES) {
    const was = YARD[n];
    YARD[n] = home[n];
    s += L.yard(n, home[n]);
    YARD[n] = was;
  }
  // UI-02: a border round the yard of whoever's turn it is.
  if (ring) {
    const [x, y] = home[who], edge = (stroke, w) => square(x, y, 5.82, 'none', { rx: .6, stroke, 'stroke-width': w });
    s += el('g', { class: 'turnring' }, edge('#111', .34) + edge('#fff', .2));
  }
  const all = NAMES.filter(n => names[n]).flatMap(n => tokens[n].map((p, i) => ({ n, i, p, at: spot(key, mine, n, p, i) })));
  all.sort((a, b) => a.at[1] - b.at[1]);
  // Pawns sharing a square shrink and sit side by side, so that none hides or spills far out (UI-03).
  const cell = t => `${t.at[0].toFixed(1)},${t.at[1].toFixed(1)}`;
  const count = {}, seen = {};
  for (const t of all) if (t.p >= 0 && t.p < 56) count[cell(t)] = (count[cell(t)] ?? 0) + 1;
  for (const t of all) {
    let [x, y] = t.at, size = 1.12;
    const n = count[cell(t)] ?? 1;
    if (t.p >= 0 && t.p < 56 && n > 1) {
      const m = (seen[cell(t)] = (seen[cell(t)] ?? -1) + 1);
      const across = Math.ceil(Math.sqrt(n)), rows = Math.ceil(n / across), step = .9 / across;
      size = across === 2 ? .8 : .6;
      x += (m % across - (across - 1) / 2) * step;
      y += (Math.floor(m / across) - (rows - 1) / 2) * step;
    }
    const can = t.n === who && ready.includes(t.i);
    const ring = can ? el('ellipse', { cx: x, cy: y + .3, rx: .62, ry: .32, fill: 'none', stroke: '#fff', 'stroke-width': .16 }) + el('ellipse', { cx: x, cy: y + .3, rx: .62, ry: .32, fill: 'none', stroke: '#111', 'stroke-width': .07, 'stroke-dasharray': '.2 .16' }) : '';
    s += ring + el('g', { class: hop === `${t.n}-${t.i}` ? 'hop' : can ? 'can' : '' }, el('g', { transform: `translate(${x} ${y}) scale(${size}) translate(${-x} ${-y})` }, L.pawn(t.n, x, y)));
  }
  return s;
}
