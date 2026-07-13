// Pure game logic: validation + scoring. No DB or network access here.

export const BAG_LIMIT = 5;
export const BAG_PENALTY = 50;

/**
 * Validate bids for a round.
 * Rules:
 *  - each bid is an integer with 0 <= bid <= roundNumber
 *  - sum of all bids must NOT equal roundNumber
 */
export function validateBids(bids, roundNumber, names = []) {
  const errors = [];
  bids.forEach((bid, i) => {
    if (!Number.isInteger(bid) || bid < 0 || bid > roundNumber) {
      const label = names[i] ?? `team ${i + 1}`;
      errors.push(`Bid for ${label} must be between 0 and ${roundNumber} (only ${roundNumber} trick${roundNumber > 1 ? 's' : ''} in round ${roundNumber})`);
    }
  });
  if (errors.length === 0) {
    const total = bids.reduce((a, b) => a + b, 0);
    if (total === roundNumber) {
      errors.push(
        `Total bids (${total}) cannot equal the round number (${roundNumber}). Someone must re-bid.`
      );
    }
  }
  return { valid: errors.length === 0, errors };
}

/**
 * Validate tricks for a round.
 * Rules:
 *  - each tricks value is an integer with 0 <= tricks <= roundNumber
 *  - sum of all tricks must equal roundNumber
 */
export function validateTricks(tricks, roundNumber, names = []) {
  const errors = [];
  tricks.forEach((t, i) => {
    if (!Number.isInteger(t) || t < 0 || t > roundNumber) {
      const label = names[i] ?? `team ${i + 1}`;
      errors.push(`Tricks for ${label} must be between 0 and ${roundNumber}`);
    }
  });
  if (errors.length === 0) {
    const total = tricks.reduce((a, b) => a + b, 0);
    if (total !== roundNumber) {
      errors.push(`Total tricks (${total}) must equal the round number (${roundNumber}).`);
    }
  }
  return { valid: errors.length === 0, errors };
}

/**
 * Score a single team for one round.
 * - made bid:  +bid*10 + 1 point per overtrick; overtricks add bags
 * - missed bid: -bid*10
 * - every time cumulative bags cross a multiple of BAG_LIMIT, deduct BAG_PENALTY
 * Returns { points, newScore, newBags }
 */
export function scoreTeamRound({ bid, tricks, score, bags }) {
  let points;
  let newBags = bags;
  if (tricks >= bid) {
    const overtricks = tricks - bid;
    points = bid * 10 + overtricks;
    newBags = bags + overtricks;
    const penalties = Math.floor(newBags / BAG_LIMIT) - Math.floor(bags / BAG_LIMIT);
    points -= penalties * BAG_PENALTY;
  } else {
    points = -(bid * 10);
  }
  return { points, newScore: score + points, newBags };
}

/**
 * Compute standings sorted by score descending. Returns array of
 * { teamId, name, score, bags, rank } and a leader summary.
 */
export function computeStandings(teams) {
  const sorted = [...teams].sort((a, b) => b.score - a.score);
  const standings = sorted.map((t, i) => ({ ...t, rank: i + 1 }));
  const leader =
    standings.length > 1 && standings[0].score === standings[1].score
      ? null // tie
      : standings[0] ?? null;
  return { standings, leader };
}

/**
 * Total rounds: each team has 2 players, round N deals N cards per player,
 * so the deepest round is floor(52 * decks / (2 * teams)).
 * e.g. 2 decks (104 cards), 4 teams (8 players) -> 13 rounds.
 */
export function defaultTotalRounds(numberOfDecks, numberOfTeams) {
  return Math.floor((52 * numberOfDecks) / (2 * numberOfTeams));
}
