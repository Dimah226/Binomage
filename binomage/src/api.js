// Client de l'API locale (remplace Firebase).
const json = async (res) => {
  if (!res.ok) {
    const err = new Error((await res.json().catch(() => ({}))).error || `Erreur ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return res.json();
};

const adminHeaders = () => ({ Authorization: `Bearer ${sessionStorage.getItem("adminToken") || ""}` });

export const login = (email, password) =>
  fetch("/api/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  })
    .then(json)
    .then(({ token }) => sessionStorage.setItem("adminToken", token));

export const getParrains = () => fetch("/api/parrains").then(json);

export const getGroup = (groupNumber) => fetch(`/api/groups/${encodeURIComponent(groupNumber)}`).then(json);

export const saveGroup = (group) =>
  fetch("/api/groups", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(group),
  }).then(json);

export const saveResultat = (IdParrain, nFilleule) =>
  fetch("/api/resultats", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ IdParrain, nFilleule }),
  }).then(json);

export const clearResultats = () => fetch("/api/admin/resultats", { method: "DELETE", headers: adminHeaders() }).then(json);

export const clearGroups = () => fetch("/api/admin/groups", { method: "DELETE", headers: adminHeaders() }).then(json);

// Flux temps réel pour la page admin ; renvoie une fonction pour se désabonner.
export const subscribeAdmin = (onData, onError) => {
  const es = new EventSource(`/api/admin/stream?token=${encodeURIComponent(sessionStorage.getItem("adminToken") || "")}`);
  es.onmessage = (e) => onData(JSON.parse(e.data));
  es.onerror = () => {
    es.close();
    onError();
  };
  return () => es.close();
};
