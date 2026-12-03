import BinoResult from "./BinoResult";
import Svg from "./svg";
import '../style/Admin.css';
import { useState, useEffect } from 'react';
import { subscribeAdmin, clearResultats, clearGroups } from '../api';
import Fab from '@mui/material/Fab';

function Admin() {
    const [binos, setBinos] = useState([]);
    const [parrains, setParrains] = useState([]);
    const [groups, setGroups] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [repartResults, setRepartResults] = useState([]); // État pour stocker les résultats

    useEffect(() => {
        // Flux temps réel depuis le serveur local
        return subscribeAdmin(
            ({ binos, parrains, groups }) => {
                const parrainsMap = parrains.reduce((acc, parrain) => {
                    acc[parrain.Id] = parrain;
                    return acc;
                }, {});
                setBinos(binos.map(bino => ({ ...bino, parrain: parrainsMap[bino.IdParrain] || null })));
                setParrains(parrains);
                setGroups(groups);
                setLoading(false);
            },
            () => setError("Connexion au serveur perdue ou session expirée. Reconnectez-vous via /auth.")
        );
    }, []);

    if (error) {
        return <div>{error}</div>;
    }

    if (loading) {
        return <div>Chargement...</div>;
    }

    const handleDel = async () => {
        try {
            await clearResultats();
        } catch (error) {
            console.error("Erreur lors de la suppression des résultats :", error);
        }
    };

    const handleDelGroup = async () => {
        try {
            await clearGroups();
        } catch (error) {
            console.error("Erreur lors de la suppression des groupes :", error);
        }
    };

    const handleRepartition = () => {
        const parrainsEco = parrains.filter((p) => p.classe === "Eco");
        const parrainsMath = parrains.filter((p) => p.classe === "Math");
    
        const FilleulEco = groups.filter((g) => g.classe === "Eco").flatMap((g) => g.players);
        const FilleulMath = groups.filter((g) => g.classe === "Math").flatMap((g) => g.players);
    
        // Mélange aléatoire avec Fisher-Yates
        const shuffle = (array) => {
            for (let i = array.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [array[i], array[j]] = [array[j], array[i]]; // Échange les éléments
            }
            return array;
        };
    
        const adjustAndShuffle = (parrains, filleulsCount) => {
            let adjustedParrains = shuffle([...parrains]);  // Mélanger aléatoirement
            while (adjustedParrains.length <= filleulsCount) {
                adjustedParrains.push(...shuffle([...parrains]));  // Mélanger à nouveau si nécessaire
            }
            return adjustedParrains;
        };
    
        let parrainsEcoRevisited = adjustAndShuffle(parrainsEco, FilleulEco.length);
        let parrainsMathRevisited = adjustAndShuffle(parrainsMath, FilleulMath.length);
    
        console.log(parrainsEcoRevisited, parrainsMathRevisited);
    
        const Repart = groups.map((g) => {
            const isEco = g.classe === "Eco";
            const parrainsRevisited = isEco ? [...parrainsEcoRevisited] : [...parrainsMathRevisited]; // Créer une copie pour chaque itération
    
            let listParrain = [];
    
            g.players.forEach((p) => {
                let i = 0;
                let aucun = true;
    
                while (i < parrainsRevisited.length && aucun) {
                    // Si le parrain est déjà dans listParrain, on passe à l'index suivant
                    if (listParrain.some(parrain => parrain.id === parrainsRevisited[i].id)) {
                        i++;
                    } else {
                        // Sinon, on l'ajoute à listParrain
                        listParrain.push(parrainsRevisited[i]);
                        parrainsRevisited.splice(i, 1);  // Retirer le parrain de parrainsRevisited
                        aucun = false;
                    }
                }
            });
    
            // Met à jour les parrains revisités après chaque groupe
            if (isEco) {
                parrainsEcoRevisited = parrainsRevisited;
            } else {
                parrainsMathRevisited = parrainsRevisited;
            }
    
            return {
                gNumber: g.groupNumber,
                gClasse: g.classe,
                listParrain,
            };
        });
    
        setRepartResults(Repart); // Met à jour l'état avec les résultats
        document.querySelector('.repart-results').classList.add('visible');
    };
    
    

    const handleRemove= ()=>{
        document.querySelector('.repart-results').classList.remove('visible');
    }

    return (
        <section className="yo">
            <div className="admin-container">
                <Svg />
                <h1 className="text">Que Vous réserve le sort ?</h1>
                <i className='bx bx-reset' onClick={handleDel}></i>
                <i className='bx bx-refresh' onClick={handleDelGroup}></i>
                <i className='bx bxs-share' onClick={handleRepartition}></i>

                {binos.map((bino) => (
                    <BinoResult 
                        key={bino.id} 
                        number={bino.parrain?.Id}
                        nomFilleule={bino.nFilleule} 
                        nomParrain={bino.parrain?.Nom_Prenoms || "Non attribué"}
                        contact={bino.parrain?.Contact || "Non disponible"}
                        chambre={bino.parrain?.Chambre || "Non assignée"}
                        Svg={bino.parrain?.codeI || "Non spécifié"}
                        sexe={bino.parrain?.sexe || "Non précisé"}
                    />
                ))}

                {/* Affichage des résultats de la répartition */}
                <div className="repart-results">
                    <h2>Résultats de la Répartition</h2>
                    <div className="group-result">
                    {repartResults.map((result, index) => (
                        
                            <div className="group-repart" key={index}>

                                <h3>Groupe {result.gNumber} - Classe : {result.gClasse}</h3>
                                
                                    {result.listParrain.map((parrain, idx) => (
                                        <Fab
                                            key={idx}
                                            variant="extended"
                                            value={parrain.Id}

                                        >
                                            {parrain.Id}
                                        </Fab>
                                    ))}

                            </div>
                            
                        
                    ))}
                    </div>
                    <i className='bx bxs-chevron-left-circle' onClick={handleRemove}></i>
                </div>
            </div>
        </section>
    );
}

export default Admin;
