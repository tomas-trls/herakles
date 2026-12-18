/* Herakles — app logic. All data stays on this device (localStorage).
   The Anthropic API key is stored separately on the device, is never exported in backups,
   and is only ever sent to api.anthropic.com. */
'use strict';
{
const STORE = 'herakles.v1';
const KEY_STORE = 'herakles.apikey';
const VERSION = '1.0.0';

/* ---------- utils ---------- */
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const pad = n => String(n).padStart(2, '0');
const dkey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseD = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (k, n) => { const d = parseD(k); d.setDate(d.getDate() + n); return dkey(d); };
const daysBetween = (a, b) => Math.round((parseD(b) - parseD(a)) / 864e5);
const fmtDate = (k, o = {weekday:'short', day:'numeric', month:'short'}) => parseD(k).toLocaleDateString('en-GB', o);
const mmss = s => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return (h ? h + ':' + pad(m) : m) + ':' + pad(s % 60); };
const r0 = n => Math.round(n), r1 = n => Math.round(n * 10) / 10;
const num = v => { const n = parseFloat(String(v).replace(',', '.')); return isFinite(n) ? n : 0; };
const mondayOf = k => { const d = parseD(k); const w = (d.getDay() + 6) % 7; d.setDate(d.getDate() - w); return dkey(d); };
const e1rm = (kg, reps) => kg * (1 + reps / 30);

/* ---------- state ---------- */
function defaults() {
  return {
    v: 1,
    settings: {model: 'claude-sonnet-5-5', goalRate: -0.5, protein: 180, fat: 65, startTdee: 2600, inbodyDays: 28},
    foods: STARTER_FOODS.map(f => ({...f, id: uid()})),
    log: {}, weights: [], inbody: INBODY_SEED.map(s => ({...s, id: uid()})),
    sessions: [], active: null, tdee: null, pennyReports: {},
  };
}
let S;
try { S = JSON.parse(localStorage.getItem(STORE)) || defaults(); } catch { S = defaults(); }
S = {...defaults(), ...S, settings: {...defaults().settings, ...(S.settings || {})}};
const save = () => { try { localStorage.setItem(STORE, JSON.stringify(S)); } catch (e) { toast('Storage is full — export a backup'); } };
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
const apiKey = () => { try { return localStorage.getItem(KEY_STORE) || ''; } catch { return ''; } };

let tab = 'today', foodDay = dkey(), pane = 'tomas', aiBusy = false;

/* ---------- targets (adaptive maintenance) ---------- */
function trendSeries() {
  const w = [...S.weights].sort((a, b) => a.date < b.date ? -1 : 1);
  if (!w.length) return [];
  const out = []; let t = w[0].kg, i = 0;
  for (let k = w[0].date; k <= dkey(); k = addDays(k, 1)) {
    while (i < w.length && w[i].date === k) { t = t + 0.1 * (w[i].kg - t); if (out.length === 0) t = w[i].kg; i++; }
    out.push({date: k, trend: t});
  }
  return out;
}
const dayTotals = k => (S.log[k] || []).reduce((a, e) => ({kcal: a.kcal + e.kcal, p: a.p + e.p, c: a.c + e.c, f: a.f + e.f}), {kcal: 0, p: 0, c: 0, f: 0});
function priorTdee() {
  const last = [...S.inbody].sort((a, b) => a.date < b.date ? -1 : 1).pop();
  return S.settings.startTdee || (last && last.bmr ? last.bmr * 1.5 : 2600);
}
function computeTdee() {
  const today = dkey(), from = addDays(today, -21);
  const days = []; for (let k = from; k < today; k = addDays(k, 1)) { const t = dayTotals(k).kcal; if (t >= 800) days.push(t); }
  const tr = trendSeries().filter(x => x.date >= from && x.date < today);
  const wIn = S.weights.filter(x => x.date >= from && x.date < today).length;
  const prior = S.tdee ? S.tdee.value : priorTdee();
  if (days.length < 10 || wIn < 4 || tr.length < 10) return {value: r0(prior), basis: 'estimate', days: days.length, weighins: wIn};
  const avg = days.reduce((a, b) => a + b, 0) / days.length;
  const slope = (tr[tr.length - 1].trend - tr[0].trend) / (tr.length - 1); // kg/day
  let data = avg - slope * 7700;
  data = Math.max(prior - 600, Math.min(prior + 600, data));
  const wgt = days.length >= 14 ? 0.75 : 0.5;
  return {value: r0(prior * (1 - wgt) + data * wgt), basis: 'data', days: days.length, weighins: wIn, avg: r0(avg), rate: r1(slope * 7)};
}
function ensureWeeklyTdee(force) {
  const wk = mondayOf(dkey());
  if (force || !S.tdee || S.tdee.week !== wk) { const t = computeTdee(); S.tdee = {...t, week: wk, at: dkey()}; save(); }
}
function targets() {
  ensureWeeklyTdee();
  const kcal = Math.max(1500, r0(S.tdee.value + S.settings.goalRate * 7700 / 7));
  const p = S.settings.protein, f = S.settings.fat, c = Math.max(50, r0((kcal - p * 4 - f * 9) / 4));
  return {kcal, p, f, c, tdee: S.tdee.value};
}

/* ---------- InBody ---------- */
function inbodyStatus() {
  const last = [...S.inbody].sort((a, b) => a.date < b.date ? -1 : 1).pop();
  if (!last) return {due: dkey(), days: 0, last: null};
  const due = addDays(last.date, S.settings.inbodyDays);
  return {due, days: daysBetween(dkey(), due), last};
}

/* ---------- workouts ---------- */
const personKey = p => p === 'penny' ? 'penny' : 'tomas';
function lastSets(person, exId) {
  for (let i = S.sessions.length - 1; i >= 0; i--) {
    const part = S.sessions[i][person]; if (!part) continue;
    const x = part.exercises.find(e => e.ex === exId && e.sets.some(s => s.done));
    if (x) return x.sets.filter(s => s.done);
  }
  return null;
}
function buildPart(person, key) {
  const prog = PROGRAMS[person][key];
  return {key, name: prog.name, exercises: prog.items.map(it => {
    const prev = lastSets(person, it.ex);
    return {ex: it.ex, plan: it, sets: Array.from({length: it.s}, (_, i) => {
      const p = prev && (prev[i] || prev[prev.length - 1]);
      return {kg: p ? p.kg : (it.kg ? it.kg : ''), reps: '', prevKg: p ? p.kg : null, prevReps: p ? p.reps : null, done: false};
    })};
  })};
}
function startWorkout(key, duo) {
  S.active = {id: uid(), date: dkey(), start: Date.now(), mode: duo ? 'duo' : 'solo', key,
    tomas: key ? buildPart('tomas', key) : {key: null, name: 'Workout', exercises: []},
    penny: duo ? (key ? buildPart('penny', key) : {key: null, name: 'Penny', exercises: []}) : null,
    rest: null};
  pane = 'tomas'; save(); wakeLock(true); render();
}
function finishWorkout() {
  const a = S.active; if (!a) return;
  const clean = part => part && {...part, exercises: part.exercises.map(x => ({...x, sets: x.sets.filter(s => s.done)})).filter(x => x.sets.length)};
  const sess = {id: a.id, date: a.date, start: a.start, end: Date.now(), mode: a.mode, key: a.key, tomas: clean(a.tomas), penny: clean(a.penny)};
  const prs = [];
  ['tomas', 'penny'].forEach(p => sess[p] && sess[p].exercises.forEach(x => {
    const best = Math.max(...x.sets.map(s => e1rm(num(s.kg), num(s.reps))));
    let prior = 0; S.sessions.forEach(o => o[p] && o[p].exercises.filter(y => y.ex === x.ex).forEach(y => y.sets.forEach(s => prior = Math.max(prior, e1rm(num(s.kg), num(s.reps))))));
    if (prior > 0 && best > prior + 0.01) prs.push((p === 'penny' ? 'Penny · ' : '') + EX[x.ex].name);
  }));
  if (sess.tomas.exercises.length || (sess.penny && sess.penny.exercises.length)) S.sessions.push(sess);
  S.active = null; save(); wakeLock(false); stopRestTick();
  openSheet(`<h2>Workout saved</h2><p class="muted">${mmss((sess.end - sess.start) / 1000)} · ${sess.tomas.exercises.length} exercise${sess.tomas.exercises.length === 1 ? '' : 's'}${sess.penny ? ' · duo with Penny' : ''}</p>
    ${prs.length ? `<div class="card pr"><b>New bests</b><ul>${prs.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
    <button class="btn" data-a="closeSheet">Done</button>`);
  render();
}

/* rest timer (timestamp-based so it survives the phone locking) */
let restTick = null, audioCtx = null;
function beep() {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.25, 0.5].forEach(t => { const o = audioCtx.createOscillator(), g = audioCtx.createGain(); o.frequency.value = 880; o.connect(g); g.connect(audioCtx.destination);
      g.gain.setValueAtTime(0.3, audioCtx.currentTime + t); g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + t + 0.2); o.start(audioCtx.currentTime + t); o.stop(audioCtx.currentTime + t + 0.2); });
  } catch {}
  if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
}
function unlockAudio() { try { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); if (audioCtx.state === 'suspended') audioCtx.resume(); } catch {} }
function startRest(sec) {
  if (!S.active || !sec) return;
  S.active.rest = {endAt: Date.now() + sec * 1000, total: sec}; save(); runRestTick();
}
function runRestTick() {
  stopRestTick();
  const el = $('#rest'); if (!el) return;
  const step = () => {
    const a = S.active; if (!a || !a.rest) { el.hidden = true; stopRestTick(); return; }
    const left = (a.rest.endAt - Date.now()) / 1000;
    el.hidden = false;
    el.querySelector('.rt-time').textContent = mmss(left);
    el.querySelector('.rt-bar i').style.width = Math.max(0, 100 * left / a.rest.total) + '%';
    if (left <= 0) { a.rest = null; save(); beep(); el.classList.add('done'); setTimeout(() => { el.classList.remove('done'); el.hidden = true; }, 1500); stopRestTick(); }
  };
  step(); restTick = setInterval(step, 250);
}
function stopRestTick() { if (restTick) clearInterval(restTick); restTick = null; }
let elapsedTick = setInterval(() => { const e = $('#elapsed'); if (e && S.active) e.textContent = mmss((Date.now() - S.active.start) / 1000); }, 1000);
let lock = null;
async function wakeLock(on) { try { if (on && 'wakeLock' in navigator) lock = await navigator.wakeLock.request('screen'); else if (lock) { lock.release(); lock = null; } } catch {} }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.active) { wakeLock(true); runRestTick(); } });

/* ---------- Claude (Anthropic API) ---------- */
async function askClaude(content, system, maxTokens = 1500) {
  const key = apiKey();
  if (!key) throw new Error('NOKEY');
  if (!navigator.onLine) throw new Error('OFFLINE');
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true'},
    body: JSON.stringify({model: S.settings.model, max_tokens: maxTokens, system, messages: [{role: 'user', content}]}),
  });
  if (!res.ok) { let m = res.status + ''; try { m = (await res.json()).error.message; } catch {} throw new Error(m); }
  const j = await res.json();
  const text = (j.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
  const m = text.match(/\{[\s\S]*\}/); if (!m) throw new Error('Could not read the answer');
  return JSON.parse(m[0]);
}
const aiError = e => e.message === 'NOKEY' ? 'Add your Anthropic API key in Settings first.' : e.message === 'OFFLINE' ? 'This needs an internet connection — everything else works offline.' : 'Claude error: ' + e.message;
function imageToBase64(file) {
  return new Promise((ok, bad) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => { const s = Math.min(1, 1024 / Math.max(img.width, img.height)); const c = document.createElement('canvas');
      c.width = r0(img.width * s); c.height = r0(img.height * s); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); ok(c.toDataURL('image/jpeg', 0.8).split(',')[1]); };
    img.onerror = bad; img.src = url;
  });
}

/* ---------- small renderers ---------- */
function ring(val, max, label, sub) {
  const pct = Math.max(0, Math.min(1, val / max)), R = 52, C = 2 * Math.PI * R, over = val > max;
  return `<svg viewBox="0 0 128 128" class="ring"><circle cx="64" cy="64" r="${R}" class="ring-bg"/>
    <circle cx="64" cy="64" r="${R}" class="ring-fg${over ? ' over' : ''}" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - pct)}" transform="rotate(-90 64 64)"/>
    <text x="64" y="62" class="ring-v">${esc(label)}</text><text x="64" y="82" class="ring-s">${esc(sub)}</text></svg>`;
}
const bar = (name, v, max, cls) => `<div class="mbar"><div class="mbar-h"><span>${name}</span><span>${r0(v)} / ${r0(max)} g</span></div><div class="mbar-t"><i class="${cls}" style="width:${Math.min(100, 100 * v / max)}%"></i></div></div>`;
function lineChart(pts, pts2) {
  if (pts.length < 2) return '<p class="muted small">Log a few weigh-ins to see your trend.</p>';
  const all = pts.concat(pts2 || []), ys = all.map(p => p.y), lo = Math.min(...ys) - 0.5, hi = Math.max(...ys) + 0.5;
  const x0 = parseD(pts[0].x).getTime(), x1 = parseD(pts[pts.length - 1].x).getTime() || x0 + 1;
  const X = x => 8 + 304 * (parseD(x).getTime() - x0) / Math.max(1, x1 - x0), Y = y => 8 + 124 * (hi - y) / (hi - lo);
  const path = ps => ps.map((p, i) => (i ? 'L' : 'M') + X(p.x).toFixed(1) + ' ' + Y(p.y).toFixed(1)).join(' ');
  return `<svg viewBox="0 0 320 140" class="chart"><text x="8" y="12" class="ax">${r1(hi)}</text><text x="8" y="136" class="ax">${r1(lo)}</text>
    ${pts.map(p => `<circle cx="${X(p.x).toFixed(1)}" cy="${Y(p.y).toFixed(1)}" r="2.5" class="dot"/>`).join('')}
    ${pts2 ? `<path d="${path(pts2)}" class="trend"/>` : `<path d="${path(pts)}" class="trend"/>`}</svg>`;
}

/* ---------- views ---------- */
function vToday() {
  const k = dkey(), d = new Date(), plan = WEEK[d.getDay()], t = targets(), tot = dayTotals(k), ib = inbodyStatus();
  const wkStart = mondayOf(k), doneWeek = S.sessions.filter(s => s.date >= wkStart).length;
  const todayW = S.weights.find(w => w.date === k);
  const month = k.slice(0, 7), reportDue = d.getDate() <= 7 && !S.pennyReports[addDays(month + '-01', -1).slice(0, 7)] && S.sessions.some(s => s.penny);
  return `<header class="top"><div><p class="eyebrow">${esc(fmtDate(k, {weekday:'long', day:'numeric', month:'long'}))}</p><h1>Herakles</h1></div></header>
  ${S.active ? `<button class="card resume" data-a="tab" data-t="train"><b>Workout in progress</b><span id="elapsed">${mmss((Date.now() - S.active.start) / 1000)}</span></button>` : ''}
  ${ib.days <= 3 ? `<div class="card banner ${ib.days < 0 ? 'warn' : ''}"><b>${ib.days < 0 ? 'InBody scan overdue' : ib.days === 0 ? 'InBody scan today' : 'InBody scan in ' + ib.days + ' day' + (ib.days > 1 ? 's' : '')}</b><p>Fasted, in the morning, before training — or the numbers can't be compared.</p><button class="btn sm" data-a="inbodyForm">Enter results</button></div>` : ''}
  ${reportDue ? `<div class="card banner"><b>Penny's monthly report is ready</b><button class="btn sm" data-a="pennyReport">Open report</button></div>` : ''}
  <section class="card plan"><p class="eyebrow">Today</p><h2>${esc(plan.t)}</h2><p class="muted">${esc(plan.sub)}</p>
    ${plan.key && !S.active ? `<div class="row2"><button class="btn" data-a="start" data-k="${plan.key}">Start alone</button><button class="btn alt" data-a="start" data-k="${plan.key}" data-duo="1">Duo with Penny</button></div>` : ''}
    <p class="small muted">${doneWeek} of 3 full-body sessions this week</p></section>
  <section class="card food-sum" data-a="tab" data-t="food">${ring(tot.kcal, t.kcal, r0(t.kcal - tot.kcal), 'kcal left')}
    <div class="grow">${bar('Protein', tot.p, t.p, 'p')}${bar('Carbs', tot.c, t.c, 'c')}${bar('Fat', tot.f, t.f, 'f')}</div></section>
  <section class="card"><div class="hrow"><h3>Weight</h3><span class="muted">${todayW ? todayW.kg + ' kg today' : 'Not logged today'}</span></div>
    <div class="row2"><input id="wIn" type="number" inputmode="decimal" step="0.1" placeholder="kg" value="${todayW ? todayW.kg : ''}"><button class="btn" data-a="logWeight">Save</button></div>
    <p class="small muted">Same time each morning, after the loo, before food. The trend matters, not the day.</p></section>`;
}

function vTrain() {
  if (S.active) return vActive();
  const dow = new Date().getDay(), sugg = WEEK[dow].key;
  const recent = [...S.sessions].reverse().slice(0, 15);
  return `<header class="top"><h1>Train</h1></header>
  <div class="seg" role="tablist"><button class="${pane !== 'duo' ? 'on' : ''}" data-a="mode" data-m="solo">Training alone</button><button class="${pane === 'duo' ? 'on' : ''}" data-a="mode" data-m="duo">Duo with Penny</button></div>
  ${['A', 'B', 'C'].map(k => { const pr = PROGRAMS.tomas[k]; return `<section class="card tpl${k === sugg ? ' sugg' : ''}"><div class="hrow"><h3>${pr.name}</h3><span class="muted small">${pr.day}${k === sugg ? ' · today' : ''}</span></div>
    <p class="muted small">${pr.items.map(i => esc(EX[i.ex].name)).join(' · ')}</p>
    <button class="btn" data-a="start" data-k="${k}" ${pane === 'duo' ? 'data-duo="1"' : ''}>Start ${pane === 'duo' ? 'duo' : ''}</button></section>`; }).join('')}
  <button class="btn ghost" data-a="start" data-k="" ${pane === 'duo' ? 'data-duo="1"' : ''}>Start an empty workout</button>
  <div class="row2"><button class="btn ghost" data-a="library">Exercise library</button><button class="btn ghost" data-a="pennyReport">Penny's report</button></div>
  <h3 class="sec">History</h3>
  ${recent.length ? recent.map(s => `<button class="card hist" data-a="session" data-id="${s.id}"><div class="hrow"><b>${esc(s.tomas.name || 'Workout')}</b><span class="muted small">${esc(fmtDate(s.date))}</span></div>
    <span class="muted small">${mmss((s.end - s.start) / 1000)} · ${s.tomas.exercises.length} exercises${s.penny ? ' · with Penny' : ''}</span></button>`).join('') : '<p class="muted">No workouts yet.</p>'}`;
}

function vActive() {
  const a = S.active, part = a[pane] || a.tomas;
  return `<header class="top act"><div><p class="eyebrow">${esc(part.name)}</p><h1 id="elapsed">${mmss((Date.now() - a.start) / 1000)}</h1></div>
    <button class="btn sm" data-a="finish">Finish</button></header>
  ${a.penny ? `<div class="seg"><button class="${pane === 'tomas' ? 'on' : ''}" data-a="pane" data-p="tomas">Tomas</button><button class="${pane === 'penny' ? 'on' : ''}" data-a="pane" data-p="penny">Penny</button></div>` : ''}
  ${part.exercises.map((x, xi) => { const e = EX[x.ex] || {name: x.ex}, pl = x.plan || {};
    return `<section class="card exc"><div class="hrow"><button class="exname" data-a="exInfo" data-ex="${esc(x.ex)}" data-xi="${xi}"><b>${esc(e.name)}</b>${e.v ? '<span class="vid">▶</span>' : '<span class="vid">i</span>'}</button>
      <button class="icon" data-a="exMenu" data-xi="${xi}" aria-label="Exercise options">⋯</button></div>
      ${pl.s ? `<p class="muted small">${pl.s} × ${esc(pl.r)} · RIR ${esc(pl.rir)}${pl.w && pl.w !== '0' ? ' · ' + esc(pl.w) + ' warm-up' : ''}${pl.rest ? ' · rest ' + mmss(pl.rest) : ''}${pl.note ? ' · ' + esc(pl.note) : ''}</p>` : ''}
      <div class="sets"><div class="sh"><span>Set</span><span>Previous</span><span>kg</span><span>Reps</span><span></span></div>
      ${x.sets.map((s, si) => `<div class="set${s.done ? ' done' : ''}"><span class="sn">${si + 1}</span><span class="prev">${s.prevKg != null ? esc(s.prevKg) + ' × ' + esc(s.prevReps) : '—'}</span>
        <input type="number" inputmode="decimal" step="0.25" value="${esc(s.kg)}" placeholder="${s.prevKg != null ? esc(s.prevKg) : (x.plan && x.plan.kg === 0 ? 'bar' : 'kg')}" data-in="kg" data-xi="${xi}" data-si="${si}" aria-label="Weight, set ${si + 1}">
        <input type="number" inputmode="numeric" value="${esc(s.reps)}" placeholder="${s.prevReps != null ? esc(s.prevReps) : esc((pl.r || '').split('–')[0])}" data-in="reps" data-xi="${xi}" data-si="${si}" aria-label="Reps, set ${si + 1}">
        <button class="chk" data-a="tick" data-xi="${xi}" data-si="${si}" aria-label="Complete set">✓</button></div>`).join('')}</div>
      <div class="row2"><button class="btn ghost sm" data-a="addSet" data-xi="${xi}">+ Add set</button><button class="btn ghost sm" data-a="delSet" data-xi="${xi}">− Remove set</button></div></section>`; }).join('')}
  <button class="btn ghost" data-a="library" data-pick="1">+ Add exercise${a.penny ? ' (' + (pane === 'penny' ? 'Penny' : 'Tomas') + ')' : ''}</button>
  <button class="btn danger ghost" data-a="cancelWorkout">Discard workout</button>`;
}

function vFood() {
  const t = targets(), tot = dayTotals(foodDay), log = S.log[foodDay] || [];
  const meals = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];
  return `<header class="top"><h1>Food</h1></header>
  <div class="daynav"><button class="icon" data-a="day" data-d="-1" aria-label="Previous day">‹</button><b>${foodDay === dkey() ? 'Today' : esc(fmtDate(foodDay))}</b><button class="icon" data-a="day" data-d="1" aria-label="Next day" ${foodDay >= dkey() ? 'disabled' : ''}>›</button></div>
  <section class="card food-sum">${ring(tot.kcal, t.kcal, r0(t.kcal - tot.kcal), 'kcal left')}
    <div class="grow"><p class="small muted">${r0(tot.kcal)} eaten · target ${t.kcal}</p>${bar('Protein', tot.p, t.p, 'p')}${bar('Carbs', tot.c, t.c, 'c')}${bar('Fat', tot.f, t.f, 'f')}</div></section>
  <button class="card fridge" data-a="fridge"><b>What can I make?</b><span class="muted small">Photograph or describe your fridge — Claude builds a meal for the ${r0(Math.max(0, t.kcal - tot.kcal))} kcal and ${r0(Math.max(0, t.p - tot.p))} g protein you have left.</span></button>
  ${meals.map(m => { const es = log.filter(e => e.meal === m), mt = es.reduce((a, e) => a + e.kcal, 0);
    return `<section class="card meal"><div class="hrow"><h3>${m}</h3><span class="muted small">${r0(mt)} kcal</span></div>
    ${es.map(e => `<button class="entry" data-a="entry" data-id="${e.id}"><span>${esc(e.name)}<small>${esc(e.qty || '')}</small></span><span class="muted">${r0(e.kcal)}<small>P ${r0(e.p)} · C ${r0(e.c)} · F ${r0(e.f)}</small></span></button>`).join('')}
    <button class="btn ghost sm" data-a="addFood" data-m="${m}">+ Add food</button></section>`; }).join('')}`;
}

function vBody() {
  const t = targets(), tr = trendSeries(), ib = inbodyStatus();
  const w = [...S.weights].sort((a, b) => a.date < b.date ? -1 : 1).filter(x => x.date >= addDays(dkey(), -90));
  const trPts = tr.filter(x => x.date >= (w[0] ? w[0].date : dkey())).map(x => ({x: x.date, y: x.trend}));
  const last7 = tr.slice(-8), rate = last7.length > 7 ? r1((last7[7].trend - last7[0].trend)) : null;
  const scans = [...S.inbody].sort((a, b) => a.date < b.date ? 1 : -1);
  const td = S.tdee;
  return `<header class="top"><h1>Body</h1></header>
  <section class="card"><div class="hrow"><h3>Weight trend</h3><span class="muted small">${tr.length ? r1(tr[tr.length - 1].trend) + ' kg' : ''}${rate != null ? ' · ' + (rate > 0 ? '+' : '') + rate + ' kg/wk' : ''}</span></div>
    ${lineChart(w.map(x => ({x: x.date, y: x.kg})), trPts)}<p class="small muted">Dots are daily weigh-ins, the line is your trend — the number that drives your calories.</p></section>
  <section class="card"><h3>Your targets</h3>
    <div class="kv"><span>Estimated maintenance</span><b>${t.tdee} kcal</b></div>
    <div class="kv"><span>Goal</span><b>${S.settings.goalRate === 0 ? 'Maintain' : (S.settings.goalRate > 0 ? '+' : '') + S.settings.goalRate + ' kg / week'}</b></div>
    <div class="kv"><span>Daily target</span><b>${t.kcal} kcal · P ${t.p} · C ${t.c} · F ${t.f}</b></div>
    <p class="small muted">${td && td.basis === 'data' ? `Recalculated on ${esc(fmtDate(td.at))} from ${td.days} logged days and your weight trend (${td.rate > 0 ? '+' : ''}${td.rate} kg/wk at ${td.avg} kcal).` : `Starting estimate. Herakles switches to your real data after about 10 days of food logging and 4+ weigh-ins in three weeks.`} Updates every Monday.</p>
    <button class="btn ghost sm" data-a="recalc">Recalculate now</button></section>
  <section class="card"><div class="hrow"><h3>InBody</h3><span class="muted small">${ib.days < 0 ? 'Overdue by ' + -ib.days + ' d' : 'Next scan ' + esc(fmtDate(ib.due))}</span></div>
    <p class="small muted">Every ${S.settings.inbodyDays} days · fasted, morning, before training. Post-workout scans read muscle high and fat low.</p>
    <button class="btn" data-a="inbodyForm">Enter scan results</button>
    <div class="scroll"><table class="tbl"><tr><th>Date</th><th>kg</th><th>Muscle</th><th>Fat</th><th>BF%</th><th>Visc.</th></tr>
    ${scans.map(s => `<tr data-a="scan" data-id="${s.id}"><td>${esc(fmtDate(s.date, {day:'numeric', month:'short', year:'2-digit'}))}</td><td>${esc(s.weight)}</td><td>${esc(s.smm)}</td><td>${esc(s.fat)}</td><td>${esc(s.bf)}</td><td>${esc(s.visc ?? '')}</td></tr>`).join('')}</table></div></section>`;
}

function vMore() {
  const k = apiKey();
  return `<header class="top"><h1>Settings</h1></header>
  <section class="card"><h3>Claude (AI features)</h3>
    <p class="small muted">Your key is saved only on this phone. It is never put in backups, never in the app's code, and is only sent to Anthropic when you use a photo or meal feature. Get one at console.anthropic.com.</p>
    <input id="keyIn" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${k ? 'Key saved (•••• ' + esc(k.slice(-4)) + ')' : 'sk-ant-…'}">
    <div class="row2"><button class="btn" data-a="saveKey">Save key</button>${k ? '<button class="btn ghost" data-a="clearKey">Remove key</button>' : ''}</div>
    <label class="lbl">Model<select data-set="model"><option value="claude-sonnet-5-5" ${S.settings.model === 'claude-sonnet-5-5' ? 'selected' : ''}>Sonnet 5.5 — best for photos</option><option value="claude-haiku-5-5" ${S.settings.model === 'claude-haiku-5-5' ? 'selected' : ''}>Haiku 5.5 — cheapest</option></select></label></section>
  <section class="card"><h3>Goal</h3>
    <label class="lbl">Rate<select data-set="goalRate" data-num="1">${[[-0.75, 'Lose 0.75 kg / week'], [-0.5, 'Lose 0.5 kg / week'], [-0.25, 'Lose 0.25 kg / week'], [0, 'Maintain'], [0.25, 'Gain 0.25 kg / week']].map(([v, l]) => `<option value="${v}" ${S.settings.goalRate === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label class="lbl">Protein (g)<input type="number" inputmode="numeric" data-set="protein" data-num="1" value="${S.settings.protein}"></label>
    <label class="lbl">Fat (g)<input type="number" inputmode="numeric" data-set="fat" data-num="1" value="${S.settings.fat}"></label>
    <label class="lbl">Starting maintenance (kcal)<input type="number" inputmode="numeric" data-set="startTdee" data-num="1" value="${S.settings.startTdee}"></label>
    <label class="lbl">InBody every (days)<input type="number" inputmode="numeric" data-set="inbodyDays" data-num="1" value="${S.settings.inbodyDays}"></label></section>
  <section class="card"><h3>Backup</h3><p class="small muted">Everything lives on this phone. Export a backup now and then (to Files or iCloud Drive) — it never contains your API key.</p>
    <div class="row2"><button class="btn" data-a="export">Export backup</button><label class="btn ghost">Restore<input type="file" accept="application/json,.json" data-file="import" hidden></label></div></section>
  <section class="card"><h3>Install on iPhone</h3><p class="small muted">In Safari: Share → Add to Home Screen. Open Herakles from the icon once while online; after that it works with no signal.</p></section>
  <p class="small muted center">Herakles ${VERSION}</p>`;
}

/* ---------- sheets ---------- */
let sheetT = 0;
function openSheet(html) { clearTimeout(sheetT); const s = $('#sheet'); s.querySelector('.sheet-body').innerHTML = html; s.hidden = false; requestAnimationFrame(() => s.classList.add('open')); }
function closeSheet() { const s = $('#sheet'); s.classList.remove('open'); clearTimeout(sheetT); sheetT = setTimeout(() => { s.hidden = true; s.querySelector('.sheet-body').innerHTML = ''; }, 200); }
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => t.hidden = true, 2600); }

function exInfoSheet(id, xi) {
  const e = EX[id]; if (!e) return;
  const a = S.active, plan = a && xi != null ? (a[pane] || a.tomas).exercises[xi]?.plan : null;
  const hist = []; S.sessions.slice().reverse().forEach(s => ['tomas', 'penny'].forEach(p => s[p] && s[p].exercises.filter(x => x.ex === id).forEach(x => hist.length < 8 && hist.push({date: s.date, p, sets: x.sets}))));
  const best = hist.flatMap(h => h.sets.map(s => ({...s, p: h.p}))).filter(s => s.p === (pane === 'penny' ? 'penny' : 'tomas')).reduce((b, s) => Math.max(b, e1rm(num(s.kg), num(s.reps))), 0);
  openSheet(`<h2>${esc(e.name)}</h2><p class="muted small">${esc(e.m)}</p>
    ${e.v ? `<a class="btn" href="${esc(YT(e.v))}" target="_blank" rel="noopener">▶ Watch Jeff Nippard's demo</a>` : `<a class="btn ghost" href="https://www.youtube.com/results?search_query=${encodeURIComponent(e.name + ' exercise form')}" target="_blank" rel="noopener">Search a demo on YouTube</a>`}
    <p>${esc(e.d)}</p>${plan && plan.next ? `<p class="card small"><b>Next step</b> when this feels easy and pain-free: ${esc(plan.next)}</p>` : ''}
    ${best ? `<p class="small">Best estimated 1-rep max: <b>${r1(best)} kg</b></p>` : ''}
    ${hist.length ? `<h3>Recent</h3>${hist.map(h => `<div class="kv small"><span>${esc(fmtDate(h.date))}${h.p === 'penny' ? ' · Penny' : ''}</span><b>${h.sets.map(s => esc(s.kg) + '×' + esc(s.reps)).join('  ')}</b></div>`).join('')}` : ''}
    ${a && xi != null ? `<button class="btn ghost" data-a="restNow" data-xi="${xi}">Start rest timer</button>` : ''}
    <button class="btn ghost" data-a="closeSheet">Close</button>`);
}
function librarySheet(pick, q = '') {
  const groups = {}; EXERCISES.filter(e => !q || e.name.toLowerCase().includes(q.toLowerCase())).forEach(e => (groups[e.m] = groups[e.m] || []).push(e));
  openSheet(`<h2>${pick ? 'Add exercise' : 'Exercise library'}</h2><input type="search" placeholder="Search" value="${esc(q)}" data-in="libq" data-pick="${pick ? 1 : ''}">
    <div id="libList">${Object.entries(groups).map(([m, es]) => `<h3 class="sec">${esc(m)}</h3>${es.map(e => `<button class="entry" data-a="${pick ? 'pickEx' : 'exInfo'}" data-ex="${e.id}"><span>${esc(e.name)}</span><span class="muted">${e.v ? '▶' : ''}</span></button>`).join('')}`).join('')}</div>`);
}
function addFoodSheet(meal, mode = 'saved', q = '') {
  const foods = S.foods.filter(f => !q || f.name.toLowerCase().includes(q.toLowerCase()));
  const tabs = `<div class="seg"><button class="${mode === 'saved' ? 'on' : ''}" data-a="addFood" data-m="${meal}" data-mode="saved">Saved</button><button class="${mode === 'quick' ? 'on' : ''}" data-a="addFood" data-m="${meal}" data-mode="quick">Quick add</button><button class="${mode === 'ai' ? 'on' : ''}" data-a="addFood" data-m="${meal}" data-mode="ai">Describe / photo</button></div>`;
  let body = '';
  if (mode === 'saved') body = `<input type="search" placeholder="Search saved foods" value="${esc(q)}" data-in="foodq" data-m="${meal}">
    ${foods.map(f => `<button class="entry" data-a="pickFood" data-id="${f.id}" data-m="${meal}"><span>${esc(f.name)}<small>per ${f.per === 1 ? '1 ' + esc(f.unit) : f.per + ' ' + esc(f.unit)}</small></span><span class="muted">${r0(f.kcal)}<small>P ${r1(f.p)}</small></span></button>`).join('')}`;
  if (mode === 'quick') body = `<label class="lbl">Name<input id="qN" placeholder="e.g. Dishoom black daal"></label>
    <div class="grid4"><label class="lbl">kcal<input id="qK" type="number" inputmode="decimal"></label><label class="lbl">Protein<input id="qP" type="number" inputmode="decimal"></label><label class="lbl">Carbs<input id="qC" type="number" inputmode="decimal"></label><label class="lbl">Fat<input id="qF" type="number" inputmode="decimal"></label></div>
    <label class="chkl"><input type="checkbox" id="qSave"> Save to my foods (per serving)</label><button class="btn" data-a="quickAdd" data-m="${meal}">Add</button>`;
  if (mode === 'ai') body = `<p class="small muted">Describe what you ate, add a photo, or both. Claude estimates the portions and macros — check them before adding.</p>
    <textarea id="aiTxt" rows="3" placeholder="e.g. Nando's half chicken, spicy rice, corn on the cob"></textarea>
    <label class="btn ghost">📷 Add a photo<input type="file" accept="image/*" data-file="mealPhoto" hidden></label><p id="aiPhotoName" class="small muted"></p>
    <button class="btn" data-a="aiMeal" data-m="${meal}">Estimate with Claude</button><div id="aiOut"></div>`;
  openSheet(`<h2>Add to ${esc(meal)}</h2>${tabs}${body}`);
}
let pendingPhoto = null;

/* ---------- actions ---------- */
const ACT = {
  tab: d => { tab = d.t; render(); window.scrollTo(0, 0); },
  closeSheet: () => closeSheet(),
  mode: d => { pane = d.m === 'duo' ? 'duo' : 'solo'; render(); },
  start: d => { unlockAudio(); if (S.active) return toast('Finish the current workout first'); startWorkout(d.k || null, !!d.duo); tab = 'train'; render(); },
  pane: d => { pane = d.p; render(); },
  finish: () => openSheet(`<h2>Finish workout?</h2><p class="muted">Only ticked sets are saved.</p><button class="btn" data-a="finishYes">Finish and save</button><button class="btn ghost" data-a="closeSheet">Keep going</button>`),
  finishYes: () => { closeSheet(); setTimeout(finishWorkout, 220); },
  cancelWorkout: () => openSheet(`<h2>Discard this workout?</h2><p class="muted">Nothing from this session will be saved.</p><button class="btn danger" data-a="cancelYes">Discard</button><button class="btn ghost" data-a="closeSheet">Keep it</button>`),
  cancelYes: () => { S.active = null; save(); wakeLock(false); stopRestTick(); closeSheet(); render(); },
  tick: d => {
    unlockAudio();
    const part = S.active[pane] || S.active.tomas, x = part.exercises[+d.xi], s = x.sets[+d.si];
    if (!s.done) { if (s.kg === '' && s.prevKg != null) s.kg = s.prevKg; if (s.reps === '' && s.prevReps != null) s.reps = s.prevReps;
      if (s.reps === '' ) return toast('Enter the reps first'); }
    s.done = !s.done; save(); render();
    if (s.done) { const rest = x.plan ? x.plan.rest : 90; startRest(rest); }
  },
  restNow: d => { closeSheet(); const part = S.active[pane] || S.active.tomas, x = part.exercises[+d.xi]; startRest(x.plan && x.plan.rest ? x.plan.rest : 90); },
  addSet: d => { const x = (S.active[pane] || S.active.tomas).exercises[+d.xi], l = x.sets[x.sets.length - 1]; x.sets.push({kg: l ? l.kg : '', reps: '', prevKg: null, prevReps: null, done: false}); save(); render(); },
  delSet: d => { const x = (S.active[pane] || S.active.tomas).exercises[+d.xi]; if (x.sets.length > 1) x.sets.pop(); save(); render(); },
  exMenu: d => openSheet(`<h2>${esc(EX[(S.active[pane] || S.active.tomas).exercises[+d.xi].ex].name)}</h2><button class="btn ghost" data-a="exInfo" data-ex="${(S.active[pane] || S.active.tomas).exercises[+d.xi].ex}" data-xi="${d.xi}">How to do it</button><button class="btn ghost" data-a="moveEx" data-xi="${d.xi}" data-dir="-1">Move up</button><button class="btn ghost" data-a="moveEx" data-xi="${d.xi}" data-dir="1">Move down</button><button class="btn danger ghost" data-a="removeEx" data-xi="${d.xi}">Remove exercise</button>`),
  moveEx: d => { const ex = (S.active[pane] || S.active.tomas).exercises, i = +d.xi, j = i + +d.dir; if (j >= 0 && j < ex.length) [ex[i], ex[j]] = [ex[j], ex[i]]; save(); closeSheet(); render(); },
  removeEx: d => { (S.active[pane] || S.active.tomas).exercises.splice(+d.xi, 1); save(); closeSheet(); render(); },
  exInfo: d => exInfoSheet(d.ex, d.xi != null ? +d.xi : null),
  library: d => librarySheet(!!d.pick),
  pickEx: d => { const person = pane === 'penny' ? 'penny' : 'tomas', prev = lastSets(person, d.ex);
    (S.active[pane] || S.active.tomas).exercises.push({ex: d.ex, plan: {rest: 90}, sets: [0, 1].map(i => { const p = prev && (prev[i] || prev[prev.length - 1]); return {kg: p ? p.kg : '', reps: '', prevKg: p ? p.kg : null, prevReps: p ? p.reps : null, done: false}; })});
    save(); closeSheet(); render(); setTimeout(() => window.scrollTo(0, document.body.scrollHeight), 50); },
  session: d => { const s = S.sessions.find(x => x.id === d.id); if (!s) return;
    const part = p => s[p] ? `<h3>${p === 'penny' ? 'Penny' : 'Tomas'}</h3>${s[p].exercises.map(x => `<div class="kv small"><span>${esc(EX[x.ex] ? EX[x.ex].name : x.ex)}</span><b>${x.sets.map(t => esc(t.kg) + '×' + esc(t.reps)).join('  ')}</b></div>`).join('')}` : '';
    openSheet(`<h2>${esc(s.tomas.name || 'Workout')}</h2><p class="muted">${esc(fmtDate(s.date, {weekday:'long', day:'numeric', month:'long'}))} · ${mmss((s.end - s.start) / 1000)}</p>${part('tomas')}${part('penny')}
      <button class="btn danger ghost" data-a="delSession" data-id="${s.id}">Delete workout</button><button class="btn ghost" data-a="closeSheet">Close</button>`); },
  delSession: d => { S.sessions = S.sessions.filter(x => x.id !== d.id); save(); closeSheet(); render(); },
  logWeight: () => { const v = num($('#wIn').value); if (v < 30 || v > 250) return toast('Enter your weight in kg'); const k = dkey();
    S.weights = S.weights.filter(w => w.date !== k).concat({date: k, kg: r1(v)}); save(); toast('Weight saved'); render(); },
  day: d => { const n = addDays(foodDay, +d.d); if (n <= dkey()) { foodDay = n; render(); } },
  addFood: d => addFoodSheet(d.m, d.mode || 'saved'),
  pickFood: d => { const f = S.foods.find(x => x.id === d.id);
    openSheet(`<h2>${esc(f.name)}</h2><label class="lbl">Amount (${f.per === 1 ? esc(f.unit) + 's' : esc(f.unit)})<input id="amt" type="number" inputmode="decimal" value="${f.per === 1 ? 1 : f.per}"></label>
      <p class="small muted">Per ${f.per === 1 ? '1 ' + esc(f.unit) : f.per + ' ' + esc(f.unit)}: ${r0(f.kcal)} kcal · P ${r1(f.p)} · C ${r1(f.c)} · F ${r1(f.f)}</p>
      <button class="btn" data-a="addPicked" data-id="${f.id}" data-m="${d.m}">Add</button><button class="btn ghost danger" data-a="delFood" data-id="${f.id}">Delete from saved foods</button>`); },
  addPicked: d => { const f = S.foods.find(x => x.id === d.id), a = num($('#amt').value), m = a / f.per; if (!a) return;
    addEntry({meal: d.m, name: f.name, qty: a + (f.per === 1 ? ' ' + f.unit + (a !== 1 ? 's' : '') : ' ' + f.unit), kcal: f.kcal * m, p: f.p * m, c: f.c * m, f: f.f * m}); },
  delFood: d => { S.foods = S.foods.filter(x => x.id !== d.id); save(); closeSheet(); },
  quickAdd: d => { const n = $('#qN').value.trim() || 'Quick add', e = {meal: d.m, name: n, qty: '', kcal: num($('#qK').value), p: num($('#qP').value), c: num($('#qC').value), f: num($('#qF').value)};
    if (!e.kcal) return toast('Enter the calories');
    if ($('#qSave').checked) S.foods.unshift({id: uid(), name: n, per: 1, unit: 'serving', kcal: e.kcal, p: e.p, c: e.c, f: e.f});
    addEntry(e); },
  entry: d => { const e = (S.log[foodDay] || []).find(x => x.id === d.id);
    openSheet(`<h2>${esc(e.name)}</h2><p class="muted">${esc(e.qty || '')} · ${r0(e.kcal)} kcal · P ${r0(e.p)} · C ${r0(e.c)} · F ${r0(e.f)}</p>
      <button class="btn ghost" data-a="saveEntryFood" data-id="${e.id}">Save to my foods</button><button class="btn danger ghost" data-a="delEntry" data-id="${e.id}">Delete</button><button class="btn ghost" data-a="closeSheet">Close</button>`); },
  saveEntryFood: d => { const e = (S.log[foodDay] || []).find(x => x.id === d.id); S.foods.unshift({id: uid(), name: e.name, per: 1, unit: 'serving', kcal: r0(e.kcal), p: r1(e.p), c: r1(e.c), f: r1(e.f)}); save(); closeSheet(); toast('Saved to your foods'); },
  delEntry: d => { S.log[foodDay] = (S.log[foodDay] || []).filter(x => x.id !== d.id); save(); closeSheet(); render(); },
  aiMeal: async d => {
    if (aiBusy) return; const txt = $('#aiTxt').value.trim(); if (!txt && !pendingPhoto) return toast('Describe the meal or add a photo');
    const out = $('#aiOut'); aiBusy = true; out.innerHTML = '<p class="muted">Asking Claude…</p>';
    try {
      const content = []; if (pendingPhoto) content.push({type: 'image', source: {type: 'base64', media_type: 'image/jpeg', data: pendingPhoto}});
      content.push({type: 'text', text: 'Meal: ' + (txt || '(see photo)') + '\nEstimate each item.'});
      const r = await askClaude(content, 'You are a nutrition estimator for a UK user. Identify each food item and a realistic portion. Reply ONLY with JSON: {"items":[{"name":string,"portion":string,"kcal":number,"p":number,"c":number,"f":number}]} (p, c, f in grams). Be realistic about restaurant portions and cooking oil.');
      window._aiItems = (r.items || []).map(i => ({...i, kcal: num(i.kcal), p: num(i.p), c: num(i.c), f: num(i.f)}));
      out.innerHTML = window._aiItems.map((i, n) => `<label class="entry chkrow"><input type="checkbox" checked data-aii="${n}"><span>${esc(i.name)}<small>${esc(i.portion)}</small></span><span class="muted">${r0(i.kcal)}<small>P ${r0(i.p)} · C ${r0(i.c)} · F ${r0(i.f)}</small></span></label>`).join('')
        + `<button class="btn" data-a="aiAdd" data-m="${d.m}">Add ticked items</button>`;
    } catch (e) { out.innerHTML = `<p class="err">${esc(aiError(e))}</p>`; }
    aiBusy = false;
  },
  aiAdd: d => { document.querySelectorAll('[data-aii]').forEach(cb => { if (cb.checked) { const i = window._aiItems[+cb.dataset.aii]; pushEntry({meal: d.m, name: i.name, qty: i.portion, kcal: i.kcal, p: i.p, c: i.c, f: i.f}); } });
    pendingPhoto = null; save(); closeSheet(); render(); toast('Added'); },
  fridge: () => { pendingPhoto = null; const t = targets(), tot = dayTotals(dkey());
    openSheet(`<h2>What can I make?</h2><p class="small muted">${r0(Math.max(0, t.kcal - tot.kcal))} kcal and ${r0(Math.max(0, t.p - tot.p))} g protein left today.</p>
      <label class="lbl">Which meal<select id="frMeal"><option>Breakfast</option><option>Lunch</option><option selected>Dinner</option><option>Snacks</option></select></label>
      <textarea id="frTxt" rows="3" placeholder="e.g. eggs, half a pack of chicken thighs, spinach, feta, rice, lemons"></textarea>
      <label class="btn ghost">📷 Photograph the fridge<input type="file" accept="image/*" data-file="fridgePhoto" hidden></label><p id="aiPhotoName" class="small muted"></p>
      <button class="btn" data-a="fridgeGo">Suggest meals</button><div id="aiOut"></div>`); },
  fridgeGo: async () => {
    if (aiBusy) return; const txt = $('#frTxt').value.trim(); if (!txt && !pendingPhoto) return toast('Describe your fridge or add a photo');
    const t = targets(), tot = dayTotals(dkey()), meal = $('#frMeal').value, out = $('#aiOut');
    const kc = r0(Math.max(300, t.kcal - tot.kcal)), pr = r0(Math.max(20, t.p - tot.p));
    aiBusy = true; out.innerHTML = '<p class="muted">Claude is looking in your fridge…</p>';
    try {
      const content = []; if (pendingPhoto) content.push({type: 'image', source: {type: 'base64', media_type: 'image/jpeg', data: pendingPhoto}});
      content.push({type: 'text', text: `Ingredients available: ${txt || '(see photo)'}\nMeal: ${meal}. Calories left today: ${kc} kcal. Protein still needed: ${pr} g.\nSuggest 2 meals for one person using mainly these ingredients plus basic pantry items (oil, salt, spices).`});
      const r = await askClaude(content, 'You are a practical, Mediterranean-leaning home cook and nutrition coach for a man cutting fat while keeping muscle. Prioritise protein, keep each meal at or under the calories left, and make it genuinely tasty and quick. Reply ONLY with JSON: {"meals":[{"name":string,"minutes":number,"kcal":number,"p":number,"c":number,"f":number,"ingredients":[string],"steps":[string]}]}', 2500);
      window._meals = r.meals || [];
      out.innerHTML = window._meals.map((m, n) => `<div class="card recipe"><div class="hrow"><h3>${esc(m.name)}</h3><span class="muted small">${esc(m.minutes)} min</span></div>
        <p class="small"><b>${r0(num(m.kcal))} kcal</b> · P ${r0(num(m.p))} · C ${r0(num(m.c))} · F ${r0(num(m.f))}</p>
        <ul class="small">${(m.ingredients || []).map(i => `<li>${esc(i)}</li>`).join('')}</ul><ol class="small">${(m.steps || []).map(i => `<li>${esc(i)}</li>`).join('')}</ol>
        <button class="btn sm" data-a="logMealIdea" data-n="${n}" data-m="${esc(meal)}">Log this meal</button></div>`).join('');
    } catch (e) { out.innerHTML = `<p class="err">${esc(aiError(e))}</p>`; }
    aiBusy = false;
  },
  logMealIdea: d => { const m = window._meals[+d.n]; foodDay = dkey(); addEntry({meal: d.m, name: m.name, qty: '1 portion', kcal: num(m.kcal), p: num(m.p), c: num(m.c), f: num(m.f)}); },
  recalc: () => { ensureWeeklyTdee(true); render(); toast('Targets updated'); },
  inbodyForm: () => openSheet(`<h2>InBody results</h2><p class="small muted">Only enter a scan taken fasted, in the morning, before training.</p>
    <label class="lbl">Date<input id="ibD" type="date" value="${dkey()}"></label>
    <div class="grid2">${[['ibW', 'Weight (kg)'], ['ibM', 'Skeletal muscle (kg)'], ['ibF', 'Body fat mass (kg)'], ['ibB', 'Body fat %'], ['ibV', 'Visceral fat (cm²)'], ['ibR', 'BMR (kcal)']].map(([id, l]) => `<label class="lbl">${l}<input id="${id}" type="number" inputmode="decimal" step="0.1"></label>`).join('')}</div>
    <label class="lbl">Note<input id="ibN" placeholder="optional"></label><button class="btn" data-a="inbodySave">Save scan</button>`),
  inbodySave: () => { const s = {id: uid(), date: $('#ibD').value || dkey(), weight: num($('#ibW').value), smm: num($('#ibM').value), fat: num($('#ibF').value), bf: num($('#ibB').value), visc: num($('#ibV').value) || null, bmr: num($('#ibR').value) || null, note: $('#ibN').value.trim()};
    if (!s.weight || !s.smm) return toast('Weight and muscle are required');
    S.inbody.push(s); if (!S.weights.find(w => w.date === s.date)) S.weights.push({date: s.date, kg: s.weight});
    save(); closeSheet(); render();
    const prev = [...S.inbody].sort((a, b) => a.date < b.date ? -1 : 1).filter(x => x.date < s.date).pop();
    if (prev) openSheet(`<h2>Since ${esc(fmtDate(prev.date))}</h2>${[['Weight', 'weight', 'kg'], ['Muscle', 'smm', 'kg'], ['Fat mass', 'fat', 'kg'], ['Body fat', 'bf', '%']].map(([l, k, u]) => { const dv = r1(s[k] - prev[k]); return `<div class="kv"><span>${l}</span><b>${s[k]} ${u} <span class="${(k === 'smm' ? dv >= 0 : dv <= 0) ? 'good' : 'bad'}">(${dv > 0 ? '+' : ''}${dv})</span></b></div>`; }).join('')}<button class="btn" data-a="closeSheet">Done</button>`);
  },
  scan: d => { const s = S.inbody.find(x => x.id === d.id); openSheet(`<h2>Scan · ${esc(fmtDate(s.date))}</h2>${[['Weight', s.weight, 'kg'], ['Skeletal muscle', s.smm, 'kg'], ['Fat mass', s.fat, 'kg'], ['Body fat', s.bf, '%'], ['Visceral fat', s.visc, 'cm²'], ['BMR', s.bmr, 'kcal']].map(([l, v, u]) => v ? `<div class="kv"><span>${l}</span><b>${esc(v)} ${u}</b></div>` : '').join('')}${s.note ? `<p class="muted">${esc(s.note)}</p>` : ''}<button class="btn danger ghost" data-a="delScan" data-id="${s.id}">Delete scan</button>`); },
  delScan: d => { S.inbody = S.inbody.filter(x => x.id !== d.id); save(); closeSheet(); render(); },
  saveKey: () => { const v = $('#keyIn').value.trim(); if (!/^sk-ant-/.test(v)) return toast('That doesn\'t look like an Anthropic key'); try { localStorage.setItem(KEY_STORE, v); } catch {} $('#keyIn').value = ''; toast('Key saved on this phone'); render(); },
  clearKey: () => { try { localStorage.removeItem(KEY_STORE); } catch {} toast('Key removed'); render(); },
  export: async () => {
    const data = JSON.stringify({...S, active: null, exportedAt: new Date().toISOString(), app: 'herakles'}); // API key is stored separately and never included
    const file = new File([data], `herakles-backup-${dkey()}.json`, {type: 'application/json'});
    try { if (navigator.canShare && navigator.canShare({files: [file]})) { await navigator.share({files: [file], title: 'Herakles backup'}); return; } } catch (e) { if (e.name === 'AbortError') return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  },
  pennyReport: () => pennyReportSheet(),
  reportMonth: d => pennyReportSheet(d.mo),
  shareReport: async () => { const t = $('#repTxt').value; try { if (navigator.share) { await navigator.share({text: t}); } else { await navigator.clipboard.writeText(t); toast('Copied'); } } catch {} S.pennyReports[$('#repTxt').dataset.mo] = dkey(); save(); },
  copyReport: async () => { try { await navigator.clipboard.writeText($('#repTxt').value); toast('Copied'); } catch { toast('Select the text and copy it'); } },
};
function pushEntry(e) { (S.log[foodDay] = S.log[foodDay] || []).push({id: uid(), ...e}); }
function addEntry(e) { pushEntry(e); save(); closeSheet(); render(); toast('Added'); }

/* ---------- Penny's monthly report ---------- */
function pennyReportSheet(mo) {
  const now = dkey(); mo = mo || (parseD(now).getDate() <= 7 ? addDays(now.slice(0, 7) + '-01', -1).slice(0, 7) : now.slice(0, 7));
  const ss = S.sessions.filter(s => s.penny && s.date.startsWith(mo));
  const label = parseD(mo + '-01').toLocaleDateString('en-GB', {month: 'long', year: 'numeric'});
  const prevMo = addDays(mo + '-01', -1).slice(0, 7), nextMo = addDays(mo + '-28', 7).slice(0, 7);
  let txt;
  if (!ss.length) txt = `No duo sessions logged in ${label} yet.`;
  else {
    const mins = ss.reduce((a, s) => a + (s.end - s.start) / 60000, 0);
    const vol = ss.reduce((a, s) => a + s.penny.exercises.reduce((b, x) => b + x.sets.reduce((c, t) => c + num(t.kg) * num(t.reps), 0), 0), 0);
    const per = {};
    ss.forEach(s => s.penny.exercises.forEach(x => { const best = x.sets.reduce((b, t) => num(t.kg) > num(b.kg) || (num(t.kg) === num(b.kg) && num(t.reps) > num(b.reps)) ? t : b, x.sets[0]);
      (per[x.ex] = per[x.ex] || []).push({date: s.date, best}); }));
    const lines = Object.entries(per).map(([ex, arr]) => { const a = arr[0].best, b = arr[arr.length - 1].best, n = EX[ex] ? EX[ex].name : ex;
      if (arr.length < 2) return `• ${n}: ${a.kg} kg × ${a.reps}`;
      const dk = r1(num(b.kg) - num(a.kg)), dr = num(b.reps) - num(a.reps);
      return `• ${n}: ${a.kg} kg × ${a.reps} → ${b.kg} kg × ${b.reps}${dk > 0 ? `  (+${dk} kg)` : dk === 0 && dr > 0 ? `  (+${dr} reps)` : ''}`; });
    const ups = Object.values(per).filter(arr => arr.length > 1 && e1rm(num(arr[arr.length - 1].best.kg), num(arr[arr.length - 1].best.reps)) > e1rm(num(arr[0].best.kg), num(arr[0].best.reps))).length;
    txt = `Penny's ${label} in the gym 💪\n\n${ss.length} sessions together · ${mins < 90 ? r0(mins) + ' min' : r0(mins / 60 * 10) / 10 + ' hours'} training · ${r0(vol).toLocaleString('en-GB')} kg lifted in total\nStronger on ${ups} of ${Object.keys(per).length} exercises.\n\n${lines.join('\n')}\n\nProud of you. Same again next month — Herakles`;
  }
  openSheet(`<h2>Penny's report</h2><div class="daynav"><button class="icon" data-a="reportMonth" data-mo="${prevMo}">‹</button><b>${esc(label)}</b><button class="icon" data-a="reportMonth" data-mo="${nextMo}" ${nextMo > now.slice(0, 7) ? 'disabled' : ''}>›</button></div>
    <textarea id="repTxt" data-mo="${mo}" rows="14">${esc(txt)}</textarea>
    <div class="row2"><button class="btn" data-a="shareReport">Send to Penny</button><button class="btn ghost" data-a="copyReport">Copy</button></div>`);
}

/* ---------- render + events ---------- */
function render() {
  const v = $('#view');
  v.innerHTML = tab === 'today' ? vToday() : tab === 'train' ? vTrain() : tab === 'food' ? vFood() : tab === 'body' ? vBody() : vMore();
  document.querySelectorAll('.tabbar button').forEach(b => b.classList.toggle('on', b.dataset.t === tab));
  if (S.active && S.active.rest) runRestTick();
}
document.addEventListener('click', e => {
  const el = e.target.closest('[data-a]'); if (!el) return;
  if (el.closest('.sheet') && el === $('#sheet')) return;
  const fn = ACT[el.dataset.a]; if (fn) { e.preventDefault(); fn({...el.dataset}, el); }
});
$('#rest').addEventListener('click', e => {
  const b = e.target.closest('[data-rest]'); if (!b || !S.active || !S.active.rest) return;
  if (b.dataset.rest === 'skip') { S.active.rest = null; save(); $('#rest').hidden = true; stopRestTick(); return; }
  const d = +b.dataset.rest * 1000; S.active.rest.endAt += d; S.active.rest.total = Math.max(1, S.active.rest.total + d / 1000); save(); runRestTick();
});
$('#sheet').addEventListener('click', e => { if (e.target.id === 'sheet') closeSheet(); });
document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.in === 'kg' || t.dataset.in === 'reps') { const s = (S.active[pane] || S.active.tomas).exercises[+t.dataset.xi].sets[+t.dataset.si]; s[t.dataset.in] = t.value; save(); }
  if (t.dataset.in === 'libq') { clearTimeout(t._t); t._t = setTimeout(() => { librarySheet(!!t.dataset.pick, t.value); const n = document.querySelector('[data-in="libq"]'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 200); }
  if (t.dataset.in === 'foodq') { clearTimeout(t._t); t._t = setTimeout(() => { addFoodSheet(t.dataset.m, 'saved', t.value); const n = document.querySelector('[data-in="foodq"]'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 200); }
});
document.addEventListener('change', async e => {
  const t = e.target;
  if (t.dataset.set) { S.settings[t.dataset.set] = t.dataset.num ? num(t.value) : t.value; if (['startTdee', 'goalRate', 'protein', 'fat'].includes(t.dataset.set)) { if (t.dataset.set === 'startTdee') S.tdee = null; ensureWeeklyTdee(true); } save(); toast('Saved'); }
  if (t.dataset.file === 'mealPhoto' || t.dataset.file === 'fridgePhoto') { const f = t.files[0]; if (!f) return; try { pendingPhoto = await imageToBase64(f); $('#aiPhotoName').textContent = 'Photo added ✓'; } catch { toast('Could not read that photo'); } }
  if (t.dataset.file === 'import') { const f = t.files[0]; if (!f) return; try { const d = JSON.parse(await f.text()); if (d.app !== 'herakles') throw 0; delete d.exportedAt; delete d.app; S = {...defaults(), ...d, settings: {...defaults().settings, ...d.settings}}; save(); toast('Backup restored'); render(); } catch { toast('That isn\'t a Herakles backup'); } }
});
window.addEventListener('online', () => document.body.classList.remove('offline'));
window.addEventListener('offline', () => document.body.classList.add('offline'));
if (!navigator.onLine) document.body.classList.add('offline');

render();
if (S.active) { wakeLock(true); runRestTick(); }
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}
