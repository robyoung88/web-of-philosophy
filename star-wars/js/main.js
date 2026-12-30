import { CHARACTERS, ERAS } from './characters.js';
import { POINTS, key, makePuzzle, randomPuzzle, route, score, web } from './graph.js';

const $ = (id) => document.getElementById(id);
const boardEl = $('board'), nodesEl = $('nodes'), noteEl = $('note'), sideEl = $('side'), ghost = $('ghost');
const name = (id) => CHARACTERS[id].short;
const signed = (n) => (n < 0 ? `−${-n}` : `+${n}`);
const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const leaps = (n) => `${NUMBERS[n] ?? n} ${n === 1 ? 'confrontation' : 'confrontations'}`;

/** Small element builder, so names and quotations are always text, never markup. */
function el(tag, props = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') node.className = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (v !== undefined && v !== false) node.setAttribute(k, v === true ? '' : v);
  }
  node.append(...kids.filter((kid) => kid !== null && kid !== undefined));
  return node;
}

// Each era has its own figure, in the tray and on the board.
const FIGURES = {
  old: '<path d="M20 3 38 36H2z"/><path d="M20 15 28 30H12z"/>', // a holocron
  fall: '<path d="M20 2 36 11v18L20 38 4 29V11z"/><path d="M4 11l16 9 16-9M20 20v18"/>', // a Jedi cube
  empire: '<circle cx="20" cy="20" r="17"/><circle cx="26" cy="13" r="4.5"/><path d="M3 21h34"/>', // a battle station
  republic: '<path d="M5 36V18a15 15 0 0 1 30 0v18H25V24h-10v12z"/><path d="M9 19h22"/>', // a helmet
  order: '<path d="M20 1 31 11 28 32 20 39 12 32 9 11z"/><path d="M9 11h22M20 11v28"/>', // a kyber crystal
};
function figure(id, fill) {
  const t = document.createElement('template');
  t.innerHTML = `<svg viewBox="0 0 40 40" fill="${fill}" stroke="currentColor" stroke-width="2.5" aria-hidden="true">${FIGURES[CHARACTERS[id].era]}</svg>`;
  return t.content.firstChild;
}

let puzzle; // the round's pair, par and tray
let game;   // the player's progress in it
let query = '';

// ---------- rounds ----------

function start(next) {
  puzzle = next;
  query = '';
  const wide = boardEl.clientWidth > boardEl.clientHeight;
  game = {
    // Positions are fractions of the board, so they survive a resize.
    at: new Map([
      [puzzle.start, wide ? { x: 0.11, y: 0.5 } : { x: 0.2, y: 0.13 }],
      [puzzle.end, wide ? { x: 0.89, y: 0.5 } : { x: 0.8, y: 0.8 }],
    ]),
    marks: new Map(), placed: new Set(), hints: 0, hinted: null,
    selected: null, fresh: null, message: null, done: false, chain: null, gaveUp: false,
  };
  $('mode-' + puzzle.mode).checked = true;
  const hash = `#${puzzle.start}-${puzzle.end}${puzzle.mode === 'easy' ? '-easy' : ''}`;
  try { history.replaceState(null, '', hash); } catch { /* sandboxed frame */ }
  $('proposition').textContent = `From ${name(puzzle.start)} to ${name(puzzle.end)} in ${leaps(puzzle.par)}.`;
  render();
  sideEl.scrollTop = 0;
}

const newRound = () =>
  start(randomPuzzle(document.querySelector('[name=mode]:checked').value));

function fromHash() {
  const [a, b, easy] = location.hash.slice(1).split('-');
  return makePuzzle(a, b, easy === 'easy' ? 'easy' : 'full');
}

// ---------- the board's web ----------

const onBoard = () => new Set(game.at.keys());
const boardThreads = () => [...web.threads.values()].filter((t) => game.at.has(t.from) && game.at.has(t.to));
const kindOf = (thread) => (game.done || game.marks.has(thread.id) ? (thread.kind === '+' ? 'plus' : 'minus') : 'unknown');
const chainIds = (chain) => new Set((chain ?? []).slice(1).map((id, i) => key(chain[i], id)));

function place(id, target) {
  if (game.done || game.at.has(id)) return;
  const before = new Set(boardThreads().map((t) => t.id));
  game.at.set(id, freeSpot(id, target));
  game.placed.add(id);
  game.fresh = id;
  if (game.hinted === id) game.hinted = null;
  game.chain = route(puzzle.start, puzzle.end, { allowed: onBoard() });
  game.message = null;
  const added = boardThreads().find((t) => !before.has(t.id));
  game.selected = added ? { thread: added.id } : { node: id };
  render();
  game.fresh = null;
}

function takeOff(id) {
  game.at.delete(id);
  game.selected = null;
  game.message = null;
  game.chain = route(puzzle.start, puzzle.end, { allowed: onBoard() });
  render();
}

/** Find a clear place near the drop point, or near the people this one faced. */
function freeSpot(id, target) {
  const W = boardEl.clientWidth, H = boardEl.clientHeight;
  const px = (p) => [p.x * W, p.y * H];
  const others = [...game.at].map(([other, p]) => [other, ...px(p)]);
  const { threads } = web;
  const linked = others.filter(([other]) => threads.has(key(id, other)));
  const lines = boardThreads().map((t) => [px(game.at.get(t.from)), px(game.at.get(t.to))]);
  const padX = 58, top = 34, bottom = 56;
  const clampX = (x) => Math.min(W - padX, Math.max(padX, x));
  const clampY = (y) => Math.min(H - bottom, Math.max(top, y));
  const cost = (x, y) => {
    let c = target ? Math.hypot(x - target.x, y - target.y) * 3 : Math.hypot(x - W / 2, y - H / 2) * 0.3;
    for (const [, ox, oy] of others) {
      const d = Math.hypot((x - ox) / 1.25, y - oy);
      if (d < 92) c += (92 - d) * 14;
    }
    for (const [, ox, oy] of linked) {
      if (!target) c += Math.hypot(x - ox, y - oy) * 0.4;
      // Keep the judging button at the thread's middle off everyone's name.
      const mx = (x + ox) / 2, my = (y + oy) / 2;
      for (const [nx, ny] of [[x, y], ...others.map(([, qx, qy]) => [qx, qy])]) {
        c += Math.max(0, 46 - Math.hypot((mx - nx) / 1.3, my - ny - 34)) * 20;
      }
      for (const [, qx, qy] of others) if (qx !== ox || qy !== oy) c += Math.max(0, 40 - fromLine(qx, qy, [x, y], [ox, oy])) * 6;
    }
    for (const [a, b] of lines) c += Math.max(0, 44 - fromLine(x, y, a, b)) * (target ? 1 : 6);
    return c;
  };
  let best = target ? [clampX(target.x), clampY(target.y)] : [W / 2, H / 2];
  let low = target ? cost(...best) : Infinity;
  for (let x = padX; x <= W - padX; x += 18) for (let y = top; y <= H - bottom; y += 18) {
    const c = cost(x, y);
    if (c < low) { low = c; best = [x, y]; }
  }
  return { x: best[0] / W, y: best[1] / H };
}
function fromLine(px, py, [ax, ay], [bx, by]) {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

// ---------- drawing ----------

/** A straight blade for a fight, a wave for an argument, so colour is never the only cue. */
function threadPath(kind, ax, ay, bx, by, amp = 6) {
  if (kind !== 'plus') return `M${ax} ${ay}L${bx} ${by}`;
  const length = Math.hypot(bx - ax, by - ay) || 1;
  const steps = Math.max(2, Math.round(length / 14));
  const nx = (-(by - ay) / length) * amp * 2, ny = ((bx - ax) / length) * amp * 2;
  let d = `M${ax} ${ay}`;
  for (let i = 0; i < steps; i++) {
    const s = i % 2 ? 1 : -1;
    const at = (f) => [ax + (bx - ax) * f, ay + (by - ay) * f];
    const [mx, my] = at((i + 0.5) / steps), [x, y] = at((i + 1) / steps);
    d += `Q${(mx + nx * s).toFixed(1)} ${(my + ny * s).toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  return d;
}

function drawThreads() {
  const W = boardEl.clientWidth, H = boardEl.clientHeight;
  const inChain = chainIds(game.chain);
  const paths = [];
  for (const t of boardThreads()) {
    const a = game.at.get(t.from), b = game.at.get(t.to);
    const kind = kindOf(t);
    const state = inChain.has(t.id) ? ' chain' : game.done ? ' off' : '';
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('class', kind + state);
    path.setAttribute('d', threadPath(kind, a.x * W, a.y * H, b.x * W, b.y * H));
    paths.push(path);
    if (kind === 'minus') {
      const core = path.cloneNode();
      core.setAttribute('class', `core${state}`);
      paths.push(core);
    }
    const button = nodesEl.querySelector(`[data-thread="${t.id}"]`);
    if (button) {
      button.style.left = `${((a.x + b.x) / 2) * 100}%`;
      button.style.top = `${((a.y + b.y) / 2) * 100}%`;
    }
  }
  $('threads').replaceChildren(...paths);
}

function renderBoard() {
  const threads = boardThreads();
  const tied = new Set(threads.flatMap((t) => [t.from, t.to]));
  const inChain = chainIds(game.chain);
  const judges = threads.map((t) => {
    const kind = kindOf(t);
    const verb = { unknown: 'not judged yet', plus: 'words', minus: 'blades' }[kind];
    return el('button', {
      type: 'button', 'data-thread': t.id,
      class: `judge ${kind}${game.done && !inChain.has(t.id) ? ' off' : ''}`,
      'aria-pressed': String(game.selected?.thread === t.id),
      'aria-label': `Thread from ${name(t.from)} to ${name(t.to)}, ${verb}`,
      onclick: () => { game.selected = { thread: t.id }; game.message = null; render(); },
    }, el('i', {}, { unknown: '?', plus: '+', minus: '×' }[kind]));
  });
  const people = [...game.at].map(([id, p]) => {
    const given = id === puzzle.start || id === puzzle.end;
    const off = game.done && !game.chain?.includes(id);
    const node = el('button', {
      type: 'button', 'data-node': id,
      class: `node${given || tied.has(id) ? '' : ' loose'}${off ? ' off' : ''}${game.fresh === id ? ' fresh' : ''}`,
      'aria-pressed': String(game.selected?.node === id),
      style: `left:${p.x * 100}%;top:${p.y * 100}%`,
    }, figure(id, given ? 'var(--sun)' : tied.has(id) ? 'var(--sand)' : 'none'), el('span', {}, name(id)));
    makeDraggable(node, id);
    return node;
  });
  nodesEl.replaceChildren(...people, ...judges);
  drawThreads();
}

function renderNote() {
  const body = el('div'), actions = el('div', { class: 'actions' });
  const say = (lead, text) => {
    body.append(el('p', { class: 'lead' }, lead));
    if (text) body.append(el('p', {}, text));
  };
  const thread = game.selected?.thread && web.threads.get(game.selected.thread);
  const person = game.selected?.node && CHARACTERS[game.selected.node];

  if (game.message) say(...game.message);
  else if (thread) {
    const known = kindOf(thread) !== 'unknown';
    if (known) {
      const guess = game.marks.get(thread.id);
      const verdict = guess ? (guess === thread.kind ? 'Right. ' : 'Not quite. ') : '';
      const how = el('b', { class: thread.kind === '+' ? 'plus' : 'minus' }, thread.kind === '+' ? 'words' : 'blades');
      say(el('span', {}, `${verdict}${name(thread.from)} and ${name(thread.to)}: `, how, '.'), thread.text);
    } else {
      say(`${name(thread.from)} and ${name(thread.to)}. Blades or words?`,
        'Did either of them ever attack the other, or was it only ever an argument?');
      const judge = (kind) => () => {
        game.marks.set(thread.id, kind);
        render();
        nodesEl.querySelector(`[data-thread="${thread.id}"]`)?.focus({ preventScroll: true });
      };
      actions.append(
        el('button', { type: 'button', class: 'minus', onclick: judge('-') }, 'Blades'),
        el('button', { type: 'button', class: 'plus', onclick: judge('+') }, 'Words'));
    }
  } else if (person) {
    const id = person.id, given = id === puzzle.start || id === puzzle.end;
    const loose = !boardThreads().some((t) => t.from === id || t.to === id);
    say(person.name, `${loose && !given ? 'No confrontation with anyone on the board yet. ' : ''}${person.note}`);
    body.append(el('p', { class: 'school' }, person.school));
    if (!given && !game.done) actions.append(el('button', { type: 'button', onclick: () => takeOff(id) }, 'Take off the board'));
  } else {
    say(`Who links ${name(puzzle.start)} to ${name(puzzle.end)}?`,
      'Drag a character onto the board, or tap their name. If they ever crossed blades or words with anyone there, a thread appears.');
  }

  if (!game.done && game.chain) {
    const n = game.chain.length - 1;
    const unmarked = [...chainIds(game.chain)].filter((id) => !game.marks.has(id)).length;
    const parts = [n > puzzle.par ? `Joined in ${leaps(n)}; it can be done in ${NUMBERS[puzzle.par]}.` : `Joined in ${leaps(n)}, the fewest possible.`];
    if (unmarked) parts.push(`${NUMBERS[unmarked][0].toUpperCase()}${NUMBERS[unmarked].slice(1)} ${unmarked === 1 ? 'clash' : 'clashes'} still to judge for a bonus.`);
    body.append(el('p', {}, el('b', {}, parts.join(' '))));
    actions.append(el('button', { type: 'button', class: 'solid', onclick: finish }, 'Finish'));
  }
  noteEl.replaceChildren(body, actions);
  // On a phone the tray is pinned to the bottom, so bring new buttons out from under it.
  if (actions.childElementCount) noteEl.scrollIntoView({ block: 'nearest' });
}

// ---------- tray ----------

function renderSide() {
  sideEl.classList.toggle('done', game.done);
  if (game.done) return sideEl.replaceChildren(proof());
  const list = el('div', { class: 'list' });
  const tools = el('div', { class: 'tools' },
    puzzle.mode === 'full'
      ? el('input', {
        type: 'search', id: 'search', placeholder: 'Find a character', 'aria-label': 'Find a character', autocomplete: 'off',
        oninput: (e) => { query = e.target.value; fillList(list); list.scrollLeft = 0; },
      })
      : el('h2', {}, 'Characters'),
    el('div', { class: 'row' },
      el('button', { type: 'button', onclick: hint }, 'Hint'),
      el('button', { type: 'button', onclick: giveUp }, 'Give up')));
  const old = $('search'), typing = old && document.activeElement === old;
  const left = sideEl.querySelector('.list')?.scrollLeft ?? 0, top = sideEl.scrollTop;
  fillList(list);
  sideEl.replaceChildren(tools, list, el('div', { class: 'end' }));
  if ($('search')) { $('search').value = query; if (typing) $('search').focus(); }
  list.scrollLeft = left;
  sideEl.scrollTop = top;
}

const plain = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
function fillList(list) {
  const q = plain(query.trim());
  const shown = puzzle.tray.filter((id) => plain(CHARACTERS[id].name).includes(q));
  list.replaceChildren();
  for (const [era, label] of Object.entries(ERAS)) {
    const ids = shown.filter((id) => CHARACTERS[id].era === era);
    if (!ids.length) continue;
    list.append(el('h3', { class: 'era' }, label));
    for (const id of ids) {
      const card = el('button', {
        type: 'button', 'data-card': id, class: `card${game.hinted === id ? ' hinted' : ''}`,
        disabled: game.at.has(id), title: CHARACTERS[id].note,
      }, figure(id, 'none'), el('b', {}, name(id)));
      makeDraggable(card, id);
      list.append(card);
    }
  }
  if (!shown.length) list.append(el('p', { class: 'empty' }, 'Nobody by that name is in this puzzle.'));
}

// ---------- drag, for tray cards and pieces on the board ----------

function makeDraggable(node, id) {
  const card = node.classList.contains('card');
  let from = null, moved = false;
  const point = (e) => {
    const r = boardEl.getBoundingClientRect();
    return { x: e.clientX - r.left - boardEl.clientLeft, y: e.clientY - r.top - boardEl.clientTop,
      inside: e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom };
  };
  const end = () => {
    from = null;
    ghost.hidden = true;
    boardEl.classList.remove('over');
  };
  node.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    from = { x: e.clientX, y: e.clientY };
    moved = false;
    node.setPointerCapture(e.pointerId);
  });
  node.addEventListener('pointermove', (e) => {
    if (!from) return;
    if (!moved && Math.hypot(e.clientX - from.x, e.clientY - from.y) < 6) return;
    const p = point(e);
    if (card) {
      if (!moved) ghost.replaceChildren(figure(id, 'var(--sand)'), name(id));
      ghost.hidden = false;
      ghost.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
      boardEl.classList.toggle('over', p.inside);
    } else {
      const W = boardEl.clientWidth, H = boardEl.clientHeight;
      const at = { x: Math.min(W - 40, Math.max(40, p.x)) / W, y: Math.min(H - 50, Math.max(30, p.y)) / H };
      game.at.set(id, at);
      node.style.left = `${at.x * 100}%`;
      node.style.top = `${at.y * 100}%`;
      drawThreads();
    }
    moved = true;
  });
  node.addEventListener('pointerup', (e) => {
    const drop = from && moved && card ? point(e) : null;
    end();
    if (drop?.inside) place(id, drop);
  });
  // The browser cancels the pointer when a touch turns out to be a scroll.
  node.addEventListener('pointercancel', end);
  node.addEventListener('click', () => {
    if (moved) { moved = false; return; }
    if (card) return place(id);
    game.selected = { node: id };
    game.message = null;
    render();
    nodesEl.querySelector(`[data-node="${id}"]`)?.focus({ preventScroll: true });
  });
}

// ---------- hints and endings ----------

function hint() {
  const allowed = new Set([...puzzle.tray, puzzle.end]);
  const best = route(puzzle.start, puzzle.end, { allowed, prefer: onBoard() });
  const next = best.find((id) => !game.at.has(id));
  if (!next) {
    game.message = ['There is no shorter way.', 'Your chain already uses the fewest confrontations. Judge its clashes, then finish.'];
  } else {
    if (game.hinted !== next) game.hints++;
    game.hinted = next;
    query = '';
    game.message = [`Try ${name(next)}.`, `${CHARACTERS[next].note} That hint costs ${-POINTS.hint} points.`];
  }
  render();
  const card = sideEl.querySelector('.hinted');
  card?.scrollIntoView({ block: 'nearest', inline: 'center' });
}

function finish() {
  game.done = true;
  game.message = null;
  game.selected = null;
  game.result = score(puzzle, game.chain, game.marks, game.placed, game.hints);
  record(game.result.total);
  const n = game.chain.length - 1;
  game.message = [n === puzzle.par ? 'Impressive. Most impressive.' : `${name(puzzle.start)} has reached ${name(puzzle.end)}.`,
    'Choose any thread on the board to read what was at stake.'];
  render();
  sideEl.scrollTop = 0;
}

function giveUp() {
  game.gaveUp = true;
  for (const id of game.at.keys()) if (id !== puzzle.start && id !== puzzle.end) game.at.delete(id);
  puzzle.best.slice(1, -1).forEach((id, i) => {
    const a = game.at.get(puzzle.start), b = game.at.get(puzzle.end);
    const f = (i + 1) / puzzle.par, wide = boardEl.clientWidth > boardEl.clientHeight;
    const wave = i % 2 ? 0.2 : -0.2;
    // Step evenly from one end to the other, swinging to alternate sides of the line.
    game.at.set(id, {
      x: Math.min(0.82, Math.max(0.18, a.x + (b.x - a.x) * f + (wide ? 0 : -wave))),
      y: Math.min(0.8, Math.max(0.12, a.y + (b.y - a.y) * f + (wide ? wave : 0))),
    });
  });
  game.chain = puzzle.best;
  game.done = true;
  game.message = ['I find your lack of faith disturbing. Here is one of the shortest ways.', 'Choose any thread on the board to read what was at stake.'];
  render();
  sideEl.scrollTop = 0;
}

function argumentList(chain) {
  const { threads } = web;
  return el('ol', {}, ...chain.slice(1).map((id, i) => {
    const t = threads.get(key(chain[i], id));
    const kind = t.kind === '+' ? 'plus' : 'minus';
    const mark = document.createElement('template');
    mark.innerHTML = `<svg viewBox="0 0 48 14" aria-hidden="true"><path class="${kind}" d="${threadPath(kind, 2, 7, 46, 7, 4)}"/>${kind === 'minus' ? '<path class="core" d="M2 7H46"/>' : ''}</svg>`;
    return el('li', {},
      el('b', {}, mark.content.firstChild, `${name(t.from)} and ${name(t.to)}`),
      el('p', {}, t.text));
  }));
}

function proof() {
  const box = el('div', { class: 'proof' });
  if (game.gaveUp) box.append(el('h2', { style: 'margin-top:0' }, 'A shortest way'));
  else {
    const { lines, total } = game.result;
    const { points, rounds } = totals();
    box.append(
      el('p', { class: 'total', 'aria-label': `${total} points` }, String(total)),
      el('table', {}, el('tbody', {}, ...lines.map(([label, n]) => el('tr', {}, el('td', {}, label), el('td', {}, signed(n)))))));
    if (rounds > 1) box.append(el('p', { style: 'margin-top:8px' }, `${points} points over ${rounds} puzzles.`));
    box.append(el('h2', {}, 'Your chain'));
  }
  box.append(argumentList(game.chain));
  if (!game.gaveUp) {
    box.append(el('p', { class: 'qef' }, 'The circle is now complete.'));
    if (game.chain.length > puzzle.best.length) box.append(el('h2', {}, `A shorter way, in ${leaps(puzzle.par)}`), argumentList(puzzle.best));
  }
  box.append(el('button', { type: 'button', class: 'solid', onclick: newRound }, 'New puzzle'));
  return box;
}

// Running total, kept in this browser only; the game works without storage.
const STORE = 'web-of-the-force';
let tally = { points: 0, rounds: 0 };
try {
  const saved = JSON.parse(localStorage.getItem(STORE));
  if (Number.isFinite(saved?.points) && Number.isFinite(saved?.rounds)) tally = saved;
} catch { /* no storage */ }
const totals = () => tally;
function record(points) {
  tally = { points: tally.points + points, rounds: tally.rounds + 1 };
  try { localStorage.setItem(STORE, JSON.stringify(tally)); } catch { /* no storage */ }
}

function render() {
  renderBoard();
  renderNote();
  renderSide();
}

// ---------- set-up ----------

for (const [label, n] of [
  ['Joining the pair', POINTS.join], ['Each clash judged rightly', POINTS.right], ['Each clash misjudged', POINTS.wrong],
  ['Each step over the fewest', POINTS.extraLeap], ['Each character left out of the chain', POINTS.stray], ['Each hint', POINTS.hint],
]) $('points').append(el('tr', {}, el('td', {}, label), el('td', {}, signed(n))));

$('controls').addEventListener('submit', (e) => { e.preventDefault(); newRound(); });
document.querySelectorAll('[name=mode]').forEach((input) => input.addEventListener('change', newRound));
$('rules-open').addEventListener('click', () => $('rules').showModal());
addEventListener('hashchange', () => { const next = fromHash(); if (next) start(next); });
new ResizeObserver(() => { if (game) drawThreads(); }).observe(boardEl);

const linked = fromHash();
if (linked) start(linked); else newRound();
