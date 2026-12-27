// Stage 1: the exercise card, working. ?fit draws as many back squats as the screen holds.
const FIT = new URLSearchParams(location.search).has('fit');

// ---- made-up data ----
// was: last week's sets by kind, so "set 2" always sits beside last week's set 2
const BANK = [
  { name: 'Back squat', group: 'Legs', kit: 'barbell', oneRm: [140, 2.5], top: [95, 97.5, 102.5, 90, 107.5], was: { W: [['60', '8'], ['85', '5']], x: [['107.5', '5'], ['107.5', '5'], ['107.5', '5']], D: [['85', '8–10']] } },
  { name: 'Front squat', group: 'Legs', kit: 'barbell', oneRm: [115, 2.5] },
  { name: 'Leg press', group: 'Legs', kit: 'machine', oneRm: [220, 5] },
  { name: 'Bulgarian split squat', group: 'Legs', kit: 'dumbbells' },
  { name: 'Goblet squat', group: 'Legs', kit: 'dumbbell' },
  { name: 'Leg extension', group: 'Legs', kit: 'machine' },
  { name: 'Hip thrust', group: 'Hinge', kit: 'barbell' },
  { name: 'Deadlift', group: 'Hinge', kit: 'barbell', oneRm: [170, 5] },
  { name: 'Romanian deadlift', group: 'Hinge', kit: 'barbell', oneRm: [130, 2.5] },
  { name: 'Bench press', group: 'Push', kit: 'barbell', oneRm: [100, 2.5] },
  { name: 'Overhead press', group: 'Push', kit: 'barbell', oneRm: [62.5, 1] },
  { name: 'Dip', group: 'Push', kit: 'bodyweight' },
  { name: 'Pull-up', group: 'Pull', kit: 'bodyweight' },
  { name: 'Bent-over row', group: 'Pull', kit: 'barbell', oneRm: [90, 2.5] },
  { name: 'Lat pulldown', group: 'Pull', kit: 'machine' },
  { name: 'Plank', group: 'Trunk', kit: 'bodyweight', timed: true, top: [30, 30, 35, 35, 40], was: { x: [['0:40'], ['0:40'], ['0:40']] } },
  { name: 'Side plank', group: 'Trunk', kit: 'bodyweight', timed: true },
  { name: 'Hollow body hold', group: 'Trunk', kit: 'bodyweight', timed: true },
];
const by25 = n => Math.round(n / 2.5) * 2.5;
for (const x of BANK) if (x.oneRm && !x.was) {
  const at = p => String(by25(x.oneRm[0] * p));
  x.top = [.68, .7, .73, .64, .77].map(p => by25(x.oneRm[0] * p));
  x.was = { W: [[at(.43), '8'], [at(.61), '5']], x: [0, 1, 2].map(() => [at(.77), '5']) };
}
const inBank = n => BANK.find(x => x.name === n);
const card = (name, cols, sets, note = '') => { const { group, kit, timed, oneRm, top, was } = inBank(name); return { name, group, kit, timed, oneRm, top, was, cols, sets, note } };
const START = () => [
  card('Back squat', ['kg', 'pct', 'reps', 'rpe', 'tempo', 'rest'], [
    { t: 'W', kg: '62.5', pct: '45', reps: '8', rpe: '', tempo: '31X1', rest: '1:00' },
    { t: 'W', kg: '90', pct: '65', reps: '5', rpe: '', tempo: '31X1', rest: '2:00' },
    { t: '', kg: '112.5', pct: '80', reps: '5', rpe: '8', tempo: '31X1', rest: '3:00' },
    { t: '', kg: '112.5', pct: '80', reps: '5', rpe: '8', tempo: '31X1', rest: '3:00' },
    { t: '', kg: '112.5', pct: '80', reps: '5', rpe: '8.5', tempo: '31X1', rest: '0:15' },
    { t: 'D', kg: '90', pct: '65', reps: '8–10', rpe: '9', tempo: '31X1', rest: '3:00' },
  ], 'Brace before you unrack'),
  card('Plank', ['time', 'rpe', 'rest'], ['7', '7', '8'].map(rpe => ({ t: '', time: '0:45', rpe, rest: '0:45' }))),
  card('Hip thrust', ['kg', 'reps', 'rpe', 'rest'], [{ t: '' }]),
];

const ORDER = ['time', 'kg', 'pct', 'reps', 'rpe', 'rir', 'tempo', 'rest'];
const HEAD = { kg: 'kg', pct: '% 1RM', reps: 'Reps', rpe: 'RPE', rir: 'RIR', tempo: 'Tempo', rest: 'Rest', time: 'Time' };
const FULL = { ...HEAD, pct: '% of 1RM', rir: 'Reps in reserve' };
const WIDE = { kg: 1.150, pct: 1.050, tempo: 1.100 };
const TYPES = [['W', 'Warm-up'], ['', 'Working set'], ['D', 'Drop set'], ['F', 'To failure']];
const LONG = { W: 'Warm-up', D: 'Drop set', F: 'To failure' };
const STEP = { kg: 2.5, pct: 2.5, reps: 1, rpe: .5, rir: .5, time: 5, rest: 15 };

const svg = (d, s = 18) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" aria-hidden="true">${d}</svg>`;
const I = {
  barbell: svg('<path d="M2 12h20"/><path d="M6.500 6v12M17.500 6v12" stroke-width="3.500"/><path d="M3.600 9v6M20.400 9v6" stroke-width="2.500"/>', 22),
  body: svg('<circle cx="19" cy="8.500" r="2" fill="currentColor"/><path d="M15.500 11 3 15.500M15 11.500v4.500h3.500" stroke-width="2.500"/>', 22),
  dots: svg('<g fill="currentColor" stroke="none"><circle cx="5" cy="12" r="1.900"/><circle cx="12" cy="12" r="1.900"/><circle cx="19" cy="12" r="1.900"/></g>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>', 16),
  note: svg('<path d="M5 6h14M5 11h14M5 16h8"/>', 16),
  clock: svg('<circle cx="12" cy="13" r="7.500"/><path d="M12 9v4l2.500 2M9.500 2.500h5"/>', 16),
  chart: svg('<path d="m4 16 5-5 4 3 7-8"/><path d="M4 20.500h16"/>', 16),
  cols: svg('<rect x="3.500" y="5" width="17" height="14" rx="2"/><path d="M9.200 5v14M14.800 5v14"/>', 16),
  undo: svg('<path d="M8.500 5 4.500 9l4 4M5 9h9a5 5 0 0 1 0 10h-3"/>', 16),
  copy: svg('<rect x="8.500" y="8.500" width="11" height="11" rx="2"/><path d="M15.500 5.500v-1h-11v11h1"/>'),
  up: svg('<path d="M12 19V5M6 11l6-6 6 6"/>'),
  down: svg('<path d="M12 5v14M6 13l6 6 6-6"/>'),
  bin: svg('<path d="M4.500 7h15M9.500 7V4.500h5V7M7 7l.8 12.500h8.400L17 7"/>'),
  swap: svg('<path d="M4 9h15M15 5l4 4-4 4M20 16H5M9 12.500 5 16l4 4"/>'),
  find: svg('<circle cx="11" cy="11" r="6.500"/><path d="m16 16 4.500 4.500"/>'),
  x: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
  tick: svg('<path d="m5 12.500 4.500 4.500L19 7.500"/>'),
  back: svg('<path d="M9 5.500h11v13H9L3 12zM12 9.500l5 5M17 9.500l-5 5"/>', 24),
};

const secs = t => { const [m, s] = t.split(':'); return +m * 60 + +s };
const clock = n => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
const low = r => parseInt(r, 10) || 0;
const num = n => String(+n.toFixed(2));
const esc = s => String(s).replace(/[&<>"]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[m]);
const many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const labels = sets => { let n = 0; return sets.map(s => s.t || String(++n)) };
const badge = (t, label) => `<b class="badge t${t || 'x'}">${label}</b>`;

// ---- what a cell holds ----
const isTime = k => k === 'time' || k === 'rest';
const get = (s, k) => k === 'rir' ? (s.rpe ? num(10 - s.rpe) : '') : s[k] || '';
// kg and % of 1RM follow each other when the person has a 1RM
function put(c, s, k, v) {
  if (k === 'rir') { s.rpe = v === '' ? '' : num(10 - v); return }
  s[k] = v;
  if (!c.oneRm) return;
  if (k === 'kg') s.pct = v ? String(Math.round(v / c.oneRm[0] * 100)) : '';
  if (k === 'pct') s.kg = v ? num(by25(v / 100 * c.oneRm[0])) : '';
}
const HINT = { kg: 'A number up to 500', pct: 'A number from 1 to 120', reps: 'A number, a range such as 8–10, or max', rpe: 'A number from 1 to 10, in halves', rir: 'A number from 0 to 9, in halves', tempo: 'Four counts, such as 31X1', rest: 'Minutes and seconds, such as 1:30', time: 'Minutes and seconds, such as 0:45' };
const BAD = null;
const half = n => Number.isInteger(n * 2);
function toSecs(t, k) {
  let m = t.match(/^(\d{1,2})[:.](\d{1,2})$/);
  if (m) return +m[2] < 60 ? +m[1] * 60 + +m[2] : BAD;
  if (!/^\d{1,4}$/.test(t)) return BAD;
  return k === 'rest' && +t > 0 && +t < 10 ? +t * 60 : +t;   // "3" is three minutes' rest; "90" is 1:30
}
// what was typed, made into what the cell shows. +2.5 and −2.5 change what is there; +5% too, for kg
function read(k, text, old) {
  let t = text.trim().replace(/−/g, '-').replace(/,/g, '.');
  if (t === '') return '';
  const rel = t.match(/^([+-])\s*(.+?)\s*(%?)$/);
  if (rel && k !== 'tempo') {
    if (!old) return '';
    const sign = rel[1] === '+' ? 1 : -1, by = isTime(k) ? toSecs(rel[2], 'time') : +rel[2];
    if (by === BAD || Number.isNaN(by) || (rel[3] && k !== 'kg')) return BAD;
    if (isTime(k)) return clock(Math.min(3599, Math.max(0, secs(old) + sign * by)));
    if (k === 'reps') return Number.isInteger(by) && /\d/.test(old) ? old.split('–').map(n => Math.max(1, +n + sign * by)).filter((n, i, a) => a.indexOf(n) === i).join('–') : /\d/.test(old) ? BAD : old;
    const n = rel[3] ? by25(old * (1 + sign * by / 100)) : +old + sign * by;
    return read(k, num(k === 'rpe' ? Math.min(10, Math.max(1, n)) : Math.max(0, n)), old);
  }
  if (isTime(k)) { const s = toSecs(t, k); return s === BAD || s > 3599 ? BAD : clock(s) }
  if (k === 'reps') {
    if (/^(max|amrap)$/i.test(t)) return 'Max';
    const m = t.match(/^(\d{1,3})(?:\s*(?:-|–|to)\s*(\d{1,3}))?$/);
    if (!m || !+m[1] || (m[2] && +m[2] < +m[1])) return BAD;
    return m[2] && +m[2] !== +m[1] ? `${+m[1]}–${+m[2]}` : String(+m[1]);
  }
  if (k === 'tempo') { t = t.toUpperCase().replace(/[-\s.]/g, ''); return /^[\dX]{4}$/.test(t) ? t : BAD }
  t = t.replace(/\s*(kg|%)$/i, '');
  if (!/^\d*\.?\d+\.?$|^\d+\.$/.test(t)) return BAD;
  const n = +t;
  if (k === 'kg') return n <= 500 ? num(Math.round(n * 4) / 4) : BAD;
  if (k === 'pct') return n >= 1 && n <= 120 ? num(n) : BAD;
  if (k === 'rpe') return n >= 1 && n <= 10 && half(n) ? num(n) : BAD;
  return n >= 0 && n <= 9 && half(n) ? num(n) : BAD;
}

// ---- state, saving and undo ----
const KEY = 'exercise-card-1';
let cards, past = [], next = [], dirty = false;
const ui = { sel: null, ed: null, menu: null, note: null, pal: null, figs: new Set(), alt: new Set(), err: '' };
try { const o = FIT ? null : JSON.parse(localStorage.getItem(KEY)); if (o) ({ cards, past } = o) } catch {}
if (!Array.isArray(cards)) { cards = START(); past = [] }
if (FIT) cards = Array.from({ length: 6 }, () => START()[0]);
const save = () => { if (!FIT) try { localStorage.setItem(KEY, JSON.stringify({ cards, past: past.slice(-40) })) } catch {} };
function change(what, ci, fn) {
  const was = JSON.stringify(cards);
  fn();
  if (JSON.stringify(cards) === was) return false;
  past.push({ was, what, ci }); if (past.length > 100) past.shift();
  next = []; dirty = true; save();
  return true;
}
function step(from, to, word) {
  const s = from.pop(); if (!s) return;
  to.push({ was: JSON.stringify(cards), what: s.what, ci: s.ci });
  cards = JSON.parse(s.was); save();
  Object.assign(ui, { sel: null, ed: null, menu: null, note: null, pal: null, err: '' });
  render(); toast(`${word}: ${s.what}`);
  document.querySelector(`[data-card="${Math.min(s.ci, cards.length - 1)}"]`)?.scrollIntoView({ block: 'nearest' });
}
const undo = () => step(past, next, 'Undone');
const redo = () => step(next, past, 'Done again');

const TOUCH = matchMedia('(pointer:coarse)'), PHONE = matchMedia('(max-width:600px)'), ONE = matchMedia('(max-width:1240px)');
const padMode = () => TOUCH.matches || PHONE.matches;
const onScreen = (c, ci) => c.cols.filter(k => !PHONE.matches || (k === 'tempo' || k === 'rest') === ui.alt.has(ci));

// ---- drawing ----
// warm-ups are left out, and a range counts from its lower number
function figures(c) {
  if (!c.was) return '';
  const time = c.timed, amount = s => time ? (s.time ? secs(s.time) : 0) : (s.kg || 0) * low(s.reps);
  const work = c.sets.filter(s => s.t !== 'W'), old = Object.entries(c.was).flatMap(([t, l]) => t === 'W' ? [] : l);
  const now = work.reduce((a, s) => a + amount(s), 0), was = old.reduce((a, l) => a + amount(time ? { time: l[0] } : { kg: l[0], reps: l[1] }), 0);
  const diff = (n, f) => n ? `${n > 0 ? '+' : '−'}${f(Math.abs(n))}` : 'same';
  const line = (nm, v, ch) => `<dt>${nm}</dt><dd>${v}</dd><dd class="ch">${ch}</dd>`;
  const best = Math.max(0, ...work.map(s => time ? (s.time ? secs(s.time) : 0) : +s.kg || 0));
  const top = best ? [...c.top, best] : c.top, say = v => time ? clock(v) : num(v);
  const W = 176, H = 42, lo = Math.min(...top), hi = Math.max(...top), pt = top.map((v, i) => [6 + i * (W - 12) / 5, H - 6 - (v - lo) / (hi - lo || 1) * (H - 14)]);
  return `<aside class="figs" aria-label="Figures for ${esc(c.name)}"><dl>
    <dt class="hd">Week 6</dt><dd class="hd vs">vs week 5</dd>
    ${c.oneRm ? line('Est. 1RM', `${c.oneRm[0]} kg`, `+${c.oneRm[1]}`) : ''}
    ${line('Sets', work.length, diff(work.length - old.length, String))}
    ${line(time ? 'Total' : 'Volume', time ? clock(now) : `${Math.round(now).toLocaleString('en')} kg`, now ? time ? diff(now - was, clock) : diff(Math.round((now - was) / was * 100), n => n + '%') : '')}</dl>
    <figure><figcaption>Top set</figcaption>
      <svg class="line" viewBox="0 0 ${W} ${H}" role="img" aria-label="Top set by week: ${top.map(say).join(', ')}">
        <polyline points="${pt.map(p => p.join()).join(' ')}"/>${pt.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="${i === 5 ? 4.500 : 2}"${i === 5 ? ' class="now"' : ''}/>`).join('')}</svg>
      <div class="ends"><span>Week 1 <b>${say(top[0])}</b></span><span>Week 6 <b>${best ? say(best) : '–'}</b></span></div></figure></aside>`;
}

function preview(c, s, k) { const v = read(k, ui.ed.text, get(s, k)); return v === BAD ? get(s, k) : v }
function cellHTML(c, ci, s, si, k, label) {
  const q = ui.sel, inR = q && q.c === ci && q.k === k && si >= q.r0 && si <= q.r1, one = inR && q.r0 === q.r1, first = inR && si === q.r0;
  let v = esc(get(s, k)), cl = '';
  if (inR) {
    cl = one ? ' on' : ` sel${first ? ' first' : ''}${si === q.r1 ? ' end' : ''}`;
    if (ui.ed && first) v = padMode() ? `${esc(ui.ed.text)}<i class="bar"></i>` : `<input class="in" value="${esc(ui.ed.text)}" aria-label="${FULL[k]}" autocomplete="off" spellcheck="false">`;
    else if (ui.ed) v = esc(preview(c, s, k));
    else if (first && !get(s, k)) v = '<i class="bar"></i>';
    if (ui.ed && first) cl += ' typing' + (ui.err ? ' wrong' : '');
  }
  const handle = inR && si === q.r1 && si < c.sets.length - 1 && !ui.err ? '<span class="handle" data-fill></span>' : '';
  return `<div class="cell c-${k}${cl}" role="gridcell" tabindex="${inR && first || !q && si === 0 && k === c.cols[0] ? 0 : -1}" data-cell="${ci}.${si}.${k}" aria-selected="${!!inR}" aria-label="${FULL[k]}, ${LONG[s.t] || 'set ' + label}: ${esc(get(s, k)) || 'empty'}">${v}${handle}</div>`;
}
function rowHTML(c, ci, s, si, L) {
  const nth = c.sets.slice(0, si).filter(x => x.t === s.t).length, last = c.was?.[s.t || 'x']?.[nth];
  return `<div class="row k${s.t || 'x'}" role="row" data-row="${ci}.${si}">
    <button class="set${ui.menu?.kind === 'set' && ui.menu.c === ci && ui.menu.s === si ? ' open' : ''}" data-do="set" data-set="${ci}.${si}" aria-haspopup="menu" aria-label="${LONG[s.t] || 'Set ' + L[si]}, change">${badge(s.t, L[si])}</button>
    <span class="last" role="gridcell">${last ? `<span>${last[0]}</span>${last[1] ? `<span>× ${last[1]}</span>` : ''}` : '–'}</span>
    ${onScreen(c, ci).map(k => cellHTML(c, ci, s, si, k, L[si])).join('')}</div>`;
}
function aside(c) {
  const has = k => c.cols.includes(k), seen = k => has(k) ? [...new Set(c.sets.map(s => s[k]).filter(Boolean))] : [];
  if (!has('tempo') && !has('rest')) return '';
  const t = seen('tempo'), r = seen('rest').sort((a, b) => secs(a) - secs(b));
  const text = [t.length && (t.length > 1 ? 'mixed tempo' : 'tempo ' + t[0]), r.length && `rest ${r[0]}${r.length > 1 ? ' to ' + r.at(-1) : ''}`].filter(Boolean).join(', ');
  return text ? text[0].toUpperCase() + text.slice(1) : 'Add ' + ['tempo', 'rest'].filter(has).join(' and ');
}
function cardHTML(c, ci) {
  const L = labels(c.sets), f = figures(c), cols = onScreen(c, ci), extra = aside(c), open = ui.figs.has(ci), alt = ui.alt.has(ci), about = [c.group, c.kit].filter(Boolean).join(', ');
  const w = PHONE.matches ? k => k === 'kg' && !alt ? 1.300 : 1 : k => WIDE[k] || 1;
  return `<article class="card${f ? '' : ' bare'}${open ? ' showing' : ''}${PHONE.matches && cols.length > 4 ? ' tight' : ''}" data-card="${ci}" aria-label="${esc(c.name)}" style="--cols:${cols.map(k => `minmax(0,${w(k)}fr)`).join(' ')}">
    <header><span class="tile">${I[c.kit === 'bodyweight' || c.timed ? 'body' : 'barbell']}</span><div class="who"><h2>${esc(c.name)}</h2><p>${esc(about) || 'New exercise'}</p></div>
      ${ui.note === ci ? `<label class="note writing">${I.note}<textarea rows="1" data-note maxlength="200" aria-label="Note for ${esc(c.name)}" enterkeyhint="done">${esc(c.note)}</textarea></label>`
        : `<button class="note${c.note ? '' : ' add'}" data-do="note">${I.note}<span>${esc(c.note) || 'Add note'}</span></button>`}
      <button class="ic${ui.menu?.kind === 'more' && ui.menu.c === ci ? ' open' : ''}" data-do="more" aria-haspopup="menu" aria-label="More for ${esc(c.name)}">${I.dots}</button></header>
    ${extra || f ? `<div class="phone-line">${extra ? `<button class="toalt" data-do="alt" aria-pressed="${alt}">${I.clock}${extra}</button>` : ''}${f ? `<button class="tofigs" data-do="figs" aria-expanded="${open}">${I.chart}Figures</button>` : ''}</div>` : ''}
    <div class="body"><div class="table" role="grid" aria-label="Sets for ${esc(c.name)}">
        <div class="row head" role="row"><span role="columnheader">Set</span><span role="columnheader">Last week</span>${cols.map(k => `<button role="columnheader" tabindex="-1" class="c-${k}" data-head="${ci}.${k}">${HEAD[k]}</button>`).join('')}</div>
        ${c.sets.map((s, si) => rowHTML(c, ci, s, si, L)).join('')}
      </div>${f}
      <div class="foot"><button class="more" data-do="add">${I.plus}Add set</button><button class="pick${ui.menu?.kind === 'cols' && ui.menu.c === ci ? ' open' : ''}" data-do="cols" aria-haspopup="menu">${I.cols}Columns</button></div></div></article>`;
}

const $ = s => document.querySelector(s), app = $('#app'), pop = $('#pop'), pad = $('#pad'), over = $('#over');
function layout() {
  if (ONE.matches) return [cards.map(cardHTML)];
  const cols = [[], []], tall = [0, 0];
  cards.forEach((c, ci) => { const i = tall[1] < tall[0] ? 1 : 0; tall[i] += c.sets.length * 32 + (c.was ? 170 : 140); cols[i].push(cardHTML(c, ci)) });
  return cols;
}
function render(focus) {
  dirty = false;
  app.innerHTML = `<main><div class="top"><button class="undo" data-do="undo"${past.length ? '' : ' disabled'}>${I.undo}Undo</button></div>${cards.length ? layout().map(c => `<div class="col">${c.join('')}</div>`).join('') : '<p class="none">No exercises</p>'}</main>`;
  drawPop(); drawPad();
  if (ui.pal) return;
  const at = ui.note !== null ? $('[data-note]') : ui.menu ? null : ui.ed && !padMode() ? $('.in') : ui.sel ? $('.cell.on,.cell.first') : focus ? $(focus) : null;
  if (!at) return;
  at.focus({ preventScroll: true });
  if (at.matches('input,textarea')) at.setSelectionRange(at.value.length, at.value.length);
  if (ui.sel) keepInView($('.cell.end,.cell.on'));
  showErr();
}
function keepInView(el) {
  if (!el) return;
  const r = el.getBoundingClientRect(), floor = (pad.firstChild ? pad.getBoundingClientRect().top : innerHeight) - 12;
  if (r.bottom > floor) scrollBy(0, r.bottom - floor); else if (r.top < 100) scrollBy(0, r.top - 100);
}
function showErr() {
  $('#err')?.remove();
  const el = ui.err && $('.cell.wrong'); if (!el) return;
  const r = el.getBoundingClientRect(), d = document.createElement('div');
  d.id = 'err'; d.role = 'alert'; d.textContent = ui.err; document.body.append(d);
  d.style.left = Math.max(8, Math.min(r.left + r.width / 2 - d.offsetWidth / 2, innerWidth - d.offsetWidth - 8)) + 'px';
  d.style.top = r.top + scrollY - d.offsetHeight - 7 + 'px';
}
let hush;
function toast(text, can) {
  const t = $('#toast'); clearTimeout(hush);
  t.innerHTML = `<span>${esc(text)}</span>${can ? '<button data-do="undo">Undo</button>' : ''}`; t.className = 'up';
  t.style.bottom = (pad.firstChild ? pad.offsetHeight : 0) + 16 + 'px';
  hush = setTimeout(() => { t.className = ''; t.innerHTML = '' }, can ? 6000 : 2500);
}

// ---- menus ----
function drawPop() {
  const m = ui.menu;
  if (!m) { pop.innerHTML = ''; return }
  const c = cards[m.c], item = (act, icon, text, o = '') => `<button role="menuitem" tabindex="-1" data-do="${act}"${o}><i>${icon}</i>${text}</button>`;
  let w, h, b;
  if (m.kind === 'set') {
    const s = c.sets[m.s], n = c.sets.slice(0, m.s).filter(x => !x.t).length + 1; w = 216; b = $(`[data-set="${m.c}.${m.s}"]`);
    h = TYPES.map(([t, nm]) => `<button role="menuitemradio" tabindex="-1" aria-checked="${t === s.t}" data-do="type" data-t="${t}">${badge(t, t || n)}${nm}${t === s.t ? I.tick : ''}</button>`).join('')
      + '<hr>' + item('copyset', I.copy, 'Duplicate set') + item('upset', I.up, 'Move up', m.s ? '' : ' disabled') + item('downset', I.down, 'Move down', m.s < c.sets.length - 1 ? '' : ' disabled')
      + '<hr>' + item('dropset', I.bin, 'Remove set', ' class="bad"');
  } else if (m.kind === 'cols') {
    w = 212; b = $(`[data-card="${m.c}"] .pick`);
    h = ORDER.filter(k => c.timed ? !['reps', 'pct', 'tempo'].includes(k) : k !== 'time').map(k => { const on = c.cols.includes(k); return `<button role="menuitemcheckbox" tabindex="-1" aria-checked="${on}" data-do="col" data-k="${k}"><i class="box">${on ? I.tick : ''}</i>${FULL[k]}</button>` }).join('');
  } else {
    w = 214; b = $(`[data-card="${m.c}"] .ic`);
    h = item('replace', I.swap, 'Replace exercise') + item('copycard', I.copy, 'Duplicate exercise') + '<hr>' + item('dropcard', I.bin, 'Remove exercise', ' class="bad"');
  }
  pop.innerHTML = `<div class="menu${m.kind === 'cols' ? ' ticks' : ''}" role="menu" style="width:${w}px">${h}</div>`;
  const el = pop.firstChild, r = b.getBoundingClientRect(), H = el.offsetHeight, below = r.bottom + 6, above = r.top - 6 - H;
  const top = below + H <= innerHeight - 8 ? below : above >= 8 ? above : Math.max(8, innerHeight - 8 - H);
  el.style.top = top + scrollY + 'px';
  el.style.left = Math.max(8, Math.min(m.kind === 'set' ? (top === below || top === above ? r.left : r.right + 4) : r.right - w, innerWidth - w - 8)) + 'px';
  const its = [...el.querySelectorAll('button:not(:disabled)')];
  (its.find(x => m.at && x.matches(m.at)) || its[0]).focus({ preventScroll: true });
}
const openMenu = m => { ui.sel = null; ui.menu = ui.menu && ui.menu.kind === m.kind && ui.menu.c === m.c && ui.menu.s === m.s ? null : m };
const opener = m => m.kind === 'set' ? `[data-set="${m.c}.${m.s}"]` : `[data-card="${m.c}"] ${m.kind === 'cols' ? '.pick' : '.ic'}`;

// ---- number pad, for a phone or tablet ----
const stepName = k => isTime(k) ? clock(STEP[k]) : STEP[k];
function drawPad() {
  const q = ui.sel, on = q && padMode() && ui.note === null;
  document.body.style.paddingBottom = '';
  if (!on) { pad.innerHTML = ''; return }
  const c = cards[q.c], k = q.k, L = labels(c.sets), n = q.r1 - q.r0 + 1;
  const odd = isTime(k) ? ':' : k === 'reps' ? '–' : k === 'tempo' ? 'X' : '.';
  const end = q.r1 === c.sets.length - 1 && k === onScreen(c, q.c).at(-1);
  const what = n > 1 ? many(n, 'set') : LONG[c.sets[q.r0].t] || `Set ${L[q.r0]}`;
  pad.innerHTML = `<div class="for"><span>${esc(c.name)}, ${what[0].toLowerCase() + what.slice(1)}, <b>${FULL[k]}</b></span><button data-pad="done">Done</button></div>
    <div class="keys">${['1', '2', '3', '4', '5', '6', '7', '8', '9', odd, '0'].map(x => `<button data-pad="${x}">${x}</button>`).join('')}<button data-pad="back" aria-label="Delete">${I.back}</button></div>
    <div class="side">${STEP[k] ? `<button data-pad="up">+${stepName(k)}</button><button data-pad="down">−${stepName(k)}</button>` : ''}<button class="small" data-pad="fill"${q.r1 < c.sets.length - 1 || n > 1 ? '' : ' disabled'}>Fill down</button><button class="next" data-pad="next">${end ? 'Done' : 'Next'}</button></div>`;
  document.body.style.paddingBottom = pad.offsetHeight + 'px';
}
function press(x) {
  const q = ui.sel; if (!q) return;
  if (x === 'done') { if (commit()) { ui.sel = null; render() } return }
  if (x === 'next') return move(1);
  if (x === 'fill') { if (commit()) fillDown(); return }
  if (x === 'up' || x === 'down') { if (commit()) apply((x === 'up' ? '+' : '-') + stepName(q.k)); return render() }
  ui.err = '';
  if (x === 'back') ui.ed = { text: ui.ed ? ui.ed.text.slice(0, -1) : '' };
  else ui.ed = { text: (ui.ed ? ui.ed.text : '') + x };
  render();
}

// ---- changing cells ----
const sel = (c, k, r0, r1 = r0, from = r0) => { ui.sel = { c, k, r0: Math.min(r0, r1), r1: Math.max(r0, r1), from }; ui.ed = null; ui.err = ''; ui.menu = null };
function apply(text) {
  const { c: ci, k, r0, r1 } = ui.sel, c = cards[ci], rows = c.sets.slice(r0, r1 + 1), vals = rows.map(s => read(k, text, get(s, k)));
  if (vals.includes(BAD)) return false;
  const n = vals.filter((v, i) => v !== get(rows[i], k)).length, L = labels(c.sets);
  change(`${FULL[k]} ${n > 1 ? `on ${n} sets` : `on ${LONG[rows[0].t]?.toLowerCase() || 'set ' + L[r0]}`}`, ci, () => rows.forEach((s, i) => { if (vals[i] !== get(s, k)) put(c, s, k, vals[i]) }));
  return true;
}
// writes what is being typed; false when it can't be read, and the cell stays open
function commit() {
  if (!ui.ed) return true;
  if (!apply(ui.ed.text)) { ui.err = HINT[ui.sel.k]; render(); return false }
  ui.ed = null; ui.err = ''; dirty = true;
  return true;
}
function leave() {   // a press somewhere else: keep what can be read, say so when it can't
  if (ui.ed) { if (!apply(ui.ed.text)) toast(`“${ui.ed.text}” not saved. ${HINT[ui.sel.k]}`); ui.ed = null; ui.err = ''; dirty = true }
  if (ui.note !== null) saveNote();
}
function saveNote() {
  const ci = ui.note, v = $('[data-note]')?.value.trim().replace(/\s*\n\s*/g, ' ') ?? cards[ci].note;
  ui.note = null; dirty = true;
  change('note', ci, () => { cards[ci].note = v });
}
function move(dx) {
  if (!commit()) return;
  const q = ui.sel, c = cards[q.c], cols = onScreen(c, q.c);
  let i = cols.indexOf(q.k) + dx, r = q.r0;
  if (i >= cols.length) { i = 0; r = q.r1 + 1 } else if (i < 0) { i = cols.length - 1; r-- }
  if (r >= c.sets.length) { ui.sel = null; render(padMode() ? null : `[data-card="${q.c}"] .more`); return }
  if (r < 0) { ui.sel = null; render(`[data-set="${q.c}.0"]`); return }
  sel(q.c, cols[i], r); render();
}
function down(d) {
  const q = ui.sel; if (!commit()) return;
  if (q.r0 === q.r1) { const r = q.r0 + d; if (r >= 0 && r < cards[q.c].sets.length) sel(q.c, q.k, r) }
  render();
}
function fill(r0, r1, to) {   // the selected numbers, repeated as far as row `to`
  const { c: ci, k } = ui.sel, c = cards[ci], src = c.sets.slice(r0, r1 + 1).map(s => get(s, k));
  change(`fill down, ${FULL[k]}`, ci, () => { for (let i = r1 + 1; i <= to; i++) put(c, c.sets[i], k, src[(i - r0) % src.length]) });
  sel(ci, k, r0, to); render();
}
function fillDown() {   // several sets picked: the first number goes to them all. One: down the sets of its kind
  const { c, r0, r1 } = ui.sel, S = cards[c].sets;
  if (r1 > r0) return fill(r0, r0, r1);
  let to = r0; while (S[to + 1]?.t === S[r0].t) to++;
  if (to === r0) to = S.length - 1;
  if (to > r0) fill(r0, r0, to); else render();
}
function pickColumn(ci, k) {   // the working sets first; press again for every set
  const S = cards[ci].sets; if (!S.length) return;
  let a = S.findIndex(s => !s.t), b = a; while (a >= 0 && S[b + 1] && !S[b + 1].t) b++;
  const q = ui.sel, same = q && q.c === ci && q.k === k && q.r0 === a && q.r1 === b;
  if (a < 0 || same) { a = 0; b = S.length - 1 }
  sel(ci, k, a, b);
}

// ---- what the buttons do ----
const ACT = {
  undo, note: ci => { ui.sel = null; ui.menu = null; ui.note = ci },
  figs: ci => ui.figs.has(ci) ? ui.figs.delete(ci) : ui.figs.add(ci),
  alt: ci => { ui.sel = null; ui.alt.has(ci) ? ui.alt.delete(ci) : ui.alt.add(ci) },
  set: (ci, b) => openMenu({ kind: 'set', c: ci, s: +b.dataset.set.split('.')[1] }),
  cols: ci => openMenu({ kind: 'cols', c: ci }), more: ci => openMenu({ kind: 'more', c: ci }),
  add: ci => {   // like the set above, whatever its kind; the first number is ready to change
    const c = cards[ci], a = c.sets.at(-1);
    change('add set', ci, () => c.sets.push({ ...(a || {}), t: a?.t || '' }));
    sel(ci, onScreen(c, ci)[0], c.sets.length - 1);
  },
  type: (ci, b) => { const m = ui.menu, t = b.dataset.t; ui.menu = null; change(`set type`, ci, () => { cards[ci].sets[m.s].t = t }); return opener(m) },
  copyset: ci => { const m = ui.menu, S = cards[ci].sets; change('duplicate set', ci, () => S.splice(m.s + 1, 0, { ...S[m.s] })); ui.menu = null; return `[data-set="${ci}.${m.s + 1}"]` },
  upset: ci => shift(ci, -1), downset: ci => shift(ci, 1),
  dropset: ci => { const m = ui.menu, n = LONG[cards[ci].sets[m.s].t] || `Set ${labels(cards[ci].sets)[m.s]}`; ui.menu = null; change('remove set', ci, () => cards[ci].sets.splice(m.s, 1)); later = [`${n} removed`, true]; return `[data-card="${ci}"] .more` },
  col: (ci, b) => {
    const c = cards[ci], k = b.dataset.k, on = c.cols.includes(k); ui.menu.at = `[data-k="${k}"]`;
    if (on && c.cols.length === 1) return;
    change('columns', ci, () => { c.cols = on ? c.cols.filter(x => x !== k) : ORDER.filter(x => x === k || c.cols.includes(x)) });
    if (!onScreen(c, ci).length) ui.alt.has(ci) ? ui.alt.delete(ci) : ui.alt.add(ci);
  },
  copycard: ci => { ui.menu = null; change('duplicate exercise', ci, () => cards.splice(ci + 1, 0, structuredClone(cards[ci]))); flags(ci + 1, 1); later = [`${cards[ci].name} duplicated`, true]; return `[data-card="${ci + 1}"] .ic` },
  dropcard: ci => { const n = cards[ci].name; ui.menu = null; change('remove exercise', ci, () => cards.splice(ci, 1)); flags(ci, -1); later = [`${n} removed`, true] },
  replace: ci => { ui.menu = null; ui.pal = { c: ci, i: 0 }; openPalette() },
};
let later = null;
const flags = (at, d) => ['figs', 'alt'].forEach(f => { ui[f] = new Set([...ui[f]].filter(i => d > 0 || i !== at).map(i => i >= at ? i + d : i)) });
function shift(ci, d) {
  const m = ui.menu, S = cards[ci].sets;
  change('move set', ci, () => S.splice(m.s + d, 0, S.splice(m.s, 1)[0]));
  m.s += d; m.at = `[data-do="${d < 0 ? 'upset' : 'downset'}"]`;
}

// ---- replacing the exercise ----
function found(q) {
  const c = cards[ui.pal.c], has = x => (x.name + ' ' + x.group + ' ' + x.kit).toLowerCase();
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const near = BANK.filter(x => x.name !== c.name && words.every(w => has(x).includes(w)));
  return [...near.filter(x => x.group === c.group), ...near.filter(x => x.group !== c.group)];
}
function openPalette() {
  over.innerHTML = `<div class="veil" data-shut></div><div class="pal" role="dialog" aria-modal="true" aria-label="Replace ${esc(cards[ui.pal.c].name)}"><label>${I.find}<input type="text" placeholder="Replace ${esc(cards[ui.pal.c].name)}" aria-label="Search exercises" role="combobox" aria-expanded="true" aria-controls="found" autocomplete="off" spellcheck="false" enterkeyhint="done"><button data-shut aria-label="Close">${I.x}</button></label><div id="found" role="listbox"></div></div>`;
  drawFound(); over.querySelector('input').focus({ preventScroll: true });
}
function drawFound() {
  const q = over.querySelector('input').value.trim(), L = found(q), p = ui.pal; let g = '';
  p.list = L.length ? L : q ? [{ name: q[0].toUpperCase() + q.slice(1), fresh: true }] : [];
  p.i = Math.max(0, Math.min(p.i, p.list.length - 1));
  $('#found').innerHTML = p.list.map((x, i) => `${!x.fresh && x.group !== g ? `<h3>${g = x.group}</h3>` : ''}<button role="option" tabindex="-1" aria-selected="${i === p.i}" data-x="${i}">${x.fresh ? `${I.plus}<span>Add “${esc(x.name)}” to the exercise bank</span>` : `<span>${x.name}</span><small>${x.kit}</small>${x.oneRm ? `<b>1RM ${x.oneRm[0]} kg</b>` : ''}`}</button>`).join('');
  $('#found [aria-selected=true]')?.scrollIntoView({ block: 'nearest' });
}
function shut(focus) { const p = ui.pal; ui.pal = null; over.innerHTML = ''; render(focus || (p && `[data-card="${p.c}"] .ic`)) }
function replaceWith(x) {
  const ci = ui.pal.c, c = cards[ci], old = c.name, had = c.sets.some(s => s.kg);
  change(`replace ${old}`, ci, () => {
    const swap = !!c.timed !== !!x.timed;
    Object.assign(c, { name: x.name, group: x.group || '', kit: x.kit || '', timed: x.timed, oneRm: x.oneRm, top: x.top, was: x.was });
    if (swap) c.cols = ORDER.filter(k => x.timed ? k === 'time' || (c.cols.includes(k) && !['kg', 'pct', 'reps', 'tempo'].includes(k)) : k === 'kg' || k === 'reps' || (c.cols.includes(k) && k !== 'time'));
    // the weight was for the old exercise: work it out again from the percent, or leave it empty
    for (const s of c.sets) { const p = s.pct; s.kg = ''; if (x.oneRm && p) put(c, s, 'pct', p) }
  });
  ui.pal = null; over.innerHTML = ''; render(`[data-card="${ci}"] .ic`);
  toast(`${old} replaced${had && !x.timed ? c.sets.some(s => s.kg) ? `. kg set from the ${x.oneRm[0]} kg 1RM` : '. No 1RM yet, so kg is empty' : ''}`, true);
}

// ---- mouse, touch and keys ----
document.addEventListener('mousedown', e => {
  if (e.button || !(e.target instanceof Element)) return;
  const t = e.target;
  if (t.closest('.in,[data-note],#over,#pop,#toast')) return;
  if (t.closest('#pad')) { e.preventDefault(); return }
  if (t.closest('[data-fill]')) { e.preventDefault(); return }
  const cell = t.closest('[data-cell]')?.dataset.cell.split('.'), head = t.closest('[data-head]')?.dataset.head.split('.');
  const q = ui.sel, hadMenu = ui.menu;
  leave();
  if (cell) {
    e.preventDefault();
    const [c, r, k] = [+cell[0], +cell[1], cell[2]];
    if (e.shiftKey && q && q.c === c && q.k === k) sel(c, k, q.from, r, q.from);
    else {
      sel(c, k, r);
      if (e.detail > 1 && !padMode()) ui.ed = { text: get(cards[c].sets[r], k) };
      else if (!padMode()) drag = { c, k, r };
    }
    return render();
  }
  if (head) { e.preventDefault(); pickColumn(+head[0], head[1]); return render() }
  const b = t.closest('[data-set]');
  if (b && !padMode()) { const [c, s] = b.dataset.set.split('.').map(Number); carry = { c, s, y: e.clientY, was: null } }
  if (q) { ui.sel = null; dirty = true }
  if (hadMenu && !t.closest('[data-do]')) { ui.menu = null; dirty = true }
});
let drag = null, carry = null, moved = false;
const rowAt = (y, ci) => { const R = [...document.querySelectorAll(`[data-row^="${ci}."]`)], i = R.findIndex(r => y < r.getBoundingClientRect().bottom); return i < 0 ? R.length - 1 : i };
document.addEventListener('mousemove', e => {
  if (drag) { const r = rowAt(e.clientY, drag.c), q = ui.sel; if (q && (r !== (q.r0 === drag.r ? q.r1 : q.r0))) { sel(drag.c, drag.k, drag.r, r, drag.r); render() } }
  if (carry) {
    if (carry.was === null && Math.abs(e.clientY - carry.y) < 6) return;
    if (carry.was === null) { carry.was = JSON.stringify(cards); document.body.classList.add('carrying') }
    const to = rowAt(e.clientY, carry.c), S = cards[carry.c].sets;
    if (to !== carry.s) { S.splice(to, 0, S.splice(carry.s, 1)[0]); carry.s = to; render() }
    $(`[data-row="${carry.c}.${carry.s}"]`)?.classList.add('held');
  }
});
document.addEventListener('mouseup', () => {
  drag = null;
  if (carry?.was) {
    const now = JSON.stringify(cards), { c, was } = carry; moved = true; setTimeout(() => { moved = false });
    if (now !== was) { cards = JSON.parse(was); change('move set', c, () => { cards = JSON.parse(now) }) }
    document.body.classList.remove('carrying'); render();
  }
  carry = null;
});
// the corner of the selected cell: drag it down to fill
document.addEventListener('pointerdown', e => {
  if (!e.target.closest?.('[data-fill]')) return;
  e.preventDefault();
  if (!commit()) return;
  const { c, r0, r1 } = ui.sel; let to = r1;
  const go = ev => { to = Math.max(r1, rowAt(ev.clientY, c)); document.querySelectorAll('.filling').forEach(x => x.classList.remove('filling')); for (let i = r1 + 1; i <= to; i++) $(`[data-cell="${c}.${i}.${ui.sel.k}"]`).classList.add('filling') };
  const end = ev => { removeEventListener('pointermove', go); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); if (ev.type === 'pointerup' && to > r1) fill(r0, r1, to); else render() };
  addEventListener('pointermove', go); addEventListener('pointerup', end); addEventListener('pointercancel', end);
});
document.addEventListener('click', e => {
  const t = e.target; if (moved || !(t instanceof Element)) return;
  if (t.closest('[data-shut]')) return shut();
  const x = t.closest('[data-x]'); if (x) return replaceWith(ui.pal.list[+x.dataset.x]);
  const p = t.closest('[data-pad]'); if (p) return press(p.dataset.pad);
  const b = t.closest('[data-do]');
  if (!b) { if (dirty) render(); return }
  if (b.dataset.do === 'undo') { $('#toast').className = ''; return undo() }
  const ci = b.closest('[data-card]') ? +b.closest('[data-card]').dataset.card : ui.menu?.c;
  later = null;
  const focus = ACT[b.dataset.do](ci, b);
  if (!ui.pal) render(typeof focus === 'string' ? focus : ['figs', 'alt', 'note', 'cols', 'more', 'set'].includes(b.dataset.do) ? `[data-card="${ci}"] [data-do="${b.dataset.do}"]${b.dataset.set ? `[data-set="${b.dataset.set}"]` : ''}` : null);
  if (later) toast(...later);
});
document.addEventListener('input', e => {
  if (e.target.matches('.in')) {
    ui.ed.text = e.target.value;
    if (ui.err) { ui.err = ''; showErr(); e.target.closest('.cell').classList.remove('wrong') }
    const { c, k, r0, r1 } = ui.sel;
    for (let i = r0 + 1; i <= r1; i++) { const el = $(`[data-cell="${c}.${i}.${k}"]`), h = el.querySelector('.handle'); el.innerHTML = esc(preview(cards[c], cards[c].sets[i], k)); if (h) el.append(h) }
  } else if (ui.pal) { ui.pal.i = 0; drawFound() }
});
document.addEventListener('keydown', e => {
  const k = e.key, cmd = e.metaKey || e.ctrlKey, t = e.target;
  if (ui.pal) {
    if (k === 'Escape') shut();
    else if (k === 'ArrowDown' || k === 'ArrowUp') { e.preventDefault(); ui.pal.i += k === 'ArrowDown' ? 1 : -1; drawFound() }
    else if (k === 'Enter' && !t.matches('[data-shut]')) { e.preventDefault(); const x = ui.pal.list[ui.pal.i]; if (x) replaceWith(x) }
    else if (k === 'Tab') { e.preventDefault(); (t.matches('input') ? over.querySelector('label button') : over.querySelector('input')).focus() }
    return;
  }
  if (t.matches('[data-note]')) {
    if (k === 'Enter') { e.preventDefault(); const c = ui.note; saveNote(); render(`[data-card="${c}"] .note`) }
    if (k === 'Escape') { const c = ui.note; ui.note = null; render(`[data-card="${c}"] .note`) }
    if (k === 'Tab') { const c = ui.note; saveNote(); render(`[data-card="${c}"] .note`) }
    return;
  }
  if (cmd && k.toLowerCase() === 'z' && !ui.ed) { e.preventDefault(); return e.shiftKey ? redo() : undo() }
  if (ui.menu) {
    const its = [...pop.querySelectorAll('button:not(:disabled)')], i = its.indexOf(document.activeElement);
    if (k === 'Escape' || k === 'Tab') { e.preventDefault(); const f = opener(ui.menu); ui.menu = null; render(f) }
    if (k === 'ArrowDown' || k === 'ArrowUp') { e.preventDefault(); its[(i + (k === 'ArrowDown' ? 1 : -1) + its.length) % its.length].focus() }
    return;
  }
  if (!ui.sel) {
    const c = t.closest?.('[data-cell]')?.dataset.cell.split('.');
    if (!c || cmd || k === 'Tab' || k === 'Shift') return;
    sel(+c[0], c[2], +c[1]);
    if (k === 'Enter' || k === ' ') { e.preventDefault(); return render() }
  }
  if (!t.closest?.('.cell') && t !== document.body) return;
  const q = ui.sel, typing = !!ui.ed, S = cards[q.c].sets;
  if (k === 'Tab') { e.preventDefault(); return move(e.shiftKey ? -1 : 1) }
  if (k === 'Enter') { e.preventDefault(); return down(e.shiftKey ? -1 : 1) }
  if (k === 'Escape') { if (typing) { ui.ed = null; ui.err = '' } else ui.sel = null; return render(typing ? null : `[data-cell="${q.c}.${q.r0}.${q.k}"]`) }
  if (cmd && k.toLowerCase() === 'd') { e.preventDefault(); if (commit()) fillDown(); return }
  if (k === 'ArrowUp' || k === 'ArrowDown') {
    e.preventDefault(); const d = k === 'ArrowDown' ? 1 : -1;
    if (e.shiftKey && !typing) { const far = Math.max(0, Math.min(S.length - 1, (q.from === q.r0 ? q.r1 : q.r0) + d)); sel(q.c, q.k, q.from, far, q.from); return render() }
    if (!commit()) return;
    sel(q.c, q.k, Math.max(0, Math.min(S.length - 1, (d > 0 ? q.r1 : q.r0) + d))); return render();
  }
  if (typing && !padMode()) return;
  if (k === 'ArrowLeft' || k === 'ArrowRight') { e.preventDefault(); const cols = onScreen(cards[q.c], q.c), i = cols.indexOf(q.k) + (k === 'ArrowRight' ? 1 : -1); if (cols[i] && commit()) { sel(q.c, cols[i], q.r0); render() } return }
  if (padMode() && k === 'Backspace') { e.preventDefault(); return press('back') }
  if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); apply(''); return render() }
  if (k === 'F2') { ui.ed = { text: get(S[q.r0], q.k) }; return render() }
  if (k.length === 1 && !cmd && !e.altKey) { e.preventDefault(); ui.err = ''; ui.ed = { text: (padMode() && ui.ed ? ui.ed.text : '') + k }; render() }
});
document.addEventListener('copy', e => {
  if (!ui.sel || ui.ed || ui.note !== null || ui.pal) return;
  e.preventDefault(); e.clipboardData.setData('text/plain', cards[ui.sel.c].sets.slice(ui.sel.r0, ui.sel.r1 + 1).map(s => get(s, ui.sel.k)).join('\n'));
});
// a row or a block from a spreadsheet lands across the columns from the selected cell
document.addEventListener('paste', e => {
  if (!ui.sel || ui.ed || ui.note !== null || ui.pal) return;
  e.preventDefault();
  const { c: ci, k, r0, r1 } = ui.sel, c = cards[ci], cols = onScreen(c, ci).slice(onScreen(c, ci).indexOf(k)), lines = e.clipboardData.getData('text/plain').replace(/\r/g, '').replace(/\n$/, '').split('\n').map(l => l.split('\t'));
  const rows = lines.length === 1 ? r1 - r0 + 1 : lines.length; let missed = 0;
  change('paste', ci, () => { for (let i = 0; i < rows && c.sets[r0 + i]; i++) lines[i % lines.length].forEach((v, j) => { if (!cols[j]) return; const w = /^[+-]/.test(v.trim()) ? BAD : read(cols[j], v, ''); w === BAD ? missed++ : put(c, c.sets[r0 + i], cols[j], w) }) });
  sel(ci, k, r0, Math.min(c.sets.length, r0 + rows) - 1); render();
  if (missed) toast(`${many(missed, 'cell')} couldn’t be pasted`);
});
for (const m of [TOUCH, PHONE, ONE]) m.addEventListener('change', () => { ui.sel = ui.ed = ui.menu = null; if (!ui.pal && ui.note === null) render() });
addEventListener('resize', () => { if (ui.menu) drawPop() });
render();
