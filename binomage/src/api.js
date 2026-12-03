// Client de l'API locale (le serveur est dans server/).
import { getAdminToken, saveAdminToken, clearAdminToken } from "./utils/session";

const request = async (url, options = {}) => {
  const res = await fetch(url, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Erreur ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data;
};

const sendJson = (method, body) => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

const adminHeaders = () => ({ Authorization: `Bearer ${getAdminToken()}` });

export const login = async (email, password) => {
  const { token } = await request("/api/login", sendJson("POST", { email, password }));
  saveAdminToken(token);
};

export const getParrains = () => request("/api/parrains");

export const getGroup = (groupNumber) => request(`/api/groups/${encodeURIComponent(groupNumber)}`);

export const saveGroup = (group) => request("/api/groups", sendJson("PUT", group));

export const saveResultat = (IdParrain, nFilleule) =>
  request("/api/resultats", sendJson("POST", { IdParrain, nFilleule }));

export const clearResultats = () => request("/api/admin/resultats", { method: "DELETE", headers: adminHeaders() });

export const clearGroups = () => request("/api/admin/groups", { method: "DELETE", headers: adminHeaders() });

// Flux temps réel pour la page admin. EventSource se reconnecte seul après une coupure ;
// si le serveur répond 401 (session expirée, serveur redémarré), on appelle onAuthLost.
// Renvoie une fonction pour se désabonner.
export const subscribeAdmin = (onData, onAuthLost) => {
  const es = new EventSource(`/api/admin/stream?token=${encodeURIComponent(getAdminToken())}`);
  es.onmessage = (e) => onData(JSON.parse(e.data));
  es.onerror = async () => {
    try {
      await request("/api/admin/ping", { headers: adminHeaders() });
    } catch (err) {
      if (err.status === 401) {
        es.close();
        clearAdminToken();
        onAuthLost();
      }
    }
  };
  return () => es.close();
};
