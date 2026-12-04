// Base de données locale (SQLite) : un seul fichier dans data/binomage.db
const { DatabaseSync } = require("node:sqlite");
const fs = require("fs");
const path = require("path");

const dataDir = process.env.DATA_DIR || path.join(__dirname, "..", "data");
const photosDir = path.join(dataDir, "photos");
fs.mkdirSync(photosDir, { recursive: true });

const db = new DatabaseSync(path.join(dataDir, "binomage.db"));
db.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS parrains (
    rowid_ INTEGER PRIMARY KEY AUTOINCREMENT,
    Id TEXT NOT NULL UNIQUE,
    codeI TEXT,
    Nom_Prenoms TEXT,
    Contact TEXT,
    Chambre TEXT,
    sexe TEXT,
    classe TEXT
  );
  CREATE TABLE IF NOT EXISTS resultats (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    IdParrain TEXT NOT NULL,
    nFilleule TEXT,
    UNIQUE (IdParrain, nFilleule)
  );
  CREATE TABLE IF NOT EXISTS player_groups (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    groupNumber TEXT NOT NULL,
    classe TEXT,
    players TEXT NOT NULL
  );
`);

// Jeu classique : parrains attribués à chaque groupe au lancement (NULL tant que la partie n'est pas lancée).
if (!db.prepare("PRAGMA table_info(player_groups)").all().some((c) => c.name === "parrains")) {
  db.exec("ALTER TABLE player_groups ADD COLUMN parrains TEXT");
}
db.exec("CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT)");

// Migration : chaque parrain porte sa propre photo (nom de fichier dans data/photos), plus liée à son numéro.
if (!db.prepare("PRAGMA table_info(parrains)").all().some((c) => c.name === "photo")) {
  db.exec("ALTER TABLE parrains ADD COLUMN photo TEXT");
}

// Migration : un parrain peut maintenant accueillir plusieurs filleuls (avant, IdParrain était unique
// et un deuxième résultat écrasait le premier).
const resultatsSql = db.prepare("SELECT sql FROM sqlite_master WHERE name = 'resultats'").get()?.sql || "";
if (/IdParrain TEXT NOT NULL UNIQUE/.test(resultatsSql)) {
  db.exec(`
    BEGIN;
    CREATE TABLE resultats_new (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      IdParrain TEXT NOT NULL,
      nFilleule TEXT,
      UNIQUE (IdParrain, nFilleule)
    );
    INSERT OR IGNORE INTO resultats_new (id, IdParrain, nFilleule) SELECT id, IdParrain, nFilleule FROM resultats;
    DROP TABLE resultats;
    ALTER TABLE resultats_new RENAME TO resultats;
    COMMIT;
  `);
}

// Même forme de données que celle renvoyée par Firestore : { id, Id, codeI, ... }
const toParrain = (r) => ({
  id: String(r.rowid_),
  Id: r.Id,
  codeI: r.codeI,
  Nom_Prenoms: r.Nom_Prenoms,
  Contact: r.Contact,
  Chambre: r.Chambre,
  sexe: r.sexe,
  classe: r.classe,
  photo: r.photo || null,
});

const getParrains = () =>
  db.prepare("SELECT * FROM parrains ORDER BY CAST(Id AS INTEGER), Id").all().map(toParrain);

const getResultats = () =>
  db.prepare("SELECT * FROM resultats ORDER BY id").all().map((r) => ({
    id: String(r.id),
    IdParrain: r.IdParrain,
    nFilleule: r.nFilleule,
  }));

const getGroups = () =>
  db.prepare("SELECT * FROM player_groups ORDER BY id").all().map((r) => ({
    id: String(r.id),
    groupNumber: r.groupNumber,
    classe: r.classe,
    players: JSON.parse(r.players),
    parrains: r.parrains ? JSON.parse(r.parrains) : null,
  }));

const upsertGroup = ({ groupNumber, classe, players }) => {
  db.prepare("DELETE FROM player_groups WHERE groupNumber = ?").run(groupNumber);
  db.prepare("INSERT INTO player_groups (groupNumber, classe, players) VALUES (?, ?, ?)").run(
    groupNumber,
    classe,
    JSON.stringify(players)
  );
};

const getGroup = (groupNumber) => getGroups().find((g) => g.groupNumber === groupNumber) || null;

const upsertResultat = ({ IdParrain, nFilleule }) => {
  db.prepare("INSERT OR IGNORE INTO resultats (IdParrain, nFilleule) VALUES (?, ?)").run(IdParrain, nFilleule);
};

const clearResultats = () => db.exec("DELETE FROM resultats");
const clearGroups = () => {
  db.exec("DELETE FROM player_groups");
  setClassicLaunched(false);
};
const GAMES = ["double", "classic"];
const getActiveGame = () => {
  const v = db.prepare("SELECT value FROM settings WHERE key = 'activeGame'").get()?.value;
  return GAMES.includes(v) ? v : "double";
};
const setActiveGame = (game) =>
  db.prepare("INSERT INTO settings (key, value) VALUES ('activeGame', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(game);
const isClassicLaunched = () => db.prepare("SELECT value FROM settings WHERE key = 'classicLaunched'").get()?.value === "1";
function setClassicLaunched(on) {
  db.prepare("INSERT INTO settings (key, value) VALUES ('classicLaunched', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(on ? "1" : "0");
}
const setGroupParrains = (assignments) => {
  const update = db.prepare("UPDATE player_groups SET parrains = ? WHERE groupNumber = ?");
  for (const [number, ids] of Object.entries(assignments)) update.run(JSON.stringify(ids), number);
};

const insertParrain = (p) =>
  db
    .prepare(
      `INSERT OR REPLACE INTO parrains (Id, codeI, Nom_Prenoms, Contact, Chambre, sexe, classe)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(String(p.Id), p.codeI, p.Nom_Prenoms, p.Contact, p.Chambre, p.sexe, p.classe);

const removePhotoFile = (file) => {
  if (file && /^[0-9a-f-]+\.jpg$/.test(file)) fs.rmSync(path.join(photosDir, file), { force: true });
};

// Remplace toute la liste : anciens parrains, photos, résultats et salles sont effacés ensemble,
// pour qu'aucune ancienne photo ne reste attachée à un nouveau parrain.
const replaceParrains = (rows) => {
  const old = db.prepare("SELECT photo FROM parrains").all();
  db.exec("BEGIN");
  try {
    db.exec("DELETE FROM parrains; DELETE FROM resultats; CREATE TABLE IF NOT EXISTS table_rooms (code TEXT PRIMARY KEY, state TEXT NOT NULL); DELETE FROM table_rooms;");
    db.exec("DELETE FROM sqlite_sequence WHERE name = 'parrains'");
    rows.forEach((p, i) => insertParrain({ ...p, Id: i + 1 }));
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  old.forEach((r) => removePhotoFile(r.photo));
};

const addParrains = (rows) => {
  let next = Math.max(0, ...getParrains().map((p) => parseInt(p.Id, 10) || 0)) + 1;
  db.exec("BEGIN");
  try {
    rows.forEach((p) => insertParrain({ ...p, Id: next++ }));
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
};

const updateParrain = (Id, p) =>
  db.prepare("UPDATE parrains SET Nom_Prenoms = ?, Contact = ?, Chambre = ?, sexe = ?, classe = ? WHERE Id = ?")
    .run(p.Nom_Prenoms, p.Contact, p.Chambre, p.sexe, p.classe, String(Id)).changes > 0;

const deleteParrain = (Id) => {
  const row = db.prepare("SELECT photo FROM parrains WHERE Id = ?").get(String(Id));
  if (!row) return false;
  db.prepare("DELETE FROM parrains WHERE Id = ?").run(String(Id));
  removePhotoFile(row.photo);
  return true;
};

// Associe (ou retire, avec file = null) la photo d'un parrain ; l'ancien fichier est supprimé.
const setPhoto = (Id, file) => {
  const row = db.prepare("SELECT photo FROM parrains WHERE Id = ?").get(String(Id));
  if (!row) return false;
  db.prepare("UPDATE parrains SET photo = ? WHERE Id = ?").run(file, String(Id));
  removePhotoFile(row.photo);
  return true;
};

module.exports = {
  db,
  photosDir,
  replaceParrains,
  addParrains,
  updateParrain,
  deleteParrain,
  setPhoto,
  getParrains,
  getResultats,
  getGroups,
  getGroup,
  upsertGroup,
  upsertResultat,
  clearResultats,
  clearGroups,
  isClassicLaunched,
  getActiveGame,
  setActiveGame,
  GAMES,
  setClassicLaunched,
  setGroupParrains,
  insertParrain,
};
