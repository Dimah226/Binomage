// Serveur local Binomage : API + site React (dossier build/), le tout sur ton PC.
const express = require("express");
const crypto = require("crypto");
const path = require("path");
const fs = require("fs");
const store = require("./db");
const classic = require("./classic");

const PORT = process.env.PORT || 3001;
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "admin@binomage.local";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "admin";

const app = express();
// Le site peut être exposé sur internet (lancer-en-ligne) : PUBLIC=1 masque les coordonnées des parrains aux visiteurs.
const PUBLIC_MODE = process.env.PUBLIC === "1";
// Les routes d'import (liste de parrains) ont leur propre limite, plus large.
const smallJson = express.json({ limit: "20kb" });
app.use((req, res, next) => (req.path.startsWith("/api/admin/parrains") ? next() : smallJson(req, res, next)));

// ---------- Auth admin (jetons en mémoire) ----------
const tokens = new Set();
const same = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};
const requireAdmin = (req, res, next) => {
  const bearer = (req.headers.authorization || "").replace(/^Bearer /, "");
  const token = bearer || req.query.token;
  if (!token || !tokens.has(token)) return res.status(401).json({ error: "Non autorisé" });
  next();
};

// Anti force brute (utile dès que le site est exposé sur internet) : 8 échecs = 5 minutes de pause pour cette adresse.
const failures = new Map();
const MAX_FAILURES = 8;
const LOCK_MS = 5 * 60 * 1000;
const clientIp = (req) => req.headers["cf-connecting-ip"] || req.ip;

app.post("/api/login", (req, res) => {
  const ip = clientIp(req);
  const record = failures.get(ip);
  if (record && record.count >= MAX_FAILURES && Date.now() < record.until) {
    return res.status(429).json({ error: "Trop d'essais. Réessayez dans quelques minutes." });
  }
  const { email, password } = req.body || {};
  if (same(email ?? "", ADMIN_EMAIL) && same(password ?? "", ADMIN_PASSWORD)) {
    failures.delete(ip);
    const token = crypto.randomUUID();
    tokens.add(token);
    return res.json({ token });
  }
  const count = record && Date.now() < record.until ? record.count + 1 : 1;
  failures.set(ip, { count, until: Date.now() + LOCK_MS });
  res.status(401).json({ error: "Email ou mot de passe incorrect" });
});

// ---------- Temps réel pour l'admin (Server-Sent Events) ----------
const clients = new Set();
const snapshot = () => ({
  binos: store.getResultats(),
  parrains: store.getParrains(),
  groups: store.getGroups(),
  classicLaunched: store.isClassicLaunched(),
  activeGame: store.getActiveGame(),
});
const broadcast = () => {
  const data = `data: ${JSON.stringify(snapshot())}\n\n`;
  clients.forEach((c) => c.write(data));
};

app.get("/api/admin/ping", requireAdmin, (req, res) => res.json({ ok: true }));

app.get("/api/admin/stream", requireAdmin, (req, res) => {
  res.set({ "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
  res.flushHeaders();
  res.write(`data: ${JSON.stringify(snapshot())}\n\n`);
  clients.add(res);
  req.on("close", () => clients.delete(res));
});

app.delete("/api/admin/resultats", requireAdmin, (req, res) => {
  store.clearResultats();
  broadcast();
  res.json({ ok: true });
});
// Jeu choisi par l'animateur : c'est celui auquel tous les joueurs jouent (bouton « Jouer » de l'accueil).
app.put("/api/admin/game", requireAdmin, (req, res) => {
  if (!store.GAMES.includes(req.body?.game)) return res.status(400).json({ error: "Jeu inconnu." });
  store.setActiveGame(req.body.game);
  broadcast();
  res.json({ ok: true });
});
// Lance le jeu classique : les parrains sont répartis seuls entre tous les groupes en attente.
app.post("/api/admin/classic/launch", requireAdmin, (req, res) => {
  const groups = store.getGroups();
  if (groups.length === 0) return res.status(400).json({ error: "Aucun groupe n'est encore inscrit." });
  store.setGroupParrains(classic.assign(store.getParrains(), groups));
  store.setClassicLaunched(true);
  broadcast();
  res.json({ ok: true });
});
app.delete("/api/admin/groups", requireAdmin, (req, res) => {
  store.clearGroups();
  broadcast();
  res.json({ ok: true });
});

// ---------- API joueurs ----------
app.get("/api/parrains", (req, res) => {
  const bearer = (req.headers.authorization || "").replace(/^Bearer /, "");
  const all = store.getParrains();
  if (!PUBLIC_MODE || tokens.has(bearer)) return res.json(all);
  res.json(all.map(({ Nom_Prenoms, Contact, Chambre, ...visible }) => visible));
});

// Photos des parrains (noms de fichier aléatoires, enregistrées dans data/photos)
app.use("/photos", express.static(store.photosDir, { maxAge: "30d", immutable: true, fallthrough: false }));

// Ce que voit un joueur en touchant « Jouer » : le jeu choisi et, pour Double Jeu, la salle ouverte la plus récente.
app.get("/api/game", (req, res) => {
  const game = store.getActiveGame();
  let room = null;
  if (game === "double") {
    for (const row of store.db.prepare("SELECT code, state FROM table_rooms ORDER BY rowid DESC LIMIT 20").all()) {
      if (JSON.parse(row.state).status === "lobby") { room = row.code; break; }
    }
  }
  res.json({ game, room });
});

// Les parrains d'un groupe ne sont visibles qu'une fois la partie lancée.
app.get("/api/groups/:groupNumber", (req, res) => {
  const group = store.getGroup(req.params.groupNumber);
  if (!group) return res.json(null);
  res.json({ ...group, parrains: store.isClassicLaunched() ? group.parrains : null, launched: store.isClassicLaunched() });
});

const CLASSES = ["Eco", "Math"];
const MAX_PLAYERS = 6;
const clean = (v, max = 60) => (typeof v === "string" ? v.trim().slice(0, max) : "");

app.put("/api/groups", (req, res) => {
  const { groupNumber, classe, players } = req.body || {};
  // Sans numéro, le serveur attribue le suivant : les joueurs n'ont plus à en choisir un.
  const given = clean(String(groupNumber ?? ""), 6);
  const number = given || String(Math.max(0, ...store.getGroups().map((g) => parseInt(g.groupNumber, 10) || 0)) + 1);
  const names = Array.isArray(players) ? players.map((p) => clean(p)).filter(Boolean) : [];
  if (!/^\d+$/.test(number) || !CLASSES.includes(classe) || names.length === 0 || names.length > MAX_PLAYERS) {
    return res.status(400).json({ error: "Données invalides" });
  }
  store.upsertGroup({ groupNumber: number, classe, players: names });
  // Inscription après le lancement : ce groupe reçoit tout de suite ses parrains.
  if (store.isClassicLaunched()) {
    store.setGroupParrains(classic.assign(store.getParrains(), [{ groupNumber: number, classe, players: names }]));
  }
  broadcast();
  res.json({ ok: true, groupNumber: number });
});

app.post("/api/resultats", (req, res) => {
  const IdParrain = clean(String(req.body?.IdParrain ?? ""));
  const nFilleule = clean(req.body?.nFilleule);
  if (!IdParrain || !nFilleule || !store.getParrains().some((p) => p.Id === IdParrain)) {
    return res.status(400).json({ error: "Données invalides" });
  }
  store.upsertResultat({ IdParrain, nFilleule });
  broadcast();
  res.json({ ok: true });
});

app.use("/api/admin/parrains", require("./parrains-routes")(requireAdmin, broadcast));
app.use("/api/tables", require("./table-routes")(requireAdmin, broadcast));
app.use("/api", (req, res) => res.status(404).json({ error: "Introuvable" }));

// ---------- Site React (après `npm run build`) ----------
const buildDir = path.join(__dirname, "..", "build");
if (fs.existsSync(buildDir)) {
  app.use(express.static(buildDir));
  // Un fichier manquant (ex. photo) doit être un vrai 404, pas la page d'accueil du site
  app.use((req, res) =>
    path.extname(req.path) ? res.sendStatus(404) : res.sendFile(path.join(buildDir, "index.html"))
  );
} else {
  app.use((req, res) =>
    res.status(503).send("Le site n'est pas encore construit : lance `npm run build` (ou ./lancer.sh).")
  );
}

// Erreurs (JSON invalide, etc.) : réponse JSON propre au lieu d'une page d'erreur HTML
app.use((err, req, res, next) => {
  if (err.type === "entity.parse.failed" || err.type === "entity.too.large") {
    return res.status(400).json({ error: "Requête invalide" });
  }
  console.error(err);
  res.status(500).json({ error: "Erreur serveur" });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Binomage tourne sur http://localhost:${PORT}`);
  if (ADMIN_PASSWORD === "admin")
    console.log(`Admin : ${ADMIN_EMAIL} / admin  (change-le avec ADMIN_EMAIL / ADMIN_PASSWORD)`);
});
