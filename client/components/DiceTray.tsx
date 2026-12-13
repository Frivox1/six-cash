import React from 'react';
import { Dices } from 'lucide-react';
import {
  CASINO_NUMBERS,
  PLAYER_COLOR_META,
  type CasinoNumber,
  type RoomState,
} from '../../shared/types';
import { DieFace } from './DieFace';

interface DiceTrayProps {
  room: RoomState;
  playerId: string;
  hoveredValue: CasinoNumber | null;
  onHoverValue: (value: CasinoNumber | null) => void;
  onRollDice: () => Promise<void>;
  onPlaceDice: (value: CasinoNumber) => Promise<void>;
  busy: boolean;
}

export const DiceTray: React.FC<DiceTrayProps> = ({
  room,
  playerId,
  hoveredValue,
  onHoverValue,
  onRollDice,
  onPlaceDice,
  busy,
}) => {
  const me = room.players.find((p) => p.id === playerId);
  const activePlayer = room.players.find((p) => p.id === room.activePlayerId);
  const isMyTurn = room.phase === 'PLAYING' && room.activePlayerId === playerId;
  const hasRolled = room.currentRoll.length > 0;

  const groupedRoll: Array<{ value: CasinoNumber; count: number }> = [];
  if (hasRolled) {
    for (const val of CASINO_NUMBERS) {
      const count = room.currentRoll.filter((d) => d === val).length;
      if (count > 0) {
        groupedRoll.push({ value: val, count });
      }
    }
  }

  const renderLastActionText = () => {
    const act = room.lastAction;
    if (!act) return null;
    if (act.type === 'ROUND_START') {
      return `Manche ${act.round}/${room.totalRounds} · billets distribués sur les 6 casinos`;
    }
    if (act.type === 'ROLL') {
      return `${act.playerName} a lancé ${act.diceCount} dé${(act.diceCount ?? 0) > 1 ? 's' : ''}`;
    }
    if (act.type === 'PLACE') {
      return `${act.playerName} a posé ${act.diceCount} dé${(act.diceCount ?? 0) > 1 ? 's' : ''} sur le Casino ${act.casinoId}`;
    }
    return null;
  };

  const myMeta = me ? PLAYER_COLOR_META[me.color] : PLAYER_COLOR_META.red;
  const activeMeta = activePlayer ? PLAYER_COLOR_META[activePlayer.color] : null;
  const actionBanner = renderLastActionText();

  return (
    <section className={`dice-tray ${isMyTurn ? 'is-my-turn' : ''}`} aria-label="Zone de lancer">
      {actionBanner && (
        <div className="last-action-bar" data-testid="last-action-bar">
          {actionBanner}
        </div>
      )}

      <div className="dice-tray-inner">
        {isMyTurn && !hasRolled && me && (
          <div className="tray-roll-prompt">
            <div className="tray-reserve-preview">
              <span className="tray-turn-label">
                À vous de jouer · <span>{me.remainingDice}</span> dé
                {me.remainingDice > 1 ? 's' : ''} en main
              </span>
              <div className="reserve-dice-icons" aria-hidden="true">
                {Array.from({ length: me.remainingDice }).map((_, i) => (
                  <DieFace
                    key={i}
                    value={(((i % 6) + 1) as CasinoNumber)}
                    color={me.color}
                    size={24}
                  />
                ))}
              </div>
            </div>

            <button
              type="button"
              className="btn btn-primary btn-roll"
              onClick={onRollDice}
              disabled={busy}
              data-testid="roll-dice-btn"
            >
              <Dices size={16} strokeWidth={1.5} />
              <span>Lancer mes dés ({me.remainingDice})</span>
            </button>
          </div>
        )}

        {isMyTurn && hasRolled && me && (
          <div className="tray-select-prompt">
            <div className="tray-select-header">
              <span className="tray-turn-label">
                Choisissez une valeur à poser sur son casino
              </span>
              <span className="tray-select-sub">
                Sélectionnez un groupe ci-dessous ou le casino correspondant
              </span>
            </div>

            <div className="rolled-groups">
              {groupedRoll.map(({ value, count }) => {
                const isHovered = hoveredValue === value;
                return (
                  <button
                    key={`${value}-${room.lastAction?.timestamp ?? 0}`}
                    type="button"
                    className={`rolled-group-btn ${isHovered ? 'is-hovered' : ''}`}
                    style={isHovered ? { borderColor: myMeta.hex } : undefined}
                    onMouseEnter={() => onHoverValue(value)}
                    onMouseLeave={() => onHoverValue(null)}
                    onClick={() => onPlaceDice(value)}
                    disabled={busy}
                    data-testid={`place-value-${value}`}
                  >
                    <div className="rolled-group-dice">
                      {Array.from({ length: count }).map((_, idx) => (
                        <DieFace
                          key={idx}
                          value={value}
                          color={me.color}
                          size={32}
                          className="die-roll-pop"
                        />
                      ))}
                    </div>
                    <div className="rolled-group-meta">
                      <span className="rolled-group-casino">Casino {value}</span>
                      <span
                        className="rolled-group-count"
                        style={{ backgroundColor: myMeta.hex, color: myMeta.pipHex }}
                      >
                        ×{count}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {!isMyTurn && room.phase === 'PLAYING' && activePlayer && activeMeta && (
          <div className="tray-waiting">
            <div className="tray-waiting-status">
              <span
                className="waiting-dot"
                style={{ backgroundColor: activeMeta.hex }}
              />
              <div>
                <div className="waiting-main-text">
                  Tour de <strong>{activePlayer.name}</strong>
                  {hasRolled
                    ? ' · choisit un casino'
                    : ` · lance ${activePlayer.remainingDice} dé${
                        activePlayer.remainingDice > 1 ? 's' : ''
                      }`}
                </div>
                {me && me.remainingDice === 0 && (
                  <div className="waiting-sub-text">
                    Tous vos dés sont posés pour cette manche
                  </div>
                )}
              </div>
            </div>

            {hasRolled && (
              <div className="spectator-roll-preview" aria-label="Dés lancés par le joueur actif">
                {groupedRoll.map(({ value, count }) => (
                  <div key={value} className="spectator-die-group">
                    {Array.from({ length: count }).map((_, idx) => (
                      <DieFace
                        key={idx}
                        value={value}
                        color={activePlayer.color}
                        size={24}
                        className="die-roll-pop"
                      />
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
