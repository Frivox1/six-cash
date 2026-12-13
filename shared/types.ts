export type PlayerColor = 'red' | 'blue' | 'green' | 'yellow' | 'purple';

export type CasinoNumber = 1 | 2 | 3 | 4 | 5 | 6;

export type GamePhase = 'LOBBY' | 'PLAYING' | 'ROUND_RESOLUTION' | 'GAME_OVER';

export type BotDifficulty = 'cautious' | 'tactical';

export const BOT_DIFFICULTY_META: Record<
  BotDifficulty,
  { label: string; description: string }
> = {
  cautious: {
    label: 'Prudent',
    description: 'Sécurise les billets accessibles et évite les égalités',
  },
  tactical: {
    label: 'Tactique',
    description: 'Optimise les gains, temporise ses dés et piège les égalités',
  },
};

export const PLAYER_COLORS: PlayerColor[] = ['red', 'blue', 'green', 'yellow', 'purple'];

export const CASINO_NUMBERS: CasinoNumber[] = [1, 2, 3, 4, 5, 6];

export const INITIAL_DICE_PER_PLAYER = 8;
export const TOTAL_ROUNDS = 4;
export const MIN_CASINO_TOTAL = 50; // 50k
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 5;

/**
 * Standard Six & Cash banknote deck distribution (in thousands):
 * 5x 10k, 8x 20k, 8x 30k, 6x 40k, 6x 50k, 5x 60k, 5x 70k, 5x 80k, 6x 90k (54 cards)
 */
export const BANKNOTE_DECK_DISTRIBUTION: ReadonlyArray<{ value: number; count: number }> = [
  { value: 10, count: 5 },
  { value: 20, count: 8 },
  { value: 30, count: 8 },
  { value: 40, count: 6 },
  { value: 50, count: 6 },
  { value: 60, count: 5 },
  { value: 70, count: 5 },
  { value: 80, count: 5 },
  { value: 90, count: 6 },
];

export const PLAYER_COLOR_META: Record<
  PlayerColor,
  { label: string; hex: string; softBg: string; border: string; pipHex: string }
> = {
  red: {
    label: 'Rouge',
    hex: '#DC4C4C',
    softBg: 'rgba(220, 76, 76, 0.12)',
    border: 'rgba(220, 76, 76, 0.36)',
    pipHex: '#FAF7F2',
  },
  blue: {
    label: 'Bleu',
    hex: '#4B89DC',
    softBg: 'rgba(75, 137, 220, 0.12)',
    border: 'rgba(75, 137, 220, 0.36)',
    pipHex: '#FAF7F2',
  },
  green: {
    label: 'Vert',
    hex: '#3DA678',
    softBg: 'rgba(61, 166, 120, 0.12)',
    border: 'rgba(61, 166, 120, 0.36)',
    pipHex: '#FAF7F2',
  },
  yellow: {
    label: 'Jaune',
    hex: '#D9B236',
    softBg: 'rgba(217, 178, 54, 0.12)',
    border: 'rgba(217, 178, 54, 0.38)',
    pipHex: '#141413',
  },
  purple: {
    label: 'Violet',
    hex: '#946AD6',
    softBg: 'rgba(148, 106, 214, 0.12)',
    border: 'rgba(148, 106, 214, 0.36)',
    pipHex: '#FAF7F2',
  },
};

export interface PlayerState {
  id: string;
  name: string;
  color: PlayerColor;
  isHost: boolean;
  isBot: boolean;
  botDifficulty?: BotDifficulty;
  connected: boolean;
  remainingDice: number;
  wonBills: number[];
  totalCash: number;
}

export interface CasinoState {
  id: CasinoNumber;
  bills: number[];
  diceByPlayer: Record<string, number>;
}

export interface LastAction {
  type: 'ROLL' | 'PLACE' | 'ROUND_START';
  playerId?: string;
  playerName?: string;
  playerColor?: PlayerColor;
  casinoId?: CasinoNumber;
  diceCount?: number;
  rolledDice?: CasinoNumber[];
  round?: number;
  timestamp: number;
}

export interface CasinoResolutionStack {
  playerId: string;
  playerName: string;
  playerColor: PlayerColor;
  diceCount: number;
  cancelled: boolean;
  rank: number | null;
  wonBill: number | null;
}

export interface CasinoResolution {
  casinoId: CasinoNumber;
  bills: number[];
  stacks: CasinoResolutionStack[];
  cancelledCounts: number[];
  unclaimedBills: number[];
}

export interface RoundResolution {
  round: number;
  casinos: CasinoResolution[];
  roundEarnings: Record<string, number>;
  roundBillsWon: Record<string, number[]>;
}

export interface FinalRankingEntry {
  rank: number;
  playerId: string;
  playerName: string;
  playerColor: PlayerColor;
  totalCash: number;
  highestBill: number;
  wonBills: number[];
  isWinner: boolean;
}

export interface RoomState {
  code: string;
  phase: GamePhase;
  round: number;
  totalRounds: number;
  players: PlayerState[];
  activePlayerId: string | null;
  currentRoll: CasinoNumber[];
  casinos: CasinoState[];
  lastAction: LastAction | null;
  roundResolution: RoundResolution | null;
  roundHistory: RoundResolution[];
  finalRankings: FinalRankingEntry[];
  deckRemaining: number;
}

export type AckResult<T extends object | undefined = undefined> =
  | (T extends object ? { ok: true } & T : { ok: true })
  | { ok: false; error: string };

export interface JoinSuccessPayload {
  roomCode: string;
  playerId: string;
  state: RoomState;
}
