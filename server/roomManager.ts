import crypto from 'node:crypto';
import {
  CASINO_NUMBERS,
  INITIAL_DICE_PER_PLAYER,
  MAX_PLAYERS,
  MIN_PLAYERS,
  PLAYER_COLORS,
  TOTAL_ROUNDS,
  type BotDifficulty,
  type CasinoNumber,
  type CasinoState,
  type FinalRankingEntry,
  type GamePhase,
  type LastAction,
  type PlayerColor,
  type PlayerState,
  type RoomState,
  type RoundResolution,
} from '../shared/types.js';
import { BOT_NAMES } from './botPlayer.js';
import {
  computeFinalRankings,
  countDiceOfValue,
  createShuffledDeck,
  dealCasinosForRound,
  defaultRandomInt,
  findNextPlayerWithDice,
  isFinalRound,
  resetPlayersForRound,
  resolveRound,
  rollDice,
  type RandomIntFn,
} from './gameEngine.js';

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_CODE_LENGTH = 5;

interface InternalRoom {
  code: string;
  phase: GamePhase;
  round: number;
  players: PlayerState[];
  socketByPlayerId: Map<string, string>;
  activePlayerId: string | null;
  currentRoll: CasinoNumber[];
  casinos: CasinoState[];
  deck: number[];
  lastAction: LastAction | null;
  roundResolution: RoundResolution | null;
  roundHistory: RoundResolution[];
  finalRankings: FinalRankingEntry[];
  createdAt: number;
}

export interface RoomActionOutcome {
  ok: true;
  roomCode: string;
  state: RoomState;
  playerId?: string;
}

export interface RoomActionError {
  ok: false;
  error: string;
}

export type RoomActionResult = RoomActionOutcome | RoomActionError;

export class RoomManager {
  private rooms = new Map<string, InternalRoom>();
  private socketIndex = new Map<string, { roomCode: string; playerId: string }>();
  private disconnectTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private randomInt: RandomIntFn;
  private onRoomUpdated?: (roomCode: string, state: RoomState) => void;

  constructor(options?: {
    randomInt?: RandomIntFn;
    onRoomUpdated?: (roomCode: string, state: RoomState) => void;
  }) {
    this.randomInt = options?.randomInt ?? defaultRandomInt;
    this.onRoomUpdated = options?.onRoomUpdated;
  }

  private generateRoomCode(): string {
    for (let attempt = 0; attempt < 100; attempt++) {
      let code = '';
      for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
        code += ROOM_CODE_ALPHABET[this.randomInt(0, ROOM_CODE_ALPHABET.length)];
      }
      if (!this.rooms.has(code)) {
        return code;
      }
    }
    return crypto.randomBytes(3).toString('hex').toUpperCase().slice(0, 6);
  }

  private sanitizeName(raw: string): string {
    return raw.trim().replace(/\s+/g, ' ').slice(0, 20);
  }

  private pickNextBotName(players: PlayerState[]): string {
    const used = new Set(players.map((p) => p.name.toLowerCase()));
    for (const candidate of BOT_NAMES) {
      if (!used.has(candidate.toLowerCase())) {
        return candidate;
      }
    }
    let idx = 1;
    while (used.has(`bot ${idx}`)) {
      idx++;
    }
    return `Bot ${idx}`;
  }

  private createBotPlayer(players: PlayerState[], difficulty: BotDifficulty): PlayerState {
    return {
      id: `bot-${crypto.randomUUID()}`,
      name: this.pickNextBotName(players),
      color: this.pickNextColor(players),
      isHost: false,
      isBot: true,
      botDifficulty: difficulty,
      connected: true,
      remainingDice: INITIAL_DICE_PER_PLAYER,
      wonBills: [],
      totalCash: 0,
    };
  }

  private pickNextColor(players: PlayerState[]): PlayerColor {
    const used = new Set(players.map((p) => p.color));
    for (const color of PLAYER_COLORS) {
      if (!used.has(color)) return color;
    }
    return PLAYER_COLORS[players.length % PLAYER_COLORS.length];
  }

  private serialize(room: InternalRoom): RoomState {
    return {
      code: room.code,
      phase: room.phase,
      round: room.round,
      totalRounds: TOTAL_ROUNDS,
      players: room.players.map((p) => ({
        ...p,
        wonBills: [...p.wonBills],
      })),
      activePlayerId: room.activePlayerId,
      currentRoll: [...room.currentRoll],
      casinos: room.casinos.map((c) => ({
        id: c.id,
        bills: [...c.bills],
        diceByPlayer: { ...c.diceByPlayer },
      })),
      lastAction: room.lastAction ? { ...room.lastAction } : null,
      roundResolution: room.roundResolution,
      roundHistory: room.roundHistory,
      finalRankings: room.finalRankings,
      deckRemaining: room.deck.length,
    };
  }

  public getRoomState(roomCode: string): RoomState | null {
    const room = this.rooms.get(roomCode.toUpperCase());
    return room ? this.serialize(room) : null;
  }

  public getSocketMembership(socketId: string): { roomCode: string; playerId: string } | null {
    return this.socketIndex.get(socketId) ?? null;
  }

  public createRoom(socketId: string, rawPlayerName: string): RoomActionResult {
    const name = this.sanitizeName(rawPlayerName);
    if (!name) {
      return { ok: false, error: 'Veuillez saisir un pseudo (1 à 20 caractères).' };
    }

    // Leave any previous room this socket was in
    this.leaveRoom(socketId);

    const code = this.generateRoomCode();
    const playerId = crypto.randomUUID();

    const player: PlayerState = {
      id: playerId,
      name,
      color: PLAYER_COLORS[0],
      isHost: true,
      isBot: false,
      connected: true,
      remainingDice: INITIAL_DICE_PER_PLAYER,
      wonBills: [],
      totalCash: 0,
    };

    const room: InternalRoom = {
      code,
      phase: 'LOBBY',
      round: 0,
      players: [player],
      socketByPlayerId: new Map([[playerId, socketId]]),
      activePlayerId: null,
      currentRoll: [],
      casinos: CASINO_NUMBERS.map((id) => ({ id, bills: [], diceByPlayer: {} })),
      deck: [],
      lastAction: null,
      roundResolution: null,
      roundHistory: [],
      finalRankings: [],
      createdAt: Date.now(),
    };

    this.rooms.set(code, room);
    this.socketIndex.set(socketId, { roomCode: code, playerId });

    return { ok: true, roomCode: code, playerId, state: this.serialize(room) };
  }

  public joinRoom(socketId: string, rawRoomCode: string, rawPlayerName: string): RoomActionResult {
    const code = rawRoomCode.trim().toUpperCase();
    const name = this.sanitizeName(rawPlayerName);

    if (!name) {
      return { ok: false, error: 'Veuillez saisir un pseudo (1 à 20 caractères).' };
    }
    if (!code) {
      return { ok: false, error: 'Veuillez saisir un code de salon.' };
    }

    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, error: `Salon "${code}" introuvable.` };
    }
    if (room.phase !== 'LOBBY') {
      return { ok: false, error: 'Cette partie a déjà commencé.' };
    }
    if (room.players.length >= MAX_PLAYERS) {
      return { ok: false, error: `Ce salon est complet (${MAX_PLAYERS} joueurs max).` };
    }

    const duplicate = room.players.some((p) => p.name.toLowerCase() === name.toLowerCase());
    if (duplicate) {
      return { ok: false, error: 'Ce pseudo est déjà pris dans ce salon.' };
    }

    this.leaveRoom(socketId);

    const playerId = crypto.randomUUID();
    const player: PlayerState = {
      id: playerId,
      name,
      color: this.pickNextColor(room.players),
      isHost: room.players.filter((p) => !p.isBot).length === 0,
      isBot: false,
      connected: true,
      remainingDice: INITIAL_DICE_PER_PLAYER,
      wonBills: [],
      totalCash: 0,
    };

    room.players.push(player);
    room.socketByPlayerId.set(playerId, socketId);
    this.socketIndex.set(socketId, { roomCode: code, playerId });

    return { ok: true, roomCode: code, playerId, state: this.serialize(room) };
  }

  /**
   * Create a private solo room with `botCount` (1..4) AI bots and immediately start the game.
   */
  public createSoloGame(
    socketId: string,
    rawPlayerName: string,
    rawBotCount: number,
    difficulty: BotDifficulty = 'tactical'
  ): RoomActionResult {
    const botCount = Math.floor(rawBotCount);
    if (!Number.isInteger(botCount) || botCount < 1 || botCount > MAX_PLAYERS - 1) {
      return {
        ok: false,
        error: `Choisissez entre 1 et ${MAX_PLAYERS - 1} adversaires IA.`,
      };
    }

    const validDifficulty: BotDifficulty = difficulty === 'cautious' ? 'cautious' : 'tactical';
    const created = this.createRoom(socketId, rawPlayerName);
    if (!created.ok) return created;

    const room = this.rooms.get(created.roomCode);
    if (!room) {
      return { ok: false, error: 'Impossible de créer le salon solo.' };
    }

    for (let i = 0; i < botCount; i++) {
      room.players.push(this.createBotPlayer(room.players, validDifficulty));
    }

    this.initNewGame(room);

    return {
      ok: true,
      roomCode: room.code,
      playerId: created.playerId,
      state: this.serialize(room),
    };
  }

  /**
   * Host adds an AI bot to a lobby (up to MAX_PLAYERS).
   */
  public addBot(socketId: string, difficulty: BotDifficulty = 'tactical'): RoomActionResult {
    const ctx = this.getRoomAndPlayer(socketId);
    if ('ok' in ctx) return ctx;
    const { room, player } = ctx;

    if (room.phase !== 'LOBBY') {
      return { ok: false, error: 'Impossible d’ajouter un bot une fois la partie lancée.' };
    }
    if (!player.isHost) {
      return { ok: false, error: 'Seul l’hôte peut ajouter des bots IA.' };
    }
    if (room.players.length >= MAX_PLAYERS) {
      return { ok: false, error: `Le salon est déjà complet (${MAX_PLAYERS} joueurs max).` };
    }

    const validDifficulty: BotDifficulty = difficulty === 'cautious' ? 'cautious' : 'tactical';
    room.players.push(this.createBotPlayer(room.players, validDifficulty));

    return { ok: true, roomCode: room.code, state: this.serialize(room) };
  }

  /**
   * Host removes an AI bot from a lobby.
   */
  public removeBot(socketId: string, botId: string): RoomActionResult {
    const ctx = this.getRoomAndPlayer(socketId);
    if ('ok' in ctx) return ctx;
    const { room, player } = ctx;

    if (room.phase !== 'LOBBY') {
      return { ok: false, error: 'Impossible de retirer un bot une fois la partie lancée.' };
    }
    if (!player.isHost) {
      return { ok: false, error: 'Seul l’hôte peut retirer des bots IA.' };
    }

    const idx = room.players.findIndex((p) => p.id === botId && p.isBot);
    if (idx === -1) {
      return { ok: false, error: 'Bot IA introuvable dans ce salon.' };
    }

    room.players.splice(idx, 1);

    return { ok: true, roomCode: room.code, state: this.serialize(room) };
  }

  public rejoinRoom(socketId: string, rawRoomCode: string, playerId: string): RoomActionResult {
    const code = rawRoomCode.trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, error: 'Ce salon n’existe plus.' };
    }

    const player = room.players.find((p) => p.id === playerId);
    if (!player) {
      return { ok: false, error: 'Session expirée pour ce salon.' };
    }

    const pendingTimer = this.disconnectTimers.get(playerId);
    if (pendingTimer) {
      clearTimeout(pendingTimer);
      this.disconnectTimers.delete(playerId);
    }

    const prevSocketId = room.socketByPlayerId.get(playerId);
    if (prevSocketId && prevSocketId !== socketId) {
      this.socketIndex.delete(prevSocketId);
    }

    player.connected = true;
    room.socketByPlayerId.set(playerId, socketId);
    this.socketIndex.set(socketId, { roomCode: code, playerId });

    return { ok: true, roomCode: code, playerId, state: this.serialize(room) };
  }

  public leaveRoom(socketId: string): { roomCode: string; state: RoomState | null } | null {
    const membership = this.socketIndex.get(socketId);
    if (!membership) return null;

    this.socketIndex.delete(socketId);
    const { roomCode, playerId } = membership;
    const room = this.rooms.get(roomCode);
    if (!room) return null;

    const pendingTimer = this.disconnectTimers.get(playerId);
    if (pendingTimer) {
      clearTimeout(pendingTimer);
      this.disconnectTimers.delete(playerId);
    }

    room.socketByPlayerId.delete(playerId);

    if (room.phase === 'LOBBY') {
      return this.removePlayerFromLobby(room, playerId);
    }

    const player = room.players.find((p) => p.id === playerId);
    if (player) {
      player.connected = false;
    }

    const anyHumanConnected = room.players.some((p) => !p.isBot && p.connected);
    if (!anyHumanConnected) {
      this.rooms.delete(roomCode);
      return { roomCode, state: null };
    }

    return { roomCode, state: this.serialize(room) };
  }

  public handleDisconnect(socketId: string): { roomCode: string; state: RoomState | null } | null {
    const membership = this.socketIndex.get(socketId);
    if (!membership) return null;

    this.socketIndex.delete(socketId);
    const { roomCode, playerId } = membership;
    const room = this.rooms.get(roomCode);
    if (!room) return null;

    const player = room.players.find((p) => p.id === playerId);
    if (!player) return null;

    player.connected = false;
    room.socketByPlayerId.delete(playerId);

    if (room.phase === 'LOBBY') {
      // Short grace period for page refresh before removing from lobby
      const timer = setTimeout(() => {
        this.disconnectTimers.delete(playerId);
        const currentRoom = this.rooms.get(roomCode);
        if (!currentRoom || currentRoom.phase !== 'LOBBY') return;
        const currentPlayer = currentRoom.players.find((p) => p.id === playerId);
        if (currentPlayer && !currentPlayer.connected) {
          const outcome = this.removePlayerFromLobby(currentRoom, playerId);
          if (outcome.state && this.onRoomUpdated) {
            this.onRoomUpdated(roomCode, outcome.state);
          }
        }
      }, 5000);
      this.disconnectTimers.set(playerId, timer);
    }

    return { roomCode, state: this.serialize(room) };
  }

  private removePlayerFromLobby(
    room: InternalRoom,
    playerId: string
  ): { roomCode: string; state: RoomState | null } {
    const idx = room.players.findIndex((p) => p.id === playerId);
    if (idx !== -1) {
      const [removed] = room.players.splice(idx, 1);
      if (removed.isHost) {
        const nextHuman = room.players.find((p) => !p.isBot);
        if (nextHuman) {
          nextHuman.isHost = true;
        }
      }
    }

    const remainingHumans = room.players.filter((p) => !p.isBot);
    if (remainingHumans.length === 0) {
      this.rooms.delete(room.code);
      return { roomCode: room.code, state: null };
    }

    return { roomCode: room.code, state: this.serialize(room) };
  }

  private getRoomAndPlayer(socketId: string): { room: InternalRoom; player: PlayerState } | RoomActionError {
    const membership = this.socketIndex.get(socketId);
    if (!membership) {
      return { ok: false, error: 'Vous n’êtes dans aucun salon.' };
    }
    const room = this.rooms.get(membership.roomCode);
    if (!room) {
      return { ok: false, error: 'Ce salon n’existe plus.' };
    }
    const player = room.players.find((p) => p.id === membership.playerId);
    if (!player) {
      return { ok: false, error: 'Joueur introuvable dans ce salon.' };
    }
    return { room, player };
  }

  private initNewGame(room: InternalRoom): void {
    room.deck = createShuffledDeck(this.randomInt);
    room.round = 1;
    room.phase = 'PLAYING';
    room.roundResolution = null;
    room.roundHistory = [];
    room.finalRankings = [];
    room.currentRoll = [];

    for (const p of room.players) {
      p.remainingDice = INITIAL_DICE_PER_PLAYER;
      p.wonBills = [];
      p.totalCash = 0;
    }

    room.casinos = dealCasinosForRound(room.deck, this.randomInt);
    room.activePlayerId = room.players[0]?.id ?? null;
    room.lastAction = {
      type: 'ROUND_START',
      round: 1,
      timestamp: Date.now(),
    };
  }

  public startGame(socketId: string): RoomActionResult {
    const ctx = this.getRoomAndPlayer(socketId);
    if ('ok' in ctx) return ctx;
    const { room, player } = ctx;

    if (room.phase !== 'LOBBY') {
      return { ok: false, error: 'La partie est déjà en cours.' };
    }
    if (!player.isHost) {
      return { ok: false, error: 'Seul l’hôte du salon peut lancer la partie.' };
    }
    if (room.players.length < MIN_PLAYERS) {
      return { ok: false, error: `Il faut au moins ${MIN_PLAYERS} joueurs pour démarrer.` };
    }
    if (room.players.length > MAX_PLAYERS) {
      return { ok: false, error: `Maximum ${MAX_PLAYERS} joueurs autorisés.` };
    }

    this.initNewGame(room);

    return { ok: true, roomCode: room.code, state: this.serialize(room) };
  }

  private performRoll(room: InternalRoom, player: PlayerState): RoomActionResult {
    if (room.phase !== 'PLAYING') {
      return { ok: false, error: 'Impossible de lancer les dés dans cette phase.' };
    }
    if (room.activePlayerId !== player.id) {
      return { ok: false, error: 'Ce n’est pas votre tour.' };
    }
    if (room.currentRoll.length > 0) {
      return { ok: false, error: 'Vous avez déjà lancé vos dés. Choisissez une valeur à poser.' };
    }
    if (player.remainingDice <= 0) {
      return { ok: false, error: 'Vous n’avez plus de dés en main.' };
    }

    const rolled = rollDice(player.remainingDice, this.randomInt);
    room.currentRoll = rolled;
    room.lastAction = {
      type: 'ROLL',
      playerId: player.id,
      playerName: player.name,
      playerColor: player.color,
      rolledDice: [...rolled],
      diceCount: rolled.length,
      timestamp: Date.now(),
    };

    return { ok: true, roomCode: room.code, state: this.serialize(room) };
  }

  private performPlace(
    room: InternalRoom,
    player: PlayerState,
    rawValue: number
  ): RoomActionResult {
    if (room.phase !== 'PLAYING') {
      return { ok: false, error: 'Impossible de poser des dés dans cette phase.' };
    }
    if (room.activePlayerId !== player.id) {
      return { ok: false, error: 'Ce n’est pas votre tour.' };
    }
    if (room.currentRoll.length === 0) {
      return { ok: false, error: 'Vous devez d’abord lancer vos dés.' };
    }
    if (!Number.isInteger(rawValue) || rawValue < 1 || rawValue > 6) {
      return { ok: false, error: 'Valeur de dé invalide (doit être entre 1 et 6).' };
    }

    const value = rawValue as CasinoNumber;
    const count = countDiceOfValue(room.currentRoll, value);
    if (count === 0) {
      return { ok: false, error: `Vous n’avez aucun dé de valeur ${value} dans ce lancer.` };
    }

    const casino = room.casinos.find((c) => c.id === value);
    if (!casino) {
      return { ok: false, error: 'Casino introuvable.' };
    }

    casino.diceByPlayer[player.id] = (casino.diceByPlayer[player.id] ?? 0) + count;
    player.remainingDice -= count;
    room.currentRoll = [];
    room.lastAction = {
      type: 'PLACE',
      playerId: player.id,
      playerName: player.name,
      playerColor: player.color,
      casinoId: value,
      diceCount: count,
      timestamp: Date.now(),
    };

    const nextPlayerId = findNextPlayerWithDice(room.players, player.id);
    if (nextPlayerId !== null) {
      room.activePlayerId = nextPlayerId;
    } else {
      // Round finished: resolve all 6 casinos
      room.activePlayerId = null;
      const resolution = resolveRound(room.round, room.casinos, room.players);
      room.roundResolution = resolution;
      room.roundHistory.push(resolution);
      room.phase = 'ROUND_RESOLUTION';
    }

    return { ok: true, roomCode: room.code, state: this.serialize(room) };
  }

  public rollDiceAction(socketId: string): RoomActionResult {
    const ctx = this.getRoomAndPlayer(socketId);
    if ('ok' in ctx) return ctx;
    return this.performRoll(ctx.room, ctx.player);
  }

  public placeDiceAction(socketId: string, rawValue: number): RoomActionResult {
    const ctx = this.getRoomAndPlayer(socketId);
    if ('ok' in ctx) return ctx;
    return this.performPlace(ctx.room, ctx.player, rawValue);
  }

  public rollDiceForBot(roomCode: string, botId: string): RoomActionResult {
    const room = this.rooms.get(roomCode.toUpperCase());
    if (!room) return { ok: false, error: 'Salon introuvable.' };
    const bot = room.players.find((p) => p.id === botId && p.isBot);
    if (!bot) return { ok: false, error: 'Bot introuvable.' };
    return this.performRoll(room, bot);
  }

  public placeDiceForBot(
    roomCode: string,
    botId: string,
    rawValue: number
  ): RoomActionResult {
    const room = this.rooms.get(roomCode.toUpperCase());
    if (!room) return { ok: false, error: 'Salon introuvable.' };
    const bot = room.players.find((p) => p.id === botId && p.isBot);
    if (!bot) return { ok: false, error: 'Bot introuvable.' };
    return this.performPlace(room, bot, rawValue);
  }

  public nextRoundAction(socketId: string): RoomActionResult {
    const ctx = this.getRoomAndPlayer(socketId);
    if ('ok' in ctx) return ctx;
    const { room, player } = ctx;

    if (room.phase !== 'ROUND_RESOLUTION') {
      return { ok: false, error: 'La manche n’est pas en cours de résolution.' };
    }

    const hostConnected = room.players.some((p) => p.isHost && p.connected);
    if (hostConnected && !player.isHost) {
      return { ok: false, error: 'Seul l’hôte peut passer à la suite.' };
    }

    if (isFinalRound(room.round)) {
      room.finalRankings = computeFinalRankings(room.players);
      room.phase = 'GAME_OVER';
      room.activePlayerId = null;
      return { ok: true, roomCode: room.code, state: this.serialize(room) };
    }

    room.round += 1;
    resetPlayersForRound(room.players);
    room.casinos = dealCasinosForRound(room.deck, this.randomInt);
    room.roundResolution = null;
    room.currentRoll = [];
    room.phase = 'PLAYING';

    // Rotate starting player each round for fairness
    const starterIdx = (room.round - 1) % room.players.length;
    room.activePlayerId = room.players[starterIdx].id;
    room.lastAction = {
      type: 'ROUND_START',
      round: room.round,
      timestamp: Date.now(),
    };

    return { ok: true, roomCode: room.code, state: this.serialize(room) };
  }

  public playAgainAction(socketId: string): RoomActionResult {
    const ctx = this.getRoomAndPlayer(socketId);
    if ('ok' in ctx) return ctx;
    const { room, player } = ctx;

    if (room.phase !== 'GAME_OVER') {
      return { ok: false, error: 'La partie n’est pas terminée.' };
    }
    if (!player.isHost) {
      return { ok: false, error: 'Seul l’hôte peut relancer une partie.' };
    }
    if (room.players.length < MIN_PLAYERS) {
      return { ok: false, error: `Il faut au moins ${MIN_PLAYERS} joueurs pour rejouer.` };
    }

    this.initNewGame(room);

    return { ok: true, roomCode: room.code, state: this.serialize(room) };
  }
}
