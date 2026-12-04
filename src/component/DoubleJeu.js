import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { memberKey, tableApi, useTable } from "../utils/tableApi";
import { playCue } from "../utils/gameAudio";
import ParrainPhoto from "./ParrainPhoto";
import Confetti from "./Confetti";
import { Countdown, FxLayer, Icon, Logo, Mask, Message, Roster, Rules, Shell, describeFx, useAudio, useNow } from "./djShared";
import { Avatar, AvatarPicker } from "./djAvatars";
import { Orb, PowerBriefing, POWER_INFO, WaitingRoom } from "./djPowers";
import magpies from "../images/double-jeu/magpies.webp";
import "../style/DoubleJeu.css";

export { DoubleJeuHost } from "./DoubleJeuHost";

const LAST_ROOM = "double-jeu-last";
const powers = POWER_INFO;
const symbols = { moon: "lune", sun: "soleil", planet: "planète", rocket: "fusée", star: "étoile", ghost: "fantôme", leaf: "feuille", crown: "couronne", heart: "cœur", bell: "cloche", cat: "chat", diamond: "diamant" };

function Cover() {
  return <div className="dj-cover" aria-hidden="true"><img src={magpies} alt="" /></div>;
}

// Le QR code préremplit le code de salle.
function Join({ code, onJoined }) {
  const [pin, setPin] = useState(code || "");
  const [name, setName] = useState("");
  const [classe, setClasse] = useState("");
  const [avatar, setAvatar] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const last = !code && localStorage.getItem(LAST_ROOM);
  async function enter(event) {
    event.preventDefault();
    setBusy(true); setError("");
    try {
      const token = memberKey(pin, true);
      await tableApi(pin + "/join", token, { name, classe, avatar });
      localStorage.setItem(LAST_ROOM, pin);
      onJoined(pin, token);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  return <div className="dj-entry"><header className="dj-poster">
    <Cover /><h1>Double <em>Jeu</em></h1>
  </header><div className="dj-entry-side"><form className="dj-panel dj-form" onSubmit={enter}>
      <h2>{code ? "Entre dans la partie" : "Rejoins une partie"}</h2>
      {code
        ? <p className="dj-roomline">Salle <b>{code}</b></p>
        : <label>Code de la salle<input inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, ""))} placeholder="000000" required /></label>}
      <label>Ton prénom<input value={name} onChange={e => setName(e.target.value)} maxLength={30} autoComplete="nickname" required /></label>
      <fieldset className="dj-classes"><legend>Ta classe</legend>
        {["Eco", "Math"].map(c => <label key={c} className={classe === c ? "on" : ""}>
          <input type="radio" name="classe" value={c} checked={classe === c} onChange={() => setClasse(c)} required />{c}
        </label>)}
      </fieldset>
      <AvatarPicker value={avatar} onChange={setAvatar} />
      <Message>{error}</Message><button className="dj-cta" disabled={busy}>Rejoindre la partie <Icon name="right-arrow-alt" /></button>
    </form>
    {last && <Link className="dj-resume" to={"/table/" + last}><Icon name="history" /> Reprendre la salle {last}</Link>}</div></div>;
}

// Enveloppe du binôme trouvé : cachée jusqu'à la finale, y compris pour son propriétaire.
function SealedChip() {
  return <p className="dj-sealed-chip"><Icon name="envelope" /> Binôme trouvé. Enveloppe scellée jusqu'à la finale.</p>;
}

function Board({ state, send, busy, now, audio, quake }) {
  const { table: t, me } = state;
  const [slot, setSlot] = useState(null);
  const [from, setFrom] = useState(null);
  const power = me.bag[slot];
  const targets = state.roster.filter(p => t.ids.includes(p.id) && p.id !== me.id);
  const opener = state.roster.find(p => p.id === t.opener)?.name;
  const isOpener = me.id === t.opener;
  const act = (payload) => send("play", { turn: t.turn, phase: t.phase, ...payload });
  const canPower = t.phase === "powers" && !t.used && !busy;
  const hiddenCount = t.cards.filter((c, i) => !c.gone && i !== t.first).length;
  const votesNeeded = Math.min(hiddenCount, t.doubled ? 2 : 1);
  const voted = t.votes.length >= votesNeeded;
  const left = Math.max(0, t.until - now);
  const seconds = Math.ceil(left / 1000);
  function cast(extra = {}) {
    act({ type: "power", slot, power, ...extra });
    setSlot(null); setFrom(null);
  }
  function tap(pos) {
    if (t.phase === "open") act({ type: "open", pos });
    else if (t.phase === "vote") { playCue(audio, "flip"); act({ type: "vote", pos }); }
    else if (power === "swap") {
      if (from === null) setFrom(pos);
      else cast({ from, to: pos });
    }
  }
  const phaseTitle = {
    preview: t.round === 2 ? "Nouveau plateau · mémorise les cartes" : "Mémorise les cartes",
    open: isOpener ? "À toi d’ouvrir une carte" : opener + " ouvre une carte",
    powers: t.used ? "En attente des autres joueurs…" : "Joue un pouvoir ou passe",
    vote: t.skipped ? "Tu passes ce vote" : voted ? "Vote enregistré · en attente" : "Trouve la deuxième carte",
    result: t.result, decision: t.choose ? "Garde ou échange ?" : t.result,
  }[t.phase];
  return <div className={"dj-arena" + (quake ? " dj-quake" : "")}>
    <div className="dj-hud">
      <strong>Table {t.number}{t.classe && <em className="dj-tag" data-classe={t.classe}>{t.classe}</em>}</strong>
      <span>Manche {t.round ?? 1}</span>
    </div>
    <section className="dj-board"><div className="dj-instruction"><h2 aria-live="polite">{phaseTitle}</h2>
    {t.dur > 0 && <time className={seconds <= 3 ? "urgent" : ""}><Icon name="timer" />{seconds} s</time>}</div>
    {t.dur > 0 && <div className="dj-timebar" aria-hidden="true"><i style={{ width: Math.min(100, left / t.dur * 100) + "%" }} /></div>}
    <div className="dj-grid">{t.cards.map((c, i) => {
      const canTap = !busy && !c.gone && (
        (t.phase === "open" && isOpener) ||
        (t.phase === "vote" && i !== t.first && !t.skipped && !c.selected && !voted) ||
        (canPower && power === "swap" && i !== t.first && i !== from)
      );
      return <button key={i} type="button" onClick={() => tap(i)} disabled={!canTap} data-tone={c.icon ? Object.keys(symbols).indexOf(c.icon) % 4 : undefined}
        className={"dj-card" + (c.icon ? " face" : "") + (c.gone ? " gone" : "") + (c.selected || i === from ? " marked" : "") + (canTap ? " live" : "")}
        aria-label={"Case " + (i + 1) + (c.icon ? ", " + symbols[c.icon] : c.gone ? ", retirée" : ", cachée")}>
        <small>{String(i + 1).padStart(2, "0")}</small>{c.icon ? <i aria-hidden="true" className={"bx bxs-" + c.icon} /> : c.gone ? <Icon name="check" /> : <Mask />}
      </button>;
    })}</div></section>
    <div className={"dj-console" + (t.choose ? " choosing" : "")}>
    {t.choose && <section className="dj-panel dj-decision"><h3>À toi de décider</h3><p>Tente un autre binôme à l’aveugle, ou garde le tien et pioche un pouvoir. À la fin du chrono, tu gardes ton binôme.</p>
      <div className="dj-row"><button disabled={busy} onClick={() => act({ type: "decision", keep: true })}>Garder + piocher</button><button disabled={busy} onClick={() => act({ type: "decision", keep: false })}>Tenter l’échange</button></div></section>}
    {me.note && <p className="dj-notice" role="status">{me.note}</p>}
    <section className="dj-panel dj-bag"><header><h3>Mes pouvoirs</h3><span>{me.bag.length}/2</span></header><div className="dj-row dj-slots">{[0, 1].map(i => {
      const kind = me.bag[i];
      const item = powers[kind];
      const unavailable = kind === "shield" || (kind === "swap" && hiddenCount < 2) || (["skip", "steal"].includes(kind) && targets.length === 0);
      return <button key={i} data-power={kind || "empty"} aria-pressed={slot === i} className={slot === i ? "active" : ""} disabled={!item || !canPower || unavailable} title={item?.description} onClick={() => { setSlot(slot === i ? null : i); setFrom(null); }}>
        {item ? <><Orb power={kind} size="tiny" />{item.label}</> : "Pouvoir vide"}</button>;
    })}</div>
    {me.bag.includes("shield") && <small>Bouclier automatique contre le prochain vol ou saut de tour.</small>}
    {canPower && power && <div className="dj-power-use"><p>{powers[power].description}</p>
      {power === "swap" ? <strong>{from === null ? "Touche une première case cachée." : "Touche la case à échanger avec la " + (from + 1) + "."}</strong> :
       ["skip", "steal"].includes(power) ? <div className="dj-row">{targets.map(p => <button key={p.id} onClick={() => cast({ target: p.id })}>{p.name}</button>)}</div> :
       <button onClick={() => cast()}>Activer {powers[power].label}</button>}
    </div>}
    {t.phase === "powers" && !t.used && <div className="dj-power-use">
      <button type="button" disabled={busy} onClick={() => act({ type: "pass-power" })}>Passer</button>
    </div>}
    {me.pending && <div className="dj-power-use"><strong>Bonus gagné · <Orb power={me.pending} size="tiny" />{powers[me.pending].label}</strong><p>Inventaire plein. Remplace un pouvoir avant le prochain coup ou laisse le bonus.</p>
      <div className="dj-row">{me.bag.map((v, i) => <button key={i} disabled={busy} onClick={() => act({ type: "inventory", slot: i })}>Remplacer {powers[v].label}</button>)}<button disabled={busy} onClick={() => act({ type: "inventory", slot: -1 })}>Laisser</button></div></div>}
    </section>
    {me.found && <SealedChip />}
    {t.events.length > 0 && <ul className="dj-events">{t.events.map((m, i) => <li key={i}>{m}</li>)}</ul>}
    <Roster people={state.roster.filter(p => t.ids.includes(p.id))} showClass={false} /></div>
  </div>;
}

// Écran d'attente d'un joueur dont la table a fini : l'enveloppe reste fermée.
function Sealed({ state }) {
  const f = state.finale;
  const found = state.roster.filter(p => p.found).length;
  return <div className="dj-finale dj-wait">
    <div className="dj-envelope" aria-hidden="true"><span className="dj-env-flap" /><span className="dj-env-seal"><Mask /></span></div>
    <header className="dj-title"><h1>Ton binôme t’attend</h1>
      <p>{f ? "La révélation a commencé : regarde l'écran de la salle. Ton tour arrive."
        : state.status === "done" ? "Toutes les tables ont terminé. L'animateur lance la révélation."
        : "Ton enveloppe est scellée. Les autres tables jouent encore."}</p></header>
    <div className="dj-panel dj-wait-stat">
      {f ? <><strong>{f.shown} / {f.total}</strong><span>binômes révélés</span></> : <><strong>{found} / {state.roster.length}</strong><span>binômes trouvés dans la salle</span></>}
    </div>
  </div>;
}

// Ouverture de l'enveloppe : roulement de tambour, puis la fiche du parrain / de la marraine.
function Reveal({ me, audio }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    playCue(audio, "roll");
    const id = setTimeout(() => { setOpen(true); playCue(audio, "fanfare"); }, 1500);
    return () => clearTimeout(id);
  }, [audio]);
  const p = me.profile;
  const phone = p && /\d{6,}/.test(p.Contact || "") ? p.Contact.replace(/[^\d+]/g, "") : null;
  return <div className="dj-finale dj-reveal">
    {open && <Confetti count={70} />}
    {!open && <div className="dj-envelope shaking" aria-hidden="true"><span className="dj-env-flap" /><span className="dj-env-seal"><Mask /></span></div>}
    {!open && <header className="dj-title"><h1>C’est ton tour…</h1><p>Ouverture de l’enveloppe</p></header>}
    {open && p && <>
      <header className="dj-title dj-event-title"><small>Ton binôme</small><h1>{p.sexe === "F" ? "Ta marraine" : "Ton parrain"} !</h1>
        <Logo size={70} light decorative />
      </header>
      <div className="dj-profile dj-reveal-card">
        <ParrainPhoto photo={p.photo} alt={"Photo de " + p.Nom_Prenoms} />
        <div><small>{p.sexe === "F" ? "Marraine" : "Parrain"}</small><strong>{p.Nom_Prenoms}</strong>
          <span>{[p.Contact, p.Chambre && "Chambre " + p.Chambre].filter(Boolean).join(" · ")}</span></div>
      </div>
      <p className="dj-notice">Va le retrouver dans la salle : il ou elle t’attend.</p>
      {phone && <a className="dj-cta" href={"tel:" + phone}><Icon name="phone" /> Appeler</a>}
    </>}
  </div>;
}

function Lobby({ state, code }) {
  const mine = state.me;
  const eco = state.roster.filter(p => p.classe === "Eco").length;
  const math = state.roster.filter(p => p.classe === "Math").length;
  return <>
    <header className="dj-title"><small>Salle {code}</small><h1>Salle d’attente</h1>
      <div className="dj-lobby-player">
        <Avatar id={mine.avatar} fallback={mine.name.charAt(0).toUpperCase()} />
        <p>{mine.name}, tu es dans la partie{mine.classe ? " · " + mine.classe : ""}. L’animateur donnera le départ.</p>
      </div>
    </header>
    <div className="dj-panel"><h3>{state.roster.length} en salle <span className="dj-count">Eco {eco} · Math {math}</span></h3><Roster people={state.roster} /></div>
    <Rules />
  </>;
}

function PlayerRoom({ code }) {
  const navigate = useNavigate();
  const [token, setToken] = useState(() => code && memberKey(code));
  const [epoch, setEpoch] = useState(0);
  const { state, connection, error, busy, send } = useTable(code, token, false, epoch);
  const now = useNow(state);
  const audio = useAudio();
  const [overlay, setOverlay] = useState(null);
  const seen = useRef(null);
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);

  // Chaque nouvel événement de la table (bombe, vol, gel…) déclenche un effet et un son, une seule fois.
  useEffect(() => {
    const t = state?.table;
    if (!t || !state.me) return;
    const base = t.number + "-" + t.turn + "-";
    if (seen.current === null) { seen.current = new Set(t.fx.map((_, i) => base + i)); return; }
    const nameOf = (id) => state.roster.find(p => p.id === id)?.name;
    t.fx.forEach((fx, i) => {
      if (seen.current.has(base + i)) return;
      seen.current.add(base + i);
      playCue(audio, fx.kind);
      const d = describeFx(fx, nameOf, state.me.id);
      if (!d) return;
      clearTimeout(timer.current);
      setOverlay({ ...d, id: base + i });
      timer.current = setTimeout(() => setOverlay(null), d.confetti ? 2600 : 1900);
    });
  }, [state, audio]);

  const joined = (pin, key) => { if (pin === code) { setToken(key); setEpoch(n => n + 1); } else navigate("/table/" + pin); };
  if (!token || !code || (!state && connection)) return <Shell><Message>{connection}</Message><Join code={code} onJoined={joined} /></Shell>;
  if (!state) return <Shell><p className="dj-loading">Connexion à la table…</p></Shell>;

  const counting = state.startAt && now < state.startAt + 800;
  let body;
  if (state.status === "lobby") body = <Lobby state={state} code={code} />;
  else if (state.briefing) {
    const isReady = state.briefing.readyIds.includes(state.me.id);
    body = isReady
      ? <WaitingRoom briefing={state.briefing} me={state.me} code={code} />
      : <PowerBriefing briefing={state.briefing} send={send} busy={busy} code={code} />;
  }
  else if (state.table?.phase === "done" || (state.me.revealed && state.table)) {
    body = state.me.revealed ? <Reveal me={state.me} audio={audio} /> : <Sealed state={state} />;
  } else if (state.table) {
    body = <Board key={state.table.turn + "-" + state.table.phase} {...{ state, send, busy, now, audio }} quake={overlay?.tone === "boom"} />;
  } else body = <p className="dj-loading">Préparation de ta table…</p>;

  return <Shell><Message>{connection || error}</Message>{body}
    {state.status !== "lobby" && counting && <Countdown startAt={state.startAt} now={now} audio={audio} />}
    <FxLayer fx={overlay} />{overlay?.confetti && <Confetti count={50} />}
  </Shell>;
}

export function DoubleJeu() {
  const { code } = useParams();
  return <PlayerRoom key={code || "entry"} code={code} />;
}
