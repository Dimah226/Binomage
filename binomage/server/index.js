// Serveur local Binomage : API + site React (dossier build/), le tout sur ton PC.
const express = require("express");
const crypto = require("crypto");
const path = require("path");
const fs = require("fs");
const store = require("./db");

const PORT = process.env.PORT || 3001;
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "admin@binomage.local";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "admin";

const app = express();
app.use(express.json({ limit: "20kb" }));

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

app.post("/api/login", (req, res) => {
  const { email, password } = req.body || {};
  if (same(email ?? "", ADMIN_EMAIL) && same(password ?? "", ADMIN_PASSWORD)) {
    const token = crypto.randomUUID();
    tokens.add(token);
    return res.json({ token });
  }
  res.status(401).json({ error: "Email ou mot de passe incorrect" });
});

// ---------- Temps réel pour l'admin (Server-Sent Events) ----------
const clients = new Set();
const snapshot = () => ({
  binos: store.getResultats(),
  parrains: store.getParrains(),
  groups: store.getGroups(),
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
app.delete("/api/admin/groups", requireAdmin, (req, res) => {
  store.clearGroups();
  broadcast();
  res.json({ ok: true });
});

// ---------- API joueurs ----------
app.get("/api/parrains", (req, res) => res.json(store.getParrains()));

app.get("/api/groups/:groupNumber", (req, res) => res.json(store.getGroup(req.params.groupNumber)));

const CLASSES = ["Eco", "Math"];
const MAX_PLAYERS = 6;
const clean = (v, max = 60) => (typeof v === "string" ? v.trim().slice(0, max) : "");

app.put("/api/groups", (req, res) => {
  const { groupNumber, classe, players } = req.body || {};
  const number = clean(String(groupNumber ?? ""), 6);
  const names = Array.isArray(players) ? players.map((p) => clean(p)).filter(Boolean) : [];
  if (!/^\d+$/.test(number) || !CLASSES.includes(classe) || names.length === 0 || names.length > MAX_PLAYERS) {
    return res.status(400).json({ error: "Données invalides" });
  }
  store.upsertGroup({ groupNumber: number, classe, players: names });
  broadcast();
  res.json({ ok: true });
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
