import crypto from 'node:crypto';
import {
  BANKNOTE_DECK_DISTRIBUTION,
  CASINO_NUMBERS,
  INITIAL_DICE_PER_PLAYER,
  MIN_CASINO_TOTAL,
  TOTAL_ROUNDS,
  type CasinoNumber,
  type CasinoResolution,
  type CasinoResolutionStack,
  type CasinoState,
  type FinalRankingEntry,
  type PlayerState,
  type RoundResolution,
} from '../shared/types.js';

export type RandomIntFn = (minInclusive: number, maxExclusive: number) => number;

export const defaultRandomInt: RandomIntFn = (min, max) => crypto.randomInt(min, max);

/**
 * Build and Fisher-Yates shuffle a standard 54-card banknote deck.
 */
export function createShuffledDeck(randomInt: RandomIntFn = defaultRandomInt): number[] {
  const deck: number[] = [];
  for (const { value, count } of BANKNOTE_DECK_DISTRIBUTION) {
    for (let i = 0; i < count; i++) {
      deck.push(value);
    }
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = randomInt(0, i + 1);
    const tmp = deck[i];
    deck[i] = deck[j];
    deck[j] = tmp;
  }
  return deck;
}

/**
 * Draw bills for each of the 6 casinos until each casino's total is >= 50k.
 * Bills on each casino are sorted descending (largest first).
 * If the deck runs empty mid-draw (extremely rare), a fresh shuffled deck is appended.
 */
export function dealCasinosForRound(
  deck: number[],
  randomInt: RandomIntFn = defaultRandomInt
): CasinoState[] {
  const casinos: CasinoState[] = [];

  for (const casinoId of CASINO_NUMBERS) {
    const bills: number[] = [];
    let sum = 0;

    while (sum < MIN_CASINO_TOTAL) {
      if (deck.length === 0) {
        deck.push(...createShuffledDeck(randomInt));
      }
      const bill = deck.pop()!;
      bills.push(bill);
      sum += bill;
    }

    bills.sort((a, b) => b - a);
    casinos.push({
      id: casinoId,
      bills,
      diceByPlayer: {},
    });
  }

  return casinos;
}

/**
 * Roll `count` dice on the server, returning sorted values in 1..6.
 */
export function rollDice(
  count: number,
  randomInt: RandomIntFn = defaultRandomInt
): CasinoNumber[] {
  if (count <= 0) return [];
  const results: CasinoNumber[] = [];
  for (let i = 0; i < count; i++) {
    results.push(randomInt(1, 7) as CasinoNumber);
  }
  results.sort((a, b) => a - b);
  return results;
}

/**
 * Validate and extract how many dice of `value` exist in `currentRoll`.
 */
export function countDiceOfValue(roll: CasinoNumber[], value: CasinoNumber): number {
  let count = 0;
  for (const die of roll) {
    if (die === value) count++;
  }
  return count;
}

/**
 * Find the next player in circular room order who still has at least 1 die left.
 * Returns null when no player has remaining dice (end of round).
 */
export function findNextPlayerWithDice(
  players: PlayerState[],
  currentPlayerId: string
): string | null {
  if (players.length === 0) return null;
  const currentIdx = players.findIndex((p) => p.id === currentPlayerId);
  const startIdx = currentIdx === -1 ? 0 : currentIdx;

  for (let offset = 1; offset <= players.length; offset++) {
    const candidate = players[(startIdx + offset) % players.length];
    if (candidate.remainingDice > 0) {
      return candidate.id;
    }
  }
  return null;
}

/**
 * Resolve a single casino strictly per rules.md:
 * 1. Count dice per player on this casino (ignoring 0).
 * 2. Tie cancellation: if 2+ players have the exact same dice count, ALL of them
 *    cancel each other out and win nothing on this casino.
 * 3. Bill distribution: remaining players sorted descending by dice count
 *    receive bills sorted descending (1st gets highest bill, 2nd gets 2nd, etc.).
 */
export function resolveCasino(
  casino: CasinoState,
  players: PlayerState[]
): CasinoResolution {
  const playerMap = new Map(players.map((p) => [p.id, p]));
  const entries = Object.entries(casino.diceByPlayer)
    .filter(([, count]) => count > 0)
    .map(([playerId, diceCount]) => ({
      playerId,
      diceCount,
      player: playerMap.get(playerId),
    }))
    .filter((e): e is { playerId: string; diceCount: number; player: PlayerState } => Boolean(e.player));

  // Count frequencies of each dice count to detect ties
  const countFreq = new Map<number, number>();
  for (const entry of entries) {
    countFreq.set(entry.diceCount, (countFreq.get(entry.diceCount) ?? 0) + 1);
  }

  const cancelledCounts = Array.from(countFreq.entries())
    .filter(([, freq]) => freq >= 2)
    .map(([count]) => count)
    .sort((a, b) => b - a);

  const cancelledSet = new Set(cancelledCounts);

  // Sort entries descending by dice count, then by player order in room for deterministic display
  const playerOrder = new Map(players.map((p, idx) => [p.id, idx]));
  entries.sort((a, b) => {
    if (b.diceCount !== a.diceCount) return b.diceCount - a.diceCount;
    return (playerOrder.get(a.playerId) ?? 0) - (playerOrder.get(b.playerId) ?? 0);
  });

  const sortedBills = [...casino.bills].sort((a, b) => b - a);
  let billIdx = 0;
  let eligibleRank = 1;

  const stacks: CasinoResolutionStack[] = entries.map((entry) => {
    const cancelled = cancelledSet.has(entry.diceCount);
    if (cancelled) {
      return {
        playerId: entry.playerId,
        playerName: entry.player.name,
        playerColor: entry.player.color,
        diceCount: entry.diceCount,
        cancelled: true,
        rank: null,
        wonBill: null,
      };
    }

    const wonBill = billIdx < sortedBills.length ? sortedBills[billIdx] : null;
    billIdx++;
    const rank = eligibleRank++;

    return {
      playerId: entry.playerId,
      playerName: entry.player.name,
      playerColor: entry.player.color,
      diceCount: entry.diceCount,
      cancelled: false,
      rank,
      wonBill,
    };
  });

  const unclaimedBills = sortedBills.slice(Math.min(billIdx, sortedBills.length));

  return {
    casinoId: casino.id,
    bills: sortedBills,
    stacks,
    cancelledCounts,
    unclaimedBills,
  };
}

/**
 * Resolve all 6 casinos at the end of a round and update player cash/bills.
 */
export function resolveRound(
  round: number,
  casinos: CasinoState[],
  players: PlayerState[]
): RoundResolution {
  const orderedCasinos = [...casinos].sort((a, b) => a.id - b.id);
  const casinoResolutions: CasinoResolution[] = [];
  const roundEarnings: Record<string, number> = {};
  const roundBillsWon: Record<string, number[]> = {};

  for (const player of players) {
    roundEarnings[player.id] = 0;
    roundBillsWon[player.id] = [];
  }

  for (const casino of orderedCasinos) {
    const res = resolveCasino(casino, players);
    casinoResolutions.push(res);

    for (const stack of res.stacks) {
      if (stack.wonBill !== null) {
        const player = players.find((p) => p.id === stack.playerId);
        if (player) {
          player.wonBills.push(stack.wonBill);
          player.wonBills.sort((a, b) => b - a);
          player.totalCash += stack.wonBill;
          roundEarnings[player.id] = (roundEarnings[player.id] ?? 0) + stack.wonBill;
          roundBillsWon[player.id].push(stack.wonBill);
        }
      }
    }
  }

  return {
    round,
    casinos: casinoResolutions,
    roundEarnings,
    roundBillsWon,
  };
}

/**
 * Compare two players for final ranking per rules.md:
 * 1. Highest totalCash
 * 2. Tie-breaker: highest individual banknote (and then subsequent highest bills if still tied)
 */
function comparePlayerFinalStanding(a: PlayerState, b: PlayerState): number {
  if (b.totalCash !== a.totalCash) {
    return b.totalCash - a.totalCash;
  }
  const billsA = [...a.wonBills].sort((x, y) => y - x);
  const billsB = [...b.wonBills].sort((x, y) => y - x);
  const maxLen = Math.max(billsA.length, billsB.length);
  for (let i = 0; i < maxLen; i++) {
    const valA = billsA[i] ?? 0;
    const valB = billsB[i] ?? 0;
    if (valB !== valA) return valB - valA;
  }
  return 0;
}

/**
 * Compute final rankings after Round 4.
 */
export function computeFinalRankings(players: PlayerState[]): FinalRankingEntry[] {
  const sorted = [...players].sort(comparePlayerFinalStanding);
  const rankings: FinalRankingEntry[] = [];

  for (let i = 0; i < sorted.length; i++) {
    const p = sorted[i];
    const sortedBills = [...p.wonBills].sort((a, b) => b - a);
    const highestBill = sortedBills[0] ?? 0;

    let rank = i + 1;
    if (i > 0 && comparePlayerFinalStanding(sorted[i - 1], p) === 0) {
      rank = rankings[i - 1].rank;
    }

    rankings.push({
      rank,
      playerId: p.id,
      playerName: p.name,
      playerColor: p.color,
      totalCash: p.totalCash,
      highestBill,
      wonBills: sortedBills,
      isWinner: rank === 1,
    });
  }

  return rankings;
}

/**
 * Reset player dice for a new round.
 */
export function resetPlayersForRound(players: PlayerState[]): void {
  for (const player of players) {
    player.remainingDice = INITIAL_DICE_PER_PLAYER;
  }
}

/**
 * Check if a game has reached its final round.
 */
export function isFinalRound(round: number): boolean {
  return round >= TOTAL_ROUNDS;
}
