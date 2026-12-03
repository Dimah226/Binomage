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
app.use(express.json());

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

app.put("/api/groups", (req, res) => {
  const { groupNumber, classe, players } = req.body || {};
  if (!groupNumber || !Array.isArray(players)) return res.status(400).json({ error: "Données invalides" });
  store.upsertGroup({ groupNumber: String(groupNumber), classe, players: players.map(String) });
  broadcast();
  res.json({ ok: true });
});

app.post("/api/resultats", (req, res) => {
  const { IdParrain, nFilleule } = req.body || {};
  if (!IdParrain || !nFilleule) return res.status(400).json({ error: "Données invalides" });
  store.upsertResultat({ IdParrain: String(IdParrain), nFilleule: String(nFilleule) });
  broadcast();
  res.json({ ok: true });
});

app.use("/api", (req, res) => res.status(404).json({ error: "Introuvable" }));

// ---------- Site React (après `npm run build`) ----------
const buildDir = path.join(__dirname, "..", "build");
if (fs.existsSync(buildDir)) {
  app.use(express.static(buildDir));
  app.use((req, res) => res.sendFile(path.join(buildDir, "index.html")));
} else {
  app.use((req, res) =>
    res.status(503).send("Le site n'est pas encore construit : lance `npm run build` (ou ./lancer.sh).")
  );
}

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Binomage tourne sur http://localhost:${PORT}`);
  if (ADMIN_PASSWORD === "admin")
    console.log(`Admin : ${ADMIN_EMAIL} / admin  (change-le avec ADMIN_EMAIL / ADMIN_PASSWORD)`);
});
