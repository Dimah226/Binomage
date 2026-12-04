import { useLocation, useNavigate } from "react-router-dom";
import { useState } from "react";
import { login } from "../api";
import { Icon, Message, Shell } from "./djShared";
import '../style/Regie.css';

function Auth() {
    const navigate = useNavigate();
    const returnTo = useLocation().state?.returnTo || "";
    const [param, setParam] = useState({ email: '', password: '' });
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [visible, setVisible] = useState(false);

    const handleChange = (e) => {
        setParam({ ...param, [e.target.id]: e.target.value });
    };

    const signIn = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError('');

        try {
            await login(param.email.trim(), param.password);
            const adminRoute = /^\/(?:admin(?:\/parrains)?|regie\/tables(?:\/\d{6})?)\/?$/i;
            navigate(adminRoute.test(returnTo) ? returnTo : '/admin', { replace: true });
        } catch (err) {
            // 401 = identifiants refusés ; autre erreur = serveur injoignable
            setError(err.status === 401 ? "Email ou mot de passe incorrect" : err.status === 429 ? err.message : "Impossible de joindre le serveur");
        } finally {
            setLoading(false);
        }
    };

    return (
        <Shell back="/" brand="RÉGIE">
            <form className="dj-panel dj-form rg-auth" onSubmit={signIn}>
                <h2>Espace animateur</h2>
                <Message>{error}</Message>
                <label>Email
                    <input type="email" id="email" autoComplete="username" value={param.email} onChange={handleChange} required />
                </label>
                <label>Mot de passe
                    <span className="rg-pass">
                        <input type={visible ? "text" : "password"} id="password" autoComplete="current-password" value={param.password} onChange={handleChange} required />
                        <button type="button" className="dj-mini" aria-label={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"} onClick={() => setVisible((v) => !v)}>
                            <Icon name={visible ? "hide" : "show"} />
                        </button>
                    </span>
                </label>
                <button className="dj-cta" type="submit" disabled={loading}>{loading ? 'Connexion…' : 'Se connecter'}</button>
            </form>
        </Shell>
    );
}

export default Auth;
