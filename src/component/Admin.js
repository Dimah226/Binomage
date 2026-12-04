import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import BinoResult from "./BinoResult";
import { Icon, Mask, Message, Shell } from "./djShared";
import { confirmDialog } from "./confirm";
import { subscribeAdmin, clearResultats, clearGroups, launchClassic, setActiveGame } from '../api';
import '../style/Regie.css';

function Admin() {
    const navigate = useNavigate();
    const [binos, setBinos] = useState([]);
    const [parrains, setParrains] = useState([]);
    const [groups, setGroups] = useState([]);
    const [loading, setLoading] = useState(true);
    const [launched, setLaunched] = useState(false);
    const [game, setGame] = useState('double');
    const [error, setError] = useState(null);

    // Flux temps réel depuis le serveur local
    useEffect(() => {
        return subscribeAdmin(
            ({ binos, parrains, groups, classicLaunched, activeGame }) => {
                const parrainsMap = Object.fromEntries(parrains.map((p) => [p.Id, p]));
                setBinos(binos.map((bino) => ({ ...bino, parrain: parrainsMap[bino.IdParrain] || null })));
                setParrains(parrains);
                setGroups(groups);
                setLaunched(!!classicLaunched);
                setGame(activeGame || 'double');
                setLoading(false);
            },
            () => navigate('/auth', { replace: true })
        );
    }, [navigate]);

    const run = async (action, confirmation) => {
        if (confirmation && !(await confirmDialog(confirmation, { title: "Êtes-vous sûr ?", confirmLabel: "Oui, continuer" }))) return;
        setError(null);
        try {
            await action();
        } catch (err) {
            console.error(err);
            setError("L'opération a échoué : " + err.message);
        }
    };

    if (loading) return <Shell back="/" brand="RÉGIE"><p className="dj-loading">Chargement…</p></Shell>;

    const withFilleul = new Set(binos.map((b) => b.IdParrain));
    const sansFilleul = parrains.filter((p) => !withFilleul.has(p.Id)).length;

    return (
        <Shell back="/" brand="RÉGIE">
            <div className="dj-wide rg">
                <header className="dj-title rg-head">
                    <h1>Gérer la soirée</h1>
                </header>

                <div className="rg-actions">
                    <Link to="/admin/parrains" className="dj-mini"><Icon name="user-detail" /> Parrains &amp; photos</Link>
                </div>

                <Message>{error}</Message>

                <section className="rg-games" aria-label="Jeu de la soirée">
                    <h2>Jeu de la soirée</h2>
                    <div className="rg-choice" role="radiogroup">
                        {[["double", "Double Jeu", "mask"], ["classic", "Jeu classique", "layer"]].map(([id, name, icon]) => (
                            <button key={id} role="radio" aria-checked={game === id} className={"rg-choice-card" + (game === id ? " on" : "")}
                                onClick={() => game !== id && run(() => setActiveGame(id))}>
                                {icon === "mask" ? <Mask /> : <Icon name={icon} />}<strong>{name}</strong>
                            </button>
                        ))}
                    </div>
                </section>

                {game === "double" && (
                    <div className="rg-actions"><Link to="/regie/tables" className="dj-cta"><Icon name="play" /> Ouvrir les salles Double Jeu</Link></div>
                )}

                {game === "classic" && (
                <section className="dj-panel rg-classic">
                    <div>
                        {groups.length > 0 && <ul className="rg-groups">{groups.map((g) => <li key={g.id}><b>{g.groupNumber}</b> <em className="dj-tag" data-classe={g.classe}>{g.classe}</em> {g.players.length} joueurs{g.parrains ? " · parrains " + g.parrains.join(", ") : ""}</li>)}</ul>}
                    </div>
                    <div className="rg-actions">
                        <button className="dj-cta" disabled={groups.length === 0 || launched} onClick={() => run(launchClassic)}><Icon name="rocket" /> {launched ? "Partie lancée" : "Lancer le jeu classique"}</button>
                        {groups.length > 0 && <button className="dj-mini" onClick={() => run(clearGroups, "Effacer les groupes et préparer une nouvelle partie ?")}><Icon name="reset" /> Nouvelle partie</button>}
                    </div>
                </section>
                )}

                <h2>Résultats en direct</h2>
                <div className="rg-stats">
                    <div className="dj-panel rg-stat"><b>{binos.length}</b><span>Binômes formés</span></div>
                    <div className="dj-panel rg-stat"><b>{parrains.length}</b><span>Parrains</span></div>
                    <div className="dj-panel rg-stat"><b>{sansFilleul}</b><span>Sans filleul</span></div>
                </div>

                {binos.length === 0 ? (
                    <div className="dj-panel rg-empty">
                        <Icon name="heart-circle" />
                        <h3>Aucun binôme pour l'instant</h3>
                    </div>
                ) : (
                    <div className="rg-results">
                        {binos.map((bino) => (
                            <BinoResult
                                key={bino.id}
                                photo={bino.parrain?.photo}
                                nomFilleule={bino.nFilleule}
                                nomParrain={bino.parrain?.Nom_Prenoms || "Non attribué"}
                                contact={bino.parrain?.Contact || "Non disponible"}
                                chambre={bino.parrain?.Chambre || "Non assignée"}
                                icone={bino.parrain?.codeI}
                                sexe={bino.parrain?.sexe}
                            />
                        ))}
                    </div>
                )}

                <button type="button" className="dj-mini rg-reset" disabled={binos.length === 0}
                    onClick={() => run(clearResultats, "Supprimer tous les résultats ?")}>
                    <Icon name="reset" /> Vider les résultats
                </button>
            </div>

        </Shell>
    );
}

export default Admin;
