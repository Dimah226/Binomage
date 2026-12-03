import { useNavigate } from "react-router-dom";
import { useState } from "react";
import { login } from "../api";
import '../style/Auth.css';

function Auth() {
    const navigate = useNavigate();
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
            navigate('/admin');
        } catch (err) {
            // 401 = identifiants refusés ; autre erreur = serveur injoignable
            setError(err.status === 401 ? "Email ou mot de passe incorrect" : "Impossible de joindre le serveur");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="auth-container-princ">
            <div className="auth-container">
                <form className="form-container" onSubmit={signIn}>
                    <h1>Veuillez vous connecter</h1>
                    {error && <p className="error-message" role="alert">{error}</p>}

                    <div className="field email">
                        <input
                            type="email"
                            id="email"
                            autoComplete="username"
                            value={param.email}
                            onChange={handleChange}
                            required
                        />
                        <label htmlFor="email">Email</label>
                        <i className='bx bxl-gmail icon'></i>
                        <i className="separate"></i>
                    </div>

                    <div className="field password">
                        <input
                            type={visible ? "text" : "password"}
                            id="password"
                            autoComplete="current-password"
                            value={param.password}
                            onChange={handleChange}
                            required
                        />
                        <label htmlFor="password">Mot de passe</label>
                        <i
                            className={`bx icon ${visible ? 'bxs-lock-open-alt' : 'bxs-lock-alt'}`}
                            role="button"
                            aria-label={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                            onClick={() => setVisible((v) => !v)}
                        ></i>
                        <i className="separate"></i>
                    </div>

                    <div className="btn-div">
                        <button className="btn-auth" type="submit" disabled={loading}>
                            {loading ? 'Chargement...' : 'Se connecter'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

export default Auth;
