import test from 'node:test';
import assert from 'node:assert/strict';
import { CHARACTERS, ERAS } from '../js/characters.js';
import { THREADS } from '../js/relations.js';
import { key, makePuzzle, randomPuzzle, route, score, seeded, web, PAR } from '../js/graph.js';

test('threads are well formed', () => {
  const seen = new Set();
  for (const [a, b, kind, text, ...rest] of THREADS) {
    const label = `${a} / ${b}`;
    assert.ok(CHARACTERS[a] && CHARACTERS[b], `unknown id in ${label}`);
    assert.ok(kind === '+' || kind === '-', label);
    assert.ok(text.length > 30 && !rest.length, label);
    assert.ok(!seen.has(key(a, b)), `duplicate ${label}`);
    seen.add(key(a, b));
  }
});

test('everyone is in one web, in a known era', () => {
  const ids = Object.keys(CHARACTERS);
  assert.deepEqual(ids.filter((id) => !route('yoda', id)), []);
  for (const c of Object.values(CHARACTERS)) assert.ok(ERAS[c.era] && c.school && c.note, c.id);
});

test('puzzles cross eras and are solvable from their tray', () => {
  for (const mode of ['easy', 'full']) {
    const random = seeded(mode);
    for (let i = 0; i < 60; i++) {
      const p = randomPuzzle(mode, random);
      assert.ok(p.par >= PAR[mode][0] && p.par <= PAR[mode][1]);
      assert.notEqual(CHARACTERS[p.start].era, CHARACTERS[p.end].era);
      assert.equal(route(p.start, p.end, { allowed: new Set([...p.tray, p.end]) }).length - 1, p.par);
      assert.ok(!p.tray.includes(p.start) && !p.tray.includes(p.end));
    }
  }
});

test('bad links do not make puzzles', () => {
  assert.equal(makePuzzle('constructor', 'yoda', 'full'), null);
  assert.equal(makePuzzle('yoda', 'yoda', 'full'), null);
  assert.equal(makePuzzle('yoda', 'luke', 'full'), null);
});

test('scoring', () => {
  const p = makePuzzle('rey', 'vader', 'full');
  assert.equal(p.par, 2);
  const chain = ['rey', 'luke', 'vader'];
  assert.equal(score(p, chain, new Map(), new Set(['luke']), 0).total, 100);
  const marks = new Map([[key('rey', 'luke'), '-'], [key('luke', 'vader'), '+']]);
  assert.equal(score(p, chain, marks, new Set(['luke', 'yoda']), 1).total, 100 + 10 - 5 - 5 - 15);
  assert.equal(score(p, ['rey', 'kylo', 'luke', 'vader'], new Map(), new Set(['kylo', 'luke']), 0).total, 80);
});
