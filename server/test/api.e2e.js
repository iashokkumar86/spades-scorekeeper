// End-to-end API test. Requires the server running on localhost:3001.
// Run with: node test/api.e2e.js
const BASE = process.env.BASE_URL || 'http://localhost:3001';

let passed = 0;
let failed = 0;
function check(name, cond, detail = '') {
  if (cond) {
    passed++;
    console.log(`PASS  ${name}`);
  } else {
    failed++;
    console.log(`FAIL  ${name} ${detail}`);
  }
}

async function api(path, options) {
  const res = await fetch(BASE + path, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  return { status: res.status, body: await res.json() };
}

const teams = [
  { name: 'Aces', avatar: 'a1' },
  { name: 'Kings', avatar: 'a2' },
  { name: 'Jokers', avatar: 'a3' },
];

// 1. Create game
const create = await api('/api/games', {
  method: 'POST',
  body: JSON.stringify({ teams, numberOfDecks: 1 }),
});
check('create game returns 201', create.status === 201, `got ${create.status}`);
// 3 teams x 2 players = 6 players; floor(52 / 6) = 8 rounds
check('8 rounds for 1 deck / 3 teams', create.body.totalRounds === 8, `got ${create.body.totalRounds}`);
check('3 teams created', create.body.teams.length === 3);
const roomId = create.body.roomId;
const [t1, t2, t3] = create.body.teams.map((t) => t.id);

// 2. Create with <2 teams rejected
const bad = await api('/api/games', {
  method: 'POST',
  body: JSON.stringify({ teams: [{ name: 'Solo' }] }),
});
check('create with 1 team rejected', bad.status === 400);

// 3. Round 1: bids summing to round number rejected
let r = await api(`/api/games/${roomId}/rounds`, {
  method: 'POST',
  body: JSON.stringify({
    entries: [
      { teamId: t1, bid: 1, tricks: 1 },
      { teamId: t2, bid: 0, tricks: 0 },
      { teamId: t3, bid: 0, tricks: 0 },
    ],
  }),
});
check('bids sum == round rejected', r.status === 400, JSON.stringify(r.body));

// 4. Tricks not summing to round number rejected
r = await api(`/api/games/${roomId}/rounds`, {
  method: 'POST',
  body: JSON.stringify({
    entries: [
      { teamId: t1, bid: 1, tricks: 1 },
      { teamId: t2, bid: 1, tricks: 1 },
      { teamId: t3, bid: 0, tricks: 0 },
    ],
  }),
});
check('tricks sum != round rejected', r.status === 400, JSON.stringify(r.body));

// 5. Valid round 1: Aces bid 1 win 1 (+10), Kings bid 1 win 0 (-10), Jokers bid 0 win 0 (+0)
r = await api(`/api/games/${roomId}/rounds`, {
  method: 'POST',
  body: JSON.stringify({
    entries: [
      { teamId: t1, bid: 1, tricks: 1 },
      { teamId: t2, bid: 1, tricks: 0 },
      { teamId: t3, bid: 0, tricks: 0 },
    ],
  }),
});
check('valid round accepted', r.status === 200, JSON.stringify(r.body));
check('advanced to round 2', r.body.currentRound === 2);
const aces = r.body.teams.find((t) => t.id === t1);
const kings = r.body.teams.find((t) => t.id === t2);
check('Aces +10', aces.score === 10, `got ${aces.score}`);
check('Kings -10', kings.score === -10, `got ${kings.score}`);
check('leader is Aces', r.body.leader?.name === 'Aces');

// 6. Round 2: overtrick creates a bag. Aces bid 1 win 2 -> +11 (10 + 1/overtrick), 1 bag
r = await api(`/api/games/${roomId}/rounds`, {
  method: 'POST',
  body: JSON.stringify({
    entries: [
      { teamId: t1, bid: 1, tricks: 2 },
      { teamId: t2, bid: 2, tricks: 0 },
      { teamId: t3, bid: 0, tricks: 0 },
    ],
  }),
});
check('round 2 accepted', r.status === 200, JSON.stringify(r.body));
const aces2 = r.body.teams.find((t) => t.id === t1);
check('Aces score 21 (10+11)', aces2.score === 21, `got ${aces2.score}`);
check('Aces has 1 bag', aces2.bags === 1, `got ${aces2.bags}`);

// 7. Reload game by room code (persistence)
const reload = await api(`/api/games/${roomId}`);
check('game reloadable by code', reload.status === 200);
check('history has 2 rounds', reload.body.rounds.length === 2);

// 8. Unknown room 404
const missing = await api('/api/games/ZZZZ');
check('unknown room returns 404', missing.status === 404);

// 9. Edit round 1: swap the trick from Aces to Kings; scores recompute from scratch
// New round 1: Aces bid 1 win 0 (-10), Kings bid 1 win 1 (+10), Jokers 0/0 (0)
// Totals: Aces -10 + 11 = 1, Kings 10 - 20 = -10
r = await api(`/api/games/${roomId}/rounds/1`, {
  method: 'PUT',
  body: JSON.stringify({
    entries: [
      { teamId: t1, bid: 1, tricks: 0 },
      { teamId: t2, bid: 1, tricks: 1 },
      { teamId: t3, bid: 0, tricks: 0 },
    ],
  }),
});
check('edit round accepted', r.status === 200, JSON.stringify(r.body));
const acesE = r.body.teams.find((t) => t.id === t1);
const kingsE = r.body.teams.find((t) => t.id === t2);
check('Aces recomputed to 1 (-10 + 11)', acesE.score === 1, `got ${acesE.score}`);
check('Kings recomputed to -10 (10 - 20)', kingsE.score === -10, `got ${kingsE.score}`);
check('Aces still has 1 bag after recompute', acesE.bags === 1, `got ${acesE.bags}`);

// 10. Editing with invalid bids rejected
r = await api(`/api/games/${roomId}/rounds/1`, {
  method: 'PUT',
  body: JSON.stringify({
    entries: [
      { teamId: t1, bid: 1, tricks: 0 },
      { teamId: t2, bid: 0, tricks: 1 },
      { teamId: t3, bid: 0, tricks: 0 },
    ],
  }),
});
check('edit with bids sum == round rejected', r.status === 400);

// 11. Editing an unrecorded round rejected
r = await api(`/api/games/${roomId}/rounds/9`, {
  method: 'PUT',
  body: JSON.stringify({
    entries: [
      { teamId: t1, bid: 1, tricks: 0 },
      { teamId: t2, bid: 1, tricks: 1 },
      { teamId: t3, bid: 0, tricks: 0 },
    ],
  }),
});
check('edit of unrecorded round rejected', r.status === 404);

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
