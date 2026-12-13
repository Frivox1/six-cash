import React, { useEffect, useState } from 'react';
import { Copy, Check, LogOut, Volume2, VolumeX } from 'lucide-react';
import {
  INITIAL_DICE_PER_PLAYER,
  PLAYER_COLOR_META,
  type RoomState,
} from '../../shared/types';
import { computePlayerProjectedRoundCash } from '../casinoProjection';
import { soundManager } from '../soundManager';

interface TopBarProps {
  room: RoomState;
  playerId: string;
  onLeaveRoom: () => Promise<void>;
}

export const TopBar: React.FC<TopBarProps> = ({ room, playerId, onLeaveRoom }) => {
  const [copied, setCopied] = useState(false);
  const [muted, setMuted] = useState<boolean>(() => soundManager.isMuted());

  useEffect(() => {
    return soundManager.subscribe(setMuted);
  }, []);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(room.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleToggleSound = () => {
    soundManager.toggleMute();
  };

  const myProjectedRoundCash =
    room.phase === 'PLAYING'
      ? computePlayerProjectedRoundCash(room.casinos, room.players, playerId)
      : 0;

  return (
    <header className="top-bar">
      <div className="top-bar-left">
        <span className="top-brand-text">Six &amp; Cash</span>
        <span className="top-divider" aria-hidden="true" />

        <div className="round-indicator" data-testid="round-indicator">
          <span>Manche</span>
          <strong>
            {room.round}/{room.totalRounds}
          </strong>
          <div className="round-dots" aria-hidden="true">
            {Array.from({ length: room.totalRounds }).map((_, idx) => (
              <span
                key={idx}
                className={`round-dot ${
                  idx + 1 < room.round
                    ? 'done'
                    : idx + 1 === room.round
                      ? 'current'
                      : ''
                }`}
              />
            ))}
          </div>
        </div>

        <button
          type="button"
          className="room-code-chip"
          onClick={handleCopy}
          title="Copier le code du salon"
        >
          <span>{room.code}</span>
          {copied ? (
            <Check size={16} strokeWidth={1.5} />
          ) : (
            <Copy size={16} strokeWidth={1.5} />
          )}
        </button>
      </div>

      <div className="top-players-strip" aria-label="Tableau des joueurs">
        {room.players.map((player) => {
          const meta = PLAYER_COLOR_META[player.color];
          const isActive = room.activePlayerId === player.id && room.phase === 'PLAYING';
          const isSelf = player.id === playerId;
          const outOfDice = player.remainingDice === 0;

          return (
            <div
              key={player.id}
              className={`player-chip ${isActive ? 'is-active' : ''} ${
                isSelf ? 'is-self' : ''
              } ${outOfDice ? 'is-empty' : ''}`}
              style={isActive ? { borderColor: meta.hex } : undefined}
              data-testid={`player-chip-${player.name}`}
            >
              <div className="player-chip-header">
                <span
                  className="player-color-swatch"
                  style={{ backgroundColor: meta.hex }}
                />
                <span className="player-chip-name">
                  {player.name}
                  {isSelf ? ' (Vous)' : ''}
                </span>
                {isActive && <span className="turn-text">Tour</span>}
              </div>

              <div className="player-chip-stats">
                <span className="player-chip-cash-group">
                  <span className="player-chip-cash">{player.totalCash}k $</span>
                  {isSelf && myProjectedRoundCash > 0 && (
                    <span
                      className="player-chip-projected"
                      title={`Gains prévisionnels si la manche s'arrêtait maintenant : +${myProjectedRoundCash}k $`}
                    >
                      +{myProjectedRoundCash}k
                    </span>
                  )}
                </span>
                <span
                  className="player-chip-dice"
                  title={`${player.remainingDice} dés restants sur ${INITIAL_DICE_PER_PLAYER}`}
                >
                  {player.remainingDice}/{INITIAL_DICE_PER_PLAYER} dés
                </span>
              </div>
            </div>
          );
        })}
      </div>

      <div className="top-bar-actions">
        <button
          type="button"
          className={`btn btn-ghost btn-icon-only btn-sound ${muted ? 'is-muted' : ''}`}
          onClick={handleToggleSound}
          title={muted ? 'Activer les effets sonores' : 'Couper les effets sonores'}
          aria-label={muted ? 'Activer les effets sonores' : 'Couper les effets sonores'}
          aria-pressed={muted}
          data-testid="sound-toggle-btn"
        >
          {muted ? (
            <VolumeX size={16} strokeWidth={1.5} />
          ) : (
            <Volume2 size={16} strokeWidth={1.5} />
          )}
        </button>

        <button
          type="button"
          className="btn btn-ghost btn-icon-only"
          onClick={onLeaveRoom}
          title="Quitter le salon"
          aria-label="Quitter le salon"
        >
          <LogOut size={16} strokeWidth={1.5} />
        </button>
      </div>
    </header>
  );
};
