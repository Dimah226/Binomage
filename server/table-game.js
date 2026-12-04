// Moteur du mode multijoueur. Les positions et les choix privés restent sur le serveur.
const { randomInt, randomUUID } = require("node:crypto");
const avatars = require("../src/avatars.json");

const ICONS = ["moon", "sun", "planet", "rocket", "star", "ghost", "leaf", "crown", "heart", "bell", "cat", "diamond"];
const POWERS = ["swap", "shuffle", "steal", "shield", "skip", "again"];
const DURATION = { preview: 2600, decision: 13000, result: 4500 };
const PAIRS_PER_BOARD = 6;
const ROUND_DURATIONS = [2, 3, 5].map(minutes => minutes * 60_000);
const COUNTDOWN = 4000;   // décompte 3-2-1 avant le premier coup
const REVEAL_MS = 9000;   // durée d'un binôme à l'écran pendant la finale
const CLASSES = ["Eco", "Math"];
const AVATARS = new Set(avatars.map(({ id }) => id));

function check(condition, message) {
  if (!condition) throw Object.assign(new Error(message), { status: 400 });
}
function shuffled(items) {
  const list = [...items];
  for (let i = list.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}
function phase(table, name, now) {
  table.phase = name;
  table.until = DURATION[name] ? now + DURATION[name] : null;
}
function room(code) {
  return { code, status: "lobby", revision: 0, players: [], tables: [], created: Date.now() };
}
function join(game, secret, rawName, classe, avatar = null) {
  const existing = game.players.find(p => p.secret === secret);
  if (existing) return existing;
  check(game.status === "lobby", "Cette partie a déjà commencé.");
  const name = typeof rawName === "string" ? rawName.trim() : "";
  check(name.length > 0 && name.length <= 30, "Choisissez un prénom de 1 à 30 caractères.");
  check(!game.players.some(p => p.name.toLocaleLowerCase() === name.toLocaleLowerCase()), "Prénom déjà utilisé. Ajoutez une initiale.");
  check(classe === undefined || CLASSES.includes(classe), "Choisissez votre classe : Eco ou Math.");
  check(avatar === null || AVATARS.has(avatar), "Choisissez un avatar de la liste.");
  const p = { id: randomUUID(), secret, name, classe, avatar, mentor: null, bag: [], pending: null, note: "" };
  game.players.push(p);
  return p;
}
function offerPower(p) {
  const power = POWERS[randomInt(POWERS.length)];
  if (p.bag.length < 2) p.bag.push(power);
  else p.pending = power;
  return power;
}
function members(game, table) {
  return table.ids.map(id => game.players.find(p => p.id === id));
}
function deal(table) {
  // Réintroduit les places non gagnées et conserve une partie des places pour les manches suivantes.
  const carry = (table.pairs || []).filter(p => !p.gone && p.mentor).map(p => p.mentor);
  const roundsLeft = table.roundCount - table.round + 1;
  // Garde une place pour une paire bonus et une pour une paire vide.
  const freshCount = Math.min(PAIRS_PER_BOARD - 2 - carry.length, Math.ceil(table.reserve.length / roundsLeft));
  const fresh = table.reserve.splice(0, freshCount);
  const mentors = shuffled([...carry, ...fresh]);
  const icons = shuffled(ICONS);
  table.pairs = Array.from({ length: PAIRS_PER_BOARD }, (_, i) => ({
    icon: icons[i], mentor: mentors[i] || null,
    kind: i < mentors.length ? "mentor" : i % 2 === mentors.length % 2 ? "bonus" : "empty",
    gone: false,
  }));
  table.deck = shuffled(table.pairs.flatMap((_, i) => [i, i]));
}
function startTurn(game, table, now, preview = false) {
  table.turn++;
  Object.assign(table, { first: null, votes: {}, used: [], skips: [], doubles: [], chooser: null, events: [], fx: [], revealed: [], result: "" });
  for (const p of members(game, table)) { p.note = ""; p.pending = null; }
  phase(table, preview ? "preview" : "open", now);
}
function startRound(game, table, now) {
  table.round++;
  table.roundEndsAt = now + ROUND_DURATIONS[randomInt(ROUND_DURATIONS.length)];
  deal(table);
  startTurn(game, table, now, true);
}
function nextTurn(game, table, now) {
  if (now < table.roundEndsAt) {
    // Si tout a été trouvé, les cases redeviennent jouables sans redistribuer de parrains.
    if (table.pairs.every(p => p.gone)) {
      table.pairs = table.pairs.map(({ icon }, i) => ({
        icon, mentor: null, kind: i % 2 === 0 ? "bonus" : "empty", gone: false,
      }));
    }
    startTurn(game, table, now);
    return;
  }

  if (table.round < table.roundCount) {
    startRound(game, table, now);
    return;
  }

  const free = shuffled([...table.reserve, ...table.pairs.filter(p => p.mentor && !p.gone).map(p => p.mentor)]);
  for (const p of members(game, table)) {
    if (!p.mentor) p.mentor = free.pop();
    p.pending = null;
  }
  phase(table, "done", now);
  if (game.tables.every(t => t.phase === "done")) game.status = "done";
}
// Les places sont tirées au hasard selon le nombre de filleuls de chaque classe :
// s'il y en a au moins autant que de parrains, chaque parrain en a au moins un ; sinon certains n'en auront pas.
function start(game, mentors, now = Date.now()) {
  check(game.status === "lobby", "Cette partie a déjà commencé.");
  check(game.players.length >= 2, "Il faut au moins deux joueurs.");
  const tables = [];
  for (const classe of [...new Set(game.players.map(p => p.classe || ""))]) {
    const group = game.players.filter(p => (p.classe || "") === classe);
    const ids = mentors.filter(m => (m.classe || "") === classe).map(m => m.Id);
    check(ids.length > 0, "Aucun parrain" + (classe ? " en " + classe : "") + ".");
    const places = [];
    while (places.length < group.length) places.push(...shuffled(ids));
    const selected = shuffled(places.slice(0, group.length));
    const people = shuffled(group);
    const count = Math.ceil(people.length / 6);
    for (let i = 0; i < count; i++) {
      const ids = people.filter((_, j) => j % count === i).map(p => p.id);
      tables.push({ ids, classe, round: 0, roundCount: randomInt(1, 3), turn: -1, reserve: selected.splice(0, ids.length) });
    }
  }
  game.tables = tables;
  game.startAt = null;
  for (const p of game.players) offerPower(p);
  game.status = "playing";
  for (const t of game.tables) Object.assign(t, { phase: "briefing", turn: -1, until: 0, startAt: null, ready: [], events: [], fx: [], result: "" });
}
function available(t, pos) {
  return Number.isInteger(pos) && pos >= 0 && pos < t.deck.length && !t.pairs[t.deck[pos]].gone;
}
function open(t, pos, now) {
  check(available(t, pos), "Carte indisponible.");
  t.first = pos;
  t.fx.push({ kind: "open", by: t.ids[t.turn % t.ids.length] });
  phase(t, "powers", now);
}
function choose(game, t, keep, now) {
  const p = game.players.find(person => person.id === t.chooser);
  const pair = t.pairs[t.deck[t.first]];
  if (keep) {
    offerPower(p);
    p.note = "Binôme gardé. Vous recevez un bonus.";
  } else {
    [p.mentor, pair.mentor] = [pair.mentor, p.mentor];
    p.note = "Échange effectué. Votre ancien binôme est désormais sous cette paire.";
  }
  t.fx.push({ kind: keep ? "keep" : "exchange", by: p.id });
  t.chooser = null;
  phase(t, "result", now);
}
function resolve(game, t, now) {
  const pairIndex = t.deck[t.first];
  const pair = t.pairs[pairIndex];
  const correct = shuffled(members(game, t).filter(p => (t.votes[p.id] || []).some(pos => t.deck[pos] === pairIndex)));
  phase(t, "result", now);
  if (!correct.length) {
    t.result = "Personne n’a trouvé la paire.";
    t.fx.push({ kind: "miss" });
    return;
  }
  t.revealed = t.deck.flatMap((v, i) => v === pairIndex ? [i] : []);
  if (pair.kind === "empty") {
    pair.gone = true;
    t.result = "Paire vide. Deux cases libérées.";
    t.fx.push({ kind: "empty" });
  } else if (pair.kind === "bonus") {
    pair.gone = true;
    correct.forEach(p => { offerPower(p); p.note = "Vous avez gagné un bonus."; });
    t.result = "Paire bonus découverte !";
    t.fx.push({ kind: "bonus" });
  } else {
    const winner = correct.find(p => !p.mentor);
    if (winner) {
      winner.mentor = pair.mentor;
      pair.gone = true;
      winner.note = "Binôme trouvé ! Il reste sous scellés jusqu'à la finale.";
      t.result = winner.name + " a trouvé son binôme.";
      t.fx.push({ kind: "found", by: winner.id });
      for (const p of correct.filter(p => p.id !== winner.id)) { offerPower(p); p.note = "Bonne réponse ! Bonus gagné."; }
    } else {
      t.chooser = correct[0].id;
      correct.slice(1).forEach(p => { offerPower(p); p.note = "Bonne réponse ! Bonus gagné."; });
      t.result = correct[0].name + " peut garder ou échanger son binôme.";
      t.fx.push({ kind: "decision", by: correct[0].id });
      phase(t, "decision", now);
    }
  }
}
function votesNeeded(t, id, hiddenCount) {
  return t.skips.includes(id) ? 0 : Math.min(hiddenCount, t.doubles.includes(id) ? 2 : 1);
}
function finishVotes(game, t, now) {
  const hiddenCount = t.deck.filter((_, i) => i !== t.first && available(t, i)).length;
  if (t.ids.every(id => (t.votes[id] || []).length >= votesNeeded(t, id, hiddenCount))) resolve(game, t, now);
}
function usePower(game, t, p, a) {
  const power = p.bag[a.slot];
  check(Number.isInteger(a.slot) && power && power === a.power && power !== "shield", "Votre inventaire a changé.");
  const hidden = t.deck.flatMap((_, pos) => available(t, pos) && pos !== t.first ? [pos] : []);
  let event, fxKind = power, fxTarget = null;
  if (power === "swap") {
    check(hidden.includes(a.from) && hidden.includes(a.to) && a.from !== a.to, "Choisissez deux cartes cachées différentes.");
    [t.deck[a.from], t.deck[a.to]] = [t.deck[a.to], t.deck[a.from]];
    event = " a permuté deux cartes.";
  } else if (power === "shuffle") {
    const values = shuffled(hidden.map(pos => t.deck[pos]));
    hidden.forEach((pos, i) => { t.deck[pos] = values[i]; });
    event = " a mélangé le plateau.";
  } else if (power === "again") {
    t.doubles.push(p.id);
    event = " pourra proposer deux cartes.";
  } else {
    const target = members(game, t).find(other => other.id === a.target && other !== p);
    check(target, "Choisissez un autre joueur de votre table.");
    check(power !== "steal" || target.bag.length, "Cet inventaire est vide.");
    check(power !== "skip" || !t.skips.includes(target.id), "Ce joueur passe déjà son tour.");
    const shield = target.bag.indexOf("shield");
    fxTarget = target.id;
    if (shield >= 0) {
      fxKind = "shielded";
      target.bag.splice(shield, 1);
      event = " a déclenché le bouclier de " + target.name + ".";
    } else if (power === "steal") {
      const [stolen] = target.bag.splice(randomInt(target.bag.length), 1);
      p.bag.push(stolen);
      event = " a volé un bonus à " + target.name + ".";
    } else {
      t.skips.push(target.id);
      event = " fait passer le tour de " + target.name + ".";
    }
  }
  p.bag.splice(a.slot, 1);
  t.events.push(p.name + event);
  t.fx.push({ kind: fxKind, by: p.id, target: fxTarget });
}
function action(game, p, a, now = Date.now()) {
  const t = game.tables.find(t => t.ids.includes(p.id));
  check(t && t.turn === a.turn && t.phase === a.phase && t.phase !== "done", "Le tour a changé.");
  if (a.type === "ready") {
    check(t.phase === "briefing" && !t.ready.includes(p.id), "Tu es déjà prêt ou le briefing est terminé.");
    t.ready.push(p.id);
    if (t.ids.every(id => t.ready.includes(id))) {
      t.startAt = now + COUNTDOWN;
      game.startAt = game.startAt === null ? t.startAt : Math.min(game.startAt, t.startAt);
      // Une salle chargée depuis l’ancienne version peut encore être au briefing.
      t.round ??= 0;
      t.roundCount ??= randomInt(1, 3);
      startRound(game, t, t.startAt);
    }
  } else if (a.type === "inventory") {
    check(p.pending && Number.isInteger(a.slot) && [-1, 0, 1].includes(a.slot), "Aucun bonus en attente.");
    if (a.slot !== -1) p.bag[a.slot] = p.pending;
    p.pending = null;
  } else if (a.type === "open") {
    check(t.phase === "open" && t.ids[t.turn % t.ids.length] === p.id, "Ce n’est pas votre ouverture.");
    open(t, a.pos, now);
  } else if (a.type === "power" || a.type === "pass-power") {
    check(t.phase === "powers", "La phase des pouvoirs est terminée.");
    check(!t.used.includes(p.id), "Ton choix de pouvoir est déjà enregistré.");
    if (a.type === "power") usePower(game, t, p, a);
    t.used.push(p.id);
    if (t.used.length === t.ids.length) {
      phase(t, "vote", now);
      finishVotes(game, t, now);
    }
  } else if (a.type === "vote") {
    check(t.phase === "vote" && !t.skips.includes(p.id), "Vote indisponible.");
    const votes = t.votes[p.id] || [];
    check(votes.length < (t.doubles.includes(p.id) ? 2 : 1) && !votes.includes(a.pos), "Choix déjà enregistré.");
    check(available(t, a.pos) && a.pos !== t.first, "Choisissez une carte cachée.");
    t.votes[p.id] = [...votes, a.pos];
    finishVotes(game, t, now);
  } else if (a.type === "decision") {
    check(t.phase === "decision" && t.chooser === p.id && typeof a.keep === "boolean", "Ce choix ne vous appartient pas.");
    choose(game, t, a.keep, now);
  } else check(false, "Action inconnue.");
}
function tick(game, now = Date.now()) {
  let changed = false;
  for (const t of game.tables) {
    if (t.phase === "done" || t.phase === "briefing") continue;
    if (!t.roundEndsAt) {
      // Reprise d'une ancienne salle en cours : on prolonge son plateau actuel en dernière manche.
      t.round = 1;
      t.roundCount = 1;
      t.roundEndsAt = Math.max(now, t.startAt || 0) + ROUND_DURATIONS[randomInt(ROUND_DURATIONS.length)];
      changed = true;
    }
    // L’ouverture, les pouvoirs et le vote attendent les joueurs, même après l’échéance de la manche.
    if (!DURATION[t.phase] || now < t.until) continue;
    changed = true;
    if (t.phase === "preview") phase(t, "open", now);
    else if (t.phase === "decision") choose(game, t, true, now);
    else nextTurn(game, t, now);
  }
  const f = game.finale;
  if (f && !f.paused && f.shown < f.order.length && now >= f.until) {
    f.shown++;
    f.until = now + REVEAL_MS;
    changed = true;
  }
  return changed;
}
function view(game, player, admin = false, now = Date.now()) {
  const f = game.finale;
  const finale = f ? { shown: f.shown, total: f.order.length, paused: f.paused, complete: f.shown >= f.order.length, all: !!f.all,
    until: f.until, ...(admin ? { order: f.order } : {}) } : null;
  const roster = game.players.map(p => ({ id: p.id, name: p.name, classe: p.classe || null, avatar: p.avatar ?? null, found: !!p.mentor,
    ...(admin && p.mentor ? { mentor: p.mentor } : {}) }));
  const base = { code: game.code, status: game.status, revision: game.revision, roster, startAt: game.startAt || null, finale };
  if (admin) return { ...base, tables: game.tables.map((t, i) => ({ ids: t.ids, classe: t.classe || null, turn: t.turn, round: t.round, phase: t.phase,
    readyCount: t.ready?.length || 0, total: t.ids.length, number: i + 1, result: t.result, events: t.events || [], fx: t.fx || [] })) };
  const t = game.tables.find(t => t.ids.includes(player.id));
  const me = { id: player.id, name: player.name, classe: player.classe || null, avatar: player.avatar ?? null, bag: player.bag, pending: player.pending,
    note: player.note, found: !!player.mentor, revealed: !!f && f.order.indexOf(player.id) < f.shown };
  if (!t) return { ...base, me };
  if (t.phase === "briefing") return { ...base, startAt: null, me, briefing: {
    number: game.tables.indexOf(t) + 1, classe: t.classe || null, readyIds: t.ready,
    players: t.ids.map(id => { const p = game.players.find(person => person.id === id); return { id, name: p.name, avatar: p.avatar ?? null, ready: t.ready.includes(id) }; }),
  } };
  const after = ["result","decision","done"].includes(t.phase);
  const votes = t.votes[player.id] || [];
  return { ...base, startAt: t.startAt || null, me, table: {
    number: game.tables.indexOf(t) + 1, classe: t.classe || null, ids: t.ids, opener: t.ids[t.turn % t.ids.length],
    turn: t.turn, round: t.round, phase: t.phase, until: DURATION[t.phase] ? t.until : null, dur: DURATION[t.phase] || 0, events: t.events, fx: t.fx, result: t.result, first: t.first,
    skipped: t.skips.includes(player.id), used: t.used.includes(player.id), doubled: t.doubles.includes(player.id),
    choose: t.phase === "decision" && t.chooser === player.id, votes,
    cards: t.deck.map((index, i) => {
      const pair = t.pairs[index];
      const visible = t.phase === "preview" && now >= (t.startAt || game.startAt || 0);
      const shown = visible || i === t.first || (after && (t.revealed.includes(i) || votes.includes(i)));
      return { gone: pair.gone, icon: shown ? pair.icon : null, selected: votes.includes(i) };
    }),
  } };
}
// ---- Finale et gestion de la salle (animateur) ----
function reveal(game, now = Date.now()) {
  check(game.status === "done", "Toutes les tables doivent avoir terminé.");
  check(!game.finale, "La révélation est déjà lancée.");
  game.finale = { order: shuffled(game.players.map(p => p.id)), shown: 1, until: now + REVEAL_MS, paused: false };
}
function finale(game, kind, now = Date.now()) {
  const f = game.finale;
  check(f, "La révélation n'a pas commencé.");
  if (kind === "next") {
    if (f.shown < f.order.length) { f.shown++; f.until = now + REVEAL_MS; }
  } else if (kind === "all") { f.shown = f.order.length; f.all = true; }
  else if (kind === "pause") { f.paused = !f.paused; if (!f.paused) f.until = now + REVEAL_MS; }
  else check(false, "Commande inconnue.");
}
function kick(game, id) {
  check(game.status === "lobby", "La partie a déjà commencé.");
  game.players = game.players.filter(p => p.id !== id);
}
module.exports = { room, join, start, action, tick, view, check, reveal, finale, kick };

