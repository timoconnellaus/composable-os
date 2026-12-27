const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clone = o => JSON.parse(JSON.stringify(o)), clamp = (n, a, b) => Math.min(b, Math.max(a, n)), num = n => String(Math.round(n * 100) / 100);
const KEY = 'program-builder-calm-1', EX = DATA.exercises.map(e => ({ ...e }));
const exOf = id => EX.find(e => e.id === id) || { name: id }, exName = id => exOf(id).name;
const low = s => /^(?!Romanian|Bulgarian|Nordic|Pallof)[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s, cap = s => s[0].toUpperCase() + s.slice(1);
const phone = () => innerWidth < 720, touch = matchMedia('(pointer:coarse)').matches, still = matchMedia('(prefers-reduced-motion:reduce)');
const ic = (d, s = 20) => `<svg aria-hidden="true" width="${s}" height="${s}" viewBox="0 0 24 24">${d}</svg>`;
const I = {
  l: ic('<path d="m15 5-7 7 7 7"/>'), r: ic('<path d="m9 5 7 7-7 7"/>'),
  m: ic('<g stroke-width="2.6"><path d="M5 12h.01M12 12h.01M19 12h.01"/></g>'),
  minus: ic('<path d="M5 12h14"/>', 18), plus: ic('<path d="M5 12h14M12 5v14"/>', 18),
  al: ic('<path d="M19 12H5m6-6-6 6 6 6"/>', 18), ar: ic('<path d="M5 12h14m-6-6 6 6-6 6"/>', 18),
  del: ic('<path d="M9 5h11v14H9l-6-7zM12 9.5l5 5m0-5-5 5"/>', 22),
};
const EASE = 'cubic-bezier(.22,.8,.24,1)';

// ---- what is kept
let S, H = [], R = [], recent = [...DATA.recent];
const U = { wk: 5, day: 'd0', open: null, f: 'kg', i: null, det: false, split: false, pick: null, ask: null, all: false, ren: false, flash: null, pad: false };
const fresh = () => clone(DATA.program);
function load() {
  try {
    const o = JSON.parse(localStorage.getItem(KEY));
    if (o) { S = o.S; U.wk = clamp(o.wk, 0, S.weeks.length - 1); recent = o.recent || recent; (o.ex || []).forEach(e => EX.some(x => x.id === e.id) || EX.push(e)); return }
  } catch {}
  S = S || fresh();
}
function save() { try { localStorage.setItem(KEY, JSON.stringify({ S, wk: U.wk, recent, ex: EX.filter(e => e.own) })) } catch {} }
const W = (i = U.wk) => S.weeks[i], dayOf = (id, w = W()) => w.days.find(d => d.id === id);
const find = (id, w = W()) => { for (const d of w.days) { const i = d.items.findIndex(x => x.id === id); if (i >= 0) return { d, i, it: d.items[i] } } };
const uid = () => Math.random().toString(36).slice(2, 8);
// a superset needs two exercises next to each other
function tidy(w) { w.days.forEach(d => d.items.forEach((x, i) => { if (!x.g) return; const a = d.items[i - 1], b = d.items[i + 1]; if (!(a && a.g === x.g) && !(b && b.g === x.g)) delete x.g })) }

// One change: `fn` alters the state. The same `key` twice running is one step for Undo.
function change(fn, at, key) {
  const top = H.at(-1), cont = key && top && top.key === key;
  if (cont) S = JSON.parse(top.s); else H.push({ s: JSON.stringify(S), wk: U.wk, day: U.day, at, key });
  R = []; U.told = null; fn(S); S.weeks.forEach(tidy); save();
}
const seal = () => { if (H.length) H.at(-1).key = null };
const say = t => { $('#live').textContent = t };
// what just happened, said once beside Undo
let toldT;
const nameOf = a => a.nm || (a.at === 'pick' ? a.ids.length > 1 ? a.ids.length + ' exercises' : (f => f ? exName(f.it.ex) : 'Exercise')(find(a.ids[0])) : a.at[0] === 'i' ? (f => f ? exName(f.it.ex) : '')(find(a.at.slice(2))) : a.at[0] === 'w' ? 'Warm-up' : (dayOf(a.at.slice(2)) || { name: '' }).name);
function tell(n, t) {
  clearTimeout(toldT); U.told = { n, t, fresh: true }; say((n + ' ' + t).trim());
  toldT = setTimeout(() => { U.told = null; const e = $('.told'); if (!e) return; const h = e.closest('header'); e.remove(); h.classList.remove('has') }, 6000);
}
const told = () => { const x = U.told; if (!x) return ''; const f = x.fresh ? ' new' : ''; x.fresh = false; return `<span class="told${f}">${x.n ? `<b>${esc(x.n)} </b>` : ''}<span>${esc(x.t)}</span></span>` };
function step(from, to) {
  const h = from.pop(), wk = U.wk; if (!h) return;
  clearTimeout(askT);
  to.push({ ...h, s: JSON.stringify(S) }); S = JSON.parse(h.s); seal();
  U.wk = clamp(h.wk, 0, S.weeks.length - 1); U.all = false; U.pick = null; U.ask = null; U.ren = false; menu = null;
  const at = h.at || '', id = at.slice(2), f = at[0] === 'i' ? find(id) : null;
  U.day = f ? f.d.id : at && at[0] !== 'i' && dayOf(id) ? id : h.day;
  if (U.open !== h.at) { U.open = null; U.pad = false }
  if (U.open && U.i != null) { const n = f ? f.it.sets.length : 1; U.i = Math.min(U.i, n - 1); if (f && !isSplit(f.it) && !U.split) U.i = null }
  const far = U.wk !== wk; tell('', (to === R ? 'Undone' : 'Redone') + (far ? ' in week ' + (U.wk + 1) : '')); U.flash = h.at; save(); render();
  const e = at && $(`[data-k="${at}"]`); if (e && f) e.scrollIntoView({ block: 'nearest', behavior: still.matches ? 'auto' : 'smooth' });
}
const undo = () => step(H, R), redo = () => step(R, H);

// ---- amounts
const UNIT = { reps: 'reps', max: 'reps', s: 'seconds', m: 'metres' }, SHORT = { reps: 'reps', max: 'reps', s: 's', m: 'm' };
const rTxt = r => r.k === 'max' ? 'max' : r.a + (r.b ? '–' + r.b : ''), rFull = r => rTxt(r) + (r.k === 's' ? ' s' : r.k === 'm' ? ' m' : '');
const same = L => L.every(x => JSON.stringify(x) === JSON.stringify(L[0])), isSplit = it => !same(it.sets);
const clock = s => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
function secs(t) {
  t = t.trim().toLowerCase(); let m;
  if (m = t.match(/^(\d+):(\d\d)$/)) return +m[1] * 60 + +m[2];
  if (m = t.match(/^(\d+(?:\.\d+)?)\s*m/)) return Math.round(m[1] * 60);
  if (m = t.match(/^(\d+)\s*(s?)/)) return !m[2] && +m[1] <= 5 ? +m[1] * 60 : +m[1];
  return NaN;
}
function restLine(it) {
  const L = it.sets, rs = L.map(s => s.r), kg = L.map(s => s.kg).filter(k => k != null), a = Math.min(...kg), b = Math.max(...kg);
  return { n: same(rs) ? L.length + ' × ' : '', r: (same(rs) ? rFull(rs[0]) : rs.map(rTxt).join(', ')) + (it.each ? ' each side' : ''), kg: kg.length ? (a === b ? num(a) : num(a) + '–' + num(b)) + ' kg' : '' };
}
function parseR(t, cur) {
  t = t.trim().toLowerCase().replace(/\s*(?:-|–|to)$/, ''); let m;
  if (/^max/.test(t)) return { k: 'max' };
  const k = cur.k === 'max' ? 'reps' : cur.k, ok = (k, a, b) => a >= 1 && a <= 999 && (b == null || b > a && b <= 999) ? { k, a, ...(b ? { b } : {}) } : null;
  if (m = t.match(/^(\d+)\s*(?:-|–|to)\s*(\d+)$/)) return ok(k, +m[1], +m[2]);
  if (m = t.match(/^(\d+)\s*(?:s|sec|secs|seconds?)$/)) return ok('s', +m[1]);
  if (m = t.match(/^(\d+)\s*(?:m|metres?)$/)) return ok('m', +m[1]);
  if (m = t.match(/^(\d+)\s*reps?$/)) return ok('reps', +m[1]);
  if (m = t.match(/^(\d+)$/)) return ok(k, +m[1]);
  return null;
}

// ---- changes to one exercise, written so they can be repeated on another week's copy
const ONE_SIDE = /split|lunge|step-up|one-arm|single|side|suitcase|bird dog|pallof|dead bug/i;
function applyOp(it, o) { if (o.d === 0) return;
  const each = f => it.sets.forEach((s, i) => { if (o.i == null || o.i === i) f(s) }), best = DATA.bests[it.ex];
  if (o.t === 'sets') { const n = clamp(it.sets.length + o.d, 1, 12); while (it.sets.length > n) it.sets.pop(); while (it.sets.length < n) it.sets.push(clone(it.sets.at(-1))) }
  else if (o.t === 'r') each(s => { if (o.to) s.r = clone(o.to); else if (s.r.k === o.k) { s.r.a = clamp(s.r.a + o.d, 1, 999); if (s.r.b) s.r.b = clamp(s.r.b + o.d, 1, 999) } });
  else if (o.t === 'kg') { each(s => { if ('to' in o) s.kg = o.to; else if (s.kg != null) s.kg = clamp(s.kg + o.d, 0, 1000) }); if (it.pct != null) { if (best && it.sets[0].kg != null) it.pct = Math.round(it.sets[0].kg / best * 200) / 2; else delete it.pct } }
  else if (o.t === 'drop') { if (it.sets.length > 1) it.sets.splice(Math.min(o.i, it.sets.length - 1), 1) }
  else if (o.t === 'same') it.sets = it.sets.map(() => clone(it.sets[Math.min(o.i || 0, it.sets.length - 1)]));
  else if (o.t === 'ex') { // the weight is worked out from the new exercise's best, or left for the coach
    const b = DATA.bests[o.v]; it.ex = o.v; it.sets.forEach(s => { if (s.kg != null) s.kg = b && best ? Math.round(s.kg / best * b / 2.5) * 2.5 : null }); if (!b) delete it.pct; if (!ONE_SIDE.test(exName(o.v))) delete it.each;
  }
  else { if (o.v == null || o.v === '') delete it[o.t]; else it[o.t] = o.v; if (o.t === 'pct' && o.v && best) it.sets.forEach(s => s.kg = Math.round(best * o.v / 250) * 2.5) }
}
const more = (n, one) => cap((Math.abs(n) === 1 ? 'one' : num(Math.abs(n))) + ' ' + (n > 0 ? 'more ' : 'fewer ') + one + (Math.abs(n) === 1 ? '' : 's'));
const FIELD = { rest: 'Rest', tempo: 'Tempo', rpe: 'RPE', pct: '% of 1RM', note: 'Note', coach: 'Coach note' };
function askTitle(ops) {
  const T = ' in other weeks too?', o = ops[0]; if (ops.length > 1) return 'Change other weeks too?';
  if (o.t === 'sets') return more(o.d, 'set') + T;
  if (o.t === 'drop') return 'One fewer set' + T;
  if (o.t === 'kg') return o.d ? (o.d > 0 ? 'Add ' : 'Take off ') + num(Math.abs(o.d)) + ' kg' + T : (o.to == null ? 'No weight' : num(o.to) + ' kg') + T;
  if (o.t === 'r') return o.d ? more(o.d, { s: 'second', m: 'metre' }[o.k] || 'rep') + T : cap(rFull(o.to)) + (o.to.k === 'reps' ? ' reps' : '') + T;
  if (o.t === 'ex') return 'Swap to ' + low(exName(o.v)) + T;
  if (FIELD[o.t]) return (o.v == null ? 'No ' + low(FIELD[o.t]) : 'Same ' + low(FIELD[o.t])) + T;
  return 'Change other weeks too?';
}
const elsewhere = id => S.weeks.some((w, i) => i !== U.wk && find(id, w));
function insertCopy(id) {
  const f = find(id); if (!f) return () => {};
  const it = clone(f.it), prev = f.d.items.slice(0, f.i).map(x => x.id).reverse(), did = f.d.id;
  return w => { const h = find(id, w), d = dayOf(did, w); if (h) { h.d.items[h.i] = clone(it); return } if (d) d.items.splice(after(d, prev), 0, clone(it)) };
}
const after = (d, prev) => { for (const q of prev) { const p = d.items.findIndex(x => x.id === q); if (p >= 0) return p + 1 } return prev.length ? d.items.length : 0 };
function edit(id, op) {
  const was = exName(find(id).it.ex);
  const at = 'i:' + id, k = id + '|' + op.t + '|' + (op.i ?? ''), top = H.at(-1), mine = U.ask && U.ask.ops && U.ask.at === at, cont = top && top.key === k && mine;
  if (!cont) seal();
  change(s => applyOp(find(id, s.weeks[U.wk]).it, op), at, k);
  if (!mine) U.ask = { at, ops: [], h: H.length - 1 };
  const a = U.ask; if (cont) a.ops.pop();
  if (JSON.stringify(S) === H.at(-1).s) { H.pop(); if (!a.ops.length) U.ask = null } else a.ops.push(op);
  if (!U.ask) return;
  if (elsewhere(id)) { a.title = askTitle(a.ops); a.verb = a.ops.some(o => o.t === 'ex') ? 'Swapped' : 'Changed'; if (op.t === 'ex') a.nm = was; a.make = () => w => { const f = find(id, w); if (f) a.ops.forEach(o => applyOp(f.it, o)) } }
  else { a.title = `Add ${low(exName(find(id).it.ex))} to other weeks too?`; a.verb = 'Added'; a.make = () => insertCopy(id) }
}
// the exercise as it was before this run of changes to the same number
function before(id, k) { const top = H.at(-1); return top && top.key === k && U.ask && U.ask.ops ? find(id, JSON.parse(top.s).weeks[U.wk]).it : find(id).it }
function setNum(id, f, i, v) {
  const b = before(id, id + '|' + f + '|' + (i ?? '')), s = b.sets[i ?? 0]; if (!s) return;
  if (f === 'sets') return edit(id, { t: 'sets', d: v - b.sets.length });
  if (f === 'kg') return edit(id, s.kg != null && v != null ? { t: 'kg', i, d: Math.round((v - s.kg) * 100) / 100 } : { t: 'kg', i, to: v });
  const r = s.r, shift = v.k === r.k && r.a && (v.b ? r.b && v.b - r.b === v.a - r.a : !r.b);
  edit(id, shift ? { t: 'r', i, k: r.k, d: v.a - r.a } : { t: 'r', i, to: v });
}
const oid = () => U.open && U.open[0] === 'i' ? U.open.slice(2) : null;
function nudge(dir) {
  const { it } = find(oid()), f = U.f, i = U.i, s = it.sets[i ?? 0];
  if (f === 'sets') setNum(it.id, f, null, clamp(it.sets.length + dir, 1, 12));
  else if (f === 'kg') { const v = s.kg == null ? (dir > 0 ? 2.5 : null) : s.kg + dir * 2.5; setNum(it.id, f, i, v == null || v <= 0 ? null : Math.min(v, 1000)) }
  else { const r = s.r; if (r.k === 'max') return; const d = dir * (r.k === 's' ? 5 : r.k === 'm' ? 10 : 1); if (r.a + d < 1) return; setNum(it.id, f, i, { k: r.k, a: r.a + d, ...(r.b ? { b: r.b + d } : {}) }) }
  padFresh = true; render(); clearTimeout(askT); askT = setTimeout(() => U.open && !U.pad && intoView(U.open), 600);
}

// ---- several weeks
function weekChoices() {
  const n = S.weeks.length, i = U.wk, L = [], ph = W().phase, words = (a, b) => `Weeks ${a + 1} ${b - a === 1 ? 'and' : 'to'} ${b + 1}`;
  let e = i; while (e + 1 < n && S.weeks[e + 1].phase === ph) e++;
  if (e > i) L.push([words(i, e), i, e]);
  if (n - 1 > e) L.push([words(i, n - 1), i, n - 1]);
  if (i > 0) L.push(['Every week', 0, n - 1]); else if (L.length) L.at(-1)[0] = 'Every week';
  return L;
}
function answer(a, b, label) {
  const k = U.ask, ap = k.make(); seal(); H.length = k.h + 1; H[k.h].key = null; R = [];
  for (let i = a; i <= b; i++) if (i !== U.wk) { ap(S.weeks[i]); tidy(S.weeks[i]) }
  save(); finish(low(label));
}
// an answer finishes the job: what was open closes
function finish(where) {
  const k = U.ask, at = k.at === 'pick' ? 'i:' + k.ids.at(-1) : k.at, n = nameOf(k); U.ask = null; shut(); tell(n, k.verb.toLowerCase() + ' in ' + where); U.flash = at; render(byKey ? at : null); if (at !== 'gone') intoView(at);
}
function ask(at, title, verb, make, gone, nm) { U.ask = { at, title, verb, make: () => make, gone, nm, h: H.length - 1 } }
function askHTML() {
  const a = U.ask; return `<div class="ask" role="group" aria-label="${esc(a.title)}"><p>${esc(a.title)}</p><div class="opts"><button data-a="just">Just this week</button>${weekChoices().map(c => `<button data-a="weeks" data-v="${c[1]},${c[2]}">${c[0]}</button>`).join('')}</div></div>`;
}

// ---- drawing
const boxed = (f, i, val, label, mode) => `<span class="box"><span>${esc(val) || '–'}</span><input data-f="${f}${i == null ? '' : '-' + i}" data-n="${f}" ${i == null ? '' : `data-i="${i}"`} value="${esc(val)}" placeholder="–" aria-label="${label}" ${touch ? 'readonly inputmode="none"' : `inputmode="${mode}"`} autocomplete="off" spellcheck="false"></span>`;
function stepper(it) {
  const f = U.f, s = it.sets[U.i ?? 0] || it.sets[0], nm = f === 'sets' ? 'sets' : f === 'kg' ? 'weight' : UNIT[s.r.k];
  const lo = f === 'sets' ? it.sets.length <= 1 : f === 'kg' ? s.kg == null : s.r.k === 'max' || s.r.a <= 1, hi = f === 'sets' ? it.sets.length >= 12 : f === 'r' && s.r.k === 'max';
  return `<div class="step" data-k="step"><button data-a="dec" data-f="dec" aria-label="Less, ${nm}" ${lo ? 'disabled' : ''}>${I.minus}</button><button data-a="inc" data-f="inc" aria-label="More, ${nm}" ${hi ? 'disabled' : ''}>${I.plus}</button></div>`;
}
const setWord = it => it.sets.length === 1 ? 'set' : 'sets', on = (f, i) => U.f === f && (U.i ?? null) === (i ?? null) ? ' on' : '';
function numsHTML(it) {
  const s = it.sets[0], col = (f, val, label, mode, unit) => `<label class="num${on(f)}">${boxed(f, null, val, label, mode)}<small>${unit}</small>${on(f) ? stepper(it) : ''}</label>`;
  return `<div class="nums">${col('sets', it.sets.length, 'Sets', 'numeric', setWord(it))}${col('r', rTxt(s.r), cap(UNIT[s.r.k]), 'text', UNIT[s.r.k])}${s.r.k === 's' && s.kg == null ? '' : col('kg', s.kg == null ? '' : num(s.kg), 'Weight in kg', 'decimal', 'kg')}</div>`;
}
function rowsHTML(it) {
  const wt = it.sets.some(s => s.kg != null) || it.sets[0].r.k !== 's';
  return `<div class="rows"><div class="row sets"><label class="num${on('sets')}">${boxed('sets', null, it.sets.length, 'Sets', 'numeric')}<span class="u">${setWord(it)}</span></label>${on('sets') ? stepper(it) : ''}</div>${it.sets.map((s, i) => `<div class="row"><span class="i">${i + 1}</span><label class="num${on('r', i)}">${boxed('r', i, rTxt(s.r), `${cap(UNIT[s.r.k])}, set ${i + 1}`, 'text')}<span class="u">${SHORT[s.r.k]}</span></label>${wt ? `<label class="num${on('kg', i)}">${boxed('kg', i, s.kg == null ? '' : num(s.kg), `Weight in kg, set ${i + 1}`, 'decimal')}<span class="u">kg</span></label>` : '<i></i>'}${U.f !== 'sets' && U.i === i ? stepper(it) : ''}</div>`).join('')}</div>`;
}
const hasExtra = it => !!(it.each || it.pct || it.rpe || it.tempo || it.rest || it.note || it.coach);
function footHTML(it) {
  if (U.det) {
    const r = (k, v, m = 'text') => `<label><span>${FIELD[k]}</span><input data-d="${k}" data-f="d-${k}" value="${esc(v)}" placeholder="None" inputmode="${m}" autocomplete="off"></label>`;
    const a = k => `<label><span>${FIELD[k]}</span><textarea rows="1" data-d="${k}" data-f="d-${k}" placeholder="None">${esc(it[k])}</textarea></label>`;
    return `<div class="det">${r('rest', it.rest ? clock(it.rest) : '')}${r('tempo', it.tempo)}${r('rpe', it.rpe, 'decimal')}${r('pct', it.pct, 'decimal')}${a('note')}${a('coach')}<div class="l"><span>Each side</span><button class="sw" role="switch" aria-checked="${!!it.each}" aria-label="Each side" data-a="each" data-f="each"></button></div></div>`;
  }
  if (!hasExtra(it)) return '<div class="nofoot"></div>';
  const p = [it.each && 'each side', it.rest && 'rest ' + clock(it.rest), it.pct && num(it.pct) + '% of 1RM', it.rpe && 'RPE ' + num(it.rpe), it.tempo && 'tempo ' + it.tempo].filter(Boolean);
  return `<button class="foot" data-a="det" data-f="det">${p.length ? `<span>${esc(cap(p.join(', ')))}</span>` : ''}${it.note ? `<span>${esc(it.note)}</span>` : ''}${it.coach ? `<span>Coach note: ${esc(it.coach)}</span>` : ''}</button>`;
}
const myAsk = k => U.ask && !U.ask.gone && U.ask.at === k && !U.pad;
const dots = (m, nm) => `<button class="ic" data-a="menu" data-m="${m}" data-f="${m === 'prog' ? 'pmenu' : 'menu'}" aria-label="More${nm ? ' for ' + nm : ''}" aria-haspopup="menu">${I.m}</button>`;
function itemHTML(it) {
  const k = 'i:' + it.id, nm = esc(exName(it.ex)), fl = U.flash === k ? ' flash' : '';
  if (U.pick && U.pick.swap === it.id) return `<div class="card" data-k="${k}">${pickHTML(exName(it.ex))}</div>`;
  if (U.open === k) return `<div class="card${fl}" data-k="${k}"><div class="ct"><button class="cn" data-a="swap" data-f="name">${nm}</button>${dots('item', nm)}</div>${U.split || isSplit(it) ? rowsHTML(it) : numsHTML(it)}${footHTML(it)}${myAsk(k) ? askHTML() : ''}</div>`;
  const v = restLine(it);
  return `<button class="x${fl}" data-k="${k}" data-f="${k}" data-a="open" data-drag="item"><span class="n">${nm}</span><span class="v">${v.n ? `<span data-go="sets">${v.n}</span>` : ''}<span data-go="r">${v.r}</span>${v.kg ? `<i data-go="kg">${v.kg}</i>` : ''}</span></button>${myAsk(k) ? `<div class="card only" data-k="a:${it.id}">${askHTML()}</div>` : ''}`;
}
function warmHTML(d) {
  const k = 'w:' + d.id; if (d.warm == null && U.open !== k) return '';
  const L = (d.warm || '').split('\n').filter(Boolean);
  if (U.open === k) return `<div class="card" data-k="${k}"><div class="ct"><button class="cn" data-a="shut" data-f="name">Warm-up</button></div><textarea class="warm" data-f="warm" data-warm aria-label="Warm-up" rows="2" spellcheck="false">${esc(d.warm)}</textarea>${myAsk(k) ? askHTML() : ''}</div>`;
  return `<button class="x" data-k="${k}" data-f="${k}" data-a="open"><span class="n">Warm-up</span><span class="v w">${esc(L[0])}${L.length > 1 ? ` and ${L.length - 1} more` : ''}</span></button>`;
}
function dayHTML(d, i) {
  const k = 'd:' + d.id, n = W().days.length, gone = U.ask && U.ask.gone && U.ask.gone.day === d.id ? U.ask.gone.i : -1, G = [];
  d.items.forEach((it, j) => { const l = G.at(-1); if (it.g && l && l.g === it.g) l.h += itemHTML(it); else G.push({ g: it.g, j, h: itemHTML(it) }) });
  const slot = gone >= 0 ? `<div class="card only" data-k="gone">${askHTML()}</div>` : ''; let put = gone < 0;
  const body = G.map(g => { let s = ''; if (!put && g.j >= gone) { s = slot; put = true } return s + (g.g ? `<div class="tog">${g.h}</div>` : g.h) }).join('') + (put ? '' : slot);
  const head = U.open === k
    ? `<div class="card" data-k="h:${d.id}"><div class="ct"><input class="cn" data-f="dname" data-dname value="${esc(d.name)}" aria-label="Day name" autocomplete="off" spellcheck="false">${dots('day', esc(d.name))}</div><div class="mv"><button data-a="dayL" data-f="dayL" aria-label="Move earlier" ${i ? '' : 'disabled'}>${I.al}</button><button data-a="dayR" data-f="dayR" aria-label="Move later" ${i < n - 1 ? '' : 'disabled'}>${I.ar}</button></div>${myAsk(k) ? askHTML() : ''}</div>`
    : `<h2><button class="dn${U.flash === k ? ' flash' : ''}" data-k="h:${d.id}" data-f="${k}" data-a="openday" data-v="${d.id}" data-drag="day">${esc(d.name)}</button></h2>${myAsk(k) ? `<div class="card only" data-k="ad">${askHTML()}</div>` : ''}`;
  const add = U.pick && U.pick.day === d.id ? `<div class="card" data-k="add:${d.id}">${pickHTML('Exercise')}</div>` : `<button class="add" data-k="add:${d.id}" data-f="add:${d.id}" data-a="add" data-v="${d.id}">Add exercise</button>`;
  return `<section class="day${d.id === U.day ? ' on' : ''}" data-k="${k}" data-day="${d.id}" aria-label="${esc(d.name)}">${head}${warmHTML(d)}${body}${add}</section>`;
}
const headHTML = () => `<header${U.told ? ' class="has"' : ''}>${U.ren ? `<input class="title" data-f="title" data-title value="${esc(S.title)}" aria-label="Program name" autocomplete="off">` : `<button class="title" data-a="rename" data-f="title">${esc(S.title)}</button>`}${told()}<button class="q" data-a="undo" data-f="undo" ${H.length ? '' : 'disabled'}>Undo</button>${dots('prog')}</header>`;
function allHTML() {
  const D = W().days, ph = [];
  S.weeks.forEach((w, i) => { if (!i || w.phase !== S.weeks[i - 1].phase) ph.push({ n: w.phase, L: [] }); ph.at(-1).L.push(i) });
  const cell = (d, i) => { const f = d.items[0] && find(d.items[0].id, S.weeks[i]), v = f && restLine(f.it); return `<span>${v ? v.n + v.r + (v.kg ? `<i>${v.kg}</i>` : '') : ''}</span>` };
  return `<div class="wk"><h1>All weeks</h1></div><div class="all" style="--c:${D.length}"><div class="g hd"><b></b>${D.map(d => `<span>${esc(d.items[0] ? exName(d.items[0].ex) : d.name)}</span>`).join('')}</div>${ph.map(p => `<h2>${p.n}</h2>${p.L.map(i => `<button class="g${i === U.wk ? ' now' : ''}" data-a="gowk" data-v="${i}"><b>Week ${i + 1}</b>${D.map(d => cell(d, i)).join('')}</button>`).join('')}`).join('')}</div>`;
}
function render(focus) {
  const act = document.activeElement, key = focus || (act && act.dataset ? act.dataset.f : null), old = new Map(), wasCard = new Set();
  $$('#app [data-k]').forEach(e => { const r = e.getBoundingClientRect(); if (r.width) { old.set(e.dataset.k, r); if (e.classList.contains('card')) wasCard.add(e.dataset.k) } });
  const D = W().days; if (!dayOf(U.day)) U.day = D[0].id;
  const tabs = `<nav class="tabs" aria-label="Days">${D.map(d => `<button class="${d.id === U.day ? 'on' : ''}" data-a="tab" data-f="t:${d.id}" data-v="${d.id}" ${d.id === U.day ? 'aria-current="true"' : ''}>${esc(d.name)}</button>`).join('')}</nav>`;
  const cols = D.map(dayHTML), g = U.ask && U.ask.gone; if (g && g.at != null) cols.splice(g.at, 0, `<section class="day gone"><div class="card only" data-k="gone">${askHTML()}</div></section>`);
  const tx = $('.tabs')?.scrollLeft;
  $('#app').innerHTML = `<main>${headHTML()}${U.all ? allHTML() : `<div class="wk"><h1><button data-a="all" data-f="all">Week ${U.wk + 1}</button></h1><p>${W().phase}</p><nav><button class="ic" data-a="prev" data-f="prev" aria-label="Week before" ${U.wk ? '' : 'disabled'}>${I.l}</button><button class="ic" data-a="next" data-f="next" aria-label="Week after" ${U.wk < S.weeks.length - 1 ? '' : 'disabled'}>${I.r}</button></nav></div>${tabs}<div class="days">${cols.join('')}</div>`}</main>`;
  if (tx) $('.tabs').scrollLeft = tx;
  $$('textarea').forEach(grow);
  if (key) { const e = $$('[data-f]').find(x => x.dataset.f === key && x.offsetWidth); if (e) { e.focus({ preventScroll: true }); if (focus && e.select && !touch) { if (e.tagName === 'TEXTAREA') e.setSelectionRange(1e6, 1e6); else e.select() } } }
  if (!(U.open || U.pick || U.ask) && scrollY > 0 && scrollY < titleEnd()) scrollTo({ top: 0, behavior: still.matches ? 'auto' : 'smooth' });
  motion(old, wasCard); drawMenu(); drawPad(); U.flash = null;
}
const grow = t => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px' };
let jumped = false;
const reveal = (e, d) => d > 2 && !still.matches && e.animate([{ clipPath: `inset(-60px -60px ${d}px -60px round 22px)` }, { clipPath: 'inset(-60px -60px -90px -60px round 22px)' }], { duration: 280, easing: EASE });
// everything that was on the screen before slides from where it was
function motion(old, wasCard) {
  if (still.matches || !old.size || jumped) { jumped = false; return }
  const o = { duration: 280, easing: EASE }, del = new Map(), E = $$('#app [data-k]').filter(e => e.offsetWidth), N = new Map(E.map(e => [e, e.getBoundingClientRect()]));
  E.forEach(e => {
    const k = e.dataset.k, a = old.get(k), b = N.get(e), card = e.classList.contains('card'), p = e.parentElement.closest('[data-k]'), q = p && del.get(p) || [0, 0];
    if (!a) { del.set(e, q); e.animate([{ opacity: 0 }, { opacity: 1 }], { ...o, duration: 220 }); return }
    const d = [a.left - b.left, a.top - b.top]; if (card !== wasCard.has(k)) d[0] = q[0]; del.set(e, d);
    const x = d[0] - q[0], y = d[1] - q[1];
    if (Math.abs(x) + Math.abs(y) > .5) e.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: 'none' }], o);
    if (card) { reveal(e, b.height - a.height); if (!wasCard.has(k)) e.animate([{ backgroundColor: 'transparent', boxShadow: '0 0 0 transparent' }, {}], { ...o, duration: 200 }) }
  });
}

// ---- finding an exercise
const ALIAS = { rdl: 'romanian deadlift', ohp: 'overhead press', bp: 'bench press', dl: 'deadlift', db: 'dumbbell', kb: 'kettlebell', bb: 'barbell', bss: 'bulgarian split squat', squats: 'squat', pullup: 'pull up', chinup: 'chin up' };
const norm = s => s.toLowerCase().replace(/[-’']/g, ' ').split(/\s+/).map(w => ALIAS[w] || w).join(' ').trim();
// "leg press 4x8 100" is an exercise with its numbers
function readPick(t) {
  const m = t.match(/^(.*?\D)\s*(\d+)\s*(?:x|×|by)\s*(\d+(?:\s*[-–]\s*\d+)?\s*(?:s|m)?|max)(?:[\s,@]+(\d+(?:\.\d+)?)\s*(?:kg)?)?\s*$/i), r = m && parseR(m[3], { k: 'reps' });
  return r && +m[2] >= 1 && +m[2] <= 12 ? { q: m[1].trim(), sets: Array.from({ length: +m[2] }, () => ({ r: clone(r), kg: m[4] ? +m[4] : null })) } : { q: t.trim() };
}
function matches() {
  const p = U.pick, { q, sets } = readPick(p.t), n = norm(q);
  if (!n) {
    if (p.added) return [];
    const day = p.swap ? find(p.swap).d : dayOf(p.day), used = new Set(day.items.map(x => x.ex)), rec = recent.map(exOf).filter(e => e.id && !used.has(e.id));
    if (!p.swap) return rec.slice(0, 5).map(e => ({ e }));
    const g = exOf(find(p.swap).it.ex).group, near = EX.filter(e => e.group === g && !used.has(e.id));
    return [...new Set([...rec.filter(e => e.group === g), ...near])].slice(0, 5).map(e => ({ e }));
  }
  const w = n.split(' '), L = EX.map(e => { const m = norm(e.name), mw = m.split(' '); return { e, sets, s: m === n ? 0 : m.startsWith(n) ? 1 : w.every(a => mw.some(b => b.startsWith(a))) ? 2 : m.includes(n) ? 3 : 9 } }).filter(x => x.s < 9).sort((a, b) => a.s - b.s).slice(0, 5);
  if (!L.some(x => x.s < 3) && q.length > 2) L.push({ neu: cap(q), sets });
  return L;
}
const pickHTML = ph => `<input class="pick" data-f="pick" data-pick value="${esc(U.pick.t)}" placeholder="${U.pick.added ? 'Another exercise' : esc(ph)}" aria-label="${U.pick.swap ? 'Swap for' : 'Exercise'}" role="combobox" aria-expanded="true" aria-controls="pl" autocomplete="off" spellcheck="false" enterkeyhint="done"><div class="list" id="pl" role="listbox" aria-label="Exercises">${listHTML()}</div>${U.pick.added && U.ask ? askHTML() : ''}`;
function listHTML() {
  const p = U.pick; p.L = matches(); p.c = clamp(p.c || 0, 0, Math.max(0, p.L.length - 1));
  const nums = s => { const v = restLine({ sets: s }); return v.n + v.r + (v.kg ? ', ' + v.kg : '') };
  return p.L.map((x, i) => `<button role="option" tabindex="-1" data-a="choose" data-v="${i}" class="${i === p.c && p.t ? 'cur' : ''}" aria-selected="${i === p.c}"><span>${x.neu ? `${p.swap ? 'Use' : 'Add'} “${esc(x.neu)}”` : esc(x.e.name)}</span>${x.sets ? `<em>${nums(x.sets)}</em>` : ''}</button>`).join('');
}
function firstSets(ex) {
  for (const i of [U.wk, ...S.weeks.keys()]) for (const d of S.weeks[i].days) for (const x of d.items) if (x.ex === ex) return clone(x.sets);
  const n = exName(ex), r = /plank|hold|hang$/i.test(n) ? { k: 's', a: 30 } : /carry|sled/i.test(n) ? { k: 'm', a: 40 } : /erg|^run/i.test(n) ? { k: 's', a: 30 } : { k: 'reps', a: 10 };
  return Array.from({ length: 3 }, () => ({ r: clone(r), kg: null }));
}
function choose(i) {
  const x = U.pick.L[i]; if (!x) return; let id = x.e && x.e.id;
  if (x.neu) { id = 'own-' + uid(); EX.push({ id, name: x.neu, group: 'Yours', own: true }) }
  recent = [id, ...recent.filter(r => r !== id)];
  if (U.pick.swap) { const it = U.pick.swap; U.pick = null; openItem('i:' + it, null, true); if (find(it).it.ex !== id) edit(it, { t: 'ex', v: id }); U.i = isSplit(find(it).it) && U.f !== 'sets' ? 0 : null; render(touch ? 'name' : U.f + (U.i == null ? '' : '-' + U.i)); intoView('i:' + it); return }
  const nid = 'n' + uid(), did = U.pick.day, sets = x.sets || firstSets(id), a = U.pick.added && U.ask ? U.ask : null, ids = a ? [...a.ids, nid] : [nid];
  seal(); change(s => dayOf(did, s.weeks[U.wk]).items.push({ id: nid, ex: id, sets }), 'i:' + nid);
  U.pick = { day: did, t: '', added: true };
  ask('pick', ids.length > 1 ? `Add these ${ids.length} to other weeks too?` : `Add ${low(exName(id))} to other weeks too?`, 'Added');
  Object.assign(U.ask, { ids, h: a ? a.h : H.length - 1, make: () => { const F = ids.map(insertCopy); return w => F.forEach(f => f(w)) } });
  render('pick'); intoView('add:' + did);
}

// ---- menus
let menu = null;
function openMenu(items, btn) { menu = { items, r: btn ? btn.getBoundingClientRect() : menuR, back: btn ? btn.dataset.f : menuB }; menu.y = scrollY; menuR = menu.r; menuB = menu.back; drawMenu(); if (!touch) $('.menu button').focus() }
let menuR, menuB;
function drawMenu() {
  const p = $('#pop'); if (!menu) { p.innerHTML = ''; return }
  p.innerHTML = `<div class="menu" role="menu">${menu.items.map((x, i) => `<button role="menuitem" data-mi="${i}" ${x[2] ? 'class="bad"' : ''}>${esc(x[0])}</button>`).join('')}</div>`;
  const m = $('.menu'), r = menu.r, h = m.offsetHeight, w = m.offsetWidth, up = r.bottom + h + 12 > innerHeight;
  m.style.left = clamp(r.right - w, 12, innerWidth - w - 12) + 'px'; m.style.top = (up ? Math.max(12, r.top - h - 2) : r.bottom + 2) + 'px'; if (up) m.style.transformOrigin = '100% 100%';
}
const swap = id => { shut(); U.pick = { swap: id, t: '', c: 0 }; render('pick'); intoView('i:' + id) };
function itemMenu(btn) {
  const { d, i, it } = find(oid()), nx = d.items[i + 1], split = isSplit(it) || U.split, L = [];
  U.pad = false;
  L.push(['Swap', () => swap(it.id)]);
  if (split) {
    if (U.i != null && it.sets.length > 1) L.push([`Remove set ${U.i + 1}`, () => { const n = U.i; seal(); edit(it.id, { t: 'drop', i: n }); seal(); U.i = Math.min(n, find(it.id).it.sets.length - 1); U.split = true; render() }]);
    L.push(['Make all sets the same', () => { const n = U.i || 0; if (isSplit(it)) { seal(); edit(it.id, { t: 'same', i: n }) } U.split = false; U.i = null; render() }]);
  } else if (it.sets.length > 1) L.push(['Change one set', () => { U.split = true; if (U.f === 'sets') U.f = it.sets[0].kg == null ? 'r' : 'kg'; U.i = 0; render(touch ? null : U.f + '-0'); intoView('i:' + it.id) }]);
  if (!hasExtra(it) && !U.det) L.push(['Rest and notes', () => ACT.det()]);
  if (it.g) L.push(['Take out of superset', () => group(it.id, null)]); else if (nx) L.push(['Superset with ' + low(exName(nx.ex)), () => group(it.id, nx.id)]);
  L.push(['Move', () => {
    const M = []; if (i) M.push(['Up', () => move(it.id, d.id, i - 1)]); if (nx) M.push(['Down', () => move(it.id, d.id, i + 1)]);
    W().days.forEach(x => x.id !== d.id && M.push(['To ' + low(x.name), () => move(it.id, x.id, x.items.length)])); if (M.length) openMenu(M);
  }]);
  L.push(['Remove', () => removeItem(it.id), true]); openMenu(L, btn);
}
function group(a, b) {
  const nb = b && exName(find(b).it.ex), g = 'g' + uid(), f = w => {
    const x = find(a, w); if (!x) return; if (!b) { delete x.it.g; return }
    const y = find(b, w); if (y && y.d === x.d && y.i === x.i + 1) x.it.g = y.it.g = y.it.g || g;
  };
  seal(); change(s => f(s.weeks[U.wk]), 'i:' + a); ask('i:' + a, (b ? `Superset with ${low(nb)}` : 'Take out of superset') + ' in other weeks too?', 'Changed', f); render();
}
function place(d, it, i) { const a = d.items[i - 1], b = d.items[i]; if (a && b && a.g && a.g === b.g) it.g = a.g; else if (it.g && !(a && a.g === it.g) && !(b && b.g === it.g)) delete it.g; d.items.splice(i, 0, it) }
function move(id, did, i) {
  const f = find(id); if (f.d.id === did && f.i === i) return; const nm = exName(f.it.ex);
  shut(); change(s => { const w = s.weeks[U.wk], x = find(id, w); x.d.items.splice(x.i, 1); place(dayOf(did, w), x.it, i) }, 'i:' + id);
  const n = find(id), prev = n.d.items.slice(0, n.i).map(x => x.id).reverse(); U.day = did;
  if (elsewhere(id)) ask('i:' + id, `Move ${low(nm)} in other weeks too?`, 'Moved', w => { const x = find(id, w), d = dayOf(did, w); if (!x || !d) return; x.d.items.splice(x.i, 1); place(d, x.it, after(d, prev)) });
  render('i:' + id); intoView('i:' + id);
}
function removeItem(id) {
  const f = find(id), nm = exName(f.it.ex), gone = { day: f.d.id, i: f.i }, el = elsewhere(id), rm = w => { const x = find(id, w); if (x) x.d.items.splice(x.i, 1) };
  shut(); change(s => rm(s.weeks[U.wk]), 'i:' + id); if (el) ask('gone', `Remove ${low(nm)} in other weeks too?`, 'Removed', rm, gone, nm); else tell(nm, 'removed'); render(); intoView('gone');
}
function moveDay(id, to) {
  const D = W().days, i = D.findIndex(d => d.id === id); to = clamp(to, 0, D.length - 1); if (i === to) return;
  const nm = D[i].name, a = U.ask && U.ask.dm === id ? U.ask : null, mv = w => { const j = w.days.findIndex(d => d.id === id); if (j < 0) return; const [x] = w.days.splice(j, 1); w.days.splice(to, 0, x) };
  if (!a) seal(); change(s => mv(s.weeks[U.wk]), 'd:' + id, 'mv' + id);
  if (JSON.stringify(S) === H.at(-1).s) { H.pop(); U.ask = null; return }
  ask('d:' + id, `Move ${low(nm)} in other weeks too?`, 'Moved', mv); U.ask.dm = id;
}
function dayMenu(btn) {
  const id = U.open.slice(2), d = dayOf(id), L = [];
  if (d.warm == null) L.push(['Add warm-up', () => { shut(); U.open = 'w:' + id; render('warm') }]);
  L.push(['Copy day', () => {
    const c = clone(d); c.id = 'd' + uid(); c.name = d.name + ' 2'; c.items.forEach(x => { x.id = 'n' + uid(); if (x.g) x.g += 'c' });
    const f = w => { const i = w.days.findIndex(x => x.id === id); w.days.splice(i < 0 ? w.days.length : i + 1, 0, clone(c)) };
    shut(); change(s => f(s.weeks[U.wk]), 'd:' + c.id); U.day = c.id; ask('d:' + c.id, `Copy ${low(d.name)} in other weeks too?`, 'Copied', f); render();
  }]);
  if (W().days.length > 1) L.push(['Remove day', () => {
    const at = W().days.indexOf(d), rm = w => { const i = w.days.findIndex(x => x.id === id); if (i >= 0 && w.days.length > 1) w.days.splice(i, 1) };
    shut(); change(s => rm(s.weeks[U.wk]), 'd:' + id); ask('gone', `Remove ${low(d.name)} in other weeks too?`, 'Removed', rm, { at }, d.name); render(); intoView('gone');
  }, true]);
  openMenu(L, btn);
}
function progMenu(btn) {
  const dark = document.documentElement.hasAttribute('data-dark');
  openMenu([['Add a day', () => {
    const c = { id: 'd' + uid(), name: 'Day ' + (W().days.length + 1), items: [] };
    shut(); U.all = false; change(s => s.weeks[U.wk].days.push(clone(c)), 'd:' + c.id); U.day = c.id; U.open = 'd:' + c.id;
    ask('d:' + c.id, 'Add this day to other weeks too?', 'Added'); U.ask.make = () => { const n = clone(dayOf(c.id)); return w => w.days.push(clone(n)) }; render('dname'); intoView('d:' + c.id);
  }], ...(R.length ? [['Redo', redo]] : []), [dark ? 'Light' : 'Dark', () => theme(!dark)], ['Start again', () => { shut(); change(s => Object.assign(s, fresh())); render() }]], btn);
}
function theme(d) { document.documentElement.toggleAttribute('data-dark', d) }

// ---- the number pad on a phone
let padFresh = true;
const curInput = () => $(`.card [data-n="${U.f}"]${U.i == null ? ':not([data-i])' : `[data-i="${U.i}"]`}`);
function drawPad() {
  const p = $('#pad'), show = U.pad && oid() && curInput(), was = !p.hidden; p.hidden = !show; document.documentElement.classList.toggle('padded', !!show || touch && !!U.pick);
  $$('.box.sel').forEach(b => b.classList.remove('sel')); if (!show) return;
  if (padFresh) curInput().parentElement.classList.add('sel');
  const x = U.f === 'kg' ? '.' : U.f === 'r' ? '–' : '';
  p.innerHTML = [1, 2, 3, 4, 5, 6, 7, 8, 9, x, 0, 'del'].map(k => k === '' ? '<i></i>' : `<button data-pk="${k}" ${k === 'del' ? 'aria-label="Delete"' : k === '–' ? 'aria-label="to"' : ''}>${k === 'del' ? I.del : k}</button>`).join('') + `<button class="nx" data-pk="done">Done</button>`;
  if (!was && !still.matches) p.animate([{ transform: 'translateY(100%)' }, { transform: 'none' }], { duration: 260, easing: EASE });
}
function closePad() { U.pad = false; padFresh = true; document.activeElement.blur(); drawPad(); patchAsk() }
function padKey(k) {
  const t = curInput(); if (!t) return;
  if (k === 'done') { closePad(); return }
  let v = k === '–' ? t.value.replace(/–.*$/, '') + '–' : k === 'del' ? (padFresh ? '' : t.value.slice(0, -1)) : (padFresh ? '' : t.value) + k;
  if (/^max–/.test(v)) v = ''; if (v.length > 7) return;
  padFresh = false; t.parentElement.classList.remove('sel'); t.value = v; t.dispatchEvent(new Event('input', { bubbles: true }));
}
for (const n of ['pointerdown', 'mousedown']) document.addEventListener(n, e => { if (e.target.closest('#pad')) e.preventDefault() });

// ---- pressing things
let askT;
function shut() { clearTimeout(askT); if (U.ask) tell(nameOf(U.ask), U.ask.verb.toLowerCase() + ' in week ' + (U.wk + 1)); Object.assign(U, { open: null, pick: null, ask: null, det: false, split: false, i: null, ren: false, pad: false }); seal() }
function openItem(k, f, quiet) {
  shut(); U.open = k;
  if (k[0] === 'i') { const it = find(k.slice(2)).it, s = it.sets[0]; U.f = f || (s.kg != null ? 'kg' : s.r.k === 'reps' ? 'r' : 'sets'); U.i = isSplit(it) && U.f !== 'sets' ? 0 : null }
  if (quiet) return; render(touch ? 'name' : k[0] === 'i' ? U.f + (U.i == null ? '' : '-' + U.i) : 'warm'); intoView(k);
}
const titleEnd = () => { const w = $('.wk'); return w ? w.offsetTop + w.offsetHeight - (phone() ? 30 : 44) : 0 };
function intoView(k) {
  const e = $(`#app [data-k="${k}"]`); if (!e || !e.offsetWidth) return; let y = -scrollY; for (let n = e; n; n = n.offsetParent) y += n.offsetTop; const q = e.nextElementSibling, r = { top: y, bottom: y + (q && q.matches('.card.only') ? q.offsetTop + q.offsetHeight - e.offsetTop : e.offsetHeight) }, top = phone() ? 116 : 60, end = innerHeight - 24 - (U.pad ? $('#pad').offsetHeight : 0);
  let by = touch && U.pick ? r.top - top - 64 : r.bottom > end ? Math.min(r.bottom - end, r.top - top) : r.top < top ? r.top - top : 0; const to = scrollY + by, hid = by ? titleEnd() : 0;
  if (to > 0 && to < hid) by = (by > 0 ? hid : 0) - scrollY; // the week's name is shown or gone, never cut
  if (by) scrollBy({ top: by, behavior: still.matches ? 'auto' : 'smooth' });
}
function goWeek(i) { shut(); U.wk = clamp(i, 0, S.weeks.length - 1); U.all = false; jumped = true; save(); render(); if (!still.matches) $('.days').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200 }) }
const dayMove = n => { const id = U.open.slice(2); moveDay(id, W().days.findIndex(d => d.id === id) + n); render() };
const ACT = {
  open: (b, e) => openItem(b.dataset.k, (e.target.closest('[data-go]') || b).dataset.go), shut: () => { const k = U.open; shut(); render(k) },
  openday: b => { shut(); U.open = 'd:' + b.dataset.v; render('dname') },
  tab: b => { const id = b.dataset.v, again = U.day === id && U.open !== 'd:' + id; shut(); U.day = id; if (again) U.open = 'd:' + id; else { jumped = true; scrollTo(0, 0) } render() },
  add: b => { shut(); U.pick = { day: b.dataset.v, t: '', c: 0 }; render('pick'); intoView('add:' + b.dataset.v) }, choose: b => choose(+b.dataset.v),
  dec: () => nudge(-1), inc: () => nudge(1), det: () => { U.det = true; U.pad = false; render(touch ? null : 'd-rest'); intoView(U.open) },
  each: () => { const it = find(oid()).it; seal(); edit(it.id, { t: 'each', v: it.each ? null : true }); render() },
  just: () => finish('week ' + (U.wk + 1)), weeks: b => { const [a, c] = b.dataset.v.split(',').map(Number); answer(a, c, b.textContent) },
  swap: (b, e) => { if (e.detail < 2) swap(oid()) }, undo, rename: () => { shut(); U.ren = true; render('title') }, prev: () => goWeek(U.wk - 1), next: () => goWeek(U.wk + 1),
  all: () => { shut(); U.all = true; jumped = true; render(); scrollTo(0, 0) }, gowk: b => goWeek(+b.dataset.v), dayL: () => dayMove(-1), dayR: () => dayMove(1),
  menu: b => ({ item: itemMenu, day: dayMenu, prog: progMenu })[b.dataset.m](b),
};
let noClick = false, byKey = false;
document.addEventListener('click', e => {
  if (noClick) { noClick = false; e.preventDefault(); return }
  const pk = e.target.closest('[data-pk]'); if (pk) { padKey(pk.dataset.pk); return } if (e.target.closest('#pad')) return;
  const mi = e.target.closest('[data-mi]'); if (mi) { const f = menu.items[+mi.dataset.mi][1]; menu = null; f(); if (!menu) drawMenu(); return }
  if (menu) { menu = null; drawMenu(); if (!e.target.closest('[data-a]') || e.target.closest('[data-a=menu]')) return }
  const b = e.target.closest('[data-a]'); if (b) { byKey = !e.detail; if (!b.disabled) ACT[b.dataset.a](b, e); return }
  if (e.target.closest('input,label,textarea')) return;
  if (U.pad) { closePad(); return }
  if (e.target.closest('.card')) return;
  if (U.open || U.pick || U.ask || U.ren) { shut(); render() }
});
// choosing a number moves the line, and minus and plus with it, to that number
function pickNum(t) {
  const q = readNum(t); if (q.ok) t.was = q.x;
  const f = t.dataset.n, i = t.dataset.i == null ? null : +t.dataset.i; if (U.f === f && (U.i ?? null) === i) return; U.f = f; U.i = i;
  const old = $('.card .step'), a = old && old.getBoundingClientRect(), lab = t.closest('.num'); if (old) old.remove(); $$('.card .num').forEach(n => n.classList.toggle('on', n === lab));
  const host = t.closest('.row') || lab; host.insertAdjacentHTML('beforeend', stepper(find(oid()).it)); const s = $('.step', host), b = s.getBoundingClientRect();
  if (a && !still.matches) s.animate([{ transform: `translate(${a.left - b.left}px,${a.top - b.top}px)` }, { transform: 'none' }], { duration: 220, easing: EASE });
}
let chosen; document.addEventListener('pointerdown', e => { chosen = e.target.closest('.num.on') }, true);
document.addEventListener('focusin', e => { const t = e.target; if (!t.dataset.n) return; pickNum(t); const v = t.value; if (!touch) setTimeout(() => t === document.activeElement && t.value === v && t.select(), 0) });
document.addEventListener('click', e => { const l = e.target.closest('.num'); if (touch && l && !e.target.closest('.step') && (U.pad || l === chosen)) { U.pad = true; padFresh = true; pickNum($('input', l)); drawPad(); intoView(U.open) } });
document.addEventListener('mouseup', e => { const t = e.target; if (!touch && t.dataset && t.dataset.n && t.selectionStart === t.selectionEnd) t.select() });
// typing is taken as it is typed; the question follows when the typing stops
const askSoon = () => { clearTimeout(askT); askT = setTimeout(patchAsk, 450) };
function patchAsk() {
  clearTimeout(askT); if (!U.open) return; const c = $(U.open[0] === 'd' ? `.card[data-k="h:${U.open.slice(2)}"]` : `.card[data-k="${U.open}"]`); if (!c) return;
  if (U.f === 'sets' && $('.rows', c) && $$('.row', c).length - 1 !== find(oid()).it.sets.length) { render(); const t = document.activeElement; if (t.setSelectionRange && !touch) t.setSelectionRange(9, 9); return }
  $$('.num', c).forEach(l => { const t = $('input', l), bad = t.value.trim() !== '' && !readNum(t).ok; l.classList.toggle('er', bad); if (bad) $('small,.u', l).textContent = { sets: '1 to 12', kg: 'up to 1000', r: '1 to 999' }[t.dataset.n] });
  const ft = $('.foot', c); if (ft) { const d = document.createElement('div'); d.innerHTML = footHTML(find(oid()).it); ft.innerHTML = d.firstChild.innerHTML }
  const h = c.offsetHeight, was = $('.ask', c), html = myAsk(U.open) ? askHTML() : ''; if (was) was.remove(); if (html) c.insertAdjacentHTML('beforeend', html);
  $('[data-a=undo]').disabled = !H.length; reveal(c, c.offsetHeight - h); if (html && !was) intoView(c.dataset.k);
}
function readNum(t) {
  const f = t.dataset.n, v = t.value.trim(), it = find(oid()).it; let x;
  if (f === 'sets') x = /^\d+$/.test(v) && +v >= 1 && +v <= 12 ? +v : undefined;
  else if (f === 'kg') { const m = v.replace(',', '.').match(/^(\d+(?:\.\d{0,2})?)\s*(kg)?$/); x = v === '' ? null : m && +m[1] <= 1000 ? +m[1] || null : undefined }
  else x = parseR(v, it.sets[t.dataset.i ?? 0].r) || undefined;
  return { ok: x !== undefined, x };
}
function unitOf(t) { const it = find(oid()).it, f = t.dataset.n, r = (it.sets[t.dataset.i ?? 0] || it.sets[0]).r; return f === 'kg' ? 'kg' : f === 'sets' ? setWord(it) : t.closest('.row') ? SHORT[r.k] : UNIT[r.k] }
document.addEventListener('input', e => {
  const t = e.target, d = t.dataset;
  if (d.n) { t.previousElementSibling.textContent = t.value || '–'; const { ok, x } = readNum(t), l = t.closest('.num'); if (!ok && t.was !== undefined && t.value.trim()) setNum(oid(), d.n, d.i == null ? null : +d.i, t.was); if (ok) { setNum(oid(), d.n, d.i == null ? null : +d.i, x); l.classList.remove('er'); $('small,.u', l).textContent = unitOf(t) } askSoon() }
  else if ('pick' in d) { U.pick.t = t.value; U.pick.c = 0; $('#pl').innerHTML = listHTML(); const a = $('.ask', t.closest('.card')); if (a) a.hidden = !!t.value }
  else if ('warm' in d) { grow(t); const id = U.open.slice(2), v = t.value.trim() ? t.value : null, f = w => { const x = dayOf(id, w); if (x) { if (v) x.warm = v; else delete x.warm } }; change(s => f(s.weeks[U.wk]), U.open, 'warm' + id); ask(U.open, 'Same warm-up in other weeks too?', 'Changed', f); askSoon() }
  else if ('dname' in d) {
    const id = U.open.slice(2), v = t.value.trim(); if (!v) return; const f = w => { const x = dayOf(id, w); if (x) x.name = v }, was = U.ask;
    change(s => f(s.weeks[U.wk]), U.open, 'name' + id); if (was && was.verb === 'Added') return; ask(U.open, `Call it ${v} in other weeks too?`, 'Changed', f); askSoon();
  }
  else if ('title' in d) { const v = t.value.trim(); if (v) { change(s => s.title = v, null, 'title'); $('[data-a=undo]').disabled = false } }
  else if (d.d) {
    if (t.tagName === 'TEXTAREA') grow(t); const v = t.value.trim(), k = d.d; let x = v || null;
    if (v && k === 'rest') { x = secs(v); if (!(x >= 0 && x <= 3600)) return; x = x || null }
    if (v && k === 'rpe') { x = Math.round(v * 2) / 2; if (!(x >= 1 && x <= 10)) return }
    if (v && k === 'pct') { x = parseFloat(v); if (!(x >= 1 && x <= 150)) return }
    if (v && k === 'tempo') { if (!/^[\dx]{4}$/i.test(v)) return; x = v.toUpperCase() }
    edit(oid(), { t: k, v: x }); if (k === 'pct') { const n = $('.card [data-n=kg]'), s = find(oid()).it.sets[0]; if (n) n.previousElementSibling.textContent = n.value = s.kg == null ? '' : num(s.kg) } askSoon();
  }
});
// leaving a field shows what was kept
document.addEventListener('focusout', e => {
  const t = e.target, d = t.dataset; if (!t.isConnected || !oid() || !find(oid())) return; const it = find(oid()).it;
  if (d.n) { const s = it.sets[d.i ?? 0]; if (!s) return; t.value = d.n === 'sets' ? it.sets.length : d.n === 'kg' ? s.kg == null ? '' : num(s.kg) : rTxt(s.r); t.previousElementSibling.textContent = t.value || '–'; t.closest('.num').classList.remove('er'); $('small,.u', t.closest('.num')).textContent = unitOf(t) }
  else if (d.d && !['note', 'coach'].includes(d.d)) t.value = it[d.d] == null ? '' : d.d === 'rest' ? clock(it.rest) : it[d.d];
});
document.addEventListener('keydown', e => {
  const t = e.target, d = t.dataset || {}, arrow = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !('pick' in d && t.value)) { e.preventDefault(); e.shiftKey ? redo() : undo(); return }
  if (menu) { if (e.key === 'Escape') { menu = null; render(menuB) } else if (arrow) { e.preventDefault(); const L = $$('.menu button'); L[(L.indexOf(document.activeElement) + arrow + L.length) % L.length].focus() } return }
  if ('pick' in d) {
    if (arrow) { e.preventDefault(); U.pick.c = clamp(U.pick.c + arrow, 0, U.pick.L.length - 1); $$('#pl button').forEach((b, i) => { b.classList.toggle('cur', i === U.pick.c); b.setAttribute('aria-selected', i === U.pick.c) }); return }
    if (e.key === 'Enter' && U.pick.L.length && (t.value || $('#pl .cur'))) { e.preventDefault(); choose(U.pick.c); return }
  }
  if (d.n && arrow) { e.preventDefault(); nudge(-arrow); if (document.activeElement.select) document.activeElement.select(); return }
  if (e.key === 'Escape' || e.key === 'Enter' && t.tagName === 'INPUT') {
    if (U.all) { goWeek(U.wk); return } if (!(U.open || U.pick || U.ren || U.ask)) return; e.preventDefault();
    if (e.key === 'Enter' && U.open && U.ask) { patchAsk(); const b = $('.ask button'); if (b) b.focus(); return }
    const k = U.pick ? U.pick.day ? 'add:' + U.pick.day : 'i:' + U.pick.swap : U.ren ? 'title' : U.open; shut(); render(k);
  }
});

// ---- dragging: press an exercise or a day's name and move it
let dr = null;
addEventListener('pointerdown', e => {
  const b = e.target.closest && e.target.closest('[data-drag]'); if (!b || e.button) return; const kind = b.dataset.drag;
  dr = { b, x: e.clientX, y: e.clientY, kind, id: kind === 'item' ? b.dataset.k.slice(2) : b.dataset.v, t: e.pointerType === 'mouse' ? 0 : setTimeout(() => dr && startDrag(), 380) };
});
function startDrag() {
  if (U.open || U.pick || U.ask) { shut(); jumped = true; render(); dr.b = $(dr.kind === 'item' ? `[data-k="i:${dr.id}"]` : `.dn[data-v="${dr.id}"]`) }
  const b = dr.b, r = b.getBoundingClientRect(), g = dr.g = b.cloneNode(true); dr.on = true; document.body.classList.add('dragging'); g.removeAttribute('data-k'); g.className += ' ghost'; g.style.width = Math.min(r.width + 40, innerWidth - 24) + 'px'; document.body.append(g); b.classList.add('lift');
  dr.dx = clamp(dr.x - r.left, 0, r.width) + 20; dr.dy = clamp(dr.y - r.top, 0, r.height) + 6; dr.l = document.createElement('div'); dr.l.className = 'drop'; document.body.append(dr.l); moveDrag(dr.x, dr.y);
}
function moveDrag(x, y) {
  dr.g.style.left = x - dr.dx + 'px'; dr.g.style.top = y - dr.dy + 'px'; dr.to = null; dr.l.style.display = 'none'; const D = $$('.day[data-day]').filter(d => d.offsetWidth), line = o => Object.assign(dr.l.style, { display: 'block' }, Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v + 'px'])));
  if (dr.kind === 'day') {
    const B = D.map(d => d.getBoundingClientRect()), from = D.findIndex(d => d.dataset.day === dr.id); let i = B.findIndex(r => y < r.bottom + 28 && x < r.left + r.width / 2); if (i < 0) i = B.length;
    const r = B[Math.min(i, B.length - 1)], to = i > from ? i - 1 : i; if (to === from) return; dr.to = to; line({ left: i < B.length ? r.left - 38 : r.right + 20, top: r.top, width: 4, height: Math.min(r.height, innerHeight - r.top - 20) }); return;
  }
  let best = null, bd = 60; D.forEach(d => { const r = d.getBoundingClientRect(), q = Math.max(r.left - 36 - x, x - r.right - 36, 0) + Math.max(r.top - y, y - r.bottom - 60, 0); if (q < bd) { bd = q; best = d } }); if (!best) return;
  const L = $$('[data-drag=item]', best), r = best.getBoundingClientRect(); let i = L.findIndex(b => { const q = b.getBoundingClientRect(); return y < q.top + q.height / 2 }); if (i < 0) i = L.length;
  const ly = i < L.length ? L[i].getBoundingClientRect().top : L.length ? L.at(-1).getBoundingClientRect().bottom : $('.add', best).getBoundingClientRect().top, from = L.indexOf(dr.b), to = from >= 0 && i > from ? i - 1 : i;
  if (to === from) return; dr.to = [best.dataset.day, to]; line({ left: r.left, top: ly - 2, width: r.width, height: 4 });
}
addEventListener('pointermove', e => {
  if (!dr) return; if (dr.on) { moveDrag(e.clientX, e.clientY); return } if (Math.hypot(e.clientX - dr.x, e.clientY - dr.y) < 7) return;
  if (e.pointerType === 'mouse') { startDrag(); moveDrag(e.clientX, e.clientY) } else { clearTimeout(dr.t); dr = null }
});
addEventListener('touchmove', e => { if (dr && dr.on) e.preventDefault() }, { passive: false });
function endDrag(ok) {
  if (!dr) return; const d = dr; dr = null; clearTimeout(d.t); if (!d.on) return;
  document.body.classList.remove('dragging'); d.g.remove(); d.l.remove(); d.b.classList.remove('lift'); if (!ok) return;
  noClick = true; setTimeout(() => noClick = false, 60); if (d.to == null) return;
  if (d.kind === 'item') move(d.id, d.to[0], d.to[1]); else { moveDay(d.id, d.to); render() }
}
addEventListener('pointerup', () => endDrag(true)); addEventListener('pointercancel', () => endDrag(false));
addEventListener('contextmenu', e => { if (dr) e.preventDefault() });
addEventListener('scroll', () => { if (!menu) return; const d = menu.y - scrollY; if (Math.abs(d) > 240) { menu = null; drawMenu() } else $('.menu').style.translate = `0 ${d}px` }, { passive: true });
let wide = phone(); addEventListener('resize', () => { if (menu) { menu = null; drawMenu() } if (phone() !== wide) { wide = phone(); jumped = true; render() } });
addEventListener('storage', e => { if (e.key === KEY && e.newValue && !U.open && !U.pick) { H = []; R = []; load(); render() } });
const dm = matchMedia('(prefers-color-scheme:dark)'); theme(dm.matches); dm.addEventListener('change', e => theme(e.matches));
load(); render();
