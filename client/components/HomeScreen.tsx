import React, { useRef, useState } from 'react';
import {
  Dices,
  Plus,
  LogIn,
  Bot,
  Shield,
  Brain,
  ArrowRight,
  Users,
  Volume2,
} from 'lucide-react';
import { BOT_DIFFICULTY_META, type BotDifficulty } from '../../shared/types';
import { DieFace } from './DieFace';

interface HomeScreenProps {
  onCreateRoom: (playerName: string) => Promise<void>;
  onJoinRoom: (roomCode: string, playerName: string) => Promise<void>;
  onCreateSoloGame: (
    playerName: string,
    botCount: number,
    difficulty: BotDifficulty
  ) => Promise<void>;
  error: string | null;
  busy: boolean;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  onCreateRoom,
  onJoinRoom,
  onCreateSoloGame,
  error,
  busy,
}) => {
  const [playerName, setPlayerName] = useState('');
  const [roomCode, setRoomCode] = useState('');
  const [mode, setMode] = useState<'create' | 'join' | 'solo'>('create');
  const [botCount, setBotCount] = useState<number>(2);
  const [difficulty, setDifficulty] = useState<BotDifficulty>('tactical');

  // Interactive tie-cancellation simulator state for the rules section
  const [simTied, setSimTied] = useState<boolean>(true);

  const playPanelRef = useRef<HTMLDivElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);

  const jumpToPlay = (targetMode: 'create' | 'join' | 'solo') => {
    setMode(targetMode);
    playPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => {
      nameInputRef.current?.focus({ preventScroll: true });
    }, 280);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'create') {
      await onCreateRoom(playerName);
    } else if (mode === 'join') {
      await onJoinRoom(roomCode, playerName);
    } else {
      await onCreateSoloGame(playerName, botCount, difficulty);
    }
  };

  return (
    <div className="landing-page">
      {/* Quiet Top Navigation */}
      <header className="landing-nav">
        <div className="landing-nav-inner">
          <a href="#top" className="brand-lockup brand-link">
            <span className="brand-mark" aria-hidden="true">
              <DieFace value={6} color="brass" size={24} />
              <DieFace value={4} color="red" size={24} />
            </span>
            <span className="brand-name">Six &amp; Cash</span>
          </a>

          <nav className="landing-nav-links" aria-label="Navigation principale">
            <a href="#comment-jouer">Comment jouer</a>
            <a href="#regles">Les règles</a>
            <a href="#modes">Modes de jeu</a>
          </nav>

          <div className="landing-nav-actions">
            <button
              type="button"
              className="nav-text-link"
              onClick={() => jumpToPlay('join')}
            >
              Rejoindre
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => jumpToPlay('create')}
            >
              Jouer
            </button>
          </div>
        </div>
      </header>

      {/* Hero: Asymmetric Split + Live Play Panel */}
      <section id="top" className="landing-hero">
        <div className="landing-container">
          <div className="hero-split">
            <div className="hero-copy">
              <h1 className="hero-headline">Six casinos, huit dés, zéro égalité</h1>
              <p className="hero-subhead">
                Un jeu de dés, de prise de risque et de majorités en ligne. Placez vos dés sur les
                six casinos de la table, déjouez les égalités qui s&apos;annulent et raflez les plus
                gros billets en quatre manches.
              </p>

              <div className="hero-cta-row">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => jumpToPlay('solo')}
                >
                  <Bot size={16} strokeWidth={1.5} />
                  <span>Essayer en solo</span>
                </button>
                <a href="#regles" className="btn btn-secondary">
                  <span>Comprendre les règles</span>
                  <ArrowRight size={16} strokeWidth={1.5} />
                </a>
              </div>

              <dl className="hero-facts">
                <div>
                  <dt>Joueurs</dt>
                  <dd className="mono">2 à 5</dd>
                </div>
                <div>
                  <dt>Durée</dt>
                  <dd className="mono">4 manches</dd>
                </div>
                <div>
                  <dt>Réserve</dt>
                  <dd className="mono">8 dés / manche</dd>
                </div>
              </dl>
            </div>

            {/* Live Ready-to-Play Entry Panel */}
            <div className="home-panel" ref={playPanelRef}>
              <div className="mode-tabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'create'}
                  className={`mode-tab ${mode === 'create' ? 'active' : ''}`}
                  onClick={() => setMode('create')}
                  data-testid="tab-create"
                >
                  <Plus size={16} strokeWidth={1.5} />
                  <span>Créer</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'join'}
                  className={`mode-tab ${mode === 'join' ? 'active' : ''}`}
                  onClick={() => setMode('join')}
                  data-testid="tab-join"
                >
                  <LogIn size={16} strokeWidth={1.5} />
                  <span>Rejoindre</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'solo'}
                  className={`mode-tab ${mode === 'solo' ? 'active' : ''}`}
                  onClick={() => setMode('solo')}
                  data-testid="tab-solo"
                >
                  <Bot size={16} strokeWidth={1.5} />
                  <span>Solo</span>
                </button>
              </div>

              <form onSubmit={handleSubmit} className="home-form">
                <div className="form-field">
                  <label className="field-label" htmlFor="player-name-input">
                    Pseudo
                  </label>
                  <input
                    ref={nameInputRef}
                    id="player-name-input"
                    type="text"
                    className="text-input"
                    placeholder="Alice"
                    maxLength={20}
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value)}
                    required
                  />
                </div>

                {mode === 'join' && (
                  <div className="form-field">
                    <label className="field-label" htmlFor="room-code-input">
                      Code du salon
                    </label>
                    <input
                      id="room-code-input"
                      type="text"
                      className="text-input code-input"
                      placeholder="K7M9P"
                      maxLength={6}
                      value={roomCode}
                      onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                      required
                    />
                  </div>
                )}

                {mode === 'solo' && (
                  <div className="solo-config-box">
                    <div className="form-field">
                      <span className="field-label">Adversaires IA</span>
                      <div className="count-pills" role="group" aria-label="Nombre d'adversaires IA">
                        {[1, 2, 3, 4].map((n) => (
                          <button
                            key={n}
                            type="button"
                            className={`count-pill ${botCount === n ? 'active' : ''}`}
                            onClick={() => setBotCount(n)}
                            data-testid={`solo-bots-${n}`}
                          >
                            {n} IA
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="form-field">
                      <span className="field-label">Niveau</span>
                      <div className="difficulty-grid" role="group" aria-label="Niveau des bots IA">
                        {(['cautious', 'tactical'] as BotDifficulty[]).map((level) => {
                          const meta = BOT_DIFFICULTY_META[level];
                          const selected = difficulty === level;
                          return (
                            <button
                              key={level}
                              type="button"
                              className={`difficulty-card ${selected ? 'active' : ''}`}
                              onClick={() => setDifficulty(level)}
                              data-testid={`solo-diff-${level}`}
                            >
                              <div className="difficulty-card-head">
                                {level === 'cautious' ? (
                                  <Shield size={16} strokeWidth={1.5} />
                                ) : (
                                  <Brain size={16} strokeWidth={1.5} />
                                )}
                                <strong>{meta.label}</strong>
                              </div>
                              <span>{meta.description}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {error && (
                  <div className="error-banner" role="alert">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  className="btn btn-primary btn-lg"
                  disabled={busy}
                  data-testid={mode === 'solo' ? 'start-solo-btn' : 'home-submit-btn'}
                >
                  {mode === 'solo' ? (
                    <Bot size={16} strokeWidth={1.5} />
                  ) : (
                    <Dices size={16} strokeWidth={1.5} />
                  )}
                  <span>
                    {busy
                      ? 'Connexion'
                      : mode === 'create'
                        ? 'Créer un salon'
                        : mode === 'join'
                          ? 'Rejoindre le salon'
                          : `Jouer en solo (vs ${botCount} IA)`}
                  </span>
                </button>
              </form>
            </div>
          </div>

          {/* Product Moment: Live Table Preview Window */}
          <div className="table-showcase" aria-label="Aperçu de la table de jeu">
            <div className="table-showcase-bar">
              <div className="table-showcase-meta">
                <span className="showcase-title">Table en cours</span>
                <span className="mono showcase-muted">Manche 2/4 · Salon K7M9P</span>
              </div>
              <div className="table-showcase-players mono">
                <span>
                  <i className="swatch-inline" style={{ backgroundColor: '#DC4C4C' }} />
                  Alice 140k $ (+90k) · 3/8 dés
                </span>
                <span>
                  <i className="swatch-inline" style={{ backgroundColor: '#4B89DC' }} />
                  Bot Vega 110k $ · 2/8 dés
                </span>
                <span>
                  <i className="swatch-inline" style={{ backgroundColor: '#3DA678' }} />
                  Bot César 90k $ · 4/8 dés
                </span>
              </div>
            </div>

            <div className="table-showcase-grid">
              {/* Showcase Casino 6 */}
              <div className="preview-casino">
                <div className="preview-casino-head">
                  <div className="preview-casino-id">
                    <DieFace value={6} color="brass" size={24} />
                    <span>Casino 6</span>
                  </div>
                  <span className="my-casino-gain-label">Vous gagnez 90k $</span>
                </div>

                <div className="preview-bills single">
                  <div className="banknote-card bill-tier-jackpot is-my-bill">
                    <div className="banknote-card-body">
                      <div className="banknote-card-top">
                        <span className="banknote-rank-text">#1</span>
                        <span className="my-bill-tag">Gagné</span>
                      </div>
                      <div className="banknote-card-amount">
                        90k <span>$</span>
                      </div>
                    </div>
                    <div className="banknote-holder-strip is-my-holder">
                      <span className="holder-color-dot" style={{ backgroundColor: '#DC4C4C' }} />
                      <span className="holder-name">Vous</span>
                    </div>
                  </div>
                </div>

                <div className="preview-stacks">
                  <div className="preview-stack-row is-tied-row">
                    <span className="preview-stack-left">
                      <span className="stack-color-dot" style={{ backgroundColor: '#4B89DC' }} />
                      <span>Bot Vega</span>
                      <span className="preview-stack-note tied">Égalité · 0 $</span>
                    </span>
                    <span className="mono">×3</span>
                  </div>
                  <div className="preview-stack-row is-tied-row">
                    <span className="preview-stack-left">
                      <span className="stack-color-dot" style={{ backgroundColor: '#3DA678' }} />
                      <span>Bot César</span>
                      <span className="preview-stack-note tied">Égalité · 0 $</span>
                    </span>
                    <span className="mono">×3</span>
                  </div>
                  <div className="preview-stack-row">
                    <span className="preview-stack-left">
                      <span className="stack-color-dot" style={{ backgroundColor: '#DC4C4C' }} />
                      <span>Alice (Vous)</span>
                      <span className="preview-stack-note">+90k $ · #1</span>
                    </span>
                    <span className="mono">×2</span>
                  </div>
                </div>
              </div>

              {/* Showcase Casino 4 */}
              <div className="preview-casino">
                <div className="preview-casino-head">
                  <div className="preview-casino-id">
                    <DieFace value={4} color="brass" size={24} />
                    <span>Casino 4</span>
                  </div>
                  <span className="preview-meta">2 billets · 90k $</span>
                </div>

                <div className="preview-bills">
                  <div className="banknote-card bill-tier-high" style={{ borderColor: '#4B89DC' }}>
                    <div className="banknote-card-body">
                      <div className="banknote-card-top">
                        <span className="banknote-rank-text">#1</span>
                      </div>
                      <div className="banknote-card-amount">
                        60k <span>$</span>
                      </div>
                    </div>
                    <div className="banknote-holder-strip">
                      <span className="holder-color-dot" style={{ backgroundColor: '#4B89DC' }} />
                      <span className="holder-name">Bot Vega</span>
                    </div>
                  </div>

                  <div className="banknote-card bill-tier-low" style={{ borderColor: '#3DA678' }}>
                    <div className="banknote-card-body">
                      <div className="banknote-card-top">
                        <span className="banknote-rank-text">#2</span>
                      </div>
                      <div className="banknote-card-amount">
                        30k <span>$</span>
                      </div>
                    </div>
                    <div className="banknote-holder-strip">
                      <span className="holder-color-dot" style={{ backgroundColor: '#3DA678' }} />
                      <span className="holder-name">Bot César</span>
                    </div>
                  </div>
                </div>

                <div className="preview-stacks">
                  <div className="preview-stack-row">
                    <span className="preview-stack-left">
                      <span className="stack-color-dot" style={{ backgroundColor: '#4B89DC' }} />
                      <span>Bot Vega</span>
                      <span className="preview-stack-note neutral">+60k $ · #1</span>
                    </span>
                    <span className="mono">×3</span>
                  </div>
                  <div className="preview-stack-row">
                    <span className="preview-stack-left">
                      <span className="stack-color-dot" style={{ backgroundColor: '#3DA678' }} />
                      <span>Bot César</span>
                      <span className="preview-stack-note neutral">+30k $ · #2</span>
                    </span>
                    <span className="mono">×1</span>
                  </div>
                </div>
              </div>

              {/* Showcase Casino 2 */}
              <div className="preview-casino">
                <div className="preview-casino-head">
                  <div className="preview-casino-id">
                    <DieFace value={2} color="brass" size={24} />
                    <span>Casino 2</span>
                  </div>
                  <span className="preview-meta">3 billets · 60k $</span>
                </div>

                <div className="preview-bills preview-bills-3">
                  <div className="banknote-card bill-tier-low">
                    <div className="banknote-card-body">
                      <div className="banknote-card-top">
                        <span className="banknote-rank-text">#1</span>
                      </div>
                      <div className="banknote-card-amount">
                        30k <span>$</span>
                      </div>
                    </div>
                    <div className="banknote-holder-strip">
                      <span className="holder-empty">Libre</span>
                    </div>
                  </div>

                  <div className="banknote-card bill-tier-low">
                    <div className="banknote-card-body">
                      <div className="banknote-card-top">
                        <span className="banknote-rank-text">#2</span>
                      </div>
                      <div className="banknote-card-amount">
                        20k <span>$</span>
                      </div>
                    </div>
                    <div className="banknote-holder-strip">
                      <span className="holder-empty">Libre</span>
                    </div>
                  </div>

                  <div className="banknote-card bill-tier-low">
                    <div className="banknote-card-body">
                      <div className="banknote-card-top">
                        <span className="banknote-rank-text">#3</span>
                      </div>
                      <div className="banknote-card-amount">
                        10k <span>$</span>
                      </div>
                    </div>
                    <div className="banknote-holder-strip">
                      <span className="holder-empty">Libre</span>
                    </div>
                  </div>
                </div>

                <div className="casino-empty-stacks">Aucun dé posé</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 1: 3-Step Turn Loop */}
      <section id="comment-jouer" className="landing-section">
        <div className="landing-container">
          <div className="section-head">
            <h2 className="section-title">Comment se déroule une manche</h2>
            <p className="section-lead">
              Chaque manche réinitialise les six casinos avec au moins 50k $ de billets et redonne
              huit dés à chaque joueur.
            </p>
          </div>

          <ol className="steps-columns">
            <li className="step-col">
              <span className="step-index mono">01</span>
              <h3 className="step-title">Lancez vos dés restants</h3>
              <p className="step-desc">
                À votre tour, le serveur tire au sort tous les dés encore dans votre main. Plus il
                vous en reste tard dans la manche, plus vous gardez d&apos;options.
              </p>
            </li>
            <li className="step-col">
              <span className="step-index mono">02</span>
              <h3 className="step-title">Posez une seule valeur</h3>
              <p className="step-desc">
                Choisissez une face obtenue : tous vos dés affichant ce chiffre sont déplacés sur le
                casino du même numéro. Les autres restent en main pour le tour suivant.
              </p>
            </li>
            <li className="step-col">
              <span className="step-index mono">03</span>
              <h3 className="step-title">Partagez les billets</h3>
              <p className="step-desc">
                Dès que tous les dés sont posés, les casinos 1 à 6 sont résolus. Les égalités
                disparaissent, puis les joueurs restants empochent les billets du plus gros au plus
                petit.
              </p>
            </li>
          </ol>
        </div>
      </section>

      {/* Section 2: Interactive Tie-Cancellation Rule Demo + Spec Sheet */}
      <section id="regles" className="landing-section landing-section-alt">
        <div className="landing-container">
          <div className="rules-split">
            <div className="rules-copy">
              <h2 className="section-title">La règle qui renverse la table</h2>
              <p className="section-lead">
                Sur un casino donné, si deux joueurs ou plus terminent la manche avec exactement le
                même nombre de dés, leurs piles s&apos;annulent mutuellement. Un joueur avec moins de
                dés peut alors remporter le plus gros billet.
              </p>

              <dl className="spec-table">
                <div className="spec-row">
                  <dt>Deck de billets</dt>
                  <dd className="mono">54 cartes (10k à 90k $)</dd>
                </div>
                <div className="spec-row">
                  <dt>Dotation par casino</dt>
                  <dd className="mono">Tirage jusqu&apos;à ≥ 50k $</dd>
                </div>
                <div className="spec-row">
                  <dt>Nombre de manches</dt>
                  <dd className="mono">4 manches complètes</dd>
                </div>
                <div className="spec-row">
                  <dt>Départage final</dt>
                  <dd>Plus gros billet individuel</dd>
                </div>
                <div className="spec-row">
                  <dt>Arbitrage</dt>
                  <dd>100 % côté serveur</dd>
                </div>
              </dl>
            </div>

            {/* Interactive Tie Rule Simulator */}
            <div className="rule-sim-card">
              <div className="rule-sim-header">
                <div>
                  <h3 className="rule-sim-title">Exemple interactif · Casino 5</h3>
                  <p className="rule-sim-sub">
                    Testez l&apos;effet d&apos;une égalité sur un casino à deux billets
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setSimTied((prev) => !prev)}
                  data-testid="toggle-tie-sim-btn"
                >
                  {simTied ? 'Retirer 1 dé à César' : 'Égaliser à 3 dés'}
                </button>
              </div>

              <div className="preview-bills">
                <div
                  className={`banknote-card bill-tier-jackpot ${simTied ? 'is-my-bill' : ''}`}
                  style={!simTied ? { borderColor: '#4B89DC' } : undefined}
                >
                  <div className="banknote-card-body">
                    <div className="banknote-card-top">
                      <span className="banknote-rank-text">#1</span>
                      {simTied && <span className="my-bill-tag">Gagné</span>}
                    </div>
                    <div className="banknote-card-amount">
                      80k <span>$</span>
                    </div>
                  </div>
                  <div className={`banknote-holder-strip ${simTied ? 'is-my-holder' : ''}`}>
                    <span
                      className="holder-color-dot"
                      style={{ backgroundColor: simTied ? '#DC4C4C' : '#4B89DC' }}
                    />
                    <span className="holder-name">{simTied ? 'Vous' : 'Bot Vega'}</span>
                  </div>
                </div>

                <div
                  className="banknote-card bill-tier-low"
                  style={!simTied ? { borderColor: '#3DA678' } : undefined}
                >
                  <div className="banknote-card-body">
                    <div className="banknote-card-top">
                      <span className="banknote-rank-text">#2</span>
                    </div>
                    <div className="banknote-card-amount">
                      20k <span>$</span>
                    </div>
                  </div>
                  <div className="banknote-holder-strip">
                    {simTied ? (
                      <span className="holder-empty">Libre</span>
                    ) : (
                      <>
                        <span
                          className="holder-color-dot"
                          style={{ backgroundColor: '#3DA678' }}
                        />
                        <span className="holder-name">Bot César</span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="preview-stacks">
                <div className={`preview-stack-row ${simTied ? 'is-tied-row' : ''}`}>
                  <span className="preview-stack-left">
                    <span className="stack-color-dot" style={{ backgroundColor: '#4B89DC' }} />
                    <span>Bot Vega</span>
                    <span className={`preview-stack-note ${simTied ? 'tied' : 'neutral'}`}>
                      {simTied ? 'Égalité · 0 $' : '+80k $ · #1'}
                    </span>
                  </span>
                  <div className="sim-dice-inline">
                    <DieFace value={5} color="blue" size={18} />
                    <DieFace value={5} color="blue" size={18} />
                    <DieFace value={5} color="blue" size={18} />
                    <span className="mono">×3</span>
                  </div>
                </div>

                <div className={`preview-stack-row ${simTied ? 'is-tied-row' : ''}`}>
                  <span className="preview-stack-left">
                    <span className="stack-color-dot" style={{ backgroundColor: '#3DA678' }} />
                    <span>Bot César</span>
                    <span className={`preview-stack-note ${simTied ? 'tied' : 'neutral'}`}>
                      {simTied ? 'Égalité · 0 $' : '+20k $ · #2'}
                    </span>
                  </span>
                  <div className="sim-dice-inline">
                    <DieFace value={5} color="green" size={18} />
                    <DieFace value={5} color="green" size={18} />
                    {simTied && <DieFace value={5} color="green" size={18} />}
                    <span className="mono">{simTied ? '×3' : '×2'}</span>
                  </div>
                </div>

                <div className="preview-stack-row">
                  <span className="preview-stack-left">
                    <span className="stack-color-dot" style={{ backgroundColor: '#DC4C4C' }} />
                    <span>Vous</span>
                    <span className={`preview-stack-note ${simTied ? '' : 'muted'}`}>
                      {simTied ? '+80k $ · #1' : 'Hors billet'}
                    </span>
                  </span>
                  <div className="sim-dice-inline">
                    <DieFace value={5} color="red" size={18} />
                    <span className="mono">×1</span>
                  </div>
                </div>
              </div>

              <p className="rule-sim-caption">
                {simTied
                  ? 'Vega et César sont tous deux à 3 dés : leurs piles s’annulent, et votre unique dé rafle le billet de 80k $.'
                  : 'Sans égalité, Vega (3 dés) prend le billet de 80k $ et César (2 dés) prend celui de 20k $. Votre dé reste hors billet.'}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: Game Modes */}
      <section id="modes" className="landing-section">
        <div className="landing-container">
          <div className="section-head">
            <h2 className="section-title">Jouez entre amis ou face à l&apos;IA</h2>
            <p className="section-lead">
              Aucun compte requis. Ouvrez un salon dans le navigateur ou démarrez immédiatement une
              partie solo.
            </p>
          </div>

          <div className="modes-split">
            <div className="mode-feature">
              <div className="mode-feature-head">
                <Users size={16} strokeWidth={1.5} />
                <h3>Salon privé multijoueur</h3>
              </div>
              <p>
                Créez un salon en un clic et partagez le code à cinq caractères. De 2 à 5 joueurs en
                temps réel, avec possibilité pour l&apos;hôte d&apos;ajouter ou retirer des bots IA
                avant le lancement pour compléter la table.
              </p>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => jumpToPlay('create')}
              >
                <span>Créer un salon</span>
                <ArrowRight size={16} strokeWidth={1.5} />
              </button>
            </div>

            <div className="mode-feature">
              <div className="mode-feature-head">
                <Bot size={16} strokeWidth={1.5} />
                <h3>Mode solo contre 1 à 4 IA</h3>
              </div>
              <p>
                Affrontez des adversaires pilotés côté serveur au rythme naturel de la table.
                Choisissez entre le style Prudent, qui sécurise les billets ouverts, et le style
                Tactique, qui temporise ses dés et exploite les égalités.
              </p>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => jumpToPlay('solo')}
              >
                <span>Lancer en solo</span>
                <ArrowRight size={16} strokeWidth={1.5} />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Closing Band & Quiet Footer */}
      <section className="landing-closing">
        <div className="landing-container">
          <div className="closing-band">
            <div>
              <h2 className="closing-title">Prêt à ouvrir la table</h2>
              <p className="closing-sub">
                Partie directe dans le navigateur, effets sonores synthétisés activables à tout
                moment.
              </p>
            </div>
            <div className="closing-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => jumpToPlay('create')}
              >
                <Dices size={16} strokeWidth={1.5} />
                <span>Créer un salon</span>
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => jumpToPlay('solo')}
              >
                <Bot size={16} strokeWidth={1.5} />
                <span>Jouer en solo</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      <footer className="landing-footer">
        <div className="landing-container landing-footer-inner">
          <div className="footer-brand">
            <span className="brand-name">Six &amp; Cash</span>
            <span className="footer-sep" aria-hidden="true">
              ·
            </span>
            <span>Jeu de dés et de majorités en ligne</span>
          </div>
          <div className="footer-meta">
            <Volume2 size={16} strokeWidth={1.5} />
            <span>Audio Web intégré · 2 à 5 joueurs · 4 manches</span>
          </div>
        </div>
      </footer>
    </div>
  );
};
