const crypto = require("node:crypto");
const { readFileSync } = require("node:fs");
const os = require("node:os");
const router = require("express").Router();
const engine = require("./table-game");
const store = require("./db");
const db = store.db;
db.exec("CREATE TABLE IF NOT EXISTS table_rooms (code TEXT PRIMARY KEY, state TEXT NOT NULL)");
const read = db.prepare("SELECT state FROM table_rooms WHERE code = ?");
const insert = db.prepare("INSERT INTO table_rooms(code,state) VALUES (?,?)");
const save = db.prepare("UPDATE table_rooms SET state = ? WHERE code = ?");

const fail = (status, message) => Object.assign(new Error(message), { status });

function publicJoinUrl(code) {
  const file = process.env.BINOMAGE_PUBLIC_URL_FILE;
  if (!file) return null;
  // Le lanceur écrit l'adresse après avoir vérifié le tunnel.
  try {
    const origin = readFileSync(file, "utf8").trim();
    return /^https:\/\/[a-z0-9-]+\.(?:trycloudflare\.com|(?:shares?\.)?zrok\.io)$/i.test(origin) ? origin + "/table/" + code : null;
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

module.exports = function tableRoutes(requireAdmin, notifyResults = () => {}) {
  function access(req, res, admin, mutate) {
    let saved = false;
    db.exec("BEGIN IMMEDIATE");
    try {
      const row = read.get(req.params.code);
      if (!row) throw fail(404, "Code de salle introuvable.");
      const game = JSON.parse(row.state);
      const key = (req.headers.authorization || "").replace(/^Bearer /, "");
      let player = null;
      if (!admin) {
        if (!/^[0-9a-f]{48}$/.test(key)) throw fail(401, "Rejoignez la salle depuis ce téléphone.");
        player = game.players.find(p => p.secret === key);
        if (!player && req.path.endsWith("/join")) {
          if (!["Eco", "Math"].includes(req.body?.classe)) throw fail(400, "Choisissez votre classe : Eco ou Math.");
          if (game.players.length >= 400) throw fail(400, "Cette salle est pleine.");
          player = engine.join(game, key, req.body?.name, req.body.classe, req.body?.avatar);
          game.revision++;
          save.run(JSON.stringify(game), game.code);
        }
        if (!player) throw fail(401, "Rejoignez la salle depuis ce téléphone.");
      }
      let advanced = engine.tick(game);
      if (mutate) mutate(game, player);
      // Quand toutes les tables ont fini, les binômes rejoignent le tableau de l'admin (un parrain peut en avoir plusieurs).
      if (game.status === "done" && !game.saved) {
        game.saved = true;
        saved = true;
        advanced = true;
        for (const p of game.players) if (p.mentor) store.upsertResultat({ IdParrain: p.mentor, nFilleule: p.name });
      }
      if (advanced || mutate) {
        game.revision++;
        save.run(JSON.stringify(game), game.code);
      }
      const data = engine.view(game, player, admin);
      if (admin) {
        data.mentors = store.getParrains().map(p => ({ id: p.Id, name: p.Nom_Prenoms, classe: p.classe, sexe: p.sexe, icon: p.codeI,
          contact: p.Contact, room: p.Chambre, photo: p.photo }));
        const ip = Object.values(os.networkInterfaces()).flat().find(i => i?.family === "IPv4" && !i.internal);
        if (ip) data.lanUrl = "http://" + ip.address + ":" + req.socket.localPort + "/table/" + game.code;
        data.publicUrl = publicJoinUrl(game.code);
      } else if (data.me.revealed && player.mentor) {
        data.me.profile = store.getParrains().find(p => p.Id === player.mentor) || { Id: player.mentor, Nom_Prenoms: "Parrain " + player.mentor };
      }
      data.now = Date.now();
      db.exec("COMMIT");
      if (saved) notifyResults();
      res.set("Cache-Control", "no-store").json(data);
    } catch (error) {
      db.exec("ROLLBACK");
      if (!error.status) throw error;
      res.status(error.status).json({ error: error.message });
    }
  }

  router.get("/host", requireAdmin, (req, res) => {
    const rooms = db.prepare("SELECT code, json_extract(state,'$.status') AS status, json_array_length(json_extract(state,'$.players')) AS players FROM table_rooms ORDER BY rowid DESC").all();
    res.json(rooms);
  });
  router.post("/host", requireAdmin, (req, res) => {
    let code;
    do { code = String(crypto.randomInt(100000, 1000000)); } while (read.get(code));
    insert.run(code, JSON.stringify(engine.room(code)));
    res.status(201).json({ code });
  });
  // Ferme (supprime) une salle. Les binômes déjà enregistrés dans les résultats restent.
  router.post("/:code/close", requireAdmin, (req, res) => {
    const done = db.prepare("DELETE FROM table_rooms WHERE code = ?").run(req.params.code);
    if (!done.changes) return res.status(404).json({ error: "Code de salle introuvable." });
    res.json({ ok: true });
  });
  router.get("/:code/host", requireAdmin, (req, res) => access(req, res, true));
  router.post("/:code/start", requireAdmin, (req, res) => access(req, res, true, game => {
    engine.start(game, store.getParrains());
  }));
  router.post("/:code/kick", requireAdmin, (req, res) => access(req, res, true, game => engine.kick(game, req.body?.id)));
  router.post("/:code/reveal", requireAdmin, (req, res) => access(req, res, true, game => engine.reveal(game)));
  router.post("/:code/finale", requireAdmin, (req, res) => access(req, res, true, game => engine.finale(game, req.body?.kind)));
  router.post("/:code/join", (req, res) => access(req, res, false, () => {}));
  router.get("/:code/me", (req, res) => access(req, res, false));
  router.post("/:code/play", (req, res) => access(req, res, false, (game, player) => {
    engine.action(game, player, req.body || {});
  }));
  return router;
};
