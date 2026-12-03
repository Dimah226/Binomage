import Svg from "./svg";
import { useNavigate } from "react-router-dom";
import { useState } from "react";
import '../style/Role.css';

const DESTINATIONS = { player: "/player/name", admin: "/auth" };

function Role() {
    const [role, setRole] = useState("player");
    const navigate = useNavigate();

    const handleSubmit = (e) => {
        e.preventDefault();
        navigate(DESTINATIONS[role]);
    };

    return (
        <div className="choix-container">
            <Svg />
            <main>
                <h1>Qui êtes-vous ?</h1>
                <form id="role-form" onSubmit={handleSubmit}>
                    <label>
                        <input
                            type="radio"
                            name="role"
                            value="player"
                            checked={role === "player"}
                            onChange={(e) => setRole(e.target.value)}
                        />
                        <span className="truncate">Joueur</span>
                    </label>
                    <label>
                        <input
                            type="radio"
                            name="role"
                            value="admin"
                            checked={role === "admin"}
                            onChange={(e) => setRole(e.target.value)}
                        />
                        <span className="truncate">Administrateur</span>
                    </label>
                    <div className="selection"></div>
                </form>
                <button type="submit" form="role-form">Valider</button>
            </main>
        </div>
    );
}

export default Role;
