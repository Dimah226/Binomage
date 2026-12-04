import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Icon, Shell } from './djShared';
import { getGroup } from '../api';
import { getGroupNumber, saveParrainIds } from '../utils/session';
import '../style/Regie.css';

// Salle d'attente du jeu classique : le groupe est inscrit, la partie démarre dès que la régie la lance.
function Attente() {
    const navigate = useNavigate();
    const number = getGroupNumber();
    const [group, setGroup] = useState(null);
    const [offline, setOffline] = useState(false);

    useEffect(() => {
        let active = true;
        const poll = async () => {
            try {
                const g = await getGroup(number);
                if (!active) return;
                setOffline(false);
                if (!g) return navigate('/player/name', { replace: true }); // groupe effacé par la régie
                setGroup(g);
                if (g.parrains && g.parrains.length > 0) {
                    saveParrainIds(g.parrains);
                    navigate('/player/binomage', { replace: true });
                }
            } catch {
                if (active) setOffline(true);
            }
        };
        poll();
        const id = setInterval(poll, 2000);
        return () => { active = false; clearInterval(id); };
    }, [number, navigate]);

    const empty = group?.launched && (!group.parrains || group.parrains.length === 0);

    return (
        <Shell back="/" brand="JEU CLASSIQUE">
            <section className="dj-panel rg-wait">
                <small>Groupe {number}{group ? " · " + group.classe : ""}</small>
                <h2>{empty ? "Aucun parrain disponible" : "Vous êtes inscrits !"}</h2>
                <p role="status">
                    {empty ? "Aucun parrain n'est disponible dans votre classe. Prévenez l'organisateur."
                        : offline ? "Connexion perdue, nouvelle tentative…"
                        : "La partie démarre dès que l'organisateur la lance."}
                </p>
                {group && <ul>{group.players.map((p) => <li key={p}>{p}</li>)}</ul>}
                {!empty && <p className="wait-dots" aria-hidden="true"><i /><i /><i /></p>}
                {group && <Link2 group={group} number={number} />}
            </section>
        </Shell>
    );
}

function Link2({ group, number }) {
    const navigate = useNavigate();
    return <button type="button" className="dj-mini" onClick={() => navigate('/player/name', { state: { draft: { groupNumber: number, classe: group.classe, players: group.players } } })}><Icon name="edit" /> Modifier l'équipe</button>;
}

export default Attente;
