import { describe, expect, it } from 'vitest';
import {
  computeCasinoProjection,
  computePlayerProjectedRoundCash,
  simulatePlacementForPlayer,
} from './casinoProjection';
import type { CasinoState, PlayerState } from '../shared/types';

function makePlayer(id: string, name: string, color: PlayerState['color']): PlayerState {
  return {
    id,
    name,
    color,
    isHost: false,
    isBot: false,
    connected: true,
    remainingDice: 4,
    wonBills: [],
    totalCash: 0,
  };
}

describe('casinoProjection', () => {
  const players = [
    makePlayer('me', 'Valery', 'red'),
    makePlayer('p2', 'Bot Vega', 'blue'),
    makePlayer('p3', 'Bot César', 'green'),
  ];

  it('identifies the exact bill won by the local player after cancelling ties', () => {
    const casino: CasinoState = {
      id: 4,
      bills: [80, 20],
      // Bot Vega & Bot César tie at 3 -> cancelled; local player with 2 wins 80k (#1)!
      diceByPlayer: { p2: 3, p3: 3, me: 2 },
    };

    const proj = computeCasinoProjection(casino, players);
    expect(proj.projectedWinByPlayerId.get('me')).toEqual({ rank: 1, bill: 80 });
    expect(proj.projectedWinByPlayerId.get('p2')).toBeUndefined();
    expect(proj.projectedWinByPlayerId.get('p3')).toBeUndefined();
  });

  it('simulates placement preview (win, tie, and out-of-bills)', () => {
    const casino: CasinoState = {
      id: 2,
      bills: [70],
      diceByPlayer: { p2: 2 },
    };

    // Placing 1 die -> 2nd place on 1-bill casino -> no_bill
    expect(simulatePlacementForPlayer(casino, players, 'me', 1)).toEqual({ status: 'no_bill' });
    // Placing 2 dice -> ties Bot Vega (2-2) -> tie
    expect(simulatePlacementForPlayer(casino, players, 'me', 2)).toEqual({ status: 'tie' });
    // Placing 3 dice -> takes #1 for 70k
    expect(simulatePlacementForPlayer(casino, players, 'me', 3)).toEqual({
      status: 'win',
      rank: 1,
      bill: 70,
    });
  });

  it('sums projected winnings across all 6 casinos for the local player', () => {
    const casinos: CasinoState[] = [
      { id: 1, bills: [90], diceByPlayer: { me: 3, p2: 1 } }, // +90k
      { id: 2, bills: [60, 20], diceByPlayer: { p2: 4, me: 2 } }, // +20k (#2)
      { id: 3, bills: [50], diceByPlayer: { me: 2, p3: 2 } }, // tied -> 0
      { id: 4, bills: [80], diceByPlayer: {} }, // 0
      { id: 5, bills: [70], diceByPlayer: { p3: 3, me: 1 } }, // hors billet -> 0
      { id: 6, bills: [50], diceByPlayer: { me: 1 } }, // +50k
    ];

    expect(computePlayerProjectedRoundCash(casinos, players, 'me')).toBe(160);
  });
});
