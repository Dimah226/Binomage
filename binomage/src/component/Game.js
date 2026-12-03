import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getParrains, getGroup, saveResultat } from '../api';
import { getGroupNumber, getParrainIds, resetGame } from '../utils/session';
import { shuffle } from '../utils/shuffle';
import ParrainPhoto from './ParrainPhoto';
import logo from '../images/logo.png';
import '../style/Game.css';
import Svg from "./svg";

const TOTAL_CARDS = 16;       // grille 4 x 4
const PREVIEW_MS = 1000;      // durée de l'aperçu des cartes au début
const MISMATCH_MS = 1000;     // durée d'affichage d'une mauvaise paire

// Cartes : chaque parrain choisi en double (une paire), complété par des parrains « étrangers » seuls.
const buildCards = (parrains, etrangers) => {
  const paires = parrains.flatMap((p) => [p, p]);
  const leurres = shuffle(etrangers).slice(0, Math.max(0, TOTAL_CARDS - paires.length));
  return shuffle([...paires, ...leurres]).map((p, position) => ({
    position,
    id: p.Id,
    value: p.codeI,
  }));
};

const Game = () => {
  const navigate = useNavigate();
  const [cards, setCards] = useState([]);
  const [parrains, setParrains] = useState([]);   // parrains choisis par le groupe
  const [players, setPlayers] = useState([]);     // joueurs qui n'ont pas encore trouvé leur parrain
  const [current, setCurrent] = useState(0);      // index du joueur dont c'est le tour
  const [flipped, setFlipped] = useState([]);     // positions des cartes retournées ce tour-ci
  const [solved, setSolved] = useState([]);       // positions des paires trouvées
  const [preview, setPreview] = useState(true);   // aperçu de toutes les cartes au début
  const [locked, setLocked] = useState(false);    // vrai pendant la comparaison de deux cartes
  const [modal, setModal] = useState(null);       // { filleule, parrain } après une paire trouvée
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const timers = useRef([]);

  const later = (fn, ms) => timers.current.push(setTimeout(fn, ms));
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  useEffect(() => {
    const load = async () => {
      try {
        const [group, tous] = await Promise.all([getGroup(getGroupNumber()), getParrains()]);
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
        console.error("Erreur lors du chargement des données :", err);
        setError("Impossible de charger la partie. Le serveur est-il lancé ?");
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const won = parrains.length > 0 && solved.length === parrains.length * 2;

  const handleMatch = (first, second) => {
    const parrain = parrains.find((p) => p.Id === cards[first].id);
    const filleule = players[current];

    setSolved((prev) => [...prev, first, second]);
    setFlipped([]);
    setLocked(false);
    setModal({ filleule, parrain });
    saveResultat(parrain.Id, filleule).catch((err) => {
      console.error("Erreur lors de l'enregistrement du résultat :", err);
      setError("Le résultat n'a pas pu être enregistré (voir l'admin).");
    });

    // Le joueur qui a trouvé sort de la partie ; c'est au suivant de jouer
    const restants = players.filter((_, i) => i !== current);
    setPlayers(restants);
    setCurrent(restants.length > 0 ? current % restants.length : 0);
  };

  const handleClick = (position) => {
    if (locked || preview || modal || won || solved.includes(position) || flipped.includes(position)) return;

    if (flipped.length === 0) {
      setFlipped([position]);
      return;
    }

    const first = flipped[0];
    setFlipped([first, position]);
    setLocked(true);
    if (cards[first].id === cards[position].id) {
      handleMatch(first, position);
    } else {
      later(() => {
        setFlipped([]);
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
      <div className="game-container">
        <Svg />
        <p className="choix-error-message" role="alert">{error}</p>
        <button onClick={newGame}>Recommencer</button>
      </div>
    );
  }

  return (
    <div className="game-container">
      {loading ? (
        <div className="loading">
          <Svg />
          <p>Chargement des données...</p>
        </div>
      ) : (
        <>
          <img src={logo} alt="" className="logo-down" />
          <Svg />
          {error && <p className="choix-error-message" role="alert">{error}</p>}
          {players.length > 0 && (
            <div className="player-info">
              <h2>Joueur : <span>{players[current]}</span></h2>
            </div>
          )}

          {modal && (
            <div className="modal">
              <ParrainPhoto id={modal.parrain.Id} className="Parrain-img" alt="Photo du parrain" />
              <div className="modal-content">
                <h3>Paire trouvée ! <i className={`bx ${modal.parrain.codeI}`}></i></h3>
                <p className="filleule">
                  <strong>Filleul(e) :</strong> {modal.filleule}
                  <i></i>
                </p>
                <div className="parrain-info">
                  <p><strong>{modal.parrain.sexe === "F" ? 'Marraine :' : 'Parrain :'}</strong> {modal.parrain.Nom_Prenoms || "Inconnu"}</p>
                  <p><strong>Contact :</strong> {modal.parrain.Contact || "Inconnu"}</p>
                  <p><strong>Chambre :</strong> {modal.parrain.Chambre || "Inconnue"}</p>
                </div>
                <i
                  onClick={() => setModal(null)}
                  className="icon-close bx bx-log-out-circle"
                  role="button"
                  aria-label="Fermer"
                ></i>
              </div>
            </div>
          )}

          <div className="grid-container">
            {cards.map((card) => {
              const faceUp = isFaceUp(card.position);
              const state = solved.includes(card.position) ? "flipped-solved" : "flipped";
              return (
                <div
                  key={card.position}
                  onClick={() => handleClick(card.position)}
                  className={`card ${faceUp ? state : ""}`}
                >
                  {faceUp ? <i className={`bx ${card.value}`}></i> : <img className="logo" src={logo} alt="" />}
                </div>
              );
            })}
          </div>

          <div className={`win-message ${won ? 'visible' : 'hide'}`}>Merci, allez rejoindre vos parrains !</div>
          {won && !modal && <button onClick={newGame}>Nouvelle partie</button>}
        </>
      )}
    </div>
  );
};

export default Game;
