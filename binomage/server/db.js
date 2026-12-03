// Base de données locale (SQLite) : un seul fichier dans data/binomage.db
const { DatabaseSync } = require("node:sqlite");
const fs = require("fs");
const path = require("path");

const dataDir = process.env.DATA_DIR || path.join(__dirname, "..", "data");
fs.mkdirSync(dataDir, { recursive: true });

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
    IdParrain TEXT NOT NULL UNIQUE,
    nFilleule TEXT
  );
  CREATE TABLE IF NOT EXISTS player_groups (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    groupNumber TEXT NOT NULL,
    classe TEXT,
    players TEXT NOT NULL
  );
`);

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
  db.prepare(
    `INSERT INTO resultats (IdParrain, nFilleule) VALUES (?, ?)
     ON CONFLICT(IdParrain) DO UPDATE SET nFilleule = excluded.nFilleule`
  ).run(IdParrain, nFilleule);
};

const clearResultats = () => db.exec("DELETE FROM resultats");
const clearGroups = () => db.exec("DELETE FROM player_groups");

const insertParrain = (p) =>
  db
    .prepare(
      `INSERT OR REPLACE INTO parrains (Id, codeI, Nom_Prenoms, Contact, Chambre, sexe, classe)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(String(p.Id), p.codeI, p.Nom_Prenoms, p.Contact, p.Chambre, p.sexe, p.classe);

module.exports = {
  db,
  getParrains,
  getResultats,
  getGroups,
  getGroup,
  upsertGroup,
  upsertResultat,
  clearResultats,
  clearGroups,
  insertParrain,
};
