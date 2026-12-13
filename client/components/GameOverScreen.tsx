import React from 'react';
import { Trophy, RotateCcw, LogOut } from 'lucide-react';
import type { RoomState } from '../../shared/types';
import { DieFace } from './DieFace';

interface GameOverScreenProps {
  room: RoomState;
  playerId: string;
  onPlayAgain: () => Promise<void>;
  onLeaveRoom: () => Promise<void>;
  busy: boolean;
}

export const GameOverScreen: React.FC<GameOverScreenProps> = ({
  room,
  playerId,
  onPlayAgain,
  onLeaveRoom,
  busy,
}) => {
  const me = room.players.find((p) => p.id === playerId);
  const host = room.players.find((p) => p.isHost);
  const isHost = Boolean(me?.isHost);
  const winners = room.finalRankings.filter((r) => r.isWinner);
  const runnerUp = room.finalRankings[1];
  const wonByTiebreaker =
    winners.length === 1 &&
    runnerUp &&
    winners[0].totalCash === runnerUp.totalCash;

  return (
    <div className="center-screen" data-testid="game-over-screen">
      <div className="gameover-card">
        <div className="gameover-hero">
          <div className="gameover-meta">
            <Trophy size={16} strokeWidth={1.5} />
            <span>Fin de partie · 4 manches</span>
          </div>
          <h1 className="gameover-title">
            {winners.length > 1
              ? `Victoire partagée : ${winners.map((w) => w.playerName).join(' et ')}`
              : `${winners[0]?.playerName ?? 'Vainqueur'} remporte la partie`}
          </h1>
          {winners[0] && (
            <p className="gameover-subtitle">
              Cagnotte finale de <strong>{winners[0].totalCash}k $</strong>
              {wonByTiebreaker && (
                <>
                  {' '}
                  · départagé par son plus gros billet (<strong>{winners[0].highestBill}k $</strong>)
                </>
              )}
            </p>
          )}
        </div>

        <div className="rankings-list">
          {room.finalRankings.map((entry) => {
            const isSelf = entry.playerId === playerId;
            const isBot = Boolean(room.players.find((p) => p.id === entry.playerId)?.isBot);
            return (
              <div
                key={entry.playerId}
                className={`ranking-row ${entry.isWinner ? 'is-winner' : ''}`}
                data-testid={`final-rank-${entry.rank}`}
              >
                <div className="ranking-left">
                  <span className={`rank-num rank-${entry.rank}`}>#{entry.rank}</span>
                  <DieFace value={6} color={entry.playerColor} size={28} />
                  <div>
                    <div className="ranking-name">
                      <span>{entry.playerName}</span>
                      {isSelf && <span className="quiet-tag">Vous</span>}
                      {isBot && <span className="quiet-tag">IA</span>}
                    </div>
                    <div className="ranking-bills">
                      {entry.wonBills.length === 0 ? (
                        <span className="no-bills-label">Aucun billet</span>
                      ) : (
                        entry.wonBills.map((b, idx) => (
                          <span key={idx} className="mini-won-bill">
                            {b}k
                          </span>
                        ))
                      )}
                    </div>
                  </div>
                </div>

                <div className="ranking-right">
                  <div className="ranking-total">{entry.totalCash}k $</div>
                  <div className="ranking-best-bill">Max {entry.highestBill}k $</div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="gameover-actions">
          {isHost ? (
            <button
              type="button"
              className="btn btn-primary btn-lg"
              onClick={onPlayAgain}
              disabled={busy}
              data-testid="play-again-btn"
            >
              <RotateCcw size={16} strokeWidth={1.5} />
              <span>Rejouer</span>
            </button>
          ) : (
            <div className="waiting-host-box">
              En attente de {host?.name ?? "l'hôte"}
            </div>
          )}

          <button
            type="button"
            className="btn btn-secondary btn-lg"
            onClick={onLeaveRoom}
          >
            <LogOut size={16} strokeWidth={1.5} />
            <span>Accueil</span>
          </button>
        </div>
      </div>
    </div>
  );
};
