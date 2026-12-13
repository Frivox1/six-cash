import React, { useState } from 'react';
import { Copy, Check, Play, LogOut, Users, Bot, Plus, Trash2 } from 'lucide-react';
import {
  BOT_DIFFICULTY_META,
  MAX_PLAYERS,
  MIN_PLAYERS,
  PLAYER_COLOR_META,
  type BotDifficulty,
  type RoomState,
} from '../../shared/types';
import { DieFace } from './DieFace';

interface LobbyScreenProps {
  room: RoomState;
  playerId: string;
  onStartGame: () => Promise<void>;
  onAddBot: (difficulty: BotDifficulty) => Promise<void>;
  onRemoveBot: (botId: string) => Promise<void>;
  onLeaveRoom: () => Promise<void>;
  error: string | null;
  busy: boolean;
}

export const LobbyScreen: React.FC<LobbyScreenProps> = ({
  room,
  playerId,
  onStartGame,
  onAddBot,
  onRemoveBot,
  onLeaveRoom,
  error,
  busy,
}) => {
  const [copied, setCopied] = useState(false);
  const [botDifficulty, setBotDifficulty] = useState<BotDifficulty>('tactical');

  const me = room.players.find((p) => p.id === playerId);
  const isHost = Boolean(me?.isHost);
  const canStart = isHost && room.players.length >= MIN_PLAYERS && room.players.length <= MAX_PLAYERS;
  const canAddBot = isHost && room.players.length < MAX_PLAYERS;

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(room.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be unavailable in non-HTTPS contexts
    }
  };

  return (
    <div className="center-screen">
      <div className="lobby-card">
        <div className="lobby-header">
          <div>
            <h2 className="lobby-title">Salon privé</h2>
            <p className="lobby-subtitle">2 à 5 joueurs · 4 manches</p>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onLeaveRoom}
            title="Quitter le salon"
          >
            <LogOut size={16} strokeWidth={1.5} />
            <span>Quitter</span>
          </button>
        </div>

        <div className="code-showcase">
          <div>
            <span className="code-showcase-label">Code du salon</span>
            <div className="code-showcase-value" data-testid="room-code">
              {room.code}
            </div>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleCopyCode}>
            {copied ? (
              <Check size={16} strokeWidth={1.5} />
            ) : (
              <Copy size={16} strokeWidth={1.5} />
            )}
            <span>{copied ? 'Copié' : 'Copier'}</span>
          </button>
        </div>

        <div>
          <div className="lobby-section-head">
            <div className="lobby-section-title">
              <Users size={16} strokeWidth={1.5} />
              <span>Joueurs</span>
            </div>
            <span className="lobby-section-meta">
              {room.players.length}/{MAX_PLAYERS}
            </span>
          </div>

          <ul className="lobby-players-list">
            {room.players.map((player) => {
              const meta = PLAYER_COLOR_META[player.color];
              const isSelf = player.id === playerId;
              return (
                <li
                  key={player.id}
                  className={`lobby-player-item ${isSelf ? 'is-self' : ''}`}
                  data-testid={
                    player.isBot
                      ? `lobby-bot-${player.name}`
                      : `lobby-player-${player.name}`
                  }
                >
                  <div className="lobby-player-left">
                    <DieFace value={6} color={player.color} size={28} />
                    <div className="lobby-player-info">
                      <div className="lobby-player-name">
                        <span>{player.name}</span>
                        {isSelf && <span className="quiet-tag">Vous</span>}
                        {player.isHost && <span className="quiet-tag is-accent">Hôte</span>}
                        {player.isBot && (
                          <span className="quiet-tag">
                            IA · {BOT_DIFFICULTY_META[player.botDifficulty ?? 'tactical'].label}
                          </span>
                        )}
                      </div>
                      <span className="lobby-player-meta">
                        Dés {meta.label.toLowerCase()} · 8 dés
                      </span>
                    </div>
                  </div>

                  <div className="lobby-player-right">
                    <span className={`status-text ${player.connected ? 'online' : ''}`}>
                      {player.isBot ? 'Bot' : player.connected ? 'Prêt' : 'Hors ligne'}
                    </span>
                    {isHost && player.isBot && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-icon-only btn-remove-bot"
                        onClick={() => onRemoveBot(player.id)}
                        disabled={busy}
                        title={`Retirer ${player.name}`}
                        aria-label={`Retirer ${player.name}`}
                        data-testid="remove-bot-btn"
                      >
                        <Trash2 size={16} strokeWidth={1.5} />
                      </button>
                    )}
                  </div>
                </li>
              );
            })}

            {Array.from({ length: Math.max(0, MIN_PLAYERS - room.players.length) }).map((_, i) => (
              <li key={`empty-${i}`} className="lobby-player-empty">
                En attente d&apos;un joueur
              </li>
            ))}
          </ul>
        </div>

        {canAddBot && (
          <div className="lobby-bot-bar">
            <div className="lobby-bot-bar-left">
              <span className="lobby-bot-label">
                <Bot size={16} strokeWidth={1.5} />
                <span>Bot IA</span>
              </span>
              <div className="mini-diff-switch" role="group" aria-label="Niveau du bot à ajouter">
                {(['cautious', 'tactical'] as BotDifficulty[]).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    className={`mini-diff-btn ${botDifficulty === lvl ? 'active' : ''}`}
                    onClick={() => setBotDifficulty(lvl)}
                  >
                    {BOT_DIFFICULTY_META[lvl].label}
                  </button>
                ))}
              </div>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => onAddBot(botDifficulty)}
              disabled={busy}
              data-testid="add-bot-btn"
            >
              <Plus size={16} strokeWidth={1.5} />
              <span>Ajouter</span>
            </button>
          </div>
        )}

        {error && (
          <div className="error-banner" role="alert">
            {error}
          </div>
        )}

        <div>
          {isHost ? (
            <button
              type="button"
              className="btn btn-primary btn-lg"
              disabled={!canStart || busy}
              onClick={onStartGame}
              data-testid="start-game-btn"
            >
              <Play size={16} strokeWidth={1.5} />
              <span>
                {room.players.length < MIN_PLAYERS
                  ? `Minimum ${MIN_PLAYERS} joueurs requis`
                  : 'Lancer la partie'}
              </span>
            </button>
          ) : (
            <div className="waiting-host-box">
              En attente du lancement par l&apos;hôte
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
