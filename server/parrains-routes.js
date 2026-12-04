// Gestion des parrains par l'animateur : import de la liste, modification, photos.
const express = require("express");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const store = require("./db");

const CLASSES = ["Eco", "Math"];
const ICONS = ["cat", "dog", "bone", "ghost", "rocket", "bolt", "heart", "star", "moon", "sun", "leaf", "bell", "crown", "cake", "flag",
  "diamond", "bug", "hot", "planet", "bomb", "book", "bulb", "camera", "car", "coffee", "cube", "droplet", "gift", "graduation",
  "invader", "joystick", "key", "magic-wand", "music", "party", "pizza", "plane", "shield", "smile", "tree", "trophy", "truck",
  "wine", "zap", "ball", "briefcase", "castle", "cloud", "compass", "cookie", "flame", "hourglass", "medal", "meteor", "pear",
  "radio", "skull", "sushi", "tv", "watch"].map((n) => "bxs-" + n);
const MAX_ROWS = 500;

const bad = (message) => Object.assign(new Error(message), { status: 400 });
const text = (v, max) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "");

function cleanRow(raw, line) {
  const row = {
    Nom_Prenoms: text(raw?.Nom_Prenoms, 80),
    Contact: text(raw?.Contact, 40),
    Chambre: text(raw?.Chambre, 20),
    sexe: raw?.sexe,
    classe: raw?.classe,
  };
  if (!row.Nom_Prenoms) throw bad(`Ligne ${line} : le nom est vide.`);
  if (!["H", "F"].includes(row.sexe)) throw bad(`Ligne ${line} : le sexe doit être H ou F.`);
  if (!CLASSES.includes(row.classe)) throw bad(`Ligne ${line} : la classe doit être Eco ou Math.`);
  return row;
}

module.exports = function parrainsRoutes(requireAdmin, broadcast) {
  const router = express.Router();
  const done = (res) => { broadcast(); res.json({ ok: true }); };

  router.post("/import", requireAdmin, express.json({ limit: "1mb" }), (req, res) => {
    const { mode, rows } = req.body || {};
    if (!["replace", "add"].includes(mode)) throw bad("Mode inconnu.");
    if (!Array.isArray(rows) || rows.length === 0 || rows.length > MAX_ROWS) throw bad(`Envoyez entre 1 et ${MAX_ROWS} parrains.`);
    const cleaned = rows.map((r, i) => cleanRow(r, i + 1));
    const start = mode === "add" ? Math.max(0, ...store.getParrains().map((p) => parseInt(p.Id, 10) || 0)) : 0;
    const withIcons = cleaned.map((r, i) => ({ ...r, codeI: ICONS[(start + i) % ICONS.length], Id: undefined }));
    if (mode === "replace") store.replaceParrains(withIcons);
    else store.addParrains(withIcons);
    done(res);
  });

  router.put("/:id", requireAdmin, express.json({ limit: "10kb" }), (req, res) => {
    const row = cleanRow(req.body, 1);
    if (!store.updateParrain(req.params.id, row)) return res.status(404).json({ error: "Parrain introuvable." });
    done(res);
  });

  router.delete("/:id", requireAdmin, (req, res) => {
    if (!store.deleteParrain(req.params.id)) return res.status(404).json({ error: "Parrain introuvable." });
    done(res);
  });

  // La photo est redimensionnée par le navigateur (JPEG) avant l'envoi : on vérifie ici que c'est bien un JPEG.
  router.put("/:id/photo", requireAdmin, express.raw({ type: "image/jpeg", limit: "3mb" }), (req, res) => {
    const body = req.body;
    if (!Buffer.isBuffer(body) || body.length < 4 || body[0] !== 0xff || body[1] !== 0xd8 || body[2] !== 0xff) {
      throw bad("Photo invalide (JPEG attendu).");
    }
    if (!store.getParrains().some((p) => p.Id === req.params.id)) return res.status(404).json({ error: "Parrain introuvable." });
    const file = crypto.randomUUID() + ".jpg";
    fs.writeFileSync(path.join(store.photosDir, file), body);
    store.setPhoto(req.params.id, file);
    done(res);
  });

  router.delete("/:id/photo", requireAdmin, (req, res) => {
    if (!store.setPhoto(req.params.id, null)) return res.status(404).json({ error: "Parrain introuvable." });
    done(res);
  });

  router.use((err, req, res, next) => {
    if (err.status) return res.status(err.status).json({ error: err.message });
    if (err.type === "entity.too.large") return res.status(413).json({ error: "Fichier trop gros." });
    next(err);
  });
  return router;
};
