import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getActiveGame } from "../api";
import magpies from "../images/double-jeu/magpies.webp";
import { Icon, Logo, Mask } from "./djShared";
import "../style/DoubleJeu.css";

function Role() {
  const [activeGame, setActiveGame] = useState(null);
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => {
    let on = true;
    const load = async () => {
      try {
        const game = await getActiveGame();
        if (on) {
          setActiveGame(game);
          setUnavailable(false);
        }
      } catch {
        if (on) {
          setActiveGame(null);
          setUnavailable(true);
        }
      }
    };
    load();
    const id = setInterval(load, 5000);
    return () => { on = false; clearInterval(id); };
  }, []);
  const classic = activeGame?.game === "classic";
  const room = activeGame?.room;
  const playPath = classic ? "/player/name" : room ? "/table/" + room : "/table";
  const playHint = classic ? "Inscris ton équipe de 4 à 6 joueurs." : room ? "Rejoins la salle de la soirée." : "Saisis ton code de salle.";
  return (
    <main className="dj-page dj-home"><div className="dj-shell">
      <header className="dj-nav dj-home-nav">
        <span className="dj-brand">
          <Logo size={62} decorative />
          <span>BINOMAGE<small>Association ISE-Prépas</small></span>
        </span>
      </header>
      <div className="dj-entry">
        <header className="dj-poster">
          <div className="dj-cover" aria-hidden="true"><img src={magpies} alt="" /></div>
          <h1>{!activeGame ? "Binomage" : classic ? <>Jeu <em>classique</em></> : <>Double <em>Jeu</em></>}</h1>
        </header>
        <section className="dj-entry-side dj-modes">
          <h2>Prêt à trouver ton binôme ?</h2>
          {activeGame ? (
            <Link className="dj-mode double" to={playPath}>
              <span className="dj-mode-icon">{classic ? <Icon name="layer" /> : <Mask />}</span>
              <span><strong>Jouer</strong><small>{playHint}</small></span>
              <Icon name="right-arrow-alt" />
            </Link>
          ) : (
            <div className="dj-mode double" role="status">
              <span className="dj-mode-icon"><Icon name="game" /></span>
              <span><strong>Jouer</strong><small>{unavailable ? "Serveur indisponible. Nouvelle tentative dans quelques secondes." : "Chargement du jeu de la soirée…"}</small></span>
            </div>
          )}
          <Link className="dj-mode" to="/admin">
            <span className="dj-mode-icon"><Icon name="slideshow" /></span>
            <span><strong>Animer</strong><small>Choisis et lance le jeu de la soirée.</small></span>
            <Icon name="right-arrow-alt" />
          </Link>
        </section>
      </div>
    </div></main>
  );
}
export default Role;
