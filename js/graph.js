// Pure game logic: no DOM, so it can be tested in Node.
import { PHILOSOPHERS } from './philosophers.js';
import { TOPICS } from './relations.js';

export const PAR = { easy: [2, 3], full: [3, 5] };
export const EASY_TRAY = 9;
export const POINTS = { join: 100, extraLeap: -20, stray: -5, hint: -15, right: 10, wrong: -5 };

export const key = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);

const cache = {};
/** The web for one topic: neighbours of each philosopher, and threads by pair. */
export function web(topic) {
  if (cache[topic]) return cache[topic];
  const near = new Map();
  const threads = new Map();
  for (const [from, to, kind, text] of TOPICS[topic].threads) {
    threads.set(key(from, to), { id: key(from, to), from, to, kind, text });
    for (const [a, b] of [[from, to], [to, from]]) {
      if (!near.has(a)) near.set(a, []);
      near.get(a).push(b);
    }
  }
  return (cache[topic] = { near, threads });
}

/**
 * Shortest route from a to b, or null. `allowed` limits which philosophers may
 * be used. Among equally short routes, the one using most of `prefer` wins.
 */
export function route(topic, a, b, { allowed, prefer } = {}) {
  const { near } = web(topic);
  let layer = new Map([[a, { fresh: 0, path: [a] }]]);
  const seen = new Set([a]);
  while (layer.size) {
    if (layer.has(b)) return layer.get(b).path;
    const next = new Map();
    for (const [id, { fresh, path }] of layer) {
      for (const n of near.get(id) ?? []) {
        if (seen.has(n) || (allowed && !allowed.has(n))) continue;
        const f = fresh + (prefer && !prefer.has(n) ? 1 : 0);
        if (!next.has(n) || f < next.get(n).fresh) next.set(n, { fresh: f, path: [...path, n] });
      }
    }
    for (const n of next.keys()) seen.add(n);
    layer = next;
  }
  return null;
}

export function seeded(text) {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Build a round, or return null if the pair cannot be joined with at least one step between. */
export function makePuzzle(topic, start, end, mode) {
  if (!Object.hasOwn(TOPICS, topic) || !Object.hasOwn(PHILOSOPHERS, start)
    || !Object.hasOwn(PHILOSOPHERS, end) || start === end) return null;
  const best = route(topic, start, end);
  if (!best || best.length < 3) return null;

  let tray;
  if (mode === 'easy') {
    const random = seeded(`${topic}/${start}/${end}`);
    const decoys = [...web(topic).near.keys()].filter((id) => !best.includes(id));
    for (let i = decoys.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [decoys[i], decoys[j]] = [decoys[j], decoys[i]];
    }
    const middle = best.slice(1, -1);
    tray = [...middle, ...decoys.slice(0, Math.max(3, EASY_TRAY - middle.length))];
  } else {
    tray = Object.keys(PHILOSOPHERS).filter((id) => id !== start && id !== end);
  }
  tray.sort((a, b) => PHILOSOPHERS[a].born - PHILOSOPHERS[b].born);
  return { topic, start, end, mode, par: best.length - 1, best, tray };
}

export function randomPuzzle(mode, topic, random = Math.random) {
  const pick = (list) => list[Math.floor(random() * list.length)];
  const t = topic || pick(Object.keys(TOPICS));
  const ids = [...web(t).near.keys()];
  const [min, max] = PAR[mode];
  const pairs = [];
  for (const a of ids) for (const b of ids) {
    // Earlier thinker first, so the proposition reads forward in time.
    if (PHILOSOPHERS[a].born >= PHILOSOPHERS[b].born) continue;
    const leaps = (route(t, a, b)?.length ?? 0) - 1;
    if (leaps >= min && leaps <= max) pairs.push([a, b]);
  }
  return makePuzzle(t, ...pick(pairs), mode);
}

/** Itemised score for a finished chain. `marks` maps thread id to '+' or '-'. */
export function score({ topic, par }, chain, marks, placed, hints) {
  const { threads } = web(topic);
  const links = chain.slice(1).map((id, i) => threads.get(key(chain[i], id)));
  const marked = links.filter((t) => marks.has(t.id));
  const right = marked.filter((t) => marks.get(t.id) === t.kind).length;
  const strays = [...placed].filter((id) => !chain.includes(id)).length;
  const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const extra = links.length - par;
  const wrong = marked.length - right;
  const lines = [
    ['Joined', POINTS.join],
    [count(extra, 'extra leap', 'extra leaps'), extra * POINTS.extraLeap],
    [count(strays, 'philosopher left over', 'philosophers left over'), strays * POINTS.stray],
    [count(hints, 'hint', 'hints'), hints * POINTS.hint],
    [count(right, 'thread judged rightly', 'threads judged rightly'), right * POINTS.right],
    [count(wrong, 'thread misjudged', 'threads misjudged'), wrong * POINTS.wrong],
  ].filter(([, n]) => n !== 0);
  return { lines, links, total: Math.max(0, lines.reduce((sum, [, n]) => sum + n, 0)) };
}
