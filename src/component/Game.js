import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getParrains, getGroup, saveResultat } from '../api';
import { getGroupNumber, getParrainIds, resetGame } from '../utils/session';
import { shuffle } from '../utils/shuffle';
import { playCue } from '../utils/gameAudio';
import ParrainPhoto from './ParrainPhoto';
import Confetti from './Confetti';
import { Logo, Mask } from './djShared';
import '../style/DoubleJeu.css';
import '../style/Game.css';

const TOTAL_CARDS = 16;       // grille 4 x 4
const PREVIEW_MS = 2600;
const MISMATCH_MS = 900;
const MATCH_MS = 540;
const COLORS = ["orchid", "aqua", "peach", "lime", "rose", "blue"];
const SYMBOLS = {
  cat: "chat", dog: "chien", bone: "os", ghost: "fantôme", rocket: "fusée", bolt: "éclair",
  heart: "cœur", star: "étoile", moon: "lune", sun: "soleil", leaf: "feuille", bell: "cloche",
  crown: "couronne", cake: "gâteau", flag: "drapeau", diamond: "diamant", bug: "insecte",
  hot: "flamme", planet: "planète",
};

// Cartes : chaque parrain choisi en double (une paire), complété par des parrains « étrangers » seuls.
const buildCards = (parrains, etrangers) => {
  const colorCard = (p, i) => ({ id: p.Id, value: p.codeI, color: COLORS[i % COLORS.length] });
  const paires = parrains.map(colorCard).flatMap((p) => [p, p]);
  const leurres = shuffle(etrangers).slice(0, Math.max(0, TOTAL_CARDS - paires.length)).map(colorCard);
  return shuffle([...paires, ...leurres]);
};

const Game = () => {
  const navigate = useNavigate();
  const [cards, setCards] = useState([]);
  const [parrains, setParrains] = useState([]);   // parrains choisis par le groupe
  const [players, setPlayers] = useState([]);     // joueurs qui n'ont pas encore trouvé leur parrain
  const [current, setCurrent] = useState(0);      // index du joueur dont c'est le tour
  const [flipped, setFlipped] = useState([]);     // positions des cartes retournées ce tour-ci
  const [wrong, setWrong] = useState([]);         // positions de la mauvaise paire (secousse)
  const [solved, setSolved] = useState([]);       // positions des paires trouvées
  const [preview, setPreview] = useState(true);   // aperçu de toutes les cartes au début
  const [locked, setLocked] = useState(false);    // vrai pendant la comparaison de deux cartes
  const [modal, setModal] = useState(null);       // { filleule, parrain } après une paire trouvée
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [matches, setMatches] = useState([]);
  const [sound, setSound] = useState(false);
  const timers = useRef([]);
  const reveal = useRef(null);
  const audio = useRef(null);
  const victory = useRef(null);

  const later = (fn, ms) => timers.current.push(setTimeout(fn, ms));
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  useEffect(() => () => {
    if (audio.current?.state !== "closed") audio.current?.close().catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const [group, tous] = await Promise.all([getGroup(getGroupNumber()), getParrains()]);
        if (!active) return;
        const ids = getParrainIds();
        const choisis = tous.filter((p) => ids.includes(p.id));
        if (!group || choisis.length === 0) {
          setError("Groupe ou parrains introuvables. Recommencez l'inscription.");
          return;
        }
        setParrains(choisis);
        setPlayers(group.players);
        setCards(buildCards(choisis, tous.filter((p) => !ids.includes(p.id))));
        later(() => setPreview(false), PREVIEW_MS);
      } catch (err) {
        if (!active) return;
        console.error("Erreur lors du chargement des données :", err);
        setError("Impossible de charger la partie. Le serveur est-il lancé ?");
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => { active = false; };
  }, []);

  const won = parrains.length > 0 && solved.length === parrains.length * 2;
  const finished = won && !modal && !locked;
  useEffect(() => {
    if (modal && reveal.current && !reveal.current.open) reveal.current.showModal();
    if (finished) victory.current?.focus();
  }, [modal, finished]);

  const closeReveal = () => {
    reveal.current?.close();
    setModal(null);
  };

  const handleMatch = (first, second) => {
    const parrain = parrains.find((p) => p.Id === cards[first].id);
    const filleule = players[current];
    const restants = players.filter((_, i) => i !== current);

    setSolved((prev) => [...prev, first, second]);
    setFlipped([]);
    if (sound) playCue(audio, players.length === 1 ? "finish" : "match");
    saveResultat(parrain.Id, filleule).catch((err) => {
      console.error("Erreur lors de l'enregistrement du résultat :", err);
      setError("Le résultat n'a pas pu être enregistré (voir l'admin).");
    });

    // On laisse la carte finir de se retourner, puis on ouvre la fiche.
    // Le joueur qui a trouvé sort de la partie ; c'est au suivant de jouer.
    later(() => {
      const found = { filleule, parrain, color: cards[first].color };
      setMatches((prev) => [...prev, found]);
      setModal(found);
      setPlayers(restants);
      setCurrent(restants.length > 0 ? current % restants.length : 0);
      setLocked(false);
    }, MATCH_MS);
  };

  const handleClick = (position) => {
    if (locked || preview || modal || won || solved.includes(position) || flipped.includes(position)) return;

    if (flipped.length === 0) {
      if (sound) playCue(audio, "flip");
      setFlipped([position]);
      return;
    }

    const first = flipped[0];
    setFlipped([first, position]);
    setLocked(true);
    if (cards[first].id === cards[position].id) {
      handleMatch(first, position);
    } else {
      if (sound) playCue(audio, "miss");
      setWrong([first, position]);
      later(() => {
        setFlipped([]);
        setWrong([]);
        setLocked(false);
        setCurrent((c) => (c + 1) % players.length);
      }, MISMATCH_MS);
    }
  };

  const newGame = () => {
    resetGame();
    navigate("/");
  };

  const isFaceUp = (position) => preview || flipped.includes(position) || solved.includes(position);

  if (error && cards.length === 0) {
    return (
      <main className="dj-page game-page"><div className="dj-shell game-shell">
        <p className="error" role="alert">{error}</p>
        <button className="dj-cta" onClick={newGame}>Recommencer</button>
      </div></main>
    );
  }

  if (loading) {
    return (
      <main className="dj-page game-page"><div className="dj-shell game-shell"><p className="dj-loading">Chargement de la partie…</p></div></main>
    );
  }

  const player = players[current];
  const pairsFound = solved.length / 2;
  const matchedTurn = locked && wrong.length === 0;
  const status = preview ? "Mémorisez les symboles" : matchedTurn ? "Paire trouvée !" :
    wrong.length ? "Pas de paire. Au tour suivant." : flipped.length ? "Choisis la deuxième carte" : "Retourne une carte";

  return (
    <main className="dj-page game-page">
      <div className="dj-shell game-shell">
        <div className="game-top">
          <h1 className="arcade-wordmark"><Mask /> JEU CLASSIQUE</h1>
          <span className="dj-nav-right"><button type="button" className="audio-switch" aria-pressed={sound} title={sound ? "Couper le son" : "Activer le son"} aria-label="Effets sonores" onClick={() => {
            if (!sound) playCue(audio, "flip");
            setSound(!sound);
          }}>
            <i className={sound ? "bx bx-volume-full" : "bx bx-volume-mute"} aria-hidden="true" />
          </button><Logo size={50} /></span>
        </div>

        {error && <p className="error" role="alert">{error}</p>}

        {finished ? (
          <section className="dj-panel win">
            <div className="win-crest"><i className="bx bxs-trophy" aria-hidden="true" /></div>
            <h2 ref={victory} tabIndex={-1}>Toutes les paires trouvées !</h2>
            <p>Vos binômes sont réunis.</p>
            <ul className="win-list">
              {matches.map(({ filleule, parrain, color }) => (
                <li key={parrain.Id} data-color={color}>
                  <i className={`bx ${parrain.codeI}`} aria-hidden="true" />
                  <strong>{filleule}</strong>
                  <span>{parrain.Nom_Prenoms || "Inconnu"}</span>
                </li>
              ))}
            </ul>
            <button className="dj-cta" onClick={newGame}><i className="bx bx-revision" aria-hidden="true" /> Nouvelle partie</button>
          </section>
        ) : (
          <>
            <div className="turn">
              <div className="turn-main">
                <span className="avatar" aria-hidden="true">{player?.trim().charAt(0) || "✓"}</span>
                <div>
                  <div className="turn-label">À toi de jouer</div>
                  <div className="turn-name" key={player}>{player}</div>
                </div>
              </div>
              <div className="pairs-progress" aria-live="polite">
                <span>{pairsFound} / {parrains.length} paires</span>
                <div className="progress-lights" aria-hidden="true">
                  {parrains.map((p, i) => <span key={p.id} className={i < pairsFound ? "filled" : ""} />)}
                </div>
              </div>
            </div>
            <section className={`board ${preview ? "is-preview" : ""} ${matchedTurn ? "has-match" : ""}`} style={{ "--preview-duration": `${PREVIEW_MS}ms` }} aria-label="Plateau de memory">
              <p className="hint" role="status">
                <i className={`bx ${preview ? "bx-show" : matchedTurn ? "bx-check-circle" : wrong.length ? "bx-revision" : "bx-pointer"}`} aria-hidden="true" />
                {status}
              </p>
              <div className="grid">
                {cards.map((card, position) => {
                  const up = isFaceUp(position);
                  const isSolved = solved.includes(position);
                  const cls = ["card", up && "is-up", isSolved && "is-solved", wrong.includes(position) && "is-wrong"]
                    .filter(Boolean).join(" ");
                  const symbol = card.value?.replace(/^bxs?-/, "");
                  return (
                    <button
                      key={position}
                      type="button"
                      className={cls}
                      data-color={card.color}
                      onClick={() => handleClick(position)}
                      aria-disabled={preview || locked || isSolved || up}
                      aria-label={`Carte ${position + 1}, ${up ? SYMBOLS[symbol] || symbol || "symbole" : "cachée"}${isSolved ? ", paire trouvée" : ""}`}
                    >
                      <span className="card-inner" aria-hidden="true">
                        <span className="card-face card-back"><i className="bx bxs-layer" /></span>
                        <span className="card-face card-front">
                          <i className={`bx ${card.value || "bxs-diamond"}`} />
                          {isSolved && <i className="bx bx-check card-check" />}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
            <div className="queue" aria-label="Ordre de jeu">
              {players.map((p, i) => <span key={p} aria-current={i === current ? "true" : undefined}>{p}</span>)}
              {matches.map(({ filleule }) => <span className="done" key={filleule}><i className="bx bx-check" aria-label="Paire trouvée" />{filleule}</span>)}
            </div>
          </>
        )}
      </div>

      {modal && (
        <dialog ref={reveal} className="reveal-dialog" aria-labelledby="reveal-title" onCancel={(event) => {
          event.preventDefault();
          closeReveal();
        }}>
          <Confetti count={28} />
          <div className="reveal-card" data-color={modal.color}>
            <div className="sheet-photo">
              <ParrainPhoto photo={modal.parrain.photo} alt="" />
              <span className="sheet-badge"><i className={`bx ${modal.parrain.codeI}`} aria-hidden="true" /></span>
            </div>
            <div className="sheet-body">
              <div>
                <p className="section-label"><i className="bx bx-check" aria-hidden="true" /> Paire trouvée</p>
                <p className="sheet-who"><strong>{modal.filleule}</strong>, voici {modal.parrain.sexe === "F" ? "ta marraine" : "ton parrain"}</p>
                <h2 className="sheet-name" id="reveal-title">{modal.parrain.Nom_Prenoms || "Inconnu"}</h2>
              </div>
              <div className="info-list">
                <div className="info-row"><i className="bx bx-phone" aria-hidden="true" /><div><small>Contact</small>{modal.parrain.Contact || "Inconnu"}</div></div>
                <div className="info-row"><i className="bx bx-home-alt" aria-hidden="true" /><div><small>Chambre</small>{modal.parrain.Chambre || "Inconnue"}</div></div>
              </div>
              <button className="dj-cta" onClick={closeReveal} autoFocus>
                {won ? "Voir les binômes" : "Reprendre la partie"} <i className="bx bx-right-arrow-alt" aria-hidden="true" />
              </button>
            </div>
          </div>
        </dialog>
      )}

      {finished && <Confetti count={48} />}
    </main>
  );
};

export default Game;
