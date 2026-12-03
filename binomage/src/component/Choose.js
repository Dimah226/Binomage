import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Fab from '@mui/material/Fab';
import { getParrains } from '../api';
import { getPlayerCount, saveParrainIds } from '../utils/session';
import '../style/Choose.css';
import Svg from "./svg";

function Choose() {
    const [parrains, setParrains] = useState([]);
    const [selected, setSelected] = useState([]); // identifiants (p.id) des parrains cochés
    const [error, setError] = useState("");
    const playerNumber = getPlayerCount();
    const navigate = useNavigate();

    useEffect(() => {
        getParrains()
            .then(setParrains)
            .catch((err) => {
                console.error("Erreur lors de la récupération des parrains :", err);
                setError("Impossible de charger les parrains. Le serveur est-il lancé ?");
            });
    }, []);

    const full = selected.length === playerNumber;

    const toggle = (id) => {
        setError("");
        setSelected((prev) => {
            if (prev.includes(id)) return prev.filter((x) => x !== id);
            return prev.length < playerNumber ? [...prev, id] : prev; // jamais plus que le nombre de joueurs
        });
    };

    const handleStartGame = () => {
        if (!full) {
            setError(`Vous devez choisir ${playerNumber} parrains (${selected.length} choisis).`);
            return;
        }
        saveParrainIds(selected);
        navigate("/player/binomage");
    };

    return (
        <section className="choix-container">
            <Svg />
            <h1 className='titre-choix'>
                Cochez les numéros de vos parrains ({selected.length}/{playerNumber})
            </h1>
            {error && <p className="choix-error-message" role="alert">{error}</p>}
            <div className='btn-container'>
                {parrains.map((p) => {
                    const checked = selected.includes(p.id);
                    return (
                        <Fab
                            key={p.id}
                            variant="extended"
                            className={checked ? "checked" : ""}
                            aria-pressed={checked}
                            onClick={() => toggle(p.id)}
                            disabled={full && !checked}
                        >
                            {p.Id}
                        </Fab>
                    );
                })}
            </div>
            <button className='btn-choix' onClick={handleStartGame}>Commencer</button>
        </section>
    );
}

export default Choose;
