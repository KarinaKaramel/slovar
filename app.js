'use strict';
/* словарь. — уроки, интервальное повторение, тесты. Данные: data.js (собирается из src/*.txt) */
const W = window.WORDS, E = window.ETYM;
const AC = '́', VOW = 'аеёиоуыэюяАЕЁИОУЫЭЮЯ';
const BASE_LESSONS = 16;                       // уроки, пройденные до сайта (исходная шпаргалка)
const NL = Math.max(Math.ceil(W.length / 3), Math.ceil(E.length / 2));
const NW = Math.ceil(W.length / 3);            // уроки с новыми словами
const INTERVALS = [0, 1, 3, 7, 14, 30, 60];   // дни до следующего повторения по «коробкам»
const KEY = 'slovar-v3';
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const bare = s => s.replace(new RegExp(AC, 'g'), '');
const today = () => { const d = new Date(); return Math.floor((d - d.getTimezoneOffset() * 6e4) / 864e5); };
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = (a, n) => shuffle(a).slice(0, n);
const plural = (n, a, b, c) => { const m = n % 10, h = n % 100; return n + ' ' + (m === 1 && h !== 11 ? a : m >= 2 && m <= 4 && (h < 10 || h >= 20) ? b : c); };

/* ---------- состояние ---------- */
let S;
try { S = JSON.parse(localStorage.getItem(KEY)); } catch (e) { S = null; }
const fresh = () => ({ v: 3, done: [], cur: 0, deck: {}, tests: [], lastBig: null, start: today(), resetAt: Date.now() });
if (!S || S.v !== 3) S = fresh();
function addXP(n) { S.xp = (S.xp || 0) + n; S.days = S.days || []; if (!S.days.includes(today())) S.days.push(today()); }
function streak() { const d = new Set(S.days || []); let n = 0, t = today(); if (!d.has(t)) t--; while (d.has(t)) { n++; t--; } return n; }
function save() { S.u = Date.now(); try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} syncSoon(); }

/* ---------- уроки ---------- */
function lessonItems(i) {
  const words = i < NW ? W.slice(i * 3, i * 3 + 3).map((x, k) => i * 3 + k) : reviewWordsFor(i);
  const etym = E.slice(i * 2, i * 2 + 2).map((x, k) => i * 2 + k);
  return { words, etym, review: i >= NW };
}
function reviewWordsFor(i) { // после того как новые слова закончились — повторяем пройденные
  const n = W.length; return [ (i * 37) % n, (i * 53 + 11) % n, (i * 71 + 23) % n ];
}
function lessonIds(i) { const L = lessonItems(i); return [...(L.review ? [] : L.words.map(x => 'w' + x)), ...L.etym.map(x => 'e' + x)]; }
const lessonTitle = i => 'Урок ' + (i + 1);

/* ---------- элементы ---------- */
function item(id) { return id[0] === 'w' ? { t: 'w', i: +id.slice(1), d: W[+id.slice(1)] } : { t: 'e', i: +id.slice(1), d: E[+id.slice(1)] }; }
const exampleHTML = ex => esc(ex).replace(/\*(.+?)\*/g, '<mark>$1</mark>');
const exampleBlank = ex => esc(ex).replace(/\*(.+?)\*/g, '<b>_____</b>');
function studiedIds() { return Object.keys(S.deck); }
function dueIds() { const t = today(); return studiedIds().filter(id => S.deck[id].d <= t); }
function grade(id, ok) {
  const c = S.deck[id] || { b: 0, d: today() };
  c.b = ok ? Math.min(c.b + 1, INTERVALS.length - 1) : 1;
  c.d = today() + (ok ? INTERVALS[c.b] : 1); c.u = Date.now();
  S.deck[id] = c;
}
function counts() {
  const ids = studiedIds();
  return { w: ids.filter(x => x[0] === 'w').length, e: ids.filter(x => x[0] === 'e').length };
}

/* ---------- генераторы вопросов ---------- */
function stressVariants(word) {
  const w = word.split(' ')[0], b = bare(w);
  if (b.includes('ё')) return null;
  const pos = [...b].map((c, i) => VOW.includes(c) ? i : -1).filter(i => i >= 0);
  if (pos.length < 2) return null;
  const right = w.indexOf(AC) - 1; if (right < 0) return null;
  const rest = word.slice(w.length);
  const mk = p => b.slice(0, p + 1) + AC + b.slice(p + 1) + bare(rest);
  const others = pick(pos.filter(p => p !== right), 3).map(mk);
  return { right: mk(right), opts: shuffle([mk(right), ...others]) };
}
function makeQuestion(id, forceType) {
  const it = item(id), d = it.d;
  if (it.t === 'w') {
    const pool = W.map((_, k) => k).filter(k => k !== it.i);
    const others = pick(pool, 3).map(k => W[k]);
    const types = ['meaning', 'word', 'blank'];
    if (stressVariants(d.w)) types.push('stress');
    const type = forceType && types.includes(forceType) ? forceType : types[Math.random() * types.length | 0];
    if (type === 'meaning') return { id, kind: 'Значение', q: `<div class="big">${esc(d.w)}</div>Что это значит?`, opts: shuffle([d.m, ...others.map(o => o.m)]), right: d.m, after: d.n };
    if (type === 'word') return { id, kind: 'Слово по значению', q: `<div class="big" style="font-size:19px">${esc(d.m)}</div>Какое это слово?`, opts: shuffle([d.w, ...others.map(o => o.w)]), right: d.w, after: d.n };
    if (type === 'blank') return { id, kind: 'Вставь слово', q: `<div class="example">${exampleBlank(d.ex)}</div><p>Какое слово пропущено? (в тексте — в нужной форме)</p>`, opts: shuffle([d.w, ...others.map(o => o.w)]), right: d.w, after: exampleHTML(d.ex), html: true };
    const sv = stressVariants(d.w);
    return { id, kind: 'Ударение', q: `<div class="big">${esc(bare(d.w))}</div>Где ударение?`, opts: sv.opts, right: sv.right, after: d.n };
  }
  const pool = E.map((_, k) => k).filter(k => k !== it.i);
  const others = pick(pool, 3).map(k => E[k]);
  const types = ['src', 'orig', 'word', 'status'];
  const type = forceType && types.includes(forceType) ? forceType : types[Math.random() * types.length | 0];
  const vague = x => /^Происхождение спорно/.test(x.src);
  if (type === 'src' && !vague(d)) { const alt = pick(pool.filter(k => !vague(E[k])), 3).map(k => E[k].src); return { id, kind: 'Происхождение', q: `<div class="big">${esc(d.w)}</div>Откуда пришло слово?`, opts: shuffle([d.src, ...alt]), right: d.src, after: d.story }; }
  if (type === 'orig' && d.orig !== '—') { const alt = pick(pool.filter(k => E[k].orig !== '—' && E[k].orig !== d.orig), 3).map(k => E[k].orig); return { id, kind: 'Первоначальный смысл', q: `<div class="big">${esc(d.w)}</div>Что слово значило изначально?`, opts: shuffle([d.orig, ...alt]), right: d.orig, after: d.story }; }
  if (type === 'status') return { id, kind: 'Факт или версия?', q: `<div class="big">${esc(d.w)}</div><p class="muted">${esc(d.src)}</p>Это надёжно установленная этимология или спорная?`, opts: ['Надёжно установлена', 'Спорная, есть несколько версий'], right: d.disputed ? 'Спорная, есть несколько версий' : 'Надёжно установлена', after: d.disputed ? (d.note || d.story) : d.story, keepOrder: true };
  return { id, kind: 'Слово по истории', q: `<div class="example">${esc(d.story)}</div><p>О каком слове речь?</p>`, opts: shuffle([d.w, ...others.map(o => o.w)]), right: d.w, after: d.src };
}
function fixOpts(q) { if (!q.opts.includes(q.right)) q.opts[0] = q.right; if (!q.keepOrder) q.opts = shuffle(q.opts); return q; }

/* ---------- раннер теста ---------- */
let Q = null;
function runQuiz(ids, title, opts = {}) {
  if (!ids.length) { $('#app').innerHTML = `<div class="card"><h3>Пока нечего проверять</h3><p class="muted">Пройди хотя бы один урок — и слова появятся здесь.</p><button data-go="lesson">К уроку</button></div>`; wire(); return; }
  Q = { list: ids.map(id => fixOpts(makeQuestion(id, opts.type))), i: 0, score: 0, title, srs: !!opts.srs, mode: opts.mode || title, back: opts.back || 'quiz', wrong: [] };
  askQ();
}
function askQ() {
  const q = Q.list[Q.i], n = Q.list.length;
  $('#app').innerHTML = `<div class="card">
    <div class="row" style="border:0;padding:0"><span class="eyebrow">${esc(Q.title)} · ${Q.i + 1} / ${n}</span><span class="tag">${esc(q.kind)}</span></div>
    <div class="progress" style="margin:12px 0 16px"><span style="width:${Q.i / n * 100}%"></span></div>
    ${q.q}
    <div id="opts">${q.opts.map((o, k) => `<button class="option" data-k="${k}">${esc(o)}</button>`).join('')}</div>
    <div id="fb"></div></div>
    <div class="actions noprint"><button class="ghost" data-go="${Q.back}">Прервать</button></div>`;
  $$('#opts .option').forEach(b => b.onclick = () => answer(+b.dataset.k));
  wire();
}
function answer(k) {
  const q = Q.list[Q.i], ok = q.opts[k] === q.right;
  $$('#opts .option').forEach((b, j) => { b.disabled = true; if (q.opts[j] === q.right) b.classList.add('good'); else if (j === k) b.classList.add('bad'); });
  if (ok) { Q.score++; addXP(10); } else Q.wrong.push(q.id);
  if (Q.srs || S.deck[q.id]) grade(q.id, ok);
  save(); badge();
  const it = item(q.id);
  $('#fb').innerHTML = `<div class="fb"><b>${ok ? 'Верно.' : 'Не совсем.'}</b> ${it.t === 'w' ? esc(it.d.w) + ' — ' + esc(it.d.m) : esc(it.d.w) + ': ' + esc(it.d.src)}${q.after ? `<div class="muted" style="margin-top:6px">${q.html ? q.after : esc(q.after)}</div>` : ''}</div>
    ${it.t === 'w' && it.d.hk && !ok ? `<div class="fb" style="margin-top:6px">💡 ${esc(it.d.hk)}</div>` : ''}
    <div class="actions"><button id="next">${Q.i === Q.list.length - 1 ? 'Результат' : 'Дальше →'}</button></div>`;
  $('#next').onclick = () => { Q.i++; Q.i < Q.list.length ? askQ() : finishQ(); };
  $('#next').focus();
}
function finishQ() {
  const n = Q.list.length;
  S.tests.push({ date: new Date().toLocaleDateString('ru-RU'), mode: Q.mode, score: Q.score, total: n, t: Date.now() });
  if (n >= 20) S.lastBig = today();
  save(); badge();
  const wrong = [...new Set(Q.wrong)];
  $('#app').innerHTML = `<div class="card"><span class="tag">${esc(Q.title)}</span><h2 style="margin-top:12px">${Q.score} из ${n}</h2>
    <div class="progress"><span style="width:${Q.score / n * 100}%"></span></div>
    <p class="muted">${Q.score === n ? 'Безупречно.' : Q.score / n >= .7 ? 'Хороший результат. Ошибки вернутся на повторение завтра.' : 'Есть над чем поработать: слова с ошибками вернутся на повторение завтра.'}</p>
    ${wrong.length ? `<div class="label">Повторить</div>` + wrong.map(id => { const it = item(id); return `<div class="row"><b>${esc(it.d.w)}</b><span class="muted">${esc(it.t === 'w' ? it.d.m : it.d.orig)}</span></div>`; }).join('') : ''}
    <div class="actions">${wrong.length ? `<button id="redo">Прогнать ошибки ещё раз</button>` : ''}<button class="secondary" data-go="${Q.back}">Готово</button></div></div>`;
  if (wrong.length) $('#redo').onclick = () => runQuiz(wrong, 'Работа над ошибками', { back: Q.back });
  wire();
}


/* ---------- синхронизация через Google Drive (скрытая папка приложения) ---------- */
const GCLIENT = '541432233835-1siplrar98ubutkshremrm9nbcrmrasv.apps.googleusercontent.com';
const GSCOPE = 'https://www.googleapis.com/auth/drive.appdata openid email';
const GREDIRECT = location.origin + location.pathname;
const SYKEY = 'slovar.sync', GFILE = 'slovar-v3.json';
let SY = (() => { try { return JSON.parse(localStorage.getItem(SYKEY)) || {}; } catch (e) { return {}; } })();
let syState = '';
const sySave = () => { try { localStorage.setItem(SYKEY, JSON.stringify(SY)); } catch (e) {} };
const tokenOk = () => SY.token && SY.exp > Date.now() + 60e3;
function gLogin(silent) {
  const q = new URLSearchParams({ client_id: GCLIENT, redirect_uri: GREDIRECT, response_type: 'token', scope: GSCOPE, include_granted_scopes: 'true', state: 'slovar' });
  if (silent) { q.set('prompt', 'none'); if (SY.email) q.set('login_hint', SY.email); } else q.set('prompt', 'select_account');
  location.href = 'https://accounts.google.com/o/oauth2/v2/auth?' + q;
}
async function gfetch(url, opt = {}) {
  const r = await fetch(url, { ...opt, headers: { Authorization: 'Bearer ' + SY.token, ...(opt.headers || {}) } });
  if (!r.ok) { const e = new Error('HTTP ' + r.status); e.status = r.status; throw e; }
  return r;
}
async function gFind() {
  const r = await gfetch('https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=' + encodeURIComponent("name='" + GFILE + "'") + '&fields=files(id)&orderBy=modifiedTime desc');
  return (await r.json()).files?.[0]?.id || null;
}
async function gUpload(id, body) {
  if (!id) {
    const r = await gfetch('https://www.googleapis.com/drive/v3/files?fields=id', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: GFILE, parents: ['appDataFolder'], mimeType: 'application/json' }) });
    id = (await r.json()).id;
  }
  await gfetch('https://www.googleapis.com/upload/drive/v3/files/' + id + '?uploadType=media', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body });
  return id;
}
function mergeState(R) {
  if (!R || R.v !== 3) return;
  if ((R.resetAt || 0) > (S.resetAt || 0)) { S = R; return; }
  if ((R.resetAt || 0) < (S.resetAt || 0)) return;
  for (const [id, c] of Object.entries(R.deck || {})) { const l = S.deck[id]; if (!l || (c.u || 0) > (l.u || 0)) S.deck[id] = c; }
  S.done = [...new Set([...S.done, ...(R.done || [])])].sort((a, b) => a - b);
  S.cur = Math.max(S.cur, R.cur || 0);
  const key = t => (t.t || '') + '|' + t.date + '|' + t.mode + '|' + t.score + '/' + t.total;
  const seen = new Set(S.tests.map(key));
  (R.tests || []).forEach(t => { if (!seen.has(key(t))) { S.tests.push(t); seen.add(key(t)); } });
  S.tests.sort((a, b) => (a.t || 0) - (b.t || 0));
  S.days = [...new Set([...(S.days || []), ...(R.days || [])])]; S.xp = Math.max(S.xp || 0, R.xp || 0);
  if (R.lastBig != null) S.lastBig = Math.max(S.lastBig ?? -1, R.lastBig);
}
let syncT, syncing = false, syncAgain = false;
function syncSoon() { if (!SY.on) return; clearTimeout(syncT); syncT = setTimeout(syncNow, 2000); }
async function syncNow() {
  if (!SY.on) return;
  if (!tokenOk()) { SY.need = true; sySave(); syState = 'need'; syncUI(); return; }
  if (syncing) { syncAgain = true; return; }
  syncing = true; syState = 'sync'; syncUI();
  try {
    let id = SY.fileId || await gFind();
    if (id) { try { const r = await gfetch('https://www.googleapis.com/drive/v3/files/' + id + '?alt=media'); mergeState(await r.json()); } catch (e) { if (e.status === 404) id = await gFind(); else throw e; } }
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {}
    SY.fileId = await gUpload(id, JSON.stringify(S));
    SY.last = Date.now(); syState = ''; sySave();
    if (!Q) render(); badge();
  } catch (e) {
    if (e.status === 401) { SY.token = null; SY.need = true; syState = 'need'; } else syState = 'err';
    sySave();
  }
  syncing = false; syncUI();
  if (syncAgain) { syncAgain = false; syncSoon(); }
}
function syncLabel() {
  if (!SY.on) return 'Прогресс хранится только в этом браузере';
  if (syState === 'sync') return 'Синхронизирую…';
  if (syState === 'err') return 'Не удалось синхронизировать — попробую позже';
  if (SY.need || !tokenOk()) return 'Нужно заново войти в Google';
  return 'Синхронизировано' + (SY.email ? ' · ' + SY.email : '') + (SY.last ? ' · ' + new Date(SY.last).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : '');
}
function syncUI() { const el = $('#sync'); if (el) el.textContent = syncLabel(); const st = $('#syncState'); if (st) st.textContent = syncLabel(); }
function syncInit() {
  if (location.hash.includes('access_token=') || location.hash.includes('error=')) {
    const h = new URLSearchParams(location.hash.slice(1));
    history.replaceState(null, '', location.pathname + location.search);
    if (h.get('access_token')) {
      SY.token = h.get('access_token'); SY.exp = Date.now() + (+h.get('expires_in') || 3600) * 1000; SY.on = true; SY.need = false; sySave();
      fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: 'Bearer ' + SY.token } }).then(r => r.json()).then(j => { if (j.email) { SY.email = j.email; sySave(); syncUI(); } }).catch(() => {});
    } else if (SY.on) { SY.need = true; sySave(); }
  }
  if (SY.on) { if (tokenOk()) syncNow(); else { SY.need = true; sySave(); } }
  syncUI();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncNow(); });
}

/* ---------- экраны ---------- */
let tab = 'home', view = { lesson: null, dictF: 'all', dictQ: '', sheetAll: false };
const TITLES = { home: 'Обзор', lesson: 'Урок', train: 'Тренажёр', review: 'Повторение', quiz: 'Тесты', dict: 'Словарь', sheet: 'Шпаргалка', progress: 'Прогресс' };
function show(t) {
  tab = t; Q = null; clearInterval(G?.timer); G = null;
  $$('nav [data-tab]').forEach(b => b.classList.toggle('active', b.dataset.tab === t));
  $('#heading').textContent = TITLES[t];
  render(); window.scrollTo(0, 0);
}
function badge() { const n = dueIds().length; $('#dueBadge').textContent = n || ''; }

function renderHome() {
  const c = counts(), due = dueIds().length, cur = S.cur, L = lessonItems(cur);
  const sinceBig = S.lastBig == null ? null : today() - S.lastBig;
  return `<div class="hero"><span class="eyebrow">Сегодня · ${lessonTitle(cur)} из ${NL}</span>
      <h2>${L.words.slice(0, 3).map(k => esc(W[k].w)).join(' · ')}</h2>
      <p class="muted">${L.review ? 'Новые слова закончились — сегодня повторяем пройденные. ' : ''}И две истории: ${L.etym.map(k => esc(E[k].w)).join(', ')}.</p>
      <div class="actions"><button data-go="lesson">Открыть урок →</button>${due ? `<button class="secondary" data-go="review">Повторить ${plural(due, 'карточку', 'карточки', 'карточек')}</button>` : ''}</div></div>
    <div class="grid">
      <div class="card stat"><span class="muted">Серия</span><b>🔥 ${plural(streak(), 'день', 'дня', 'дней')}</b><span class="muted">${S.xp || 0} XP · занимайся каждый день</span></div>
      <div class="card stat"><span class="muted">Изучено всего</span><b>${c.w + c.e}</b><span class="muted">${c.w} лексика · ${c.e} этимология</span></div>
      <div class="card stat"><span class="muted">К повторению сегодня</span><b>${due}</b><span class="muted">интервалы 1→3→7→14→30→60 дн.</span></div>
      <div class="card stat"><span class="muted">В программе</span><b>${W.length + E.length}</b><span class="muted">${W.length} слов · ${E.length} этимологий</span></div>
      <div class="card stat"><span class="muted">Большая проверка</span><b>${sinceBig == null ? '—' : sinceBig === 0 ? 'сегодня' : plural(sinceBig, 'день', 'дня', 'дней') + ' назад'}</b><span class="muted">раз в неделю — 20 вопросов</span></div>
    </div>
    ${SY.on && (SY.need || !tokenOk()) ? `<div class="card"><span class="tag amber">Синхронизация</span><p style="margin:8px 0 0">Сессия Google истекла — войди заново, чтобы прогресс сохранился на Диске.</p><div class="actions"><button id="gIn">Войти через Google</button></div></div>` : ''}
    ${sinceBig == null || sinceBig >= 7 ? `<div class="card"><span class="tag amber">Пора</span><h3 style="margin-top:8px">Еженедельная проверка</h3><p class="muted">20 вопросов по всему, что ты уже прошла: значения, ударения, пропущенные слова и этимология.</p><button data-quiz="big">Начать проверку</button></div>` : ''}`;
}

function wordCard(k, exIdx, lessonWords) {
  const d = W[k], id = 'w' + k, inDeck = !!S.deck[id];
  return `<article class="card"><span class="eyebrow">Слово ${exIdx + 1}${inDeck ? ' · в повторении' : ''}</span>
    <div class="word">${esc(d.w)}</div>
    <p style="margin:4px 0 0">${esc(d.m)}</p>
    <div class="label">Оттенок</div><p style="margin:4px 0">${esc(d.n)}</p>
    <div class="label">Пример</div><div class="example">${exampleHTML(d.ex)}</div>
    ${d.syn ? `<p class="muted" style="margin:10px 0 0">Близко: ${esc(d.syn)}</p>` : ''}
    ${d.hk ? `<div class="hook"><b>💡 Как запомнить</b><br>${esc(d.hk)}</div>` : ''}
  </article>`;
}
function etymCard(k) {
  const d = E[k];
  return `<article class="card"><span class="tag ${d.disputed ? 'amber' : ''}">${d.disputed ? 'Есть спорные версии' : 'Установленный факт'}</span>
    <div class="word">${esc(d.w)}</div>
    <div class="label">Происхождение</div><p style="margin:4px 0">${esc(d.src)}</p>
    ${d.orig !== '—' ? `<div class="label">Первоначальный смысл</div><p style="margin:4px 0">${esc(d.orig)}</p>` : ''}
    ${d.story !== '—' ? `<div class="label">Как менялся смысл</div><div class="example">${esc(d.story)}</div>` : ''}
    ${d.note ? `<p class="muted" style="margin:10px 0 0">⚠︎ ${esc(d.note)}</p>` : ''}
  </article>`;
}
function renderLesson() {
  const i = view.lesson ?? S.cur, L = lessonItems(i), done = S.done.includes(i);
  return `<div class="lessonnav noprint">
      <button class="ghost" data-lesson="${i - 1}" ${i <= 0 ? 'disabled' : ''}>←</button>
      <select id="lessonSel">${Array.from({ length: NL }, (_, j) => `<option value="${j}" ${j === i ? 'selected' : ''}>${lessonTitle(j)}${S.done.includes(j) ? ' ✓' : ''}${j === S.cur ? ' · текущий' : ''}</option>`).join('')}</select>
      <button class="ghost" data-lesson="${i + 1}" ${i >= NL - 1 ? 'disabled' : ''}>→</button>
      ${done ? '<span class="tag">пройден</span>' : ''}${i < BASE_LESSONS ? '<span class="tag amber">исходная база</span>' : ''}
    </div>
    <h2>1. ${L.review ? 'Повторяем слова' : 'Слова для активного словаря'}</h2>
    ${L.words.map((k, n) => wordCard(k, n, L.words)).join('')}
    ${hackCard(i)}
    <h2>Тренировка</h2>
    ${trainBlock(L.words.map(k => 'w' + k), 'lesson')}
    <h2>2. Откуда слово</h2>
    <div class="grid2">${L.etym.map(etymCard).join('')}</div>
    <h2>Мини-проверка</h2>
    <div class="card"><p class="muted" style="margin-top:0">5 вопросов по этому уроку. После неё урок отмечается пройденным, а слова встают в график повторений.</p>
      <div class="actions"><button data-check="${i}">Пройти мини-проверку</button>${done ? '' : `<button class="secondary" data-finish="${i}">Отметить без проверки</button>`}</div></div>`;
}
function finishLesson(i) {
  if (!S.done.includes(i)) S.done.push(i);
  lessonIds(i).forEach(id => { if (!S.deck[id]) S.deck[id] = { b: 1, d: today() + 1, u: Date.now() }; });
  if (i === S.cur) { let n = i + 1; while (S.done.includes(n) && n < NL - 1) n++; S.cur = Math.min(n, NL - 1); }
  save(); badge();
}

function renderReview() {
  const due = dueIds(), all = studiedIds();
  const boxes = [1, 2, 3, 4, 5, 6].map(b => all.filter(id => S.deck[id].b === b).length);
  const next = all.map(id => S.deck[id].d).filter(d => d > today()).sort((a, b) => a - b)[0];
  return `<div class="card"><span class="tag ${due.length ? 'amber' : ''}">${due.length ? 'Есть что повторить' : 'Всё повторено'}</span>
      <h2 style="margin-top:12px">${due.length ? plural(due.length, 'карточка ждёт', 'карточки ждут', 'карточек ждут') : 'На сегодня всё'}</h2>
      <p class="muted">Правильный ответ отодвигает карточку дальше: через 1, 3, 7, 14, 30 и 60 дней. Ошибка — карточка вернётся завтра.${!due.length && next ? ' Следующие карточки — через ' + plural(next - today(), 'день', 'дня', 'дней') + '.' : ''}</p>
      <div class="actions">${due.length ? `<button data-quiz="srs">Повторить ${Math.min(due.length, 25)}</button>` : ''}<button class="secondary" data-quiz="extra">Дополнительная практика</button></div></div>
    <h2>Как распределены карточки</h2>
    <div class="grid">${boxes.map((n, k) => `<div class="card stat"><span class="muted">${['завтра', 'через 3 дня', 'через неделю', 'через 2 недели', 'через месяц', 'через 2 месяца'][k]}</span><b>${n}</b></div>`).join('')}</div>`;
}

function renderQuizMenu() {
  const c = counts();
  const m = (id, t, d) => `<div class="card qmode" data-quiz="${id}"><h3>${t}</h3><p class="muted" style="margin:0">${d}</p></div>`;
  return `<p class="muted">Тесты берут слова из пройденных уроков (сейчас — ${c.w + c.e}). Чтобы проверить себя по всей программе, включи переключатель.</p>
    <label class="filters"><input type="checkbox" id="allProg" ${view.allProg ? 'checked' : ''}> по всей программе (${W.length + E.length})</label>
    <div class="grid2">
      ${m('big', 'Большая проверка · 20', 'Раз в неделю: всё вперемешку — значения, ударения, пропуски, этимология')}
      ${m('quick', 'Быстрый тест · 10', 'Случайные слова и истории')}
      ${m('stress', 'Ударения · 15', 'Выбери правильное ударение')}
      ${m('blank', 'Вставь слово · 10', 'Живые примеры с пропуском')}
      ${m('meaning', 'Значения · 15', 'Слово → точное значение и обратно')}
      ${m('etym', 'Этимология · 10', 'Происхождение, первоначальный смысл, факт или версия')}
      ${m('srs', 'Повторение по графику', 'Только карточки, у которых подошёл срок')}
    </div>`;
}
function startMode(mode) {
  const pool = (view.allProg ? [...W.map((_, k) => 'w' + k), ...E.map((_, k) => 'e' + k)] : studiedIds());
  const ws = pool.filter(x => x[0] === 'w'), es = pool.filter(x => x[0] === 'e');
  if (mode === 'srs') { tab = 'review'; return runQuiz(shuffle(dueIds()).slice(0, 25), 'Повторение', { srs: true, back: 'review' }); }
  if (mode === 'extra') { const weak = studiedIds().sort((a, b) => S.deck[a].b - S.deck[b].b).slice(0, 40); return runQuiz(pick(weak, 15), 'Практика слабых мест', { back: 'review' }); }
  if (mode === 'big') return runQuiz(pick(pool, 20), 'Большая проверка', { mode: 'Большая проверка' });
  if (mode === 'quick') return runQuiz(pick(pool, 10), 'Быстрый тест');
  if (mode === 'stress') return runQuiz(pick(ws.filter(id => stressVariants(W[+id.slice(1)].w)), 15), 'Ударения', { type: 'stress' });
  if (mode === 'blank') return runQuiz(pick(ws, 10), 'Вставь слово', { type: 'blank' });
  if (mode === 'meaning') return runQuiz(pick(ws, 15), 'Значения', { type: Math.random() < .5 ? 'meaning' : 'word' });
  if (mode === 'etym') return runQuiz(pick(es, 10), 'Этимология');
}

function dictRows() {
  const q = view.dictQ.trim().toLowerCase(), f = view.dictF;
  const match = (...s) => !q || s.join(' ').toLowerCase().replace(new RegExp(AC, 'g'), '').includes(bare(q));
  let out = [];
  if (f === 'all' || f === 'w' || f === 'mine') W.forEach((d, k) => { if ((f !== 'mine' || S.deck['w' + k]) && match(d.w, d.m, d.n, d.ex, d.syn)) out.push(`<details><summary><span><b>${esc(d.w)}</b> <span class="muted">— ${esc(d.m)}</span></span><span class="tag">урок ${Math.floor(k / 3) + 1}</span></summary><div class="body"><p style="margin:0 0 6px">${esc(d.n)}</p><div class="example">${exampleHTML(d.ex)}</div>${d.syn ? `<p class="muted">Близко: ${esc(d.syn)}</p>` : ''}${d.hk ? `<p class="muted">💡 ${esc(d.hk)}</p>` : ''}</div></details>`); });
  if (f === 'all' || f === 'e' || f === 'disp' || f === 'mine') E.forEach((d, k) => { if ((f !== 'disp' || d.disputed) && (f !== 'mine' || S.deck['e' + k]) && match(d.w, d.src, d.orig, d.story)) out.push(`<details><summary><span><b>${esc(d.w)}</b> <span class="muted">— ${esc(d.src)}</span></span><span class="tag ${d.disputed ? 'amber' : ''}">${d.disputed ? 'спорно' : 'этимология'}</span></summary><div class="body">${d.orig !== '—' ? `<p style="margin:0 0 6px"><b>Первоначально:</b> ${esc(d.orig)}</p>` : ''}${d.story !== '—' ? `<div class="example">${esc(d.story)}</div>` : ''}${d.note ? `<p class="muted">⚠︎ ${esc(d.note)}</p>` : ''}</div></details>`); });
  return out.length ? `<p class="muted">${plural(out.length, 'запись', 'записи', 'записей')}</p>` + out.join('') : '<p class="muted">Ничего не нашлось.</p>';
}
function renderDict() {
  const chips = [['all', 'Всё'], ['w', 'Лексика'], ['e', 'Этимология'], ['disp', 'Спорные версии'], ['mine', 'Изученное']];
  return `<input type="search" id="dictQ" placeholder="Найти слово, значение или язык-источник…" value="${esc(view.dictQ)}">
    <div class="filters">${chips.map(([k, t]) => `<button class="chip ${view.dictF === k ? 'on' : ''}" data-f="${k}">${t}</button>`).join('')}</div>
    <div class="card" id="dictList">${dictRows()}</div>`;
}

function renderSheet() {
  const upto = view.sheetAll ? NL - 1 : S.cur;
  const lessons = Array.from({ length: upto + 1 }, (_, i) => i).filter(i => view.sheetAll || S.done.includes(i) || i === S.cur);
  const ws = [...new Set(lessons.flatMap(i => lessonItems(i).review ? [] : lessonItems(i).words))].sort((a, b) => a - b);
  const es = [...new Set(lessons.flatMap(i => lessonItems(i).etym))].sort((a, b) => a - b);
  return `<div class="card"><div class="grid">
      <div class="stat"><span class="muted">Всего слов</span><b>${ws.length + es.length}</b></div>
      <div class="stat"><span class="muted">Активная лексика</span><b>${ws.length}</b></div>
      <div class="stat"><span class="muted">Этимология</span><b>${es.length}</b></div></div>
      <p class="muted" style="margin-bottom:0">${view.sheetAll ? 'Вся программа: ' + NL + ' уроков.' : 'Накопительно за уроки 1–' + (S.cur + 1) + ', включая текущий.'}</p>
      <div class="actions"><button class="secondary" id="sheetToggle">${view.sheetAll ? 'Только пройденное' : 'Показать всю программу'}</button><button class="ghost" onclick="print()">Распечатать</button></div></div>
    <h2>Словарный запас</h2>
    <div class="tablewrap"><table><thead><tr><th>Слово</th><th>Краткое значение</th><th>Пример употребления</th></tr></thead><tbody>
      ${ws.map(k => `<tr><td>${esc(W[k].w)}</td><td>${esc(W[k].m)}</td><td>${exampleHTML(W[k].ex)}</td></tr>`).join('')}</tbody></table></div>
    <h2>Этимология</h2>
    <div class="tablewrap"><table><thead><tr><th>Слово</th><th>Происхождение</th><th>Первоначальный смысл</th></tr></thead><tbody>
      ${es.map(k => `<tr><td>${esc(E[k].w)}${E[k].disputed ? ' <span class="tag amber">спорно</span>' : ''}</td><td>${esc(E[k].src)}</td><td>${esc(E[k].orig)}</td></tr>`).join('')}</tbody></table></div>`;
}

function renderProgress() {
  const c = counts(), pct = Math.round(S.done.length / NL * 100);
  return `<div class="grid">
      <div class="card stat"><span class="muted">Уроков пройдено</span><b>${S.done.length} / ${NL}</b><div class="progress" style="margin-top:8px"><span style="width:${pct}%"></span></div></div>
      <div class="card stat"><span class="muted">Изучено слов</span><b>${c.w + c.e}</b><span class="muted">${c.w} + ${c.e}</span></div>
      <div class="card stat"><span class="muted">Тестов пройдено</span><b>${S.tests.length}</b></div>
      <div class="card stat"><span class="muted">Средний результат</span><b>${S.tests.length ? Math.round(S.tests.reduce((s, t) => s + t.score / t.total, 0) / S.tests.length * 100) + '%' : '—'}</b></div></div>
    <div class="card"><h3>Последние тесты</h3>${S.tests.length ? S.tests.slice(-15).reverse().map(t => `<div class="row"><span>${esc(t.mode)}</span><span><b>${t.score}/${t.total}</b> <span class="muted">${esc(t.date)}</span></span></div>`).join('') : '<p class="muted">Пока нет.</p>'}</div>
    <div class="card"><h3>Синхронизация между устройствами</h3>
      <p class="muted" id="syncState">${esc(syncLabel())}</p>
      <p class="muted" style="margin-top:0">Прогресс хранится в скрытой папке приложения на твоём Google Диске — тот же аккаунт на телефоне и ноутбуке, и всё совпадает.</p>
      <div class="actions">${!SY.on ? '<button id="gIn">Войти через Google</button>' : `${SY.need || !tokenOk() ? '<button id="gIn">Войти заново</button>' : '<button id="gSync">Синхронизировать сейчас</button>'}<button class="ghost" id="gOut">Отключить</button>`}</div></div>
    <div class="card"><h3>Перенос прогресса файлом</h3><p class="muted">Сохрани файл и загрузи его на другом устройстве.</p>
      <div class="actions"><button id="exp">Экспорт</button><label class="secondary" style="padding:10px 15px;border-radius:10px;background:var(--pale);color:var(--green);font-weight:600;cursor:pointer">Импорт<input type="file" id="imp" accept="application/json" hidden></label><button class="ghost" id="reset">Сбросить прогресс</button></div></div>`;
}


/* ---------- лайфхаки запоминания ---------- */
const HACKS = [
  ['Свой пример', 'Придумай предложение про свою жизнь — про работу, кота, вчерашний вечер. Своё запоминается намного лучше чужого.'],
  ['Цепочка', 'Свяжи три слова урока в одну нелепую историю. Чем абсурднее картинка, тем крепче она держится.'],
  ['Объясни другу', 'Объясни слово так, будто рассказываешь подруге за кофе, — без словаря. Где запнулась, там и пробел.'],
  ['Вспомни, а не перечитай', 'Закрой карточку и скажи значение вслух, потом проверь. Попытка вспомнить тренирует память сильнее, чем повторное чтение.'],
  ['Крючок-корень', 'Найди в слове знакомый кусочек: лапидарный — lapis «камень», дихотомия — «надвое». Корень держит слово, как якорь.'],
  ['Ударение руками', 'Произнеси слово вслух трижды и хлопни на ударном слоге. Тело запоминает ритм.'],
  ['Используй сегодня', 'Вставь одно новое слово в переписку или разговор до конца дня. Одно живое употребление стоит десяти повторений.'],
  ['Образ', 'Нарисуй слово мини-скетчем или подбери эмодзи. Картинка + слово — две дорожки к одному воспоминанию.'],
  ['Пара-противоположность', 'Подбери антоним: имплицитный ↔ эксплицитный, эфемерный ↔ незыблемый. Пары запоминаются вместе.'],
  ['Человек-носитель', 'Вспомни знакомого или героя сериала, к которому слово подходит идеально. Вальяжный — кто это у тебя?'],
  ['Перед сном', 'Пробеги три слова урока глазами перед сном: во сне память закрепляет то, что было последним.'],
  ['Тест вместо конспекта', 'Не переписывай слова — проверяй себя. Тренажёр и мини-проверка дают больше, чем ещё одно прочтение.'],
  ['Слово дня на экране', 'Поставь новое слово заметкой на экран блокировки. За день увидишь его десятки раз без усилий.'],
  ['Интервалы', 'Не зубри всё за вечер: вернись к слову завтра, через 3 дня и через неделю. Вкладка «Повторение» делает это за тебя.'],
];
function hackCard(i) {
  const [t, d] = HACKS[i % HACKS.length];
  return `<div class="card hackcard"><span class="eyebrow">Лайфхак дня</span><h3>${esc(t)}</h3><p style="margin:0">${esc(d)}</p></div>`;
}

/* ---------- тренировка: игры ---------- */
const GAMES = [
  ['pairs', '🧩', 'Пары', 'Соедини слово и значение на время'],
  ['spell', '🔤', 'Собери слово', 'Слово рассыпалось на буквы — собери его'],
  ['type', '⌨️', 'Напиши по памяти', 'Видишь значение — пишешь слово'],
  ['blitz', '⚡', 'Блиц 60 секунд', 'Верно или неверно? Успей как можно больше'],
  ['syn', '🔁', 'Синонимы', 'Найди слово по близким по смыслу'],
  ['own', '✍️', 'Своё предложение', 'Употреби слово в собственной фразе'],
];
const normW = x => bare(x).toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
const shortM = m => m.length > 80 ? m.slice(0, 78).replace(/\s\S*$/, '') + '…' : m;
let G = null;
function trainBlock(ids, ctx) {
  return `<div class="card"><div class="gamegrid">${GAMES.map(([k, ic, t, d]) => `<button class="gamebtn" data-game="${k}" data-ctx="${ctx}" data-ids="${ids.join(',')}"><span class="gi">${ic}</span><b>${t}</b><small>${d}</small></button>`).join('')}</div><div id="game-${ctx}"></div></div>`;
}
function poolFor(ids, n) { // добираем до n слов из изученных или соседних
  const out = [...new Set(ids)];
  const extra = shuffle(studiedIds().filter(x => x[0] === 'w' && !out.includes(x)));
  while (out.length < n && extra.length) out.push(extra.pop());
  let k = +out[0].slice(1);
  while (out.length < n) { k = (k + 1) % W.length; if (!out.includes('w' + k)) out.push('w' + k); }
  return out;
}
function startGame(kind, ids, ctx) {
  const box = $('#game-' + ctx); if (!box) return;
  clearInterval(G?.timer);
  G = { kind, ids, ctx, box, i: 0, ok: 0, bad: 0, t0: Date.now() };
  $$(`[data-ctx="${ctx}"].gamebtn`).forEach(b => b.classList.toggle('on', b.dataset.game === kind));
  ({ pairs: gPairs, spell: gSpell, type: gType, blitz: gBlitz, syn: gSyn, own: gOwn })[kind]();
  box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}
function gDone(title, extra = '') {
  addXP(G.ok * 5); save();
  G.box.innerHTML = `<div class="gameend"><div class="big">${title}</div>${extra}<p class="muted">+${G.ok * 5} XP · серия ${plural(streak(), 'день', 'дня', 'дней')}</p><div class="actions"><button data-again>Ещё раз</button></div></div>`;
  G.box.querySelector('[data-again]').onclick = () => startGame(G.kind, G.ids, G.ctx);
}
function gPairs() {
  const ids = pick(poolFor(G.ids, 5), 5), L = shuffle(ids), Rr = shuffle(ids);
  let sel = null, left = ids.length;
  G.box.innerHTML = `<div class="gamehead"><span class="tag">Пары</span><span class="muted" id="gclock">0 с</span></div>
    <div class="pairs"><div>${L.map(id => `<button class="tile" data-side="l" data-id="${id}">${esc(bare(W[+id.slice(1)].w))}</button>`).join('')}</div>
    <div>${Rr.map(id => `<button class="tile small" data-side="r" data-id="${id}">${esc(shortM(W[+id.slice(1)].m))}</button>`).join('')}</div></div>`;
  G.timer = setInterval(() => { const c = $('#gclock'); if (c) c.textContent = Math.round((Date.now() - G.t0) / 1000) + ' с'; else clearInterval(G.timer); }, 500);
  G.box.querySelectorAll('.tile').forEach(b => b.onclick = () => {
    if (b.disabled) return;
    if (!sel || sel.dataset.side === b.dataset.side) { G.box.querySelectorAll('.tile.sel').forEach(x => x.classList.remove('sel')); sel = b; b.classList.add('sel'); return; }
    if (sel.dataset.id === b.dataset.id) {
      [sel, b].forEach(x => { x.classList.remove('sel'); x.classList.add('done'); x.disabled = true; }); G.ok++; left--; sel = null;
      if (!left) { clearInterval(G.timer); const sec = Math.round((Date.now() - G.t0) / 1000); const best = S.best?.pairs; S.best = { ...(S.best || {}), pairs: best ? Math.min(best, sec) : sec }; gDone(plural(sec, 'секунда', 'секунды', 'секунд'), `<p>${G.bad ? 'Ошибок: ' + G.bad : 'Без единой ошибки!'}${best ? ' · рекорд: ' + Math.min(best, sec) + ' с' : ''}</p>`); }
    } else { G.bad++; [sel, b].forEach(x => { x.classList.add('shake'); setTimeout(() => x.classList.remove('shake', 'sel'), 450); }); sel = null; }
  });
}
function gSpell() {
  const list = shuffle(poolFor(G.ids, 3).filter(id => !W[+id.slice(1)].w.includes(' '))).slice(0, 3);
  const step = () => {
    if (G.i >= list.length) return gDone(`${G.ok} из ${list.length}`, '<p>Буквы на месте — слово тоже.</p>');
    const d = W[+list[G.i].slice(1)], word = bare(d.w), letters = shuffle([...word].map((c, k) => ({ c, k })));
    let typed = [];
    G.box.innerHTML = `<div class="gamehead"><span class="tag">Собери слово · ${G.i + 1}/${list.length}</span><span class="muted">${word.length} букв</span></div>
      <p class="big" style="font-size:18px">${esc(d.m)}</p><div class="slots" id="slots">${[...word].map(() => '<span class="slot"></span>').join('')}</div>
      <div class="letters">${letters.map((l, j) => `<button class="tile letter" data-j="${j}">${esc(l.c)}</button>`).join('')}</div>
      <div class="actions"><button class="ghost" id="undo">⌫ Стереть</button><button class="ghost" id="skip">Показать ответ</button></div><div id="sfb"></div>`;
    const draw = () => { const sl = G.box.querySelectorAll('.slot'); sl.forEach((x, k) => x.textContent = typed[k] ? letters[typed[k]].c : ''); };
    const finish = ok => { const sl = $('#slots'); sl.classList.add(ok ? 'good' : 'bad'); if (ok) { G.ok++; if (S.deck[list[G.i]]) grade(list[G.i], true); } $('#sfb').innerHTML = `<div class="fb"><b>${esc(d.w)}</b>${d.hk ? '<br><span class="muted">💡 ' + esc(d.hk) + '</span>' : ''}</div><div class="actions"><button id="nx">Дальше →</button></div>`; G.box.querySelectorAll('.letter,#undo,#skip').forEach(x => x.disabled = true); $('#nx').onclick = () => { G.i++; step(); }; save(); };
    G.box.querySelectorAll('.letter').forEach(b => b.onclick = () => { typed.push(+b.dataset.j); b.disabled = true; draw(); if (typed.length === word.length) { const got = typed.map(j => letters[j].c).join(''); finish(got === word); if (got !== word) G.bad++; } });
    $('#undo').onclick = () => { const j = typed.pop(); if (j != null) G.box.querySelector(`.letter[data-j="${j}"]`).disabled = false; draw(); };
    $('#skip').onclick = () => { typed = []; G.bad++; finish(false); $('#slots').querySelectorAll('.slot').forEach((x, k) => x.textContent = word[k]); };
  };
  step();
}
function gType() {
  const list = shuffle(poolFor(G.ids, 3)).slice(0, 3);
  const step = () => {
    if (G.i >= list.length) return gDone(`${G.ok} из ${list.length}`, '<p>Писать по памяти — самый сильный способ закрепить слово.</p>');
    const d = W[+list[G.i].slice(1)], ans = bare(d.w);
    let hints = 0;
    G.box.innerHTML = `<div class="gamehead"><span class="tag">Напиши по памяти · ${G.i + 1}/${list.length}</span></div>
      <p class="big" style="font-size:18px">${esc(d.m)}</p><p class="muted">${esc(d.n)}</p>
      <input class="textin" id="tin" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Слово…">
      <div class="actions"><button id="chk">Проверить</button><button class="ghost" id="hint">Подсказка</button></div><div id="tfb"></div>`;
    const inp = $('#tin'); inp.focus();
    $('#hint').onclick = () => { hints = Math.min(hints + 1, ans.length - 1); inp.value = ans.slice(0, hints); inp.focus(); };
    const check = () => {
      const ok = normW(inp.value) === normW(ans);
      if (ok) { G.ok++; if (S.deck[list[G.i]]) grade(list[G.i], hints === 0); } else G.bad++;
      inp.disabled = true; $('#chk').disabled = $('#hint').disabled = true;
      $('#tfb').innerHTML = `<div class="fb"><b>${ok ? (hints ? 'Верно, с подсказкой.' : 'Верно!') : 'Правильно: ' + esc(d.w)}</b>${d.hk ? '<br><span class="muted">💡 ' + esc(d.hk) + '</span>' : ''}</div><div class="actions"><button id="nx">Дальше →</button></div>`;
      $('#nx').onclick = () => { document.removeEventListener('keydown', go); G.i++; step(); }; save();
      const go = e => { if (e.key === 'Enter' && !e.repeat && $('#nx')) { e.preventDefault(); $('#nx').click(); } };
      setTimeout(() => document.addEventListener('keydown', go), 300);
    };
    $('#chk').onclick = check; inp.onkeydown = e => { if (e.key === 'Enter' && !inp.disabled) { e.preventDefault(); check(); } };
  };
  step();
}
function gBlitz() {
  const pool = poolFor(G.ids, 12), end = Date.now() + 60000;
  G.box.innerHTML = `<div class="gamehead"><span class="tag">Блиц</span><span class="big" id="gclock" style="margin:0;font-size:20px">60</span></div>
    <div class="blitzcard"><div class="word" id="bw"></div><p id="bm"></p></div>
    <div class="actions blitzbtns"><button class="bad-btn" id="bn">✗ Неверно</button><button id="by">✓ Верно</button></div>
    <p class="muted">Счёт: <b id="bs">0</b> · можно стрелками ← →</p>`;
  let cur;
  const next = () => { const id = pool[Math.random() * pool.length | 0], d = W[+id.slice(1)], truth = Math.random() < .5; let m = d.m; if (!truth) { let o; do { o = W[Math.random() * W.length | 0]; } while (o === d); m = o.m; } cur = { truth }; $('#bw').textContent = d.w; $('#bm').textContent = m; };
  const ans = v => { if (!cur || Date.now() > end) return; const ok = v === cur.truth; ok ? G.ok++ : G.bad++; $('#bs').textContent = G.ok; const c = G.box.querySelector('.blitzcard'); c.classList.remove('flashg', 'flashr'); void c.offsetWidth; c.classList.add(ok ? 'flashg' : 'flashr'); next(); };
  $('#by').onclick = () => ans(true); $('#bn').onclick = () => ans(false);
  const kb = e => { if (!$('#bw')) return document.removeEventListener('keydown', kb); if (e.key === 'ArrowRight') ans(true); if (e.key === 'ArrowLeft') ans(false); };
  document.addEventListener('keydown', kb);
  next();
  G.timer = setInterval(() => { const c = $('#gclock'); if (!c) return clearInterval(G.timer); const left = Math.max(0, Math.ceil((end - Date.now()) / 1000)); c.textContent = left; if (!left) { clearInterval(G.timer); document.removeEventListener('keydown', kb); const best = S.best?.blitz || 0; S.best = { ...(S.best || {}), blitz: Math.max(best, G.ok) }; gDone(`${G.ok} верных`, `<p>Ошибок: ${G.bad}${G.ok > best ? ' · новый рекорд!' : ' · рекорд: ' + best}</p>`); } }, 250);
}
function gSyn() {
  const list = shuffle(poolFor(G.ids, 4).filter(id => W[+id.slice(1)].syn)).slice(0, 4);
  const step = () => {
    if (G.i >= list.length) return gDone(`${G.ok} из ${list.length}`, '<p>Синонимы — это сеть: потянешь за одно слово, вытянешь соседей.</p>');
    const k = +list[G.i].slice(1), d = W[k];
    const opts = shuffle([k, ...pick(W.map((_, j) => j).filter(j => j !== k), 3)]);
    G.box.innerHTML = `<div class="gamehead"><span class="tag">Синонимы · ${G.i + 1}/${list.length}</span></div>
      <p>Какое слово близко по смыслу к:</p><p class="big" style="font-size:20px">${esc(d.syn)}</p>
      ${opts.map(j => `<button class="option" data-j="${j}">${esc(W[j].w)}</button>`).join('')}<div id="yfb"></div>`;
    G.box.querySelectorAll('.option').forEach(b => b.onclick = () => {
      const ok = +b.dataset.j === k; ok ? G.ok++ : G.bad++;
      G.box.querySelectorAll('.option').forEach(x => { x.disabled = true; if (+x.dataset.j === k) x.classList.add('good'); else if (x === b) x.classList.add('bad'); });
      $('#yfb').innerHTML = `<div class="fb">${esc(d.w)} — ${esc(d.m)}</div><div class="actions"><button id="nx">Дальше →</button></div>`;
      $('#nx').onclick = () => { G.i++; step(); };
    });
  };
  step();
}
function gOwn() {
  const list = poolFor(G.ids, 3).slice(0, 3);
  let k = +list[0].slice(1);
  const draw = () => {
    const d = W[k], mine = (S.notes || {})['w' + k] || [];
    G.box.innerHTML = `<div class="gamehead"><span class="tag">Своё предложение</span></div>
      <div class="filters">${list.map(id => `<button class="chip ${+id.slice(1) === k ? 'on' : ''}" data-k="${id.slice(1)}">${esc(bare(W[+id.slice(1)].w))}</button>`).join('')}</div>
      <p><b>${esc(d.w)}</b> — ${esc(d.m)}</p>
      <p class="muted">Напиши фразу о своей жизни: о работе, доме, друзьях. Чем конкретнее, тем лучше запомнится.</p>
      <textarea class="textin" id="own" rows="3" placeholder="Например: ${esc(d.ex.replace(/\*/g, ''))}"></textarea>
      <div class="actions"><button id="osave">Сохранить</button></div><div id="ofb"></div>
      ${mine.length ? `<div class="label">Твои предложения</div>${mine.map(x => `<div class="example">${esc(x)}</div>`).join('')}` : ''}`;
    G.box.querySelectorAll('.chip').forEach(b => b.onclick = () => { k = +b.dataset.k; draw(); });
    $('#osave').onclick = () => {
      const t = $('#own').value.trim(); if (!t) return;
      const stem = normW(d.w).split(' ')[0].slice(0, Math.max(4, normW(d.w).length - 3));
      const has = normW(t).includes(stem);
      if (has) { S.notes = S.notes || {}; (S.notes['w' + k] = S.notes['w' + k] || []).push(t); G.ok = 1; addXP(15); save(); draw(); $('#ofb').innerHTML = `<div class="fb"><b>Сохранено.</b> +15 XP. Своя фраза — лучший якорь для слова.</div>`; }
      else $('#ofb').innerHTML = `<div class="fb">Кажется, слова «${esc(bare(d.w))}» в предложении нет — добавь его в любой форме.</div>`;
    };
  };
  draw();
}
function renderTrain() {
  const ids = studiedIds().filter(x => x[0] === 'w');
  const best = S.best || {};
  return `<div class="hero"><span class="eyebrow">Тренажёр</span><h2>🔥 ${plural(streak(), 'день', 'дня', 'дней')} подряд · ${S.xp || 0} XP</h2>
      <p class="muted">${ids.length ? 'Игры на ' + plural(ids.length, 'изученное слово', 'изученных слова', 'изученных слов') + '.' : 'Пока нет изученных слов — игры возьмут слова текущего урока.'} Рекорды: пары — ${best.pairs ? best.pairs + ' с' : '—'}, блиц — ${best.blitz || '—'}.</p></div>
    ${hackCard(today())}
    ${trainBlock(ids.length ? ids : lessonItems(S.cur).words.map(k => 'w' + k), 'train')}`;
}

function render() {
  const R = { home: renderHome, lesson: renderLesson, train: renderTrain, review: renderReview, quiz: renderQuizMenu, dict: renderDict, sheet: renderSheet, progress: renderProgress };
  $('#app').innerHTML = R[tab](); wire();
}

function wire() {
  $$('[data-game]').forEach(b => b.onclick = () => startGame(b.dataset.game, b.dataset.ids.split(',').filter(Boolean), b.dataset.ctx));
  $$('[data-go]').forEach(b => b.onclick = () => show(b.dataset.go));
  $$('[data-quiz]').forEach(b => b.onclick = () => startMode(b.dataset.quiz));
  $$('[data-lesson]').forEach(b => b.onclick = () => { view.lesson = +b.dataset.lesson; render(); window.scrollTo(0, 0); });
  const sel = $('#lessonSel'); if (sel) sel.onchange = () => { view.lesson = +sel.value; render(); };
  $$('.ex').forEach(box => box.querySelectorAll('.exo').forEach(b => b.onclick = () => {
    const ok = b.dataset.j === box.dataset.right;
    box.querySelectorAll('.exo').forEach(x => { x.disabled = true; if (x.dataset.j === box.dataset.right) x.style.outline = '2px solid var(--green)'; });
    b.style.background = ok ? 'var(--green)' : 'var(--red)'; b.style.color = 'var(--paper)';
    if (!ok) box.querySelector(`[data-j="${box.dataset.right}"]`).style.outline = '2px solid var(--green)';
  }));
  $$('[data-check]').forEach(b => b.onclick = () => {
    const i = +b.dataset.check, ids = lessonItems(i).words.map(k => 'w' + k).concat(lessonItems(i).etym.map(k => 'e' + k));
    finishLesson(i); view.lesson = null;
    runQuiz(shuffle(ids).slice(0, 5), lessonTitle(i) + ' · мини-проверка', { back: 'lesson' });
  });
  $$('[data-finish]').forEach(b => b.onclick = () => { finishLesson(+b.dataset.finish); view.lesson = null; render(); });
  const dq = $('#dictQ'); if (dq) dq.oninput = () => { view.dictQ = dq.value; $('#dictList').innerHTML = dictRows(); };
  $$('[data-f]').forEach(b => b.onclick = () => { view.dictF = b.dataset.f; render(); });
  const st = $('#sheetToggle'); if (st) st.onclick = () => { view.sheetAll = !view.sheetAll; render(); };
  const ap = $('#allProg'); if (ap) ap.onchange = () => { view.allProg = ap.checked; };
  const ex = $('#exp'); if (ex) ex.onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(S, null, 1)], { type: 'application/json' })); a.download = 'slovar-progress.json'; a.click(); };
  const im = $('#imp'); if (im) im.onchange = () => { const f = im.files[0]; if (!f) return; f.text().then(t => { try { const d = JSON.parse(t); if (d.v !== 3) throw 0; S = d; save(); badge(); render(); } catch (e) { alert('Не похоже на файл прогресса словаря.'); } }); };
  const gi = $('#gIn'); if (gi) gi.onclick = () => gLogin(false);
  const gs = $('#gSync'); if (gs) gs.onclick = () => syncNow();
  const go = $('#gOut'); if (go) go.onclick = () => { SY = {}; sySave(); render(); syncUI(); };
  const rs = $('#reset'); if (rs) rs.onclick = () => { if (confirm('Сбросить весь прогресс? Это нельзя отменить.')) { S = fresh(); save(); view.lesson = null; badge(); show('home'); } };
}

$$('nav [data-tab]').forEach(b => b.onclick = () => { if (b.dataset.tab === 'lesson') view.lesson = null; show(b.dataset.tab); });
$('#date').textContent = new Date().toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });
syncInit(); save(); badge(); show(location.hash.slice(1) in TITLES ? location.hash.slice(1) : 'home');
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
