import type { CasinoState, PlayerState } from '../shared/types';

export interface ProjectedStack {
  playerId: string;
  count: number;
  player: PlayerState;
  isTied: boolean;
}

export interface CasinoProjection {
  stacks: ProjectedStack[];
  eligibleStacks: ProjectedStack[];
  allStacksTied: boolean;
  projectedWinByPlayerId: Map<string, { rank: number; bill: number }>;
}

/**
 * Compute live projected winners for a casino using exact Six & Cash rules:
 * ties cancel out mutually; remaining players sorted descending win bills by rank.
 */
export function computeCasinoProjection(
  casino: CasinoState,
  players: PlayerState[]
): CasinoProjection {
  const playerMap = new Map(players.map((p) => [p.id, p]));

  const rawStacks = Object.entries(casino.diceByPlayer)
    .filter(([, count]) => count > 0)
    .map(([pid, count]) => ({
      playerId: pid,
      count,
      player: playerMap.get(pid),
    }))
    .filter((s): s is { playerId: string; count: number; player: PlayerState } =>
      Boolean(s.player)
    )
    .sort((a, b) => b.count - a.count);

  const freq = new Map<number, number>();
  for (const s of rawStacks) {
    freq.set(s.count, (freq.get(s.count) ?? 0) + 1);
  }

  const stacks: ProjectedStack[] = rawStacks.map((s) => ({
    ...s,
    isTied: (freq.get(s.count) ?? 0) >= 2,
  }));

  const eligibleStacks = stacks.filter((s) => !s.isTied);
  const allStacksTied = stacks.length > 0 && eligibleStacks.length === 0;

  const projectedWinByPlayerId = new Map<string, { rank: number; bill: number }>();
  eligibleStacks.forEach((stack, idx) => {
    if (idx < casino.bills.length) {
      projectedWinByPlayerId.set(stack.playerId, {
        rank: idx + 1,
        bill: casino.bills[idx],
      });
    }
  });

  return {
    stacks,
    eligibleStacks,
    allStacksTied,
    projectedWinByPlayerId,
  };
}

export type PlacementPreview =
  | { status: 'win'; rank: number; bill: number }
  | { status: 'tie' }
  | { status: 'no_bill' };

/**
 * Preview what `playerId` would currently win on `casino` if they added `addCount` dice.
 */
export function simulatePlacementForPlayer(
  casino: CasinoState,
  players: PlayerState[],
  playerId: string,
  addCount: number
): PlacementPreview {
  const simulatedCasino: CasinoState = {
    id: casino.id,
    bills: casino.bills,
    diceByPlayer: {
      ...casino.diceByPlayer,
      [playerId]: (casino.diceByPlayer[playerId] ?? 0) + addCount,
    },
  };

  const proj = computeCasinoProjection(simulatedCasino, players);
  const myStack = proj.stacks.find((s) => s.playerId === playerId);
  if (myStack?.isTied) {
    return { status: 'tie' };
  }
  const win = proj.projectedWinByPlayerId.get(playerId);
  if (win) {
    return { status: 'win', rank: win.rank, bill: win.bill };
  }
  return { status: 'no_bill' };
}

/**
 * Sum of individual bills `playerId` would win across all 6 casinos if the round ended now.
 */
export function computePlayerProjectedRoundCash(
  casinos: CasinoState[],
  players: PlayerState[],
  playerId: string
): number {
  let total = 0;
  for (const casino of casinos) {
    const proj = computeCasinoProjection(casino, players);
    const win = proj.projectedWinByPlayerId.get(playerId);
    if (win) {
      total += win.bill;
    }
  }
  return total;
}
