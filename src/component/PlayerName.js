import { useState } from 'react';
import { Icon, Message, Shell } from './djShared';
import '../style/Regie.css';
import { saveGroup } from '../api';
import { saveGroup as saveGroupSession } from '../utils/session';
import { useLocation, useNavigate } from 'react-router-dom';

const MIN_PLAYERS = 4;
const MAX_PLAYERS = 6;

function PlayerName() {
    const draft = useLocation().state?.draft;
    const [groupNumber]  = useState(() => draft?.groupNumber ?? '');
    const [classe, setClasse] = useState(() => draft?.classe ?? 'Eco');
    const [playerName, setPlayerName] = useState(() => draft?.players ?? new Array(MIN_PLAYERS).fill(''));
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);
    const playerNumber = playerName.length;

    const navigate = useNavigate();

    const addPlayer = () => {
        if (playerNumber < MAX_PLAYERS) setPlayerName((prev) => [...prev, '']);
    };

    const removePlayer = (index) => {
        if (playerNumber > MIN_PLAYERS) setPlayerName((prev) => prev.filter((_, i) => i !== index));
    };

    const handleChangePlayerName = (e, index) => {
        setPlayerName((prev) => prev.map((name, i) => (i === index ? e.target.value : name)));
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
            const saved = await saveGroup({ groupNumber, classe, players: names });
            saveGroupSession(saved.groupNumber, names.length);
            navigate('/player/attente');
        } catch (err) {
            console.error('Erreur lors de l’enregistrement du groupe :', err);
            setError("Impossible d'enregistrer le groupe. Le serveur est-il lancé ?");
        } finally {
            setSaving(false);
        }
    };

    return (
        <Shell back="/" brand="JEU CLASSIQUE">
            <form className="dj-panel dj-form rg-team" onSubmit={handleSubmit}>
                <h2>Forme ton équipe</h2>
                <p className="pr-help">Rassemblez 4 à 6 joueurs sur ce téléphone.</p>
                <Message>{error}</Message>
                <div className="rg-players-head"><b>Joueurs</b><span>{playerNumber} / {MAX_PLAYERS}</span></div>
                <div className="rg-players">
                    {playerName.map((name, index) => (
                        <div className="rg-player" key={index}>
                            <span className="rg-num">{index + 1}</span>
                            <input id={`player-${index}`} value={name} placeholder={`Joueur ${index + 1}`} aria-label={`Joueur ${index + 1}`}
                                autoComplete="off" maxLength={60} required onChange={(e) => handleChangePlayerName(e, index)} />
                            {playerNumber > MIN_PLAYERS && (
                                <button type="button" className="dj-mini" aria-label={`Retirer le joueur ${index + 1}`} onClick={() => removePlayer(index)}><Icon name="x" /></button>
                            )}
                        </div>
                    ))}
                </div>
                {playerNumber < MAX_PLAYERS && (
                    <button type="button" className="dj-mini rg-add" onClick={addPlayer}><Icon name="plus" /> Ajouter un joueur</button>
                )}
                <fieldset className="dj-classes"><legend>Votre classe</legend>
                    {['Eco', 'Math'].map((c) => (
                        <label key={c} className={classe === c ? "on" : ""}>
                            <input type="radio" name="classe" value={c} checked={classe === c} onChange={(e) => setClasse(e.target.value)} />{c}
                        </label>
                    ))}
                </fieldset>
                <button type="submit" className="dj-cta" disabled={saving}>
                    {saving ? 'Enregistrement…' : <>Inscrire l'équipe <Icon name="right-arrow-alt" /></>}
                </button>
            </form>
        </Shell>
    );
}

export default PlayerName;
