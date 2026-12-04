import { useCallback, useEffect, useRef, useState } from "react";

export function memberKey(code, create = false) {
  const name = "double-jeu-" + code;
  let token = localStorage.getItem(name) || sessionStorage.getItem(name);
  if (!token && create) {
    token = Array.from(crypto.getRandomValues(new Uint8Array(24)), byte => byte.toString(16).padStart(2, "0")).join("");
  }
  if (token) localStorage.setItem(name, token);
  return token;
}

export async function tableApi(path, token, body, signal) {
  const response = await fetch("/api/tables/" + path, {
    method: body === undefined ? "GET" : "POST",
    cache: "no-store", signal,
    headers: { Authorization: "Bearer " + (token || ""), "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = await response.json();
  if (!response.ok) throw Object.assign(new Error(json.error || "Requête refusée."), { status: response.status });
  // Décalage entre l'horloge du serveur et celle de cet appareil : les compteurs restent justes même si les heures diffèrent.
  if (json && typeof json.now === "number") json.offset = json.now - Date.now();
  return json;
}

// Un seul sondage à la fois. Une réponse ancienne ne remplace jamais un vote déjà confirmé.
export function useTable(code, token, host, epoch = 0) {
  const [state, setState] = useState(null);
  const [connection, setConnection] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const apply = useCallback(next => {
    setState(prev => !prev || next.revision > prev.revision ||
      (next.revision === prev.revision && next.now >= prev.now) ? next : prev);
  }, []);
  useEffect(() => {
    if (!code || !token) return;
    const abort = new AbortController();
    let timer;
    async function poll() {
      try {
        const next = await tableApi(code + (host ? "/host" : "/me"), token, undefined, abort.signal);
        if (abort.signal.aborted) return;
        apply(next);
        setConnection("");
        // On arrête de sonder quand plus rien ne peut changer pour cet appareil.
        if (host ? next.finale?.complete : next.me?.revealed) return;
      } catch (err) {
        if (abort.signal.aborted) return;
        setConnection(err.status ? err.message : "Connexion interrompue. Reconnexion en cours…");
        if (err.status === 401 || err.status === 404) return;
      }
      timer = setTimeout(poll, 800);
    }
    poll();
    return () => { abort.abort(); clearTimeout(timer); };
  }, [code, token, host, apply, epoch]);

  async function send(endpoint, body = {}) {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setError("");
    try { apply(await tableApi(code + "/" + endpoint, token, body)); }
    catch (err) { setError(err.message); }
    finally { sending.current = false; setBusy(false); }
  }
  return { state, connection, error, busy, send };
}
