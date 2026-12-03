import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Fab from '@mui/material/Fab';
import BinoResult from "./BinoResult";
import Svg from "./svg";
import { subscribeAdmin, clearResultats, clearGroups } from '../api';
import { repartir } from '../utils/repartition';
import '../style/Admin.css';

// Icône cliquable accessible (clavier + lecteur d'écran)
function IconButton({ icon, label, onClick }) {
    return (
        <i
            className={`bx ${icon}`}
            role="button"
            tabIndex={0}
            aria-label={label}
            title={label}
            onClick={onClick}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onClick()}
        ></i>
    );
}

function Admin() {
    const navigate = useNavigate();
    const [binos, setBinos] = useState([]);
    const [parrains, setParrains] = useState([]);
    const [groups, setGroups] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [repartResults, setRepartResults] = useState([]);
    const [repartVisible, setRepartVisible] = useState(false);

    // Flux temps réel depuis le serveur local
    useEffect(() => {
        return subscribeAdmin(
            ({ binos, parrains, groups }) => {
                const parrainsMap = Object.fromEntries(parrains.map((p) => [p.Id, p]));
                setBinos(binos.map((bino) => ({ ...bino, parrain: parrainsMap[bino.IdParrain] || null })));
                setParrains(parrains);
                setGroups(groups);
                setLoading(false);
            },
            () => navigate('/auth', { replace: true })
        );
    }, [navigate]);

    const run = async (action, confirmation) => {
        if (!window.confirm(confirmation)) return;
        try {
            await action();
        } catch (err) {
            console.error(err);
            setError("L'opération a échoué : " + err.message);
        }
    };

    const handleDel = () => run(clearResultats, "Supprimer tous les résultats ?");
    const handleDelGroup = () => run(clearGroups, "Supprimer tous les groupes de joueurs ?");

    const handleRepartition = () => {
        setRepartResults(repartir(parrains, groups));
        setRepartVisible(true);
    };

    if (error) {
        return <div>{error}</div>;
    }

    if (loading) {
        return <div>Chargement...</div>;
    }

    return (
        <section className="yo">
            <div className="admin-container">
                <Svg />
                <h1 className="text">Que vous réserve le sort ?</h1>
                <IconButton icon="bx-reset" label="Supprimer tous les résultats" onClick={handleDel} />
                <IconButton icon="bx-refresh" label="Supprimer tous les groupes" onClick={handleDelGroup} />
                <IconButton icon="bxs-share" label="Répartir les parrains entre les groupes" onClick={handleRepartition} />

                {binos.map((bino) => (
                    <BinoResult
                        key={bino.id}
                        id={bino.parrain?.Id}
                        nomFilleule={bino.nFilleule}
                        nomParrain={bino.parrain?.Nom_Prenoms || "Non attribué"}
                        contact={bino.parrain?.Contact || "Non disponible"}
                        chambre={bino.parrain?.Chambre || "Non assignée"}
                        icone={bino.parrain?.codeI}
                        sexe={bino.parrain?.sexe}
                    />
                ))}

                <div className={`repart-results ${repartVisible ? 'visible' : ''}`}>
                    <h2>Résultats de la répartition</h2>
                    <div className="group-result">
                        {repartResults.map((result) => (
                            <div className="group-repart" key={result.gNumber}>
                                <h3>Groupe {result.gNumber} - Classe : {result.gClasse}</h3>
                                {result.listParrain.map((parrain) => (
                                    <Fab key={parrain.Id} variant="extended">
                                        {parrain.Id}
                                    </Fab>
                                ))}
                            </div>
                        ))}
                    </div>
                    <IconButton icon="bxs-chevron-left-circle" label="Fermer" onClick={() => setRepartVisible(false)} />
                </div>
            </div>
        </section>
    );
}

export default Admin;
