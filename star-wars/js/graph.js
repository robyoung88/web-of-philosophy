// Pure game logic: no DOM, so it can be tested in Node.
import { CHARACTERS } from './characters.js';
import { THREADS } from './relations.js';

export const PAR = { easy: [2, 3], full: [4, 7] };
export const EASY_TRAY = 9;
export const POINTS = { join: 100, extraLeap: -20, stray: -5, hint: -15, right: 10, wrong: -5 };

export const key = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** The whole web: neighbours of each character, and threads by pair. */
export const web = (() => {
  const near = new Map();
  const threads = new Map();
  for (const [from, to, kind, text] of THREADS) {
    threads.set(key(from, to), { id: key(from, to), from, to, kind, text });
    for (const [a, b] of [[from, to], [to, from]]) {
      if (!near.has(a)) near.set(a, []);
      near.get(a).push(b);
    }
  }
  return { near, threads };
})();

/**
 * Shortest route from a to b, or null. `allowed` limits which characters may
 * be used. Among equally short routes, the one using most of `prefer` wins.
 */
export function route(a, b, { allowed, prefer } = {}) {
  const { near } = web;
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
export function makePuzzle(start, end, mode) {
  if (!Object.hasOwn(CHARACTERS, start) || !Object.hasOwn(CHARACTERS, end) || start === end) return null;
  const best = route(start, end);
  if (!best || best.length < 3) return null;

  let tray;
  if (mode === 'easy') {
    const random = seeded(`${start}/${end}`);
    const decoys = [...web.near.keys()].filter((id) => !best.includes(id));
    for (let i = decoys.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [decoys[i], decoys[j]] = [decoys[j], decoys[i]];
    }
    const middle = best.slice(1, -1);
    tray = [...middle, ...decoys.slice(0, Math.max(3, EASY_TRAY - middle.length))];
  } else {
    tray = [...web.near.keys()].filter((id) => id !== start && id !== end);
  }
  tray.sort((a, b) => CHARACTERS[a].order - CHARACTERS[b].order);
  return { start, end, mode, par: best.length - 1, best, tray };
}

export function randomPuzzle(mode, random = Math.random) {
  const pick = (list) => list[Math.floor(random() * list.length)];
  const ids = [...web.near.keys()];
  const [min, max] = PAR[mode];
  const pairs = [];
  for (const a of ids) for (const b of ids) {
    // Across the ages: two different eras, the earlier one first.
    if (CHARACTERS[a].era === CHARACTERS[b].era || CHARACTERS[a].order > CHARACTERS[b].order) continue;
    const leaps = (route(a, b)?.length ?? 0) - 1;
    if (leaps >= min && leaps <= max) pairs.push([a, b]);
  }
  return makePuzzle(...pick(pairs), mode);
}

/** Itemised score for a finished chain. `marks` maps thread id to '+' or '-'. */
export function score({ par }, chain, marks, placed, hints) {
  const { threads } = web;
  const links = chain.slice(1).map((id, i) => threads.get(key(chain[i], id)));
  const marked = links.filter((t) => marks.has(t.id));
  const right = marked.filter((t) => marks.get(t.id) === t.kind).length;
  const strays = [...placed].filter((id) => !chain.includes(id)).length;
  const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const extra = links.length - par;
  const wrong = marked.length - right;
  const lines = [
    ['Joined', POINTS.join],
    [count(extra, 'extra step', 'extra steps'), extra * POINTS.extraLeap],
    [count(strays, 'character left over', 'characters left over'), strays * POINTS.stray],
    [count(hints, 'hint', 'hints'), hints * POINTS.hint],
    [count(right, 'clash judged rightly', 'clashes judged rightly'), right * POINTS.right],
    [count(wrong, 'clash misjudged', 'clashes misjudged'), wrong * POINTS.wrong],
  ].filter(([, n]) => n !== 0);
  return { lines, links, total: Math.max(0, lines.reduce((sum, [, n]) => sum + n, 0)) };
}
