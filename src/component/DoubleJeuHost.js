import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { getAdminToken } from "../utils/session";
import { tableApi, useTable } from "../utils/tableApi";
import { playCue } from "../utils/gameAudio";
import ParrainPhoto from "./ParrainPhoto";
import Confetti from "./Confetti";
import { confirmDialog } from "./confirm";
import { Icon, Logo, Message, Qr, Roster, Shell, describeFx, useAudio, useNow } from "./djShared";
import "../style/DoubleJeu.css";

const CLASSES = ["Eco", "Math"];
const LOUD = ["shuffle", "found", "steal", "skip", "shielded"];

// Journal en direct de ce qui se passe sur toutes les tables (bombes, vols, binômes trouvés…).
function useFeed(s, audio) {
  const [feed, setFeed] = useState([]);
  const seen = useRef(null);
  useEffect(() => {
    if (!s?.tables) return;
    const nameOf = (id) => s.roster.find(p => p.id === id)?.name;
    const keys = [];
    const fresh = [];
    s.tables.forEach((t, ti) => t.fx.forEach((fx, i) => {
      const key = ti + "-" + t.turn + "-" + i;
      keys.push(key);
      if (seen.current && !seen.current.has(key)) fresh.push({ key, fx, ti });
    }));
    if (seen.current === null) { seen.current = new Set(keys); return; }
    keys.forEach(k => seen.current.add(k));
    const items = fresh.map(({ key, fx, ti }) => {
      const d = describeFx(fx, nameOf, null);
      return d && fx.kind !== "open" ? { ...d, key, table: ti + 1 } : null;
    }).filter(Boolean);
    if (!items.length) return;
    const loud = fresh.find(f => LOUD.includes(f.fx.kind));
    if (loud) playCue(audio, loud.fx.kind);
    setFeed(prev => [...items.reverse(), ...prev].slice(0, 8));
  }, [s, audio]);
  return feed;
}

function HostMenu() {
  const navigate = useNavigate();
  const [rooms, setRooms] = useState([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { tableApi("host", getAdminToken()).then(setRooms).catch(e => setError(e.message)); }, []);
  async function create() {
    setBusy(true);
    try { const r = await tableApi("host", getAdminToken(), {}); navigate("/regie/tables/" + r.code); }
    catch (e) { setError(e.message); setBusy(false); }
  }
  async function closeRoom(code) {
    if (!(await confirmDialog("Les joueurs qui y sont seront déconnectés.", { title: "Fermer la salle " + code + " ?", confirmLabel: "Fermer la salle" }))) return;
    try { await tableApi(code + "/close", getAdminToken(), {}); setRooms(list => list.filter(r => r.code !== code)); }
    catch (e) { setError(e.message); }
  }
  const label = { lobby: "En attente", playing: "En jeu", done: "Terminée" };
  return <Shell host><header className="dj-title"><h1>Salles Double Jeu</h1><p>Projette le QR code de la salle pour que les filleuls la rejoignent.</p></header>
    <Message>{error}</Message>
    <button className="dj-cta" disabled={busy} onClick={create}><Icon name="plus" /> Nouvelle salle</button>
    {rooms.map(r => <div className="dj-room-row" key={r.code}>
      <Link className="dj-room-link" to={"/regie/tables/" + r.code}><b>{r.code}</b> {label[r.status]}{r.players ? " · " + r.players + " joueurs" : ""} <Icon name="right-arrow-alt" /></Link>
      <button type="button" className="dj-mini" aria-label={"Fermer la salle " + r.code} onClick={() => closeRoom(r.code)}><Icon name="trash" /> Fermer</button>
    </div>)}
  </Shell>;
}

function csv(s) {
  const mentor = (id) => s.mentors.find(m => m.id === id);
  const rows = [["Filleul", "Classe", "Parrain", "Contact", "Chambre"], ...s.roster.map(p => {
    const m = mentor(p.mentor);
    return [p.name, p.classe || "", m?.name || "", m?.contact || "", m?.room || ""];
  })];
  const text = rows.map(r => r.map(c => '"' + String(c).replace(/"/g, '""') + '"').join(";")).join("\n");
  const url = URL.createObjectURL(new Blob(["\ufeff" + text], { type: "text/csv;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: "binomes-" + s.code + ".csv" });
  a.click();
  URL.revokeObjectURL(url);
}

function Lobby({ s, send, busy, share }) {
  const stats = CLASSES.map(c => {
    const players = s.roster.filter(p => p.classe === c).length;
    const mentors = s.mentors.filter(m => m.classe === c).length;
    return { c, players, mentors, ok: !players || mentors > 0 };
  });
  const ready = s.roster.length >= 2 && stats.every(x => x.ok);
  return <div className="dj-stage dj-wide">
    <section className="dj-join-card">
      <div className="dj-join-text"><small>Scanne pour jouer</small><Qr text={share} />
        <a className="dj-url" href={share}>{share}</a>
        {share.startsWith("http:") && <p className="dj-hint">Connecte-toi au Wi-Fi de l’organisateur.</p>}</div>
    </section>
    <section className="dj-lobby-side">
      <div className="dj-panel"><h2>{s.roster.length} en salle</h2>
        {s.roster.length === 0 ? <p className="dj-hint">En attente des premiers joueurs…</p> : <Roster people={s.roster} onKick={(id) => send("kick", { id })} />}</div>
      <div className="dj-panel dj-places">
        <h3>Parrains tirés au hasard</h3>
        {stats.map(x => <p key={x.c} className={x.ok ? "ok" : "ko"}><em className="dj-tag" data-classe={x.c}>{x.c}</em>
          {x.players} filleul{x.players > 1 ? "s" : ""} · {x.mentors} parrain{x.mentors > 1 ? "s" : ""}
          <span>{!x.ok ? "Aucun parrain" : x.players >= x.mentors ? "Tous auront un filleul" : (x.mentors - x.players) + " parrain" + (x.mentors - x.players > 1 ? "s" : "") + " sans filleul"}</span></p>)}
        <button className="dj-cta" disabled={busy || !ready} onClick={() => send("start")}><Icon name="play" /> Lancer la partie</button>
        {s.roster.length < 2 && <p className="dj-hint">Il faut au moins deux joueurs pour démarrer.</p>}
        {s.roster.length >= 2 && !ready && <p className="dj-hint">Ajoute des parrains dans la classe qui n’en a pas (Régie → Parrains &amp; photos).</p>}
      </div>
    </section>
  </div>;
}

function Live({ s, feed }) {
  const bar = (found, total) => <div className="dj-meter"><i style={{ width: (total ? found / total * 100 : 0) + "%" }} /></div>;
  return <div className="dj-stage dj-wide">
    <section className="dj-panel"><h2>Binômes trouvés</h2>
      {CLASSES.map(c => {
        const group = s.roster.filter(p => p.classe === c);
        if (!group.length) return null;
        const found = group.filter(p => p.found).length;
        return <div key={c} className="dj-prog"><span><em className="dj-tag" data-classe={c}>{c}</em><b>{found}/{group.length}</b></span>{bar(found, group.length)}</div>;
      })}
      <h3>Tables</h3>
      <ul className="dj-tables">{s.tables.map((t, i) => <li key={i}>
        <span><b>Table {i + 1}</b>{t.classe && <em className="dj-tag" data-classe={t.classe}>{t.classe}</em>}</span>
        <small>{t.phase === "briefing" ? `Briefing · ${t.readyCount}/${t.total} prêts` : t.phase === "done" ? "Terminée" : `Manche ${t.round ?? 1}`}</small>
        {t.phase === "briefing" && bar(t.readyCount, t.total)}
      </li>)}</ul>
    </section>
    <section className="dj-panel dj-feed"><h2>En direct</h2>
      {feed.length === 0 ? <p className="dj-hint">Les coups de théâtre apparaîtront ici.</p> :
        <ul>{feed.map(f => <li key={f.key} data-tone={f.tone}><span>{f.emoji}</span><div><strong>{f.title}</strong><small>Table {f.table} · {f.sub}</small></div></li>)}</ul>}
    </section>
  </div>;
}

function Finale({ s, send, busy, audio }) {
  const f = s.finale;
  const personId = f.order[f.shown - 1];
  const person = s.roster.find(p => p.id === personId);
  const mentor = s.mentors.find(m => m.id === person?.mentor);
  const [boom, setBoom] = useState(false);
  useEffect(() => {
    setBoom(false);
    playCue(audio, "roll");
    const id = setTimeout(() => { setBoom(true); playCue(audio, "fanfare"); }, 1300);
    return () => clearTimeout(id);
  }, [f.shown, audio]);
  const mentorOf = (p) => s.mentors.find(m => m.id === p.mentor);
  return <div className="dj-stage dj-wide dj-finale-stage">
    {boom && <Confetti count={60} />}
    {f.all ? <section className="dj-panel dj-all"><h2>Tout le monde est révélé !</h2><p>{f.total} binômes formés. Parrains et marraines, rejoignez vos filleuls.</p></section> : <section className="dj-spot" key={f.shown}>
      <div className="dj-spot-photo">{mentor && <ParrainPhoto photo={mentor.photo} alt="" />}<span className="dj-curtain" /></div>
      <div className="dj-spot-text">
        <small>{f.shown} / {f.total}</small>
        <h2>{person?.name}</h2>
        <p className="dj-link">tu es le binôme de</p>
        <strong>{mentor?.name}</strong>
        <p className="dj-callout">{mentor?.name}, <em>levez-vous !</em></p>
        {mentor && <span className="dj-meta">{[mentor.room && "Chambre " + mentor.room, person?.classe].filter(Boolean).join(" · ")}</span>}
      </div>
    </section>}
    <div className="dj-controls">
      {!f.complete ? <>
        <button className="dj-cta" disabled={busy} onClick={() => send("finale", { kind: "next" })}><Icon name="skip-next" /> Suivant</button>
        <button className="dj-mini" disabled={busy} onClick={() => send("finale", { kind: "pause" })}><Icon name={f.paused ? "play" : "pause"} /> {f.paused ? "Reprendre" : "Pause"}</button>
        <button className="dj-mini" disabled={busy} onClick={() => send("finale", { kind: "all" })}>Tout révéler</button>
      </> : <>
        <button className="dj-cta" onClick={() => csv(s)}><Icon name="download" /> Télécharger la liste (CSV)</button>
        <Link className="dj-mini" to="/admin">Retour à la régie</Link>
      </>}
    </div>
    <section className="dj-panel"><h3>Déjà révélés</h3>
      <ul className="dj-recap">{f.order.slice(0, f.shown).reverse().map(id => {
        const p = s.roster.find(x => x.id === id);
        return <li key={id}><b>{p.name}</b><Icon name="right-arrow-alt" /><span>{mentorOf(p)?.name}</span></li>;
      })}</ul>
    </section>
  </div>;
}

function HostRoom({ code }) {
  const navigate = useNavigate();
  const [closeError, setCloseError] = useState("");
  const { state: s, connection, error, busy, send } = useTable(code, getAdminToken(), true);
  const now = useNow(s);
  const audio = useAudio();
  const feed = useFeed(s, audio);
  if (!s) return <Shell host back="/regie/tables"><p className="dj-loading">{connection || "Chargement de la régie…"}</p></Shell>;
  const local = ["localhost", "127.0.0.1"].includes(window.location.hostname);
  const share = (local && (s.publicUrl || s.lanUrl)) || window.location.origin + "/table/" + code;
  const counting = s.startAt && now < s.startAt;
  const title = s.finale ? "La révélation" : s.status === "done" ? "Tout le monde a son binôme" : s.status === "playing" ? (counting ? "Prêts ?" : "En direct") : "Salle d’attente";
  return <Shell host back="/regie/tables">
    <header className={"dj-title dj-wide dj-event-title" + (s.status === "lobby" ? "" : " dj-compact")}>
      <small>Code de la salle</small><h1 className="dj-pin">{code}</h1><p>{title}</p>
      <Logo size={100} light decorative />
    </header>
    <Message>{connection || error}</Message>
    {s.status === "lobby" && <Lobby {...{ s, send, busy, share }} />}
    {s.status === "playing" && <Live s={s} feed={feed} />}
    {s.status === "done" && !s.finale && <div className="dj-stage dj-wide dj-ready">
      <Live s={s} feed={feed} />
      <button className="dj-cta dj-big" disabled={busy} onClick={() => send("reveal", {})}><Icon name="party" /> Lancer la révélation</button>
    </div>}
    {s.finale && <Finale s={s} send={send} busy={busy} audio={audio} />}
    <button type="button" className="dj-mini dj-close" onClick={async () => {
      if (!(await confirmDialog("Les joueurs seront déconnectés.", { title: "Fermer la salle " + code + " ?", confirmLabel: "Fermer la salle" }))) return;
      try { await tableApi(code + "/close", getAdminToken(), {}); navigate("/regie/tables"); } catch (e) { setCloseError(e.message); }
    }}><Icon name="trash" /> Fermer la salle</button>
    <Message>{closeError}</Message>
  </Shell>;
}

export function DoubleJeuHost() {
  const { code } = useParams();
  return code ? <HostRoom key={code} code={code} /> : <HostMenu />;
}
