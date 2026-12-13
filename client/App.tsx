import React, { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AckResult,
  BotDifficulty,
  CasinoNumber,
  JoinSuccessPayload,
  RoomState,
} from '../shared/types';
import {
  clearSession,
  getSocket,
  loadSession,
  saveSession,
} from './socket';
import { soundManager } from './soundManager';
import { HomeScreen } from './components/HomeScreen';
import { LobbyScreen } from './components/LobbyScreen';
import { TopBar } from './components/TopBar';
import { CasinoCard } from './components/CasinoCard';
import { DiceTray } from './components/DiceTray';
import { RoundResolutionModal } from './components/RoundResolutionModal';
import { GameOverScreen } from './components/GameOverScreen';

export const App: React.FC = () => {
  const [room, setRoom] = useState<RoomState | null>(null);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [hoveredValue, setHoveredValue] = useState<CasinoNumber | null>(null);
  const [recentCasinoId, setRecentCasinoId] = useState<CasinoNumber | null>(null);

  const lastActionTsRef = useRef<number>(0);
  const prevTurnKeyRef = useRef<string>('');
  const prevPhaseRef = useRef<RoomState['phase'] | null>(null);

  // Unlock Web Audio context smoothly on first user interaction
  useEffect(() => {
    const unlockAudio = () => {
      soundManager.unlock();
    };
    window.addEventListener('pointerdown', unlockAudio, { passive: true });
    window.addEventListener('keydown', unlockAudio, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };
  }, []);

  // Trigger placement pulse + roll/place audio cues on new server actions
  useEffect(() => {
    const act = room?.lastAction;
    if (!act || act.timestamp === lastActionTsRef.current) return;
    lastActionTsRef.current = act.timestamp;

    if (act.type === 'ROLL') {
      soundManager.playDiceRoll();
    } else if (act.type === 'PLACE') {
      soundManager.playDicePlace();
      if (act.casinoId) {
        setRecentCasinoId(act.casinoId);
        const timer = setTimeout(() => setRecentCasinoId(null), 900);
        return () => clearTimeout(timer);
      }
    }
  }, [room?.lastAction]);

  // Trigger subtle chime when it becomes the local player's turn to roll
  useEffect(() => {
    if (!room || !playerId || room.phase !== 'PLAYING') {
      prevTurnKeyRef.current = '';
      return;
    }

    const isMyTurnToRoll =
      room.activePlayerId === playerId && room.currentRoll.length === 0;
    const turnKey = `${room.round}:${room.activePlayerId}:${room.lastAction?.timestamp ?? 0}`;

    if (isMyTurnToRoll && prevTurnKeyRef.current !== turnKey) {
      soundManager.playYourTurn();
    }
    prevTurnKeyRef.current = turnKey;
  }, [
    room?.phase,
    room?.round,
    room?.activePlayerId,
    room?.currentRoll.length,
    room?.lastAction?.timestamp,
    playerId,
  ]);

  // Trigger victory fanfare when transitioning into GAME_OVER
  useEffect(() => {
    const currentPhase = room?.phase ?? null;
    if (currentPhase === 'GAME_OVER' && prevPhaseRef.current !== 'GAME_OVER') {
      const winner = room?.finalRankings.find(
        (r) => r.playerId === playerId && r.isWinner
      );
      soundManager.playVictory(Boolean(winner));
    }
    prevPhaseRef.current = currentPhase;
  }, [room?.phase, room?.finalRankings, playerId]);

  // Reset hover highlight whenever roll or turn changes
  useEffect(() => {
    setHoveredValue(null);
  }, [room?.activePlayerId, room?.currentRoll.length, room?.round, room?.phase]);

  // Connect socket and attempt session rejoin on mount / reconnect
  useEffect(() => {
    const socket = getSocket();

    const handleRoomState = (nextState: RoomState) => {
      setRoom(nextState);
    };

    const attemptRejoin = () => {
      const saved = loadSession();
      if (!saved) return;
      socket.emit(
        'rejoin_room',
        { roomCode: saved.roomCode, playerId: saved.playerId },
        (res: AckResult<{ state: RoomState | null }>) => {
          if (res.ok && res.state) {
            setPlayerId(saved.playerId);
            setRoom(res.state);
          } else {
            clearSession();
            setRoom(null);
            setPlayerId(null);
          }
        }
      );
    };

    socket.on('room_state', handleRoomState);
    socket.on('connect', attemptRejoin);

    if (socket.connected) {
      attemptRejoin();
    }

    return () => {
      socket.off('room_state', handleRoomState);
      socket.off('connect', attemptRejoin);
    };
  }, []);

  const handleCreateRoom = useCallback(async (playerName: string) => {
    soundManager.unlock();
    setError(null);
    setBusy(true);
    const socket = getSocket();

    await new Promise<void>((resolve) => {
      socket.emit(
        'create_room',
        { playerName },
        (res: AckResult<JoinSuccessPayload>) => {
          setBusy(false);
          if (!res.ok) {
            setError(res.error);
          } else {
            setPlayerId(res.playerId);
            setRoom(res.state);
            saveSession({
              roomCode: res.roomCode,
              playerId: res.playerId,
              playerName: playerName.trim(),
            });
          }
          resolve();
        }
      );
    });
  }, []);

  const handleCreateSoloGame = useCallback(
    async (playerName: string, botCount: number, difficulty: BotDifficulty) => {
      soundManager.unlock();
      setError(null);
      setBusy(true);
      const socket = getSocket();

      await new Promise<void>((resolve) => {
        socket.emit(
          'create_solo_game',
          { playerName, botCount, difficulty },
          (res: AckResult<JoinSuccessPayload>) => {
            setBusy(false);
            if (!res.ok) {
              setError(res.error);
            } else {
              setPlayerId(res.playerId);
              setRoom(res.state);
              saveSession({
                roomCode: res.roomCode,
                playerId: res.playerId,
                playerName: playerName.trim(),
              });
            }
            resolve();
          }
        );
      });
    },
    []
  );

  const handleJoinRoom = useCallback(async (roomCode: string, playerName: string) => {
    soundManager.unlock();
    setError(null);
    setBusy(true);
    const socket = getSocket();

    await new Promise<void>((resolve) => {
      socket.emit(
        'join_room',
        { roomCode, playerName },
        (res: AckResult<JoinSuccessPayload>) => {
          setBusy(false);
          if (!res.ok) {
            setError(res.error);
          } else {
            setPlayerId(res.playerId);
            setRoom(res.state);
            saveSession({
              roomCode: res.roomCode,
              playerId: res.playerId,
              playerName: playerName.trim(),
            });
          }
          resolve();
        }
      );
    });
  }, []);

  const handleLeaveRoom = useCallback(async () => {
    setError(null);
    const socket = getSocket();
    await new Promise<void>((resolve) => {
      socket.emit('leave_room', {}, () => resolve());
    });
    clearSession();
    setRoom(null);
    setPlayerId(null);
  }, []);

  const emitGameAction = useCallback(
    async (event: string, payload: Record<string, unknown> = {}) => {
      soundManager.unlock();
      setError(null);
      setBusy(true);
      const socket = getSocket();
      await new Promise<void>((resolve) => {
        socket.emit(event, payload, (res: AckResult) => {
          setBusy(false);
          if (!res.ok) {
            setError(res.error);
          }
          resolve();
        });
      });
    },
    []
  );

  const handleStartGame = useCallback(() => emitGameAction('start_game'), [emitGameAction]);
  const handleAddBot = useCallback(
    (difficulty: BotDifficulty) => emitGameAction('add_bot', { difficulty }),
    [emitGameAction]
  );
  const handleRemoveBot = useCallback(
    (botId: string) => emitGameAction('remove_bot', { botId }),
    [emitGameAction]
  );
  const handleRollDice = useCallback(() => emitGameAction('roll_dice'), [emitGameAction]);
  const handlePlaceDice = useCallback(
    (value: CasinoNumber) => emitGameAction('place_dice', { value }),
    [emitGameAction]
  );
  const handleNextRound = useCallback(() => emitGameAction('next_round'), [emitGameAction]);
  const handlePlayAgain = useCallback(() => emitGameAction('play_again'), [emitGameAction]);

  if (!room || !playerId) {
    return (
      <HomeScreen
        onCreateRoom={handleCreateRoom}
        onJoinRoom={handleJoinRoom}
        onCreateSoloGame={handleCreateSoloGame}
        error={error}
        busy={busy}
      />
    );
  }

  if (room.phase === 'LOBBY') {
    return (
      <LobbyScreen
        room={room}
        playerId={playerId}
        onStartGame={handleStartGame}
        onAddBot={handleAddBot}
        onRemoveBot={handleRemoveBot}
        onLeaveRoom={handleLeaveRoom}
        error={error}
        busy={busy}
      />
    );
  }

  if (room.phase === 'GAME_OVER') {
    return (
      <GameOverScreen
        room={room}
        playerId={playerId}
        onPlayAgain={handlePlayAgain}
        onLeaveRoom={handleLeaveRoom}
        busy={busy}
      />
    );
  }

  const me = room.players.find((p) => p.id === playerId);
  const isMyTurnWithRoll =
    room.phase === 'PLAYING' &&
    room.activePlayerId === playerId &&
    room.currentRoll.length > 0;

  return (
    <div className="game-shell">
      <TopBar room={room} playerId={playerId} onLeaveRoom={handleLeaveRoom} />

      {error && (
        <div className="floating-error" role="alert">
          {error}
        </div>
      )}

      <main className="table-area">
        <div className="casinos-grid">
          {room.casinos.map((casino) => {
            const selectableCount = isMyTurnWithRoll
              ? room.currentRoll.filter((d) => d === casino.id).length
              : 0;

            return (
              <CasinoCard
                key={casino.id}
                casino={casino}
                players={room.players}
                currentPlayerId={playerId}
                selectableCount={selectableCount}
                activePlayerColor={me?.color}
                isHovered={hoveredValue === casino.id}
                isRecentlyPlaced={recentCasinoId === casino.id}
                onHoverChange={setHoveredValue}
                onSelectCasino={handlePlaceDice}
              />
            );
          })}
        </div>
      </main>

      <DiceTray
        room={room}
        playerId={playerId}
        hoveredValue={hoveredValue}
        onHoverValue={setHoveredValue}
        onRollDice={handleRollDice}
        onPlaceDice={handlePlaceDice}
        busy={busy}
      />

      {room.phase === 'ROUND_RESOLUTION' && (
        <RoundResolutionModal
          room={room}
          playerId={playerId}
          onNextRound={handleNextRound}
          busy={busy}
        />
      )}
    </div>
  );
};
