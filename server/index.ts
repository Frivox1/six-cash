import express from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import type {
  AckResult,
  BotDifficulty,
  JoinSuccessPayload,
  RoomState,
} from '../shared/types.js';
import { chooseBotDiceValue } from './botPlayer.js';
import { RoomManager } from './roomManager.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const HOST = '0.0.0.0';
const BOT_ROLL_DELAY_MS = Number(process.env.BOT_ROLL_DELAY_MS ?? 900);
const BOT_PLACE_DELAY_MS = Number(process.env.BOT_PLACE_DELAY_MS ?? 1100);

const app = express();
app.set('trust proxy', 1);

const httpServer = http.createServer(app);

const io = new Server(httpServer, {
  cors: {
    origin: true,
    methods: ['GET', 'POST'],
  },
  transports: ['websocket', 'polling'],
  pingInterval: 15000,
  pingTimeout: 25000,
});

const botTimers = new Map<string, ReturnType<typeof setTimeout>>();

function clearBotTimer(roomCode: string): void {
  const existing = botTimers.get(roomCode);
  if (existing) {
    clearTimeout(existing);
    botTimers.delete(roomCode);
  }
}

function broadcastAndSchedule(roomCode: string, state: RoomState): void {
  io.to(roomCode).emit('room_state', state);
  scheduleBotTurnIfNeeded(roomCode, state);
}

function scheduleBotTurnIfNeeded(roomCode: string, state: RoomState): void {
  clearBotTimer(roomCode);

  if (state.phase !== 'PLAYING' || !state.activePlayerId) {
    return;
  }

  const activePlayer = state.players.find((p) => p.id === state.activePlayerId);
  if (!activePlayer || !activePlayer.isBot) {
    return;
  }

  const botId = activePlayer.id;

  if (state.currentRoll.length === 0) {
    // Step 1: Bot rolls dice after natural delay (~900 ms)
    const timer = setTimeout(() => {
      botTimers.delete(roomCode);
      const latest = roomManager.getRoomState(roomCode);
      if (
        !latest ||
        latest.phase !== 'PLAYING' ||
        latest.activePlayerId !== botId ||
        latest.currentRoll.length > 0
      ) {
        return;
      }

      const rolled = roomManager.rollDiceForBot(roomCode, botId);
      if (rolled.ok) {
        broadcastAndSchedule(roomCode, rolled.state);
      }
    }, BOT_ROLL_DELAY_MS);
    botTimers.set(roomCode, timer);
  } else {
    // Step 2: Bot chooses best casino value after natural delay (~1100 ms)
    const timer = setTimeout(() => {
      botTimers.delete(roomCode);
      const latest = roomManager.getRoomState(roomCode);
      if (
        !latest ||
        latest.phase !== 'PLAYING' ||
        latest.activePlayerId !== botId ||
        latest.currentRoll.length === 0
      ) {
        return;
      }

      const botPlayer = latest.players.find((p) => p.id === botId);
      if (!botPlayer || !botPlayer.isBot) return;

      const chosenValue = chooseBotDiceValue({
        botId,
        difficulty: botPlayer.botDifficulty ?? 'tactical',
        currentRoll: latest.currentRoll,
        casinos: latest.casinos,
        players: latest.players,
      });

      const placed = roomManager.placeDiceForBot(roomCode, botId, chosenValue);
      if (placed.ok) {
        broadcastAndSchedule(roomCode, placed.state);
      }
    }, BOT_PLACE_DELAY_MS);
    botTimers.set(roomCode, timer);
  }
}

const roomManager = new RoomManager({
  onRoomUpdated: (roomCode, state) => {
    broadcastAndSchedule(roomCode, state);
  },
});

app.get('/health', (_req, res) => {
  res.status(200).json({
    status: 'ok',
    game: 'Six & Cash',
    env: process.env.NODE_ENV || 'development',
    uptimeSeconds: Math.floor(process.uptime()),
  });
});

app.get('/api/health', (_req, res) => {
  res.status(200).json({ status: 'ok', game: 'Six & Cash' });
});

// Serve built client static files when present
const candidateClientDirs = [
  path.resolve(__dirname, '../../client'), // from dist/server/server/index.js -> dist/client
  path.resolve(__dirname, '../dist/client'), // from server/index.ts (tsx) -> dist/client
  path.resolve(process.cwd(), 'dist/client'), // fallback from project root
];

const clientDistDir = candidateClientDirs.find((dir) => fs.existsSync(path.join(dir, 'index.html')));

if (clientDistDir) {
  app.use(
    express.static(clientDistDir, {
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('index.html')) {
          res.setHeader('Cache-Control', 'no-cache');
        }
      },
    })
  );
  app.get('/{*splat}', (req, res, next) => {
    if (req.path.startsWith('/socket.io') || req.path.startsWith('/api/')) {
      next();
      return;
    }
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(clientDistDir, 'index.html'));
  });
}

io.on('connection', (socket) => {
  socket.on(
    'create_room',
    (payload: { playerName?: string }, ack?: (res: AckResult<JoinSuccessPayload>) => void) => {
      const result = roomManager.createRoom(socket.id, payload?.playerName ?? '');
      if (!result.ok) {
        ack?.({ ok: false, error: result.error });
        return;
      }
      socket.join(result.roomCode);
      ack?.({
        ok: true,
        roomCode: result.roomCode,
        playerId: result.playerId!,
        state: result.state,
      });
      broadcastAndSchedule(result.roomCode, result.state);
    }
  );

  socket.on(
    'create_solo_game',
    (
      payload: { playerName?: string; botCount?: number; difficulty?: BotDifficulty },
      ack?: (res: AckResult<JoinSuccessPayload>) => void
    ) => {
      const result = roomManager.createSoloGame(
        socket.id,
        payload?.playerName ?? '',
        Number(payload?.botCount ?? 2),
        payload?.difficulty ?? 'tactical'
      );
      if (!result.ok) {
        ack?.({ ok: false, error: result.error });
        return;
      }
      socket.join(result.roomCode);
      ack?.({
        ok: true,
        roomCode: result.roomCode,
        playerId: result.playerId!,
        state: result.state,
      });
      broadcastAndSchedule(result.roomCode, result.state);
    }
  );

  socket.on(
    'join_room',
    (
      payload: { roomCode?: string; playerName?: string },
      ack?: (res: AckResult<JoinSuccessPayload>) => void
    ) => {
      const result = roomManager.joinRoom(
        socket.id,
        payload?.roomCode ?? '',
        payload?.playerName ?? ''
      );
      if (!result.ok) {
        ack?.({ ok: false, error: result.error });
        return;
      }
      socket.join(result.roomCode);
      ack?.({
        ok: true,
        roomCode: result.roomCode,
        playerId: result.playerId!,
        state: result.state,
      });
      broadcastAndSchedule(result.roomCode, result.state);
    }
  );

  socket.on(
    'add_bot',
    (payload: { difficulty?: BotDifficulty }, ack?: (res: AckResult) => void) => {
      const result = roomManager.addBot(socket.id, payload?.difficulty ?? 'tactical');
      if (!result.ok) {
        ack?.({ ok: false, error: result.error });
        return;
      }
      ack?.({ ok: true });
      broadcastAndSchedule(result.roomCode, result.state);
    }
  );

  socket.on(
    'remove_bot',
    (payload: { botId?: string }, ack?: (res: AckResult) => void) => {
      const result = roomManager.removeBot(socket.id, payload?.botId ?? '');
      if (!result.ok) {
        ack?.({ ok: false, error: result.error });
        return;
      }
      ack?.({ ok: true });
      broadcastAndSchedule(result.roomCode, result.state);
    }
  );

  socket.on(
    'rejoin_room',
    (
      payload: { roomCode?: string; playerId?: string },
      ack?: (res: AckResult<{ state: ReturnType<RoomManager['getRoomState']> }>) => void
    ) => {
      const result = roomManager.rejoinRoom(
        socket.id,
        payload?.roomCode ?? '',
        payload?.playerId ?? ''
      );
      if (!result.ok) {
        ack?.({ ok: false, error: result.error });
        return;
      }
      socket.join(result.roomCode);
      ack?.({ ok: true, state: result.state });
      broadcastAndSchedule(result.roomCode, result.state);
    }
  );

  socket.on('leave_room', (_payload: unknown, ack?: (res: AckResult) => void) => {
    const prev = roomManager.getSocketMembership(socket.id);
    const outcome = roomManager.leaveRoom(socket.id);
    if (prev) {
      socket.leave(prev.roomCode);
    }
    if (outcome) {
      if (outcome.state) {
        broadcastAndSchedule(outcome.roomCode, outcome.state);
      } else {
        clearBotTimer(outcome.roomCode);
      }
    }
    ack?.({ ok: true });
  });

  socket.on('start_game', (_payload: unknown, ack?: (res: AckResult) => void) => {
    const result = roomManager.startGame(socket.id);
    if (!result.ok) {
      ack?.({ ok: false, error: result.error });
      return;
    }
    ack?.({ ok: true });
    broadcastAndSchedule(result.roomCode, result.state);
  });

  socket.on('roll_dice', (_payload: unknown, ack?: (res: AckResult) => void) => {
    const result = roomManager.rollDiceAction(socket.id);
    if (!result.ok) {
      ack?.({ ok: false, error: result.error });
      return;
    }
    ack?.({ ok: true });
    broadcastAndSchedule(result.roomCode, result.state);
  });

  socket.on(
    'place_dice',
    (payload: { value?: number }, ack?: (res: AckResult) => void) => {
      const result = roomManager.placeDiceAction(socket.id, Number(payload?.value));
      if (!result.ok) {
        ack?.({ ok: false, error: result.error });
        return;
      }
      ack?.({ ok: true });
      broadcastAndSchedule(result.roomCode, result.state);
    }
  );

  socket.on('next_round', (_payload: unknown, ack?: (res: AckResult) => void) => {
    const result = roomManager.nextRoundAction(socket.id);
    if (!result.ok) {
      ack?.({ ok: false, error: result.error });
      return;
    }
    ack?.({ ok: true });
    broadcastAndSchedule(result.roomCode, result.state);
  });

  socket.on('play_again', (_payload: unknown, ack?: (res: AckResult) => void) => {
    const result = roomManager.playAgainAction(socket.id);
    if (!result.ok) {
      ack?.({ ok: false, error: result.error });
      return;
    }
    ack?.({ ok: true });
    broadcastAndSchedule(result.roomCode, result.state);
  });

  socket.on('disconnect', () => {
    const outcome = roomManager.handleDisconnect(socket.id);
    if (outcome) {
      if (outcome.state) {
        broadcastAndSchedule(outcome.roomCode, outcome.state);
      } else {
        clearBotTimer(outcome.roomCode);
      }
    }
  });
});

httpServer.listen(PORT, HOST, () => {
  console.log(`Six & Cash server listening on http://${HOST}:${PORT}`);
});
