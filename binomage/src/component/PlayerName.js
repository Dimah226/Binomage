import Svg from './svg';
import { useState } from 'react';
import TextField from '@mui/material/TextField';
import '../style/PlayerName.css';
import { saveGroup } from '../api';
import { getGroupNumber, saveGroup as saveGroupSession } from '../utils/session';
import { useNavigate } from 'react-router-dom';

const MIN_PLAYERS = 4;
const MAX_PLAYERS = 6;

function PlayerName() {
    const [groupNumber, setGroupNumber] = useState(getGroupNumber());
    const [classe, setClasse] = useState('Eco');
    const [playerName, setPlayerName] = useState(new Array(MIN_PLAYERS).fill(''));
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);
    const playerNumber = playerName.length;

    const navigate = useNavigate();

    const addPlayer = () => {
        if (playerNumber < MAX_PLAYERS) setPlayerName((prev) => [...prev, '']);
    };

    const removePlayer = () => {
        if (playerNumber > MIN_PLAYERS) setPlayerName((prev) => prev.slice(0, -1));
    };

    const handleChangePlayerName = (e, index) => {
        setPlayerName((prev) => prev.map((name, i) => (i === index ? e.target.value : name)));
    };

    // Uniquement des chiffres pour le numéro de groupe
    const handleChangeGroupNumber = (e) => {
        const value = e.target.value;
        if (/^\d{0,6}$/.test(value)) setGroupNumber(value);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');

        const names = playerName.map((name) => name.trim());
        if (names.some((name) => name === '')) {
            setError("Chaque joueur doit avoir un nom.");
            return;
        }
        if (new Set(names.map((name) => name.toLowerCase())).size !== names.length) {
            setError("Deux joueurs ont le même nom.");
            return;
        }

        setSaving(true);
        try {
            // Remplace le groupe existant ayant le même numéro
            await saveGroup({ groupNumber, classe, players: names });
            saveGroupSession(groupNumber, names.length);
            navigate('/player/choose');
        } catch (err) {
            console.error('Erreur lors de l’enregistrement du groupe :', err);
            setError("Impossible d'enregistrer le groupe. Le serveur est-il lancé ?");
        } finally {
            setSaving(false);
        }
    };

    return (
        <section className="player-name">
            <Svg />
            <form onSubmit={handleSubmit}>
                <div className="name-field">
                    <h1>Joueurs, enregistrez-vous</h1>
                    {error && <p className="choix-error-message" role="alert">{error}</p>}
                    {Array.from({ length: playerNumber }, (_, index) => (
                        <TextField
                            key={index}
                            id={`outlined-basic-${index}`}
                            label={`Joueur ${index + 1}`}
                            variant="outlined"
                            value={playerName[index]}
                            required
                            onChange={(e) => handleChangePlayerName(e, index)}
                        />
                    ))}
                </div>

                <div className="groupe-number">
                    <TextField
                        label="Numéro de groupe"
                        variant="outlined"
                        required
                        inputProps={{ inputMode: 'numeric' }}
                        value={groupNumber}
                        onChange={handleChangeGroupNumber}
                    />
                    <div className="groupe-radio">
                        <div className="group-content">
                            
                            <input type="radio" name="group1" id="Eco" value="Eco" checked={classe === 'Eco'} onChange={(e) => setClasse(e.target.value)}/>
                            <label htmlFor="Eco">Eco</label>
                        </div>
                        <div className="group-content">
                            
                            <input type="radio" name="group1" id='Math' value="Math" checked={classe === 'Math'} onChange={(e) => setClasse(e.target.value)} />
                            <label htmlFor="Math">Math</label>
                        </div>
                        
                    </div>
                </div>

                <div className="buttons">
                    <i
                        className="bx bxs-add-to-queue name-icon"
                        role="button"
                        aria-label="Ajouter un joueur"
                        onClick={addPlayer}
                        style={{ cursor: 'pointer' }}
                    ></i>

                    <button type="submit" className="submit-button" disabled={saving}>
                        Commencer
                    </button>

                    <i
                        className="bx bxs-layer-minus name-icon"
                        role="button"
                        aria-label="Retirer un joueur"
                        onClick={removePlayer}
                        style={{ cursor: 'pointer' }}
                    ></i>
                </div>
            </form>
        </section>
    );
}

export default PlayerName;
