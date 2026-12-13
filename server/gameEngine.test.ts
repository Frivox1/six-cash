import { describe, expect, it } from 'vitest';
import {
  computeFinalRankings,
  createShuffledDeck,
  dealCasinosForRound,
  findNextPlayerWithDice,
  resolveCasino,
  rollDice,
} from './gameEngine.js';
import { RoomManager } from './roomManager.js';
import type { CasinoState, PlayerState } from '../shared/types.js';

function makePlayer(overrides: Partial<PlayerState> & { id: string; name: string }): PlayerState {
  return {
    color: 'red',
    isHost: false,
    isBot: false,
    connected: true,
    remainingDice: 8,
    wonBills: [],
    totalCash: 0,
    ...overrides,
  };
}

describe('gameEngine', () => {
  it('creates the exact 54-card banknote deck from rules.md', () => {
    const deck = createShuffledDeck();
    expect(deck).toHaveLength(54);

    const counts = new Map<number, number>();
    for (const bill of deck) {
      counts.set(bill, (counts.get(bill) ?? 0) + 1);
    }

    expect(counts.get(10)).toBe(5);
    expect(counts.get(20)).toBe(8);
    expect(counts.get(30)).toBe(8);
    expect(counts.get(40)).toBe(6);
    expect(counts.get(50)).toBe(6);
    expect(counts.get(60)).toBe(5);
    expect(counts.get(70)).toBe(5);
    expect(counts.get(80)).toBe(5);
    expect(counts.get(90)).toBe(6);
  });

  it('deals bills per casino stopping as soon as sum >= 50k and sorts descending', () => {
    // Deck pops from the end
    const riggedDeck = [
      // Casino 6: 60 -> stop
      60,
      // Casino 5: 10 + 10 + 30 = 50 -> stop
      30, 10, 10,
      // Casino 4: 40 + 50 = 90 -> stop
      50, 40,
      // Casino 3: 30 + 20 = 50 -> stop
      20, 30,
      // Casino 2: 90 -> stop
      90,
      // Casino 1: 20 + 20 + 40 = 80 -> stop
      40, 20, 20,
    ];

    const casinos = dealCasinosForRound(riggedDeck);
    expect(casinos).toHaveLength(6);

    expect(casinos[0].bills).toEqual([40, 20, 20]);
    expect(casinos[1].bills).toEqual([90]);
    expect(casinos[2].bills).toEqual([30, 20]);
    expect(casinos[3].bills).toEqual([50, 40]);
    expect(casinos[4].bills).toEqual([30, 10, 10]);
    expect(casinos[5].bills).toEqual([60]);
    expect(riggedDeck).toHaveLength(0);
  });

  it('rolls the requested number of dice with values in 1..6', () => {
    const rolled = rollDice(8);
    expect(rolled).toHaveLength(8);
    for (const d of rolled) {
      expect(d).toBeGreaterThanOrEqual(1);
      expect(d).toBeLessThanOrEqual(6);
    }
  });

  it('cancels tied players and awards highest bills to remaining players', () => {
    const players = [
      makePlayer({ id: 'p1', name: 'Alice', color: 'red' }),
      makePlayer({ id: 'p2', name: 'Bob', color: 'blue' }),
      makePlayer({ id: 'p3', name: 'Chloe', color: 'green' }),
      makePlayer({ id: 'p4', name: 'Dan', color: 'yellow' }),
    ];

    // Alice (4) & Bob (4) cancel out! Chloe (3) wins 80k, Dan (1) wins 20k.
    const casino: CasinoState = {
      id: 4,
      bills: [80, 20],
      diceByPlayer: { p1: 4, p2: 4, p3: 3, p4: 1 },
    };

    const res = resolveCasino(casino, players);
    expect(res.cancelledCounts).toEqual([4]);
    expect(res.unclaimedBills).toEqual([]);

    const byId = new Map(res.stacks.map((s) => [s.playerId, s]));
    expect(byId.get('p1')?.cancelled).toBe(true);
    expect(byId.get('p1')?.wonBill).toBeNull();
    expect(byId.get('p2')?.cancelled).toBe(true);
    expect(byId.get('p2')?.wonBill).toBeNull();
    expect(byId.get('p3')?.cancelled).toBe(false);
    expect(byId.get('p3')?.wonBill).toBe(80);
    expect(byId.get('p4')?.cancelled).toBe(false);
    expect(byId.get('p4')?.wonBill).toBe(20);
  });

  it('leaves second bill unclaimed when 2nd and 3rd place tie', () => {
    const players = [
      makePlayer({ id: 'p1', name: 'Alice', color: 'red' }),
      makePlayer({ id: 'p2', name: 'Bob', color: 'blue' }),
      makePlayer({ id: 'p3', name: 'Chloe', color: 'green' }),
    ];

    const casino: CasinoState = {
      id: 2,
      bills: [50, 30],
      diceByPlayer: { p1: 5, p2: 2, p3: 2 },
    };

    const res = resolveCasino(casino, players);
    expect(res.cancelledCounts).toEqual([2]);
    expect(res.unclaimedBills).toEqual([30]);
    expect(res.stacks.find((s) => s.playerId === 'p1')?.wonBill).toBe(50);
    expect(res.stacks.find((s) => s.playerId === 'p2')?.cancelled).toBe(true);
    expect(res.stacks.find((s) => s.playerId === 'p3')?.cancelled).toBe(true);
  });

  it('skips players with 0 remaining dice and returns null when all are at 0', () => {
    const players = [
      makePlayer({ id: 'p1', name: 'A', remainingDice: 0 }),
      makePlayer({ id: 'p2', name: 'B', remainingDice: 0 }),
      makePlayer({ id: 'p3', name: 'C', remainingDice: 2 }),
    ];

    expect(findNextPlayerWithDice(players, 'p1')).toBe('p3');
    expect(findNextPlayerWithDice(players, 'p3')).toBe('p3');

    players[2].remainingDice = 0;
    expect(findNextPlayerWithDice(players, 'p3')).toBeNull();
  });

  it('breaks final score ties using highest individual banknote', () => {
    const players = [
      makePlayer({ id: 'p1', name: 'Alice', totalCash: 100, wonBills: [60, 40] }),
      makePlayer({ id: 'p2', name: 'Bob', totalCash: 100, wonBills: [80, 20] }),
      makePlayer({ id: 'p3', name: 'Chloe', totalCash: 90, wonBills: [90] }),
    ];

    const rankings = computeFinalRankings(players);
    expect(rankings[0].playerId).toBe('p2');
    expect(rankings[0].rank).toBe(1);
    expect(rankings[0].isWinner).toBe(true);
    expect(rankings[1].playerId).toBe('p1');
    expect(rankings[1].rank).toBe(2);
    expect(rankings[1].isWinner).toBe(false);
    expect(rankings[2].playerId).toBe('p3');
    expect(rankings[2].rank).toBe(3);
  });
});

describe('RoomManager full 4-round lifecycle', () => {
  it('enforces server validation and plays a full 2-player 4-round game to GAME_OVER', () => {
    const manager = new RoomManager();

    const created = manager.createRoom('s1', 'Alice');
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    // Cannot start with 1 player
    expect(manager.startGame('s1').ok).toBe(false);

    const joined = manager.joinRoom('s2', created.roomCode, 'Bob');
    expect(joined.ok).toBe(true);
    if (!joined.ok) return;

    // Non-host cannot start
    expect(manager.startGame('s2').ok).toBe(false);

    // Host starts
    const started = manager.startGame('s1');
    expect(started.ok).toBe(true);
    if (!started.ok) return;

    let state = started.state;
    expect(state.phase).toBe('PLAYING');
    expect(state.round).toBe(1);
    expect(state.casinos).toHaveLength(6);
    for (const c of state.casinos) {
      const sum = c.bills.reduce((acc, v) => acc + v, 0);
      expect(sum).toBeGreaterThanOrEqual(50);
    }

    const socketByPlayerId = new Map<string, string>([
      [created.playerId!, 's1'],
      [joined.playerId!, 's2'],
    ]);

    for (let round = 1; round <= 4; round++) {
      expect(state.round).toBe(round);
      expect(state.phase).toBe('PLAYING');

      let safety = 0;
      while (state.phase === 'PLAYING' && safety < 50) {
        safety++;
        const activeSocket = socketByPlayerId.get(state.activePlayerId!)!;
        const otherSocket = activeSocket === 's1' ? 's2' : 's1';

        // Out-of-turn roll rejected
        expect(manager.rollDiceAction(otherSocket).ok).toBe(false);
        // Place before roll rejected
        expect(manager.placeDiceAction(activeSocket, 1).ok).toBe(false);

        const rolled = manager.rollDiceAction(activeSocket);
        expect(rolled.ok).toBe(true);
        if (!rolled.ok) return;
        state = rolled.state;

        // Double roll rejected
        expect(manager.rollDiceAction(activeSocket).ok).toBe(false);

        // Pick a value NOT in currentRoll if one exists and verify server rejects it
        const missingVal = ([1, 2, 3, 4, 5, 6] as const).find(
          (v) => !state.currentRoll.includes(v)
        );
        if (missingVal) {
          expect(manager.placeDiceAction(activeSocket, missingVal).ok).toBe(false);
        }

        // Place first available value
        const chosen = state.currentRoll[0];
        const placed = manager.placeDiceAction(activeSocket, chosen);
        expect(placed.ok).toBe(true);
        if (!placed.ok) return;
        state = placed.state;
      }

      expect(state.phase).toBe('ROUND_RESOLUTION');
      expect(state.roundResolution).not.toBeNull();
      expect(state.players.every((p) => p.remainingDice === 0)).toBe(true);

      // Non-host cannot advance round while host is connected
      expect(manager.nextRoundAction('s2').ok).toBe(false);

      const next = manager.nextRoundAction('s1');
      expect(next.ok).toBe(true);
      if (!next.ok) return;
      state = next.state;
    }

    expect(state.phase).toBe('GAME_OVER');
    expect(state.finalRankings).toHaveLength(2);
    expect(state.finalRankings[0].isWinner).toBe(true);
  });
});
