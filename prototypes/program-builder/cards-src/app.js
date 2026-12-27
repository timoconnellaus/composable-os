// Stage 1, the look only. States to draw:
// ?cell=<card>.<set>.<column>  ?range=<card>.<from>.<to>.<column>  ?menu=<card>.<set>  ?columns=<card>  ?more=<card>
// ?figures=<card> (phone)  &pad (phone)  ?fit (as many back squats as the screen holds)
const Q = new URLSearchParams(location.search);

const squat = {
  name: 'Back squat', about: 'Legs, barbell', icon: 'barbell', note: 'Brace before you unrack', oneRm: [140, 2.5],
  cols: ['kg', 'pct', 'reps', 'rpe', 'tempo', 'rest'], top: [95, 97.5, 102.5, 90, 107.5, 112.5],
  sets: [
    { t: 'W', last: ['60', '8'], kg: '62.5', pct: '45', reps: '8', rpe: '', tempo: '31X1', rest: '1:00' },
    { t: 'W', last: ['85', '5'], kg: '90', pct: '65', reps: '5', rpe: '', tempo: '31X1', rest: '2:00' },
    { t: '', last: ['107.5', '5'], kg: '112.5', pct: '80', reps: '5', rpe: '8', tempo: '31X1', rest: '3:00' },
    { t: '', last: ['107.5', '5'], kg: '112.5', pct: '80', reps: '5', rpe: '8', tempo: '31X1', rest: '3:00' },
    { t: '', last: ['107.5', '5'], kg: '112.5', pct: '80', reps: '5', rpe: '8.5', tempo: '31X1', rest: '0:15' },
    { t: 'D', last: ['85', '8–10'], kg: '90', pct: '65', reps: '8–10', rpe: '9', tempo: '31X1', rest: '3:00' },
  ],
};
const plank = {
  name: 'Plank', about: 'Trunk, bodyweight', icon: 'body', note: '', cols: ['time', 'rpe', 'rest'], top: [30, 30, 35, 35, 40, 45],
  sets: ['7', '7', '8'].map(rpe => ({ t: '', last: ['0:40'], time: '0:45', rpe, rest: '0:45' })),
};
const added = { name: 'Hip thrust', about: 'Hinge, barbell', icon: 'barbell', note: '', cols: ['kg', 'reps', 'rpe', 'rest'], sets: [{ t: '', last: null, kg: '', reps: '', rpe: '', rest: '' }] };
const CARDS = [squat, plank, added];

const HEAD = { kg: 'kg', pct: '% 1RM', reps: 'Reps', rpe: 'RPE', tempo: 'Tempo', rest: 'Rest', time: 'Time' };
const TYPES = [['W', 'Warm-up'], ['', 'Working set'], ['D', 'Drop set'], ['F', 'To failure']];
const LONG = { W: 'Warm-up', D: 'Drop set', F: 'To failure' };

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
  tick: svg('<path d="m5 12.500 4.500 4.500L19 7.500"/>'),
  back: svg('<path d="M9 5.500h11v13H9L3 12zM12 9.500l5 5M17 9.500l-5 5"/>', 24),
};

const secs = t => { const [m, s] = t.split(':'); return +m * 60 + +s };
const clock = n => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
const low = r => parseInt(r, 10) || 0;
const labels = sets => { let n = 0; return sets.map(s => s.t || String(++n)) };
const badge = (t, label) => `<b class="badge t${t || 'x'}">${label}</b>`;
// 90 lines up under 112.5: a whole number keeps the room of the decimal it hasn't got
const lined = (v, all) => v && all.some(x => /\.\d/.test(x)) && !/\.\d/.test(v) ? `${v}<i class="gap">.5</i>` : v;

// what the figures add up to: warm-ups left out, a range counted from its lower number
function figures(c) {
  if (!c.top) return '';
  const work = c.sets.filter(s => s.t !== 'W'), time = c.cols.includes('time');
  const now = work.reduce((a, s) => a + (time ? secs(s.time) : s.kg * low(s.reps)), 0);
  const was = work.reduce((a, s) => a + (time ? secs(s.last[0]) : s.last[0] * low(s.last[1])), 0);
  const line = (nm, v, ch) => `<dt>${nm}</dt><dd>${v}</dd><dd class="ch">${ch}</dd>`;
  const say = v => time ? clock(v) : v, W = 176, H = 42, lo = Math.min(...c.top), hi = Math.max(...c.top);
  const pt = c.top.map((v, i) => [6 + i * (W - 12) / (c.top.length - 1), H - 6 - (v - lo) / (hi - lo) * (H - 14)]);
  return `<aside class="figs"><dl>
    <dt class="hd">Week 6</dt><dd class="hd vs">vs week 5</dd>
    ${c.oneRm ? line('Est. 1RM', `${c.oneRm[0]} kg`, `+${c.oneRm[1]}`) : ''}
    ${line('Sets', work.length, 'same')}
    ${line(time ? 'Total' : 'Volume', time ? clock(now) : `${Math.round(now).toLocaleString('en')} kg`, time ? `+${clock(now - was)}` : `+${Math.round((now - was) / was * 100)}%`)}</dl>
    <figure><figcaption>Top set</figcaption>
      <svg class="line" viewBox="0 0 ${W} ${H}" role="img" aria-label="Top set, weeks 1 to 6: ${c.top.map(say).join(', ')}">
        <polyline points="${pt.map(p => p.join()).join(' ')}"/>${pt.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="${i === pt.length - 1 ? 4.500 : 2}"${i === pt.length - 1 ? ' class="now"' : ''}/>`).join('')}</svg>
      <div class="ends"><span>Week 1 <b>${say(c.top[0])}</b></span><span>Week 6 <b>${say(c.top.at(-1))}</b></span></div></figure></aside>`;
}

function rowHTML(c, ci, s, si, label) {
  const [rc, r0, r1, rk] = (Q.get('range') || '').split('.');
  const all = k => c.sets.map(x => x[k]);
  return `<div class="row k${s.t || 'x'}" role="row">
    <button class="set" data-set="${ci}.${si}" aria-label="${LONG[s.t] || 'Set ' + label}">${badge(s.t, label)}</button>
    <span class="last">${s.last ? `<span>${s.last[0]}</span>${s.last[1] ? `<span>× ${s.last[1]}</span>` : ''}` : '–'}</span>
    ${c.cols.map(k => {
      const on = Q.get('cell') === `${ci}.${si}.${k}`, inR = +rc === ci && Q.get('range') && k === rk && si >= +r0 && si <= +r1;
      let v = lined(s[k], all(k)), cl = '';
      if (inR) { cl = ' sel' + (si === +r0 ? ' first' : '') + (si === +r1 ? ' end' : ''); v = si === +r0 ? '+2.5<i class="bar"></i>' : `${+s[k] + 2.5}<i class="gap">.5</i>` }
      if (on) { cl = ' on'; if (!s[k]) v = '<i class="bar"></i>' }
      return `<button class="cell c-${k}${cl}" aria-label="${HEAD[k]}">${v}</button>`;
    }).join('')}</div>`;
}
function cardHTML(c, ci) {
  const L = labels(c.sets), f = figures(c), rests = c.sets.map(s => s.rest).filter(Boolean).sort((a, b) => secs(a) - secs(b));
  const rest = rests.length ? `rest ${rests[0]}${rests.at(-1) !== rests[0] ? ' to ' + rests.at(-1) : ''}` : '', extra = [c.sets[0].tempo && 'Tempo ' + c.sets[0].tempo, rest].filter(Boolean).join(', ');
  const wide = { kg: 1.150, pct: 1.050, tempo: 1.100 };
  return `<article class="card${f ? '' : ' bare'}${Q.get('figures') === String(ci) ? ' showing' : ''}" style="--cols:${c.cols.map(k => `minmax(0,${wide[k] || 1}fr)`).join(' ')};--few:${c.cols.filter(k => k !== 'tempo' && k !== 'rest').length}">
    <header><span class="tile">${I[c.icon]}</span><div class="who"><h2>${c.name}</h2><p>${c.about}</p></div>
      <button class="note${c.note ? '' : ' add'}">${I.note}<span>${c.note || 'Add note'}</span></button>
      <button class="ic" data-more="${ci}" aria-label="More for ${c.name}">${I.dots}</button></header>
    <div class="phone-line">${extra ? `<button>${I.clock}${extra[0].toUpperCase() + extra.slice(1)}</button>` : ''}${f ? `<button class="tofigs" aria-expanded="${Q.get('figures') === String(ci)}">${I.chart}Figures</button>` : ''}</div>
    <div class="body"><div class="table" role="table" aria-label="Sets for ${c.name}">
        <div class="row head" role="row"><span class="h-set">Set</span><span class="h-last">Last week</span>${c.cols.map(k => `<button class="c-${k}">${HEAD[k]}</button>`).join('')}</div>
        ${c.sets.map((s, si) => rowHTML(c, ci, s, si, L[si])).join('')}
      </div>${f}
      <div class="foot"><button class="more">${I.plus}Add set</button><button class="pick" data-cols="${ci}">${I.cols}Columns</button></div></div></article>`;
}

const app = document.querySelector('#app'), pop = document.querySelector('#pop');
app.innerHTML = `<main><div class="top"><button class="undo">${I.undo}Undo</button></div>${Q.has('fit')
  ? [0, 1].map(() => `<div class="col">${cardHTML(squat, 9).repeat(3)}</div>`).join('')
  : `<div class="col">${cardHTML(CARDS[0], 0)}</div><div class="col">${cardHTML(CARDS[1], 1)}${cardHTML(CARDS[2], 2)}</div>`}</main>`;

const under = (b, w, right) => { const r = b.getBoundingClientRect(); return `left:${right ? r.right - w : r.left}px;top:${r.bottom + scrollY + 6}px;width:${w}px` };
if (Q.get('menu')) {
  const [ci, si] = Q.get('menu').split('.').map(Number), c = CARDS[ci], s = c.sets[si], b = document.querySelector(`[data-set="${ci}.${si}"]`);
  b.classList.add('open');
  const nth = c.sets.slice(0, si + 1).filter(x => !x.t).length || 1;
  pop.innerHTML = `<div class="menu" role="menu" style="${under(b, 216)}">
    ${TYPES.map(([t, nm]) => `<button role="menuitemradio" aria-checked="${t === s.t}">${badge(t, t || nth)}${nm}${t === s.t ? I.tick : ''}</button>`).join('')}
    <hr><button><i>${I.copy}</i>Copy set</button><button><i>${I.up}</i>Move up</button><button><i>${I.down}</i>Move down</button><hr><button class="bad"><i>${I.bin}</i>Remove set</button></div>`;
}
if (Q.get('columns')) {
  const c = CARDS[+Q.get('columns')], b = document.querySelector(`[data-cols="${Q.get('columns')}"]`);
  b.classList.add('open');
  const L = [['kg', 'kg'], ['pct', '% of 1RM'], ['reps', 'Reps'], ['rpe', 'RPE'], ['rir', 'Reps in reserve'], ['tempo', 'Tempo'], ['rest', 'Rest']];
  pop.innerHTML = `<div class="menu ticks" role="menu" style="${under(b, 212, true)}">${L.map(([k, nm]) => `<button role="menuitemcheckbox" aria-checked="${c.cols.includes(k)}"><i class="box">${c.cols.includes(k) ? I.tick : ''}</i>${nm}</button>`).join('')}</div>`;
}
if (Q.get('more')) {
  const b = document.querySelector(`[data-more="${Q.get('more')}"]`);
  b.classList.add('open');
  pop.innerHTML = `<div class="menu" role="menu" style="${under(b, 204, true)}"><button><i>${I.swap}</i>Swap exercise</button><button><i>${I.copy}</i>Copy exercise</button><hr><button class="bad"><i>${I.bin}</i>Remove exercise</button></div>`;
}
if (Q.has('pad')) {
  document.querySelector('#pad').innerHTML = `<div class="keys">${['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', I.back].map(k => `<button>${k}</button>`).join('')}</div>
    <div class="side"><button>+2.5</button><button>−2.5</button><button class="small">Fill down</button><button class="next">Next</button></div>`;
}
