import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { subscribeAdmin, importParrains, updateParrain, deleteParrain, uploadPhoto, removePhoto } from "../api";
import { parseParrains, resizePhoto } from "../utils/parrainImport";
import ParrainPhoto from "./ParrainPhoto";
import { Message, Shell } from "./djShared";
import { confirmDialog } from "./confirm";
import "../style/Regie.css";

const EXAMPLE = "Nom et prénoms\tContact\tChambre\tSexe\tClasse\nKouassi Awa\t0701020304\tB12\tF\tEco\nTraoré Moussa\t0505060708\tA03\tH\tMath";

function Import({ count, onDone }) {
  const [text, setText] = useState("");
  const [mode, setMode] = useState(count ? "add" : "replace");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { rows } = useMemo(() => parseParrains(text), [text]);
  const bad = rows.filter((r) => r.error);

  const readFile = async (file) => {
    if (file) setText(await file.text());
  };
  const send = async () => {
    if (mode === "replace" && count && !(await confirmDialog("Cela efface aussi leurs photos, les résultats déjà enregistrés et les salles Double Jeu.", { title: `Remplacer les ${count} parrains ?`, confirmLabel: "Remplacer" }))) return;
    setBusy(true); setError("");
    try {
      await importParrains(mode, rows.map(({ error: _e, line: _l, ...r }) => r));
      setText("");
      onDone(`${rows.length} parrain${rows.length > 1 ? "s" : ""} ${mode === "replace" ? "importés" : "ajoutés"}.`);
    } catch (e) { setError(e.message); }
    setBusy(false);
  };

  return (
    <section className="dj-panel pr-block">
      <h2>1. La liste des parrains</h2>
      <p className="pr-help">Copiez les lignes depuis Excel (ou ouvrez un fichier CSV). Colonnes : <b>Nom, Contact, Chambre, Sexe (H/F), Classe (Eco/Math)</b>. La ligne d'en-tête est facultative.</p>
      <textarea className="pr-text" value={text} onChange={(e) => setText(e.target.value)} placeholder={EXAMPLE} rows={5} aria-label="Liste des parrains" />
      <div className="pr-row">
        <label className="dj-mini pr-file">
          <i className="bx bx-file" aria-hidden="true" /> Ouvrir un CSV
          <input type="file" accept=".csv,.tsv,.txt,text/csv,text/plain" onChange={(e) => { readFile(e.target.files[0]); e.target.value = ""; }} />
        </label>
        {rows.length > 0 && (
          <>
            <label className="pr-radio"><input type="radio" checked={mode === "add"} onChange={() => setMode("add")} /> Ajouter aux {count} existants</label>
            <label className="pr-radio"><input type="radio" checked={mode === "replace"} onChange={() => setMode("replace")} /> Remplacer toute la liste</label>
          </>
        )}
      </div>
      {rows.length > 0 && (
        <>
          <div className="pr-preview" role="region" aria-label="Aperçu">
            <table>
              <thead><tr><th>#</th><th>Nom</th><th>Contact</th><th>Chambre</th><th>Sexe</th><th>Classe</th><th /></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.line} className={r.error ? "pr-bad" : ""}>
                    <td>{r.line}</td><td>{r.Nom_Prenoms}</td><td>{r.Contact}</td><td>{r.Chambre}</td><td>{r.sexe}</td><td>{r.classe}</td>
                    <td>{r.error}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="pr-help">{rows.length} ligne{rows.length > 1 ? "s" : ""}{bad.length ? ` dont ${bad.length} à corriger dans le texte ci-dessus.` : " : tout est bon."}</p>
          <button className="dj-cta" disabled={busy || bad.length > 0} onClick={send}>
            <i className="bx bx-upload" aria-hidden="true" /> {mode === "replace" ? "Remplacer la liste" : "Ajouter à la liste"}
          </button>
        </>
      )}
      {error && <Message>{error}</Message>}
    </section>
  );
}

function Bulk({ parrains, onDone }) {
  const [items, setItems] = useState([]); // { key, blob, url, target }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const input = useRef(null);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  useEffect(() => () => itemsRef.current.forEach((i) => URL.revokeObjectURL(i.url)), []);

  const add = async (files) => {
    setError("");
    const next = [];
    for (const f of files) {
      try {
        const blob = await resizePhoto(f);
        next.push({ key: Math.random().toString(36).slice(2), blob, url: URL.createObjectURL(blob), target: "" });
      } catch (e) { setError(e.message); }
    }
    setItems((cur) => [...cur, ...next]);
  };
  const setTarget = (key, target) => setItems((cur) => cur.map((i) => (i.key === key ? { ...i, target } : i)));
  const drop = (key) => setItems((cur) => { const g = cur.find((i) => i.key === key); if (g) URL.revokeObjectURL(g.url); return cur.filter((i) => i.key !== key); });

  const free = parrains.filter((p) => !p.photo);
  const autoAssign = () => {
    const used = new Set(items.map((i) => i.target).filter(Boolean));
    const queue = free.filter((p) => !used.has(p.Id));
    setItems((cur) => cur.map((i) => (i.target ? i : { ...i, target: (queue.shift() || {}).Id || "" })));
  };

  const ready = items.filter((i) => i.target);
  const send = async () => {
    setBusy(true); setError("");
    let ok = 0;
    for (const i of ready) {
      try { await uploadPhoto(i.target, i.blob); URL.revokeObjectURL(i.url); ok++; setItems((cur) => cur.filter((x) => x.key !== i.key)); }
      catch (e) { setError(e.message); break; }
    }
    setBusy(false);
    if (ok) onDone(`${ok} photo${ok > 1 ? "s" : ""} enregistrée${ok > 1 ? "s" : ""}.`);
  };
  const duplicates = new Set(ready.map((i) => i.target).filter((t, idx, a) => a.indexOf(t) !== idx));

  return (
    <section className="dj-panel pr-block">
      <h2>2. Les photos</h2>
      <p className="pr-help">Ajoutez toutes les photos d'un coup (même avec des noms de fichiers illisibles), puis associez chacune à son parrain. Elles suivent la personne, pas son numéro.</p>
      <div className="pr-row">
        <button className="dj-mini" onClick={() => input.current.click()}><i className="bx bx-images" aria-hidden="true" /> Choisir des photos</button>
        <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => { add([...e.target.files]); e.target.value = ""; }} />
        {items.length > 0 && free.length > 0 && (
          <button className="dj-mini" onClick={autoAssign}>Attribuer dans l'ordre aux parrains sans photo</button>
        )}
      </div>
      {items.length > 0 && (
        <>
          <ul className="pr-grid">
            {items.map((i) => (
              <li key={i.key} className={"pr-tile" + (duplicates.has(i.target) ? " pr-bad" : "")}>
                <img src={i.url} alt="" />
                <select value={i.target} onChange={(e) => setTarget(i.key, e.target.value)} aria-label="Parrain de cette photo">
                  <option value="">Choisir le parrain…</option>
                  {parrains.map((p) => <option key={p.Id} value={p.Id}>{p.Nom_Prenoms}{p.photo ? " (a déjà une photo)" : ""}</option>)}
                </select>
                <button className="pr-x" onClick={() => drop(i.key)} aria-label="Retirer cette photo"><i className="bx bx-x" aria-hidden="true" /></button>
              </li>
            ))}
          </ul>
          {duplicates.size > 0 && <Message>Deux photos sont associées au même parrain : la dernière gagnera.</Message>}
          <button className="dj-cta" disabled={busy || !ready.length} onClick={send}>
            <i className="bx bx-cloud-upload" aria-hidden="true" /> Enregistrer {ready.length} photo{ready.length > 1 ? "s" : ""}
          </button>
        </>
      )}
      {error && <Message>{error}</Message>}
    </section>
  );
}

function Card({ p, onDone, onError }) {
  const [edit, setEdit] = useState(null);
  const file = useRef(null);
  const run = async (fn, msg) => { try { await fn(); onDone(msg); } catch (e) { onError(e.message); } };

  const pick = async (f) => {
    if (!f) return;
    try { const blob = await resizePhoto(f); await run(() => uploadPhoto(p.Id, blob), "Photo enregistrée."); }
    catch (e) { onError(e.message); }
  };
  const save = () => run(async () => { await updateParrain(p.Id, edit); setEdit(null); }, "Parrain modifié.");
  const del = async () => (await confirmDialog("Ses résultats éventuels seront aussi supprimés.", { title: `Supprimer ${p.Nom_Prenoms} ?`, confirmLabel: "Supprimer" })) && run(() => deleteParrain(p.Id), "Parrain supprimé.");

  return (
    <li className="dj-panel pr-card">
      <div className="pr-photo"><ParrainPhoto photo={p.photo} alt={"Photo de " + p.Nom_Prenoms} /></div>
      {edit ? (
        <div className="pr-edit">
          <input value={edit.Nom_Prenoms} onChange={(e) => setEdit({ ...edit, Nom_Prenoms: e.target.value })} aria-label="Nom" />
          <input value={edit.Contact} onChange={(e) => setEdit({ ...edit, Contact: e.target.value })} placeholder="Contact" aria-label="Contact" />
          <input value={edit.Chambre} onChange={(e) => setEdit({ ...edit, Chambre: e.target.value })} placeholder="Chambre" aria-label="Chambre" />
          <div className="pr-row">
            <select value={edit.sexe} onChange={(e) => setEdit({ ...edit, sexe: e.target.value })} aria-label="Sexe"><option value="H">H</option><option value="F">F</option></select>
            <select value={edit.classe} onChange={(e) => setEdit({ ...edit, classe: e.target.value })} aria-label="Classe"><option>Eco</option><option>Math</option></select>
          </div>
          <div className="pr-row">
            <button className="dj-mini" onClick={save}>Enregistrer</button>
            <button className="dj-mini" onClick={() => setEdit(null)}>Annuler</button>
          </div>
        </div>
      ) : (
        <div className="pr-info">
          <b>{p.Nom_Prenoms}</b>
          <span>{p.classe} · {p.sexe === "F" ? "Fille" : "Garçon"}{p.Chambre ? " · ch. " + p.Chambre : ""}</span>
          <span>{p.Contact}</span>
          <div className="pr-row">
            <button className="dj-mini" onClick={() => file.current.click()}><i className="bx bx-camera" aria-hidden="true" /> {p.photo ? "Changer" : "Photo"}</button>
            <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { pick(e.target.files[0]); e.target.value = ""; }} />
            {p.photo && <button className="dj-mini" onClick={() => run(() => removePhoto(p.Id), "Photo retirée.")}>Retirer la photo</button>}
            <button className="dj-mini" onClick={() => setEdit({ Nom_Prenoms: p.Nom_Prenoms, Contact: p.Contact || "", Chambre: p.Chambre || "", sexe: p.sexe, classe: p.classe })} aria-label={"Modifier " + p.Nom_Prenoms}><i className="bx bx-edit" aria-hidden="true" /></button>
            <button className="dj-mini" onClick={del} aria-label={"Supprimer " + p.Nom_Prenoms}><i className="bx bx-trash" aria-hidden="true" /></button>
          </div>
        </div>
      )}
    </li>
  );
}

function Parrains() {
  const navigate = useNavigate();
  const [parrains, setParrains] = useState(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => subscribeAdmin(({ parrains }) => setParrains(parrains), () => {
    navigate("/auth", { state: { returnTo: "/admin/parrains" }, replace: true });
  }), [navigate]);

  const done = (msg) => { setError(""); setNotice(msg); };
  const list = parrains || [];
  const count = (f) => list.filter(f).length;

  return (
    <Shell host back="/admin" brand="RÉGIE">
      <div className="dj-wide rg">
        <header className="dj-title rg-head"><small>Régie</small><h1>Parrains &amp; photos</h1></header>
        <div className="rg-stats">
          <div className="dj-panel rg-stat"><b>{list.length}</b><span>Parrains</span></div>
          <div className="dj-panel rg-stat"><b>{count((p) => p.classe === "Eco")} / {count((p) => p.classe === "Math")}</b><span>Eco / Math</span></div>
          <div className="dj-panel rg-stat"><b>{count((p) => !p.photo)}</b><span>Sans photo</span></div>
        </div>
        <div aria-live="polite">
          {notice && <p className="pr-ok">{notice}</p>}
          <Message>{error}</Message>
        </div>
        {parrains && <Import count={list.length} onDone={done} />}
        {list.length > 0 && <Bulk parrains={list} onDone={done} />}
        <ul className="pr-list">
          {list.map((p) => <Card key={p.Id} p={p} onDone={done} onError={setError} />)}
        </ul>
      </div>
    </Shell>
  );
}

export default Parrains;
