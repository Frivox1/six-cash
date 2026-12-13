import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Trophy, FastForward } from 'lucide-react';
import {
  PLAYER_COLOR_META,
  type RoomState,
} from '../../shared/types';
import { soundManager } from '../soundManager';
import { DieFace } from './DieFace';

interface RoundResolutionModalProps {
  room: RoomState;
  playerId: string;
  onNextRound: () => Promise<void>;
  busy: boolean;
}

export const RoundResolutionModal: React.FC<RoundResolutionModalProps> = ({
  room,
  playerId,
  onNextRound,
  busy,
}) => {
  const resolution = room.roundResolution;
  const [revealedCount, setRevealedCount] = useState(1);
  const lastSoundedIdxRef = useRef<number>(-1);

  useEffect(() => {
    setRevealedCount(1);
    lastSoundedIdxRef.current = -1;
    const interval = setInterval(() => {
      setRevealedCount((prev) => {
        if (prev >= 6) {
          clearInterval(interval);
          return 6;
        }
        return prev + 1;
      });
    }, 320);
    return () => clearInterval(interval);
  }, [resolution?.round]);

  useEffect(() => {
    if (!resolution) return;
    const newestIdx = revealedCount - 1;
    if (newestIdx <= lastSoundedIdxRef.current || newestIdx < 0) return;

    const skippedMultiple = newestIdx - lastSoundedIdxRef.current > 1;
    const startIdx = skippedMultiple ? lastSoundedIdxRef.current + 1 : newestIdx;
    lastSoundedIdxRef.current = newestIdx;

    if (skippedMultiple) {
      let anyTie = false;
      let maxBill = 0;
      for (let i = startIdx; i <= newestIdx; i++) {
        const c = resolution.casinos[i];
        if (!c) continue;
        if (c.cancelledCounts.length > 0) anyTie = true;
        for (const s of c.stacks) {
          if (s.wonBill && s.wonBill > maxBill) maxBill = s.wonBill;
        }
      }
      if (anyTie) soundManager.playTieCancel();
      if (maxBill > 0) {
        setTimeout(() => soundManager.playCashWin(maxBill), anyTie ? 170 : 0);
      }
      return;
    }

    const casino = resolution.casinos[newestIdx];
    if (!casino) return;

    const hasTie = casino.cancelledCounts.length > 0;
    const maxWonBill = casino.stacks.reduce(
      (max, s) => (s.wonBill && s.wonBill > max ? s.wonBill : max),
      0
    );

    if (hasTie) {
      soundManager.playTieCancel();
    }
    if (maxWonBill > 0) {
      if (hasTie) {
        setTimeout(() => soundManager.playCashWin(maxWonBill), 170);
      } else {
        soundManager.playCashWin(maxWonBill);
      }
    }
  }, [revealedCount, resolution]);

  if (!resolution) return null;

  const me = room.players.find((p) => p.id === playerId);
  const host = room.players.find((p) => p.isHost);
  const canAdvance = Boolean(me?.isHost || (host && !host.connected));
  const isLastRound = resolution.round >= room.totalRounds;
  const allRevealed = revealedCount >= 6;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      data-testid="round-resolution-modal"
    >
      <div className="resolution-modal">
        <div className="resolution-header">
          <div>
            <h2 className="resolution-title">
              Résolution · Manche {resolution.round}/{room.totalRounds}
            </h2>
            <p className="resolution-sub">
              Les égalités s&apos;annulent avant la distribution des billets par rang
            </p>
          </div>

          {!allRevealed && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setRevealedCount(6)}
            >
              <FastForward size={16} strokeWidth={1.5} />
              <span>Tout révéler</span>
            </button>
          )}
        </div>

        <div className="resolution-grid">
          {resolution.casinos.map((casino, idx) => {
            const isVisible = idx < revealedCount;
            const hasCancellations = casino.cancelledCounts.length > 0;

            return (
              <div
                key={casino.casinoId}
                className={`res-casino-card ${isVisible ? 'revealed' : 'pending'}`}
              >
                <div className="res-casino-top">
                  <div className="res-casino-id">
                    <DieFace value={casino.casinoId} color="brass" size={24} />
                    <span>Casino {casino.casinoId}</span>
                  </div>
                  <div className="res-bills-mini">
                    {casino.bills.map((b, bIdx) => (
                      <span key={bIdx} className="res-bill-pill">
                        {b}k $
                      </span>
                    ))}
                  </div>
                </div>

                <div className="res-stacks">
                  {casino.stacks.length === 0 ? (
                    <div className="res-empty">Aucun dé posé</div>
                  ) : (
                    casino.stacks.map((stack) => {
                      const meta = PLAYER_COLOR_META[stack.playerColor];
                      return (
                        <div
                          key={stack.playerId}
                          className={`res-stack-row ${
                            stack.cancelled
                              ? 'is-cancelled'
                              : stack.wonBill !== null
                                ? 'is-winner'
                                : 'is-no-bill'
                          }`}
                        >
                          <div className="res-stack-left">
                            <span
                              className="stack-color-dot"
                              style={{ backgroundColor: meta.hex }}
                            />
                            <span className="res-stack-name">{stack.playerName}</span>
                            <span className="res-stack-dice">×{stack.diceCount}</span>
                          </div>

                          <div>
                            {stack.cancelled ? (
                              <span className="outcome-cancelled">Annulé</span>
                            ) : stack.wonBill !== null ? (
                              <span className="outcome-won">+{stack.wonBill}k $</span>
                            ) : (
                              <span className="outcome-none">Hors billet</span>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {hasCancellations && (
                  <div className="res-tie-note">
                    Égalité sur {casino.cancelledCounts.join(', ')} dé(s) · retirés
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="resolution-summary">
          <div className="resolution-summary-title">Gains de la manche {resolution.round}</div>
          <div className="resolution-player-totals">
            {room.players.map((p) => {
              const meta = PLAYER_COLOR_META[p.color];
              const earned = resolution.roundEarnings[p.id] ?? 0;
              return (
                <div key={p.id} className="res-player-pill">
                  <div className="res-player-pill-top">
                    <span
                      className="stack-color-dot"
                      style={{ backgroundColor: meta.hex }}
                    />
                    <span>{p.name}</span>
                  </div>
                  <div className="res-player-pill-nums">
                    <span className={`res-round-delta ${earned > 0 ? 'positive' : ''}`}>
                      +{earned}k $
                    </span>
                    <span className="res-new-total">Total {p.totalCash}k $</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="resolution-footer">
          {canAdvance ? (
            <button
              type="button"
              className="btn btn-primary btn-lg"
              onClick={onNextRound}
              disabled={busy}
              data-testid="next-round-btn"
            >
              {isLastRound ? (
                <Trophy size={16} strokeWidth={1.5} />
              ) : (
                <ArrowRight size={16} strokeWidth={1.5} />
              )}
              <span>
                {isLastRound
                  ? 'Voir le classement final'
                  : `Manche suivante (${resolution.round + 1}/${room.totalRounds})`}
              </span>
            </button>
          ) : (
            <div className="waiting-host-box">
              En attente de {host?.name ?? "l'hôte"}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
