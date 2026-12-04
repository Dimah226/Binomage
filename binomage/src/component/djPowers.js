import powerOrbSheet from "../images/double-jeu/power-orbs.webp";
import { Avatar } from "./djAvatars";
import { Icon } from "./djShared";

export const POWER_INFO = {
  swap: { label: "Échange", description: "Permute en secret deux cartes cachées.", cell: 0 },
  shuffle: { label: "Mélange", description: "Mélange toutes les cartes encore cachées.", cell: 1 },
  steal: { label: "Vol", description: "Prends au hasard un pouvoir à un joueur de ta table.", cell: 2 },
  shield: { label: "Bouclier", description: "Bloque automatiquement un vol ou un tour sauté.", cell: 3 },
  skip: { label: "Gel", description: "Fais sauter le vote d’un adversaire pour ce coup.", cell: 4 },
  again: { label: "Double vote", description: "Propose deux cartes au lieu d’une pendant le vote.", cell: 5 },
};

export function Orb({ power, size = "normal" }) {
  const info = POWER_INFO[power];
  if (!info) return null;
  return <span className={`dj-orb dj-orb-${size}`} role="img" aria-label={`Orbe ${info.label}`}
    style={{ "--orb-image": `url("${powerOrbSheet}")`, "--orb-x": `${info.cell % 3 * 50}%`, "--orb-y": `${Math.floor(info.cell / 3) * 100}%` }} />;
}

export function PowerBriefing({ briefing, send, busy, code }) {
  return <div className="dj-briefing">
    <header className="dj-briefing-heading"><small>Salle {code}{briefing.classe ? ` · ${briefing.classe}` : ""} · Table {briefing.number}</small>
      <h1>Pouvoirs disponibles</h1></header>
    <section className="dj-orb-guide" aria-label="Pouvoirs disponibles">
      {Object.entries(POWER_INFO).map(([id, power]) => <article className="dj-orb-card" key={id}>
        <Orb power={id} size="large" /><div><h2>{power.label}</h2><p>{power.description}</p></div>
      </article>)}
    </section>
    <button className="dj-cta dj-ready-button" disabled={busy} onClick={() => send("play", { type: "ready", turn: -1, phase: "briefing" })}>
      {busy ? "Confirmation…" : "Je suis prêt·e"}
    </button>
  </div>;
}

export function WaitingRoom({ briefing, me, code }) {
  const readyCount = briefing.readyIds.length;
  return <div className="dj-waiting-room">
    <header className="dj-waiting-heading"><small>Salle {code}{briefing.classe ? ` · ${briefing.classe}` : ""} · Table {briefing.number}</small>
      <h1>Salle d’attente</h1><p>Le jeu démarre automatiquement quand tout le monde est prêt.</p></header>
    <section className="dj-panel dj-waiting-panel">
      <div className="dj-waiting-count" role="status" aria-live="polite" aria-atomic="true">
        <strong>{readyCount}<span> / {briefing.players.length}</span></strong>
        <span>{readyCount === briefing.players.length ? "Tout le monde est prêt" : "joueurs prêts"}</span>
      </div>
      <div className="dj-waiting-progress" aria-hidden="true"><i style={{ width: `${briefing.players.length ? readyCount / briefing.players.length * 100 : 0}%` }} /></div>
      <ul className="dj-ready-roster">{briefing.players.map(p => <li key={p.id} className={p.ready ? "is-ready" : ""}>
        <Avatar id={p.avatar} fallback={p.name.charAt(0).toUpperCase()} />
        <span>{p.name}{p.id === me.id ? " (toi)" : ""}</span>
        <strong className={p.ready ? "dj-player-ready" : "dj-player-pending"}><Icon name={p.ready ? "check" : "time-five"} />{p.ready ? "Prêt·e" : "En attente"}</strong>
      </li>)}</ul>
    </section>
  </div>;
}
