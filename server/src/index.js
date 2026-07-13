import path from 'node:path';
import { fileURLToPath } from 'node:url';
import http from 'node:http';
import express from 'express';
import cors from 'cors';
import { Server } from 'socket.io';
import { PrismaClient } from '@prisma/client';
import {
  validateBids,
  validateTricks,
  scoreTeamRound,
  computeStandings,
  defaultTotalRounds,
} from './game.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const prisma = new PrismaClient();
const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

app.use(cors());
app.use(express.json());

const ROOM_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function makeRoomId() {
  return Array.from({ length: 4 }, () =>
    ROOM_CHARS[Math.floor(Math.random() * ROOM_CHARS.length)]
  ).join('');
}

async function getGameState(roomId) {
  const game = await prisma.game.findUnique({
    where: { roomId },
    include: {
      teams: { orderBy: { position: 'asc' } },
      rounds: {
        orderBy: { roundNumber: 'asc' },
        include: { entries: true },
      },
    },
  });
  if (!game) return null;
  const { standings, leader } = computeStandings(
    game.teams.map((t) => ({ teamId: t.id, name: t.name, avatar: t.avatar, score: t.score, bags: t.bags }))
  );
  return { ...game, standings, leader };
}

// Replay every round in order and rewrite points, scores and bags.
// Needed after editing a past round, since bag penalties are cumulative.
async function recomputeGame(tx, gameId) {
  const game = await tx.game.findUnique({
    where: { id: gameId },
    include: {
      teams: true,
      rounds: { orderBy: { roundNumber: 'asc' }, include: { entries: true } },
    },
  });
  const totals = new Map(game.teams.map((t) => [t.id, { score: 0, bags: 0 }]));
  for (const round of game.rounds) {
    for (const e of round.entries) {
      const t = totals.get(e.teamId);
      const { points, newScore, newBags } = scoreTeamRound({
        bid: e.bid,
        tricks: e.tricks,
        score: t.score,
        bags: t.bags,
      });
      t.score = newScore;
      t.bags = newBags;
      await tx.roundTeam.update({ where: { id: e.id }, data: { points } });
    }
  }
  for (const [teamId, t] of totals) {
    await tx.team.update({ where: { id: teamId }, data: { score: t.score, bags: t.bags } });
  }
}

async function broadcast(roomId) {
  const state = await getGameState(roomId);
  if (state) io.to(roomId).emit('gameState', state);
  return state;
}

// Create a game with N teams
app.post('/api/games', async (req, res) => {
  try {
    const { teams, numberOfDecks = 1, totalRounds } = req.body ?? {};
    if (!Array.isArray(teams) || teams.length < 2) {
      return res.status(400).json({ error: 'At least 2 teams are required.' });
    }
    if (teams.some((t) => !t?.name?.trim())) {
      return res.status(400).json({ error: 'Every team needs a name.' });
    }
    const decks = Number.isInteger(numberOfDecks) && numberOfDecks > 0 ? numberOfDecks : 1;
    const rounds =
      Number.isInteger(totalRounds) && totalRounds > 0
        ? totalRounds
        : defaultTotalRounds(decks, teams.length);

    let roomId = makeRoomId();
    // avoid collisions
    while (await prisma.game.findUnique({ where: { roomId } })) roomId = makeRoomId();

    await prisma.game.create({
      data: {
        roomId,
        numberOfDecks: decks,
        totalRounds: rounds,
        teams: {
          create: teams.map((t, i) => ({
            name: t.name.trim(),
            avatar: t.avatar ?? '',
            position: i,
          })),
        },
      },
    });
    const state = await getGameState(roomId);
    res.status(201).json(state);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to create game.' });
  }
});

// Fetch game by room code
app.get('/api/games/:roomId', async (req, res) => {
  const state = await getGameState(req.params.roomId.toUpperCase());
  if (!state) return res.status(404).json({ error: 'Game not found.' });
  res.json(state);
});

// Submit a completed round: bids + tricks for every team
app.post('/api/games/:roomId/rounds', async (req, res) => {
  try {
    const roomId = req.params.roomId.toUpperCase();
    const game = await prisma.game.findUnique({
      where: { roomId },
      include: { teams: { orderBy: { position: 'asc' } } },
    });
    if (!game) return res.status(404).json({ error: 'Game not found.' });
    if (game.status === 'finished') {
      return res.status(400).json({ error: 'Game is already finished.' });
    }

    const { entries } = req.body ?? {};
    if (!Array.isArray(entries) || entries.length !== game.teams.length) {
      return res.status(400).json({ error: 'An entry for every team is required.' });
    }
    const teamIds = new Set(game.teams.map((t) => t.id));
    if (entries.some((e) => !teamIds.has(e.teamId))) {
      return res.status(400).json({ error: 'Unknown team in entries.' });
    }

    const roundNumber = game.currentRound;
    const teamNames = entries.map(
      (e) => game.teams.find((t) => t.id === e.teamId)?.name
    );
    const bidCheck = validateBids(entries.map((e) => e.bid), roundNumber, teamNames);
    if (!bidCheck.valid) return res.status(400).json({ error: bidCheck.errors.join(' ') });
    const trickCheck = validateTricks(entries.map((e) => e.tricks), roundNumber, teamNames);
    if (!trickCheck.valid) return res.status(400).json({ error: trickCheck.errors.join(' ') });

    const finished = roundNumber >= game.totalRounds;

    await prisma.$transaction(async (tx) => {
      const round = await tx.round.create({
        data: { gameId: game.id, roundNumber },
      });
      for (const entry of entries) {
        const team = game.teams.find((t) => t.id === entry.teamId);
        const { points, newScore, newBags } = scoreTeamRound({
          bid: entry.bid,
          tricks: entry.tricks,
          score: team.score,
          bags: team.bags,
        });
        await tx.roundTeam.create({
          data: { roundId: round.id, teamId: team.id, bid: entry.bid, tricks: entry.tricks, points },
        });
        await tx.team.update({
          where: { id: team.id },
          data: { score: newScore, bags: newBags },
        });
      }
      await tx.game.update({
        where: { id: game.id },
        data: finished
          ? { status: 'finished' }
          : { currentRound: roundNumber + 1 },
      });
    });

    const state = await broadcast(roomId);
    res.json(state);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to submit round.' });
  }
});

// Edit a previously recorded round: replace bids/tricks and recompute all scores
app.put('/api/games/:roomId/rounds/:roundNumber', async (req, res) => {
  try {
    const roomId = req.params.roomId.toUpperCase();
    const roundNumber = Number(req.params.roundNumber);
    const game = await prisma.game.findUnique({
      where: { roomId },
      include: {
        teams: { orderBy: { position: 'asc' } },
        rounds: { where: { roundNumber }, include: { entries: true } },
      },
    });
    if (!game) return res.status(404).json({ error: 'Game not found.' });
    const round = game.rounds[0];
    if (!round) return res.status(404).json({ error: `Round ${roundNumber} has not been recorded yet.` });

    const { entries } = req.body ?? {};
    if (!Array.isArray(entries) || entries.length !== game.teams.length) {
      return res.status(400).json({ error: 'An entry for every team is required.' });
    }
    const teamIds = new Set(game.teams.map((t) => t.id));
    if (entries.some((e) => !teamIds.has(e.teamId))) {
      return res.status(400).json({ error: 'Unknown team in entries.' });
    }

    const teamNames = entries.map(
      (e) => game.teams.find((t) => t.id === e.teamId)?.name
    );
    const bidCheck = validateBids(entries.map((e) => e.bid), roundNumber, teamNames);
    if (!bidCheck.valid) return res.status(400).json({ error: bidCheck.errors.join(' ') });
    const trickCheck = validateTricks(entries.map((e) => e.tricks), roundNumber, teamNames);
    if (!trickCheck.valid) return res.status(400).json({ error: trickCheck.errors.join(' ') });

    await prisma.$transaction(async (tx) => {
      for (const entry of entries) {
        const existing = round.entries.find((e) => e.teamId === entry.teamId);
        await tx.roundTeam.update({
          where: { id: existing.id },
          data: { bid: entry.bid, tricks: entry.tricks },
        });
      }
      await recomputeGame(tx, game.id);
    });

    const state = await broadcast(roomId);
    res.json(state);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to edit round.' });
  }
});

io.on('connection', (socket) => {
  socket.on('join', async (roomId) => {
    const room = String(roomId ?? '').toUpperCase();
    socket.join(room);
    const state = await getGameState(room);
    if (state) socket.emit('gameState', state);
  });
});

// Serve the built frontend in production
const clientDist = path.resolve(__dirname, '../../client/dist');
app.use(express.static(clientDist));
app.get(/^(?!\/api).*/, (_req, res) => {
  res.sendFile(path.join(clientDist, 'index.html'), (err) => {
    if (err) res.status(404).send('Frontend not built. Run: npm run build in client/');
  });
});

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => console.log(`Spades server listening on :${PORT}`));
