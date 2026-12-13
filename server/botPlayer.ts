import {
  CASINO_NUMBERS,
  type BotDifficulty,
  type CasinoNumber,
  type CasinoState,
  type PlayerState,
} from '../shared/types.js';
import { resolveCasino } from './gameEngine.js';

export const BOT_NAMES = ['Bot Vega', 'Bot César', 'Bot Royale', 'Bot Mirage', 'Bot Bellagio'];

export interface BotDecisionContext {
  botId: string;
  difficulty: BotDifficulty;
  currentRoll: CasinoNumber[];
  casinos: CasinoState[];
  players: PlayerState[];
}

export interface BotCandidateEvaluation {
  value: CasinoNumber;
  count: number;
  score: number;
}

/**
 * Evaluate every playable dice value in `currentRoll` and return scored candidates.
 */
export function evaluateBotOptions(ctx: BotDecisionContext): BotCandidateEvaluation[] {
  const { botId, difficulty, currentRoll, casinos, players } = ctx;
  const bot = players.find((p) => p.id === botId);
  if (!bot) return [];

  const countsByValue = new Map<CasinoNumber, number>();
  for (const d of currentRoll) {
    countsByValue.set(d, (countsByValue.get(d) ?? 0) + 1);
  }

  const opponentsRemainingDice = players
    .filter((p) => p.id !== botId)
    .reduce((sum, p) => sum + p.remainingDice, 0);
  const maxOpponentDice = players
    .filter((p) => p.id !== botId)
    .reduce((max, p) => Math.max(max, p.remainingDice), 0);

  const evaluations: BotCandidateEvaluation[] = [];

  for (const value of CASINO_NUMBERS) {
    const count = countsByValue.get(value) ?? 0;
    if (count === 0) continue;

    const casino = casinos.find((c) => c.id === value);
    if (!casino) continue;

    const existingOnCasino = casino.diceByPlayer[botId] ?? 0;
    const newTotal = existingOnCasino + count;

    // Simulate casino state BEFORE and AFTER placing these dice
    const beforeRes = resolveCasino(casino, players);
    const simulatedCasino: CasinoState = {
      id: casino.id,
      bills: [...casino.bills],
      diceByPlayer: {
        ...casino.diceByPlayer,
        [botId]: newTotal,
      },
    };
    const afterRes = resolveCasino(simulatedCasino, players);

    const beforeSelf = beforeRes.stacks.find((s) => s.playerId === botId);
    const afterSelf = afterRes.stacks.find((s) => s.playerId === botId);

    const beforeBill = beforeSelf?.wonBill ?? 0;
    const afterBill = afterSelf?.wonBill ?? 0;
    const marginalGain = afterBill - beforeBill;

    const wasTied = Boolean(beforeSelf?.cancelled);
    const becomesTied = Boolean(afterSelf?.cancelled);

    // Check which opponents are currently tied/displaced on this casino
    const opponentEntries = Object.entries(casino.diceByPlayer)
      .filter(([pid, c]) => pid !== botId && c > 0)
      .map(([pid, c]) => ({ pid, count: c }));

    const maxOppOnCasino = opponentEntries.reduce((m, e) => Math.max(m, e.count), 0);
    const topBill = casino.bills[0] ?? 0;

    // Check how much cash opponents lose because of this move (e.g. overtaking or tie-sabotage)
    const beforeOppTotal = beforeRes.stacks
      .filter((s) => s.playerId !== botId)
      .reduce((acc, s) => acc + (s.wonBill ?? 0), 0);
    const afterOppTotal = afterRes.stacks
      .filter((s) => s.playerId !== botId)
      .reduce((acc, s) => acc + (s.wonBill ?? 0), 0);
    const opponentDenied = Math.max(0, beforeOppTotal - afterOppTotal);

    let score = 0;

    if (difficulty === 'cautious') {
      // PRUDENT AI:
      // Prioritizes safe immediate bill gains, strongly avoids creating ties,
      // and avoids wasting dice where it doesn't improve its payout.
      score += marginalGain * 1.4;
      score += afterBill * 0.35;

      if (wasTied && !becomesTied && afterBill > 0) {
        score += 35; // Great: broke out of a tie!
      }

      if (becomesTied) {
        // Strongly avoid tying yourself
        score -= 70 + count * 12;
      }

      if (marginalGain <= 0 && !wasTied) {
        // Already winning this casino or still winning nothing: low incentive
        if (beforeBill > 0 && opponentsRemainingDice > 0 && newTotal - maxOppOnCasino <= 2) {
          // Small safety reinforcement if lead is thin
          score += 10;
        } else {
          score -= 22;
        }
      }

      // Mild preference for casinos with higher top bill when otherwise comparable
      score += topBill * 0.12;
      // Mild preference for spending fewer dice if move gains nothing
      if (afterBill === 0) {
        score -= count * 6;
      }
    } else {
      // TACTICAL AI:
      // 1. Evaluates available bill values & marginal gain
      // 2. Evaluates tie creation/avoidance AND opponent sabotage/denial
      // 3. Evaluates risk of being tied/overtaken later by opponents with dice remaining
      // 4. Evaluates tempo / stalling advantage (spending fewer dice early when holding many dice)

      score += marginalGain * 1.6;
      score += afterBill * 0.25;

      // Breaking an existing tie is very strong
      if (wasTied && !becomesTied && afterBill > 0) {
        score += 42;
      }

      if (becomesTied) {
        // Creating a self-tie: normally bad, EXCEPT cheap 1-die sabotage denying a rival >= 70k
        const sabotageValue = opponentDenied >= 70 && count === 1 && existingOnCasino === 0
          ? opponentDenied * 0.55
          : opponentDenied * 0.18;
        const selfTiePenalty = 58 + (existingOnCasino + count) * 14 + beforeBill * 0.8;
        score += sabotageValue - selfTiePenalty;
      } else {
        // Overtaking or blocking an opponent without tying ourselves is doubly valuable
        score += opponentDenied * 0.38;
      }

      // Risk of being tied or overtaken later if opponents still have dice left
      if (opponentsRemainingDice > 0 && afterBill > 0 && !becomesTied) {
        const leadMargin = newTotal - maxOppOnCasino;
        if (leadMargin === 1 && maxOpponentDice >= 2) {
          // Fragile 1-die lead on a tempting casino: slight discount
          score -= Math.min(18, topBill * 0.18);
        } else if (leadMargin >= 2 && existingOnCasino > 0) {
          // Solidifying a safe majority on a high-value casino
          score += Math.min(16, afterBill * 0.15);
        }
      }

      // Tempo / Stalling advantage ("temporiser"):
      // When the bot still has plenty of dice (>= 5) AND opponents still have dice,
      // playing a smaller group (1-2 dice) preserves flexibility to react to rivals later!
      if (bot.remainingDice >= 5 && opponentsRemainingDice >= 3) {
        if (count === 1) {
          score += 24;
        } else if (count === 2) {
          score += 12;
        } else if (count >= 4 && afterBill < 80) {
          // Avoid dumping 4+ dice early unless it's for an 80k-90k jackpot
          score -= (count - 2) * 16;
        }
      }

      // Dice efficiency: avoid over-committing many dice for small bills or redundant leads
      if (marginalGain <= 0 && !wasTied) {
        if (beforeBill > 0) {
          // Already winning this casino: only reinforce if lead is thin & opponents have dice
          const currentLead = existingOnCasino - maxOppOnCasino;
          if (currentLead <= 1 && opponentsRemainingDice > 0 && beforeBill >= 60 && count <= 2) {
            score += 14;
          } else {
            score -= 30 + count * 8;
          }
        } else {
          // Still winning nothing after placing: minimize dice lost!
          score -= 18 + count * 10;
        }
      }

      // Endgame closing: when opponents are out of dice, pure deterministic cash maximization!
      if (opponentsRemainingDice === 0) {
        score = marginalGain * 3.0 + (becomesTied ? -120 : 0) - count * 2;
      }
    }

    evaluations.push({ value, count, score });
  }

  evaluations.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return b.value - a.value;
  });

  return evaluations;
}

/**
 * Pick the best casino value for the bot to place from its current roll.
 */
export function chooseBotDiceValue(ctx: BotDecisionContext): CasinoNumber {
  const ranked = evaluateBotOptions(ctx);
  if (ranked.length === 0) {
    return ctx.currentRoll[0] ?? 1;
  }
  return ranked[0].value;
}
