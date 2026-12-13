import { describe, expect, it } from 'vitest';
import { chooseBotDiceValue } from './botPlayer.js';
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

function makeEmptyCasinos(billsByCasino: Record<number, number[]>): CasinoState[] {
  return ([1, 2, 3, 4, 5, 6] as const).map((id) => ({
    id,
    bills: billsByCasino[id] ?? [50],
    diceByPlayer: {},
  }));
}

describe('botPlayer AI decision making', () => {
  it('chooses the higher-value casino when uncontested', () => {
    const players = [
      makePlayer({ id: 'human', name: 'Alice', color: 'red', remainingDice: 6 }),
      makePlayer({
        id: 'bot1',
        name: 'Bot Vega',
        color: 'blue',
        isBot: true,
        botDifficulty: 'tactical',
        remainingDice: 6,
      }),
    ];

    const casinos = makeEmptyCasinos({
      1: [50],
      2: [90],
      3: [50],
      4: [60],
      5: [50],
      6: [50],
    });

    const choice = chooseBotDiceValue({
      botId: 'bot1',
      difficulty: 'tactical',
      currentRoll: [1, 2, 5],
      casinos,
      players,
    });

    expect(choice).toBe(2);
  });

  it('avoids creating a self-cancelling tie when a safe winning casino is available', () => {
    const players = [
      makePlayer({ id: 'human', name: 'Alice', color: 'red', remainingDice: 4 }),
      makePlayer({
        id: 'bot1',
        name: 'Bot Vega',
        color: 'blue',
        isBot: true,
        botDifficulty: 'tactical',
        remainingDice: 4,
      }),
    ];

    const casinos = makeEmptyCasinos({
      1: [60],
      2: [70],
      3: [50],
      4: [50],
      5: [50],
      6: [50],
    });
    // Human already has 2 dice on Casino 2; placing 2 dice there would create a 2-2 tie!
    casinos[1].diceByPlayer = { human: 2 };

    for (const difficulty of ['cautious', 'tactical'] as const) {
      const choice = chooseBotDiceValue({
        botId: 'bot1',
        difficulty,
        currentRoll: [1, 2, 2],
        casinos,
        players,
      });
      // Should take safe 60k on Casino 1 instead of tying 2-2 on Casino 2
      expect(choice).toBe(1);
    }
  });

  it('breaks its own existing tie on a lucrative casino when possible', () => {
    const players = [
      makePlayer({ id: 'human', name: 'Alice', color: 'red', remainingDice: 2 }),
      makePlayer({
        id: 'bot1',
        name: 'Bot Vega',
        color: 'blue',
        isBot: true,
        botDifficulty: 'tactical',
        remainingDice: 3,
      }),
    ];

    const casinos = makeEmptyCasinos({
      1: [50],
      2: [50],
      3: [50],
      4: [90],
      5: [50],
      6: [50],
    });
    // Tied 2-2 on Casino 4 (90k)
    casinos[3].diceByPlayer = { human: 2, bot1: 2 };

    const choice = chooseBotDiceValue({
      botId: 'bot1',
      difficulty: 'tactical',
      currentRoll: [1, 4, 5],
      casinos,
      players,
    });

    expect(choice).toBe(4);
  });

  it('tactical AI temporizes early by spending fewer dice when holding many dice for equal payout', () => {
    const players = [
      makePlayer({ id: 'human', name: 'Alice', color: 'red', remainingDice: 8 }),
      makePlayer({
        id: 'bot1',
        name: 'Bot Vega',
        color: 'blue',
        isBot: true,
        botDifficulty: 'tactical',
        remainingDice: 8,
      }),
    ];

    const casinos = makeEmptyCasinos({
      1: [50],
      2: [50],
      3: [50],
      4: [50],
      5: [50],
      6: [50],
    });

    // Roll has four 3s and a single 6 on identical 50k casinos -> tactical bot stalls with 1 die (6)
    const choice = chooseBotDiceValue({
      botId: 'bot1',
      difficulty: 'tactical',
      currentRoll: [3, 3, 3, 3, 6],
      casinos,
      players,
    });

    expect(choice).toBe(6);
  });
});

describe('RoomManager solo mode & mixed human/bot rooms', () => {
  it('creates an instant solo game with 1..4 bots and rejects invalid counts', () => {
    const manager = new RoomManager();

    expect(manager.createSoloGame('s1', 'Alice', 0, 'tactical').ok).toBe(false);
    expect(manager.createSoloGame('s1', 'Alice', 5, 'tactical').ok).toBe(false);

    const solo = manager.createSoloGame('s1', 'Alice', 2, 'tactical');
    expect(solo.ok).toBe(true);
    if (!solo.ok) return;

    expect(solo.state.phase).toBe('PLAYING');
    expect(solo.state.round).toBe(1);
    expect(solo.state.players).toHaveLength(3);
    expect(solo.state.players[0].isBot).toBe(false);
    expect(solo.state.players[0].isHost).toBe(true);
    expect(solo.state.players[1].isBot).toBe(true);
    expect(solo.state.players[2].isBot).toBe(true);
    expect(solo.state.players[1].botDifficulty).toBe('tactical');
  });

  it('allows host to add and remove bots in lobby and transfers host only to humans', () => {
    const manager = new RoomManager();

    const created = manager.createRoom('s1', 'Alice');
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const joined = manager.joinRoom('s2', created.roomCode, 'Bob');
    expect(joined.ok).toBe(true);

    // Non-host cannot add bot
    expect(manager.addBot('s2', 'cautious').ok).toBe(false);

    // Host adds 2 bots -> total 4 players
    const bot1Res = manager.addBot('s1', 'cautious');
    expect(bot1Res.ok).toBe(true);
    const bot2Res = manager.addBot('s1', 'tactical');
    expect(bot2Res.ok).toBe(true);
    if (!bot2Res.ok) return;
    expect(bot2Res.state.players).toHaveLength(4);

    // Host removes first bot
    const botToRemove = bot2Res.state.players.find((p) => p.isBot)!;
    expect(manager.removeBot('s2', botToRemove.id).ok).toBe(false);
    const removed = manager.removeBot('s1', botToRemove.id);
    expect(removed.ok).toBe(true);
    if (!removed.ok) return;
    expect(removed.state.players).toHaveLength(3);

    // Host Alice leaves -> host transfers to Bob (human), NOT the bot
    const leftAlice = manager.leaveRoom('s1');
    expect(leftAlice?.state).not.toBeNull();
    const bob = leftAlice!.state!.players.find((p) => p.name === 'Bob');
    const remainingBot = leftAlice!.state!.players.find((p) => p.isBot);
    expect(bob?.isHost).toBe(true);
    expect(remainingBot?.isHost).toBe(false);

    // Last human Bob leaves -> room cleaned up even though bot remained
    const leftBob = manager.leaveRoom('s2');
    expect(leftBob?.state).toBeNull();
    expect(manager.getRoomState(created.roomCode)).toBeNull();
  });

  it('plays a complete 4-round mixed game (2 humans + 2 bots) to GAME_OVER', () => {
    const manager = new RoomManager();

    const created = manager.createRoom('s1', 'Alice');
    if (!created.ok) throw new Error('create failed');
    const joined = manager.joinRoom('s2', created.roomCode, 'Bob');
    if (!joined.ok) throw new Error('join failed');

    expect(manager.addBot('s1', 'cautious').ok).toBe(true);
    expect(manager.addBot('s1', 'tactical').ok).toBe(true);

    const started = manager.startGame('s1');
    expect(started.ok).toBe(true);
    if (!started.ok) return;

    let state = started.state;
    const humanSocketById = new Map<string, string>([
      [created.playerId!, 's1'],
      [joined.playerId!, 's2'],
    ]);

    for (let round = 1; round <= 4; round++) {
      let guard = 0;
      while (state.phase === 'PLAYING' && guard < 100) {
        guard++;
        const active = state.players.find((p) => p.id === state.activePlayerId)!;
        if (active.isBot) {
          const r = manager.rollDiceForBot(state.code, active.id);
          expect(r.ok).toBe(true);
          if (!r.ok) return;
          state = r.state;

          const chosen = chooseBotDiceValue({
            botId: active.id,
            difficulty: active.botDifficulty ?? 'tactical',
            currentRoll: state.currentRoll,
            casinos: state.casinos,
            players: state.players,
          });
          const p = manager.placeDiceForBot(state.code, active.id, chosen);
          expect(p.ok).toBe(true);
          if (!p.ok) return;
          state = p.state;
        } else {
          const sock = humanSocketById.get(active.id)!;
          const r = manager.rollDiceAction(sock);
          expect(r.ok).toBe(true);
          if (!r.ok) return;
          state = r.state;

          const p = manager.placeDiceAction(sock, state.currentRoll[0]);
          expect(p.ok).toBe(true);
          if (!p.ok) return;
          state = p.state;
        }
      }

      expect(state.phase).toBe('ROUND_RESOLUTION');
      const next = manager.nextRoundAction('s1');
      expect(next.ok).toBe(true);
      if (!next.ok) return;
      state = next.state;
    }

    expect(state.phase).toBe('GAME_OVER');
    expect(state.finalRankings).toHaveLength(4);
    expect(state.finalRankings[0].isWinner).toBe(true);
  });
});
