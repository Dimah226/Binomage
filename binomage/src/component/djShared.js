import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import QRCode from "qrcode";
import { isMuted, playCue, setMuted } from "../utils/gameAudio";
import logo from "../images/logo.png";
import lightLogo from "../images/logo23.png";
import { Avatar } from "./djAvatars";

export const Logo = ({ size = 48, light = false, decorative = false }) => (
  <span className={"dj-logo" + (light ? " dj-logo-light" : "")} style={{ "--dj-logo-size": size + "px" }}>
    <img src={light ? lightLogo : logo} alt={decorative ? "" : "Association ISE-Prépas"} width={size} height={size} />
  </span>
);
export const Icon = ({ name }) => <i aria-hidden="true" className={"bx bx-" + name} />;
export const Mask = () => <span className="dj-mask" aria-hidden="true" />;
export const Message = ({ children }) => (children ? <p className="error" role="alert">{children}</p> : null);

export function SoundToggle() {
  const [muted, setState] = useState(isMuted);
  return (
    <button type="button" className="dj-sound" aria-pressed={!muted} aria-label={muted ? "Activer le son" : "Couper le son"}
      onClick={() => { setMuted(!muted); setState(!muted); }}>
      <Icon name={muted ? "volume-mute" : "volume-full"} />
    </button>
  );
}

export function Shell({ children, host = false, back, brand = "DOUBLE JEU" }) {
  const destination = back || (host ? "/admin" : "/");
  const backLabel = { "/": "Accueil", "/admin": "Régie", "/regie/tables": "Salles" }[destination];
  return (
    <main className="dj-page"><div className="dj-shell">
      <nav className="dj-nav">
        <Link to={destination}><Icon name="left-arrow-alt" /> {backLabel}</Link>
        <span className="dj-nav-right"><SoundToggle /><span><Mask /> {brand}</span><Logo size={50} /></span>
      </nav>
      {children}
    </div></main>
  );
}

// Horloge qui avance toute seule, recalée sur celle du serveur (state.offset).
export function useNow(state, every = 200) {
  const offset = useRef(0);
  offset.current = state?.offset || 0;
  const [now, setNow] = useState(() => Date.now() + offset.current);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now() + offset.current), every);
    return () => clearInterval(id);
  }, [every]);
  return now;
}

export function useAudio() {
  const audio = useRef(null);
  return audio;
}

export function Qr({ text }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(text, { margin: 1, width: 380, color: { dark: "#24182c", light: "#fff9eb" } })
      .then((url) => alive && setSrc(url)).catch(() => {});
    return () => { alive = false; };
  }, [text]);
  return src ? <img className="dj-qr" src={src} alt={"QR code pour rejoindre : " + text} /> : <div className="dj-qr" />;
}

export function Roster({ people, onKick, showClass = true }) {
  return (
    <ul className="dj-roster">
      {people.map((p, i) => (
        <li key={p.id}>
          <span className="dj-player-avatar" data-tone={i % 4}>
            <Avatar id={p.avatar} fallback={p.name.charAt(0).toUpperCase()} />
            {p.found && <span className="dj-avatar-status" aria-label="Binôme trouvé" role="img"><Icon name="check" /></span>}
          </span>
          <span className="dj-roster-name">{p.name}</span>
          {showClass && p.classe && <em className="dj-tag" data-classe={p.classe}>{p.classe}</em>}
          {onKick && <button type="button" className="dj-kick" aria-label={"Retirer " + p.name} onClick={() => onKick(p.id)}>×</button>}
        </li>
      ))}
    </ul>
  );
}

export function Rules() {
  const cards = [
    ["layer", "Une carte s'ouvre", "À tour de rôle, un joueur ouvre une carte. Chacun joue un pouvoir ou passe, puis vote en secret pour trouver sa jumelle."],
    ["party", "Trois sortes de paires", "Vide, bonus… ou un binôme caché. Parmi les bonnes réponses, priorité à ceux qui cherchent encore un binôme. S’ils sont plusieurs, tirage au sort."],
    ["bolt", "Pouvoirs et surprises", "Vole, mélange, gèle tes rivaux. Ton binôme reste secret : tout s'ouvre ensemble, à la finale."],
  ];
  return (
    <ol className="dj-howto">
      {cards.map(([icon, title, text], i) => (
        <li key={title} style={{ "--i": i }}><span><Icon name={icon} /></span><div><strong>{title}</strong><p>{text}</p></div></li>
      ))}
    </ol>
  );
}

// Décompte plein écran 3-2-1-GO. `now` et `startAt` sont à l'heure du serveur.
export function Countdown({ startAt, now, audio }) {
  const n = Math.ceil((startAt - now) / 1000);
  useEffect(() => { playCue(audio, n > 0 && n <= 3 ? "tick" : n <= 0 ? "go" : "flip"); }, [n, audio]);
  const label = n > 3 ? "Prêts ?" : n > 0 ? String(n) : "GO !";
  return (
    <div className="dj-countdown" role="status" aria-live="assertive">
      <span key={label} className={n > 3 ? "ready" : n <= 0 ? "go" : ""}>{label}</span>
    </div>
  );
}

// Texte et style d'un événement de jeu (même rendu sur les téléphones et sur l'écran de salle).
export function describeFx(fx, nameOf, meId) {
  const name = (id) => nameOf(id) || "Quelqu'un";
  const act = (id, mine, theirs) => (id === meId ? mine : name(id) + " " + theirs);
  const you = fx.target === meId;
  switch (fx.kind) {
    case "shuffle": return { emoji: "💥", title: "BOOM !", sub: act(fx.by, "Tu mélanges", "mélange") + " le plateau", tone: "boom" };
    case "swap": return { emoji: "🔀", title: "Échange !", sub: act(fx.by, "Tu permutes", "permute") + " deux cartes", tone: "swap" };
    case "steal": return you
      ? { emoji: "🦝", title: "On t'a volé !", sub: name(fx.by) + " te pique un bonus", tone: "steal" }
      : { emoji: "🦝", title: "Vol !", sub: act(fx.by, "Tu voles", "vole") + " un bonus à " + name(fx.target), tone: "steal" };
    case "shielded": return { emoji: "🛡️", title: "Bouclier !", sub: you ? "Ton bouclier bloque " + name(fx.by) : name(fx.target) + " bloque " + name(fx.by), tone: "shield" };
    case "skip": return you
      ? { emoji: "❄️", title: "Gelé !", sub: "Tu passes ce vote", tone: "freeze" }
      : { emoji: "❄️", title: "Glaçon !", sub: name(fx.target) + " passe son tour", tone: "freeze" };
    case "again": return { emoji: "🔁", title: "Double chance", sub: act(fx.by, "Tu peux", "peut") + " proposer 2 cartes", tone: "swap" };
    case "found": return fx.by === meId
      ? { emoji: "🎉", title: "Binôme trouvé !", sub: "Scellé jusqu'à la finale", tone: "found", confetti: true }
      : { emoji: "✨", title: "Un binôme de moins", sub: name(fx.by) + " a trouvé le sien", tone: "found" };
    case "bonus": return { emoji: "🎁", title: "Paire bonus", sub: "Les bonnes réponses gagnent un pouvoir", tone: "bonus" };
    case "empty": return { emoji: "🕳️", title: "Paire vide", sub: "Deux cases libérées", tone: "empty" };
    case "miss": return { emoji: "🙈", title: "Raté !", sub: "Personne n'a trouvé la paire", tone: "miss" };
    case "decision": return { emoji: "⚖️", title: "Dilemme", sub: fx.by === meId ? "Garde ou échange ton binôme ?" : name(fx.by) + " hésite : garder ou échanger ?", tone: "bonus" };
    case "keep": return { emoji: "🔒", title: "Binôme gardé", sub: fx.by === meId ? "Tu gardes ton binôme et gagnes un bonus" : name(fx.by) + " garde son binôme", tone: "bonus" };
    case "exchange": return { emoji: "↔️", title: "Échange à l'aveugle", sub: fx.by === meId ? "Tu as tenté ta chance !" : name(fx.by) + " a tenté sa chance", tone: "swap" };
    default: return null;
  }
}

// Calque d'effets : bannière, explosion, givre. Ne bloque jamais les clics.
export function FxLayer({ fx }) {
  if (!fx) return null;
  return (
    <div className={"dj-fx dj-fx-" + fx.tone} aria-hidden="true" key={fx.id}>
      {fx.tone === "boom" && <><div className="dj-flash" />{Array.from({ length: 16 }, (_, i) => <span key={i} className="dj-spark" style={{ "--a": i * 22.5 + "deg", "--d": 90 + (i % 3) * 40 + "px" }} />)}</>}
      {fx.tone === "freeze" && <div className="dj-frost" />}
      {fx.tone === "shield" && <div className="dj-ring" />}
      {fx.tone === "steal" && <div className="dj-slash" />}
      <div className="dj-banner"><span className="dj-banner-emoji">{fx.emoji}</span><strong>{fx.title}</strong><small>{fx.sub}</small></div>
    </div>
  );
}
