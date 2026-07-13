import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateBids,
  validateTricks,
  scoreTeamRound,
  computeStandings,
  defaultTotalRounds,
} from '../src/game.js';

test('bids summing to round number are rejected', () => {
  const r = validateBids([1, 1], 2);
  assert.equal(r.valid, false);
  assert.match(r.errors[0], /cannot equal/);
});

test('bids less than round number are accepted', () => {
  assert.equal(validateBids([0, 1], 2).valid, true);
});

test('bids greater than round number are accepted', () => {
  assert.equal(validateBids([2, 1], 2).valid, true);
});

test('bid out of range is rejected', () => {
  assert.equal(validateBids([3, 0], 2).valid, false);
  assert.equal(validateBids([-1, 0], 2).valid, false);
  assert.equal(validateBids([1.5, 0], 2).valid, false);
});

test('works for 3 teams', () => {
  assert.equal(validateBids([1, 1, 1], 3).valid, false); // sum === 3
  assert.equal(validateBids([1, 1, 2], 3).valid, true); // sum === 4
});

test('tricks must sum to round number', () => {
  assert.equal(validateTricks([1, 1], 2).valid, true);
  assert.equal(validateTricks([2, 1], 2).valid, false);
  assert.equal(validateTricks([0, 1], 2).valid, false);
});

test('made bid exactly: bid 2 win 2 -> 20 points, no bags', () => {
  const r = scoreTeamRound({ bid: 2, tricks: 2, score: 0, bags: 0 });
  assert.equal(r.points, 20);
  assert.equal(r.newBags, 0);
});

test('overtricks: bid 1 win 2 -> 11 points (10 + 1 per overtrick), 1 bag', () => {
  const r = scoreTeamRound({ bid: 1, tricks: 2, score: 0, bags: 0 });
  assert.equal(r.points, 11);
  assert.equal(r.newBags, 1);
});

test('bid 2 win 4 -> 22 points, 2 bags', () => {
  const r = scoreTeamRound({ bid: 2, tricks: 4, score: 0, bags: 0 });
  assert.equal(r.points, 22);
  assert.equal(r.newBags, 2);
});

test('missed bid: bid 3 win 1 -> -30 points, bags unchanged', () => {
  const r = scoreTeamRound({ bid: 3, tricks: 1, score: 100, bags: 2 });
  assert.equal(r.points, -30);
  assert.equal(r.newScore, 70);
  assert.equal(r.newBags, 2);
});

test('5th bag triggers -50 penalty', () => {
  // 4 bags already, gains 1 more -> crosses 5 -> penalty
  const r = scoreTeamRound({ bid: 2, tricks: 3, score: 0, bags: 4 });
  // 2*10 + 1 overtrick - 50 penalty = -29
  assert.equal(r.points, -29);
  assert.equal(r.newBags, 5);
});

test('crossing two bag multiples in one round applies double penalty', () => {
  // 4 bags, gains 6 -> newBags 10, crosses 5 and 10 -> -100
  const r = scoreTeamRound({ bid: 0, tricks: 6, score: 0, bags: 4 });
  // 0*10 + 6 - 100 = -94
  assert.equal(r.points, -94);
  assert.equal(r.newBags, 10);
});

test('standings sorted, leader identified', () => {
  const { standings, leader } = computeStandings([
    { teamId: 'a', name: 'A', score: 10, bags: 0 },
    { teamId: 'b', name: 'B', score: 30, bags: 1 },
    { teamId: 'c', name: 'C', score: 20, bags: 0 },
  ]);
  assert.deepEqual(standings.map((s) => s.name), ['B', 'C', 'A']);
  assert.equal(leader.name, 'B');
});

test('tied leaders return null leader', () => {
  const { leader } = computeStandings([
    { teamId: 'a', name: 'A', score: 30, bags: 0 },
    { teamId: 'b', name: 'B', score: 30, bags: 0 },
  ]);
  assert.equal(leader, null);
});

test('total rounds from decks and 2-player teams', () => {
  assert.equal(defaultTotalRounds(1, 2), 13); // 52 cards, 4 players
  assert.equal(defaultTotalRounds(2, 4), 13); // 104 cards, 8 players
  assert.equal(defaultTotalRounds(2, 2), 26); // 104 cards, 4 players
  assert.equal(defaultTotalRounds(1, 3), 8); // 52 cards, 6 players -> floor(8.67)
});
