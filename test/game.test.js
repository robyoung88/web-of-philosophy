import test from 'node:test';
import assert from 'node:assert/strict';
import { PHILOSOPHERS, ERAS } from '../js/philosophers.js';
import { TOPICS } from '../js/relations.js';
import { key, makePuzzle, randomPuzzle, route, score, seeded, web, PAR } from '../js/graph.js';

for (const [topic, { threads }] of Object.entries(TOPICS)) {
  test(`${topic}: threads are well formed`, () => {
    const seen = new Set();
    for (const [from, to, kind, text] of threads) {
      const label = `${from} → ${to}`;
      assert.ok(PHILOSOPHERS[from] && PHILOSOPHERS[to], `unknown id in ${label}`);
      assert.ok(kind === '+' || kind === '-', label);
      assert.ok(text.length > 30, label);
      assert.ok(!seen.has(key(from, to)), `duplicate ${label}`);
      seen.add(key(from, to));
      assert.ok((PHILOSOPHERS[from].died ?? 9999) > PHILOSOPHERS[to].born + 20, `anachronism: ${label}`);
    }
  });
  test(`${topic}: the web is in one piece`, () => {
    const ids = [...web(topic).near.keys()];
    assert.deepEqual(ids.filter((id) => !route(topic, ids[0], id)), []);
  });
  test(`${topic}: puzzles are solvable from their tray`, () => {
    for (const mode of ['easy', 'full']) {
      const random = seeded(topic + mode);
      for (let i = 0; i < 25; i++) {
        const p = randomPuzzle(mode, topic, random);
        assert.ok(p.par >= PAR[mode][0] && p.par <= PAR[mode][1]);
        const allowed = new Set([...p.tray, p.end]);
        assert.equal(route(topic, p.start, p.end, { allowed }).length - 1, p.par);
        assert.ok(!p.tray.includes(p.start) && !p.tray.includes(p.end));
      }
    }
  });
}

test('every philosopher has a known era and at least one thread', () => {
  const used = new Set(Object.values(TOPICS).flatMap((t) => t.threads.flatMap(([a, b]) => [a, b])));
  for (const p of Object.values(PHILOSOPHERS)) {
    assert.ok(ERAS[p.era], p.id);
    assert.ok(used.has(p.id), `${p.id} is never used`);
  }
});

test('bad links do not make puzzles', () => {
  assert.equal(makePuzzle('nope', 'plato', 'kant', 'full'), null);
  assert.equal(makePuzzle('constructor', 'plato', 'kant', 'full'), null);
  assert.equal(makePuzzle('knowledge', 'plato', 'plato', 'full'), null);
  assert.equal(makePuzzle('knowledge', 'plato', 'aristotle', 'full'), null);
});

test('scoring', () => {
  const p = makePuzzle('knowledge', 'locke', 'kant', 'full'); // via Hume or Leibniz
  assert.equal(p.par, 2);
  const chain = ['locke', 'hume', 'kant'];
  assert.equal(score(p, chain, new Map(), new Set(['hume']), 0).total, 100);
  const marks = new Map([[key('locke', 'hume'), '+'], [key('hume', 'kant'), '+']]);
  assert.equal(score(p, chain, marks, new Set(['hume', 'plato']), 1).total, 100 + 10 - 5 - 5 - 15);
  const longer = ['locke', 'berkeley', 'hume', 'kant'];
  assert.equal(score(p, longer, new Map(), new Set(['berkeley', 'hume']), 0).total, 80);
});
