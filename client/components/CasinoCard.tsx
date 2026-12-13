import React from 'react';
import {
  PLAYER_COLOR_META,
  type CasinoNumber,
  type CasinoState,
  type PlayerColor,
  type PlayerState,
} from '../../shared/types';
import {
  computeCasinoProjection,
  simulatePlacementForPlayer,
} from '../casinoProjection';
import { DieFace } from './DieFace';

interface CasinoCardProps {
  casino: CasinoState;
  players: PlayerState[];
  currentPlayerId: string;
  selectableCount: number;
  activePlayerColor?: PlayerColor;
  isHovered: boolean;
  isRecentlyPlaced: boolean;
  onHoverChange: (casinoId: CasinoNumber | null) => void;
  onSelectCasino: (casinoId: CasinoNumber) => void;
}

function getBillTierClass(value: number): string {
  if (value >= 80) return 'bill-tier-jackpot';
  if (value >= 60) return 'bill-tier-high';
  if (value >= 40) return 'bill-tier-mid';
  return 'bill-tier-low';
}

export const CasinoCard: React.FC<CasinoCardProps> = ({
  casino,
  players,
  currentPlayerId,
  selectableCount,
  activePlayerColor,
  isHovered,
  isRecentlyPlaced,
  onHoverChange,
  onSelectCasino,
}) => {
  const totalCashOnCasino = casino.bills.reduce((acc, v) => acc + v, 0);
  const { stacks, eligibleStacks, allStacksTied, projectedWinByPlayerId } =
    computeCasinoProjection(casino, players);

  const myProjectedWin = projectedWinByPlayerId.get(currentPlayerId) ?? null;
  const myStack = stacks.find((s) => s.playerId === currentPlayerId) ?? null;

  const canClick = selectableCount > 0;
  const accentColor = activePlayerColor
    ? PLAYER_COLOR_META[activePlayerColor].hex
    : '#D4A24C';

  const placementPreview = canClick
    ? simulatePlacementForPlayer(casino, players, currentPlayerId, selectableCount)
    : null;

  const billCount = casino.bills.length;

  return (
    <div
      className={`casino-card ${canClick ? 'is-selectable' : ''} ${
        isHovered && canClick ? 'is-hovered' : ''
      } ${isRecentlyPlaced ? 'just-placed' : ''}`}
      style={isHovered && canClick ? { borderColor: accentColor } : undefined}
      onMouseEnter={() => {
        if (canClick) onHoverChange(casino.id);
      }}
      onMouseLeave={() => {
        if (canClick) onHoverChange(null);
      }}
      onClick={() => {
        if (canClick) onSelectCasino(casino.id);
      }}
      role={canClick ? 'button' : undefined}
      tabIndex={canClick ? 0 : undefined}
      onKeyDown={(e) => {
        if (canClick && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onSelectCasino(casino.id);
        }
      }}
      data-testid={`casino-card-${casino.id}`}
      data-total-cash={totalCashOnCasino}
    >
      <div className="casino-header">
        <div className="casino-title-group">
          <DieFace value={casino.id} color="brass" size={28} />
          <h3 className="casino-name">Casino {casino.id}</h3>
        </div>

        <div className="casino-header-right">
          {myProjectedWin ? (
            <span
              className="my-casino-gain-label"
              title={`Si la manche se terminait maintenant, vous remporteriez le billet #${myProjectedWin.rank} (${myProjectedWin.bill}k $)`}
              data-testid={`my-projected-gain-${casino.id}`}
            >
              Vous gagnez {myProjectedWin.bill}k $
            </span>
          ) : myStack?.isTied ? (
            <span
              className="my-casino-tie-label"
              title="Vos dés sont à égalité : vous ne gagneriez rien sur ce casino"
            >
              Égalité · 0 $
            </span>
          ) : null}

          <span
            className="casino-bills-meta"
            title={`Billets distribués individuellement par rang (cumul : ${totalCashOnCasino}k $)`}
          >
            {billCount === 1 ? '1 billet' : `${billCount} billets`} · {totalCashOnCasino}k $
          </span>
        </div>
      </div>

      {/* Individual engraved banknote cards sorted descending */}
      <div
        className={`banknotes-grid ${billCount === 1 ? 'single-bill' : ''}`}
        data-testid={`casino-bills-${casino.id}`}
      >
        {casino.bills.map((bill, idx) => {
          const projectedHolder = eligibleStacks[idx] ?? null;
          const isMyBill = projectedHolder?.playerId === currentPlayerId;
          const holderMeta = projectedHolder
            ? PLAYER_COLOR_META[projectedHolder.player.color]
            : null;
          const tierClass = getBillTierClass(bill);

          return (
            <div
              key={`${casino.id}-bill-${idx}-${bill}`}
              className={`banknote-card ${tierClass} ${
                projectedHolder ? 'has-holder' : 'is-unclaimed'
              } ${isMyBill ? 'is-my-bill' : ''}`}
              style={
                !isMyBill && holderMeta ? { borderColor: holderMeta.hex } : undefined
              }
              data-testid={`casino-${casino.id}-bill-${idx + 1}`}
            >
              <div className="banknote-card-body">
                <div className="banknote-card-top">
                  <span className="banknote-rank-text">#{idx + 1}</span>
                  {isMyBill && (
                    <span
                      className="my-bill-tag"
                      title="Billet que vous remporteriez si la manche s'arrêtait maintenant"
                    >
                      Gagné
                    </span>
                  )}
                </div>

                <div className="banknote-card-amount">
                  {bill}k <span>$</span>
                </div>
              </div>

              <div className={`banknote-holder-strip ${isMyBill ? 'is-my-holder' : ''}`}>
                {projectedHolder && holderMeta ? (
                  <>
                    <span
                      className="holder-color-dot"
                      style={{ backgroundColor: holderMeta.hex }}
                    />
                    <span className="holder-name">
                      {isMyBill ? 'Vous' : projectedHolder.player.name}
                    </span>
                  </>
                ) : (
                  <span className="holder-empty">
                    {allStacksTied && idx === 0 ? 'Annulé' : 'Libre'}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Placed dice stacks */}
      <div className="casino-stacks">
        {stacks.length === 0 ? (
          <div className="casino-empty-stacks">Aucun dé posé</div>
        ) : (
          stacks.map(({ playerId, count, player, isTied }) => {
            const meta = PLAYER_COLOR_META[player.color];
            const isSelf = playerId === currentPlayerId;
            const projectedWin = projectedWinByPlayerId.get(playerId) ?? null;
            const visibleDice = Math.min(count, 6);
            const overflow = count - visibleDice;

            return (
              <div
                key={playerId}
                className={`casino-stack-row ${isTied ? 'is-tied' : ''}`}
                style={!isTied ? { borderColor: meta.border } : undefined}
              >
                <div className="stack-player-info">
                  <span
                    className="stack-color-dot"
                    style={{ backgroundColor: meta.hex }}
                  />
                  <span className="stack-player-name">
                    {isSelf ? `${player.name} (Vous)` : player.name}
                  </span>
                  {isTied ? (
                    <span className="stack-outcome-meta is-tied">Égalité · 0 $</span>
                  ) : projectedWin ? (
                    <span
                      className={`stack-outcome-meta ${isSelf ? 'is-self-win' : ''}`}
                    >
                      +{projectedWin.bill}k $ · #{projectedWin.rank}
                    </span>
                  ) : (
                    <span className="stack-outcome-meta is-none">Hors billet</span>
                  )}
                </div>

                <div className="stack-dice-visual">
                  <div className="stack-mini-dice" aria-hidden="true">
                    {Array.from({ length: visibleDice }).map((_, i) => (
                      <DieFace
                        key={i}
                        value={casino.id}
                        color={player.color}
                        size={18}
                      />
                    ))}
                    {overflow > 0 && <span className="stack-overflow">+{overflow}</span>}
                  </div>
                  <span
                    className="stack-count-badge"
                    style={{ backgroundColor: meta.hex, color: meta.pipHex }}
                  >
                    ×{count}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>

      {canClick && placementPreview && (
        <div
          className={`casino-drop-hint ${isHovered ? 'visible' : ''}`}
          style={isHovered ? { borderColor: accentColor } : undefined}
        >
          <span>
            Poser +{selectableCount} dé{selectableCount > 1 ? 's' : ''}
          </span>
          <span
            className={`drop-hint-outcome ${
              placementPreview.status === 'win'
                ? 'outcome-pos'
                : placementPreview.status === 'tie'
                  ? 'outcome-tie'
                  : 'outcome-zero'
            }`}
          >
            {placementPreview.status === 'win'
              ? `→ +${placementPreview.bill}k $ (#${placementPreview.rank})`
              : placementPreview.status === 'tie'
                ? '→ Égalité (0 $)'
                : '→ Hors billet (0 $)'}
          </span>
        </div>
      )}
    </div>
  );
};
