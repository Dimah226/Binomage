const test = require("node:test");
const assert = require("node:assert/strict");
const engine = require("./table-game");

function fixture(count = 4, mentorCount = count, roundCount) {
  const room = engine.room("123456");
  for (let i = 0; i < count; i++) engine.join(room, "token-" + i, "Joueur " + i);
  const mentors = Array.from({ length: mentorCount }, (_, i) => ({ Id: String(i + 1) }));
  engine.start(room, mentors, 1000);
  if (roundCount !== undefined) for (const table of room.tables) table.roundCount = roundCount;
  for (const table of room.tables) for (const id of table.ids) {
    const player = room.players.find(p => p.id === id);
    engine.action(room, player, { turn: -1, phase: "briefing", type: "ready" }, 1000);
  }
  return { room, table: room.tables[0], players: room.players, now: 1000 };
}
function doAction(f, player, data) {
  engine.action(f.room, player, { turn: f.table.turn, phase: f.table.phase, ...data }, f.now);
}
function advance(f) {
  assert.ok(Number.isFinite(f.table.until), "Seule une phase chronométrée avance avec le temps");
  f.now = f.table.until;
  engine.tick(f.room, f.now);
}
function opening(f, kind = "mentor") {
  const t = f.table;
  if (t.phase === "preview") advance(f);
  const first = t.deck.findIndex(i => !t.pairs[i].gone && t.pairs[i].kind === kind);
  assert.ok(first >= 0);
  const second = t.deck.findIndex((v,i) => v === t.deck[first] && i !== first);
  const opener = f.players.find(p => p.id === t.ids[t.turn % t.ids.length]);
  doAction(f, opener, { type: "open", pos: first });
  return { first, second, pair: t.pairs[t.deck[first]] };
}
function passPowers(f) {
  for (const p of f.players.filter(p => !f.table.used.includes(p.id))) doAction(f, p, { type: "pass-power" });
}
function answer(f, correct) {
  passPowers(f);
  const t = f.table;
  const wrong = t.deck.findIndex(i => i !== t.deck[t.first] && !t.pairs[i].gone);
  for (const p of f.players) {
    const pos = correct.players.includes(p) || wrong === -1 ? correct.second : wrong;
    doAction(f, p, { type: "vote", pos });
  }
}
function finishGame(game) {
  for (let i = 0; i < 12 && game.status !== "done"; i++) {
    game = JSON.parse(JSON.stringify(game));
    const now = Math.max(...game.tables.flatMap(t => [t.until ?? 0, t.roundEndsAt]));
    engine.tick(game, now);
    for (const table of game.tables.filter(t => t.phase === "open")) {
      const players = game.players.filter(p => table.ids.includes(p.id));
      const f = { room: game, table, players, now };
      const { second } = opening(f);
      answer(f, { players: [], second });
    }
  }
  assert.equal(game.status, "done");
  return game;
}
test("l’avatar choisi est visible à la reprise d’une salle, y compris avec d’anciens joueurs", () => {
  const game = engine.room("123456");
  const first = engine.join(game, "token-1", "Aya", "Eco", "renard");
  const legacy = engine.join(game, "token-2", "Sami", "Eco");
  delete legacy.avatar;
  const saved = JSON.parse(JSON.stringify(game));
  const resumed = engine.join(saved, "token-1", "Aya", "Eco", "robot");
  assert.equal(resumed.id, first.id);
  assert.equal(engine.view(saved, resumed).me.avatar, "renard");
  assert.deepEqual(engine.view(saved, null, true).roster.map(p => p.avatar), ["renard", null]);
  assert.throws(() => engine.join(saved, "token-3", "Inès", "Eco", "inconnu"), /avatar/);
  assert.equal(saved.players.length, 2);
});
test("23 filleuls pour 20 parrains : chacun en a au moins un, trois en ont deux", () => {
  const f = fixture(23,20);
  assert.deepEqual(f.room.tables.map(t=>t.ids.length),[6,6,6,5]);
  const game = finishGame(f.room);
  assert.equal(game.status,"done");
  assert.ok(game.tables.every(t => t.round === t.roundCount && [1, 2].includes(t.roundCount)));
  const ids = game.players.map(p=>p.mentor);
  assert.equal(new Set(ids).size,20);
  assert.equal(Object.values(ids.reduce((m,id)=>({...m,[id]:(m[id]||0)+1}),{})).filter(n=>n===2).length,3);
  assert.ok(ids.every(Boolean));
});
test("sans parrain, la salle reste en attente", () => {
  const game = engine.room("456789");
  engine.join(game,"a","A"); engine.join(game,"b","B");
  assert.throws(()=>engine.start(game,[]),/parrain/);
  assert.equal(game.status,"lobby");
});
test("le briefing montre les pouvoirs et chaque table démarre seulement quand tous sont prêts", () => {
  const game = engine.room("777888");
  const a = engine.join(game, "a", "A", "Eco", "hibou");
  const b = engine.join(game, "b", "B", "Eco", "renard");
  engine.start(game, [{ Id: "1", classe: "Eco" }], 1000);
  const state = engine.view(game, a, false, 1000);
  assert.equal(state.briefing.players.length, 2);
  assert.equal(state.briefing.players[0].ready, false);
  assert.ok(a.bag.length > 0);
  assert.equal(state.table, undefined);
  assert.equal(engine.tick(game, 999999), false);
  engine.action(game, a, { turn: -1, phase: "briefing", type: "ready" }, 2000);
  assert.equal(engine.view(game, a).briefing.players.filter(p => p.ready).length, 1);
  assert.throws(() => engine.action(game, a, { turn: -1, phase: "briefing", type: "ready" }, 2001), /tour a changé|déjà prêt/);
  assert.equal(game.tables[0].phase, "briefing");
  engine.action(game, b, { turn: -1, phase: "briefing", type: "ready" }, 3000);
  assert.equal(game.tables[0].phase, "preview");
  assert.equal(game.tables[0].turn, 0);
  assert.equal(game.tables[0].startAt, 7000);
});
test("chaque table démarre indépendamment quand ses joueurs sont tous prêts", () => {
  const game = engine.room("888999");
  for (let i = 0; i < 7; i++) engine.join(game, "p" + i, "P" + i, "Eco");
  engine.start(game, [{ Id: "1", classe: "Eco" }], 1000);
  const [full, solo] = game.tables;
  assert.equal(full.ids.length, 4);
  for (const id of full.ids.slice(0, -1)) engine.action(game, game.players.find(p => p.id === id), { turn: -1, phase: "briefing", type: "ready" }, 2000);
  assert.equal(full.phase, "briefing");
  engine.action(game, game.players.find(p => p.id === full.ids.at(-1)), { turn: -1, phase: "briefing", type: "ready" }, 2000);
  assert.equal(full.phase, "preview");
  assert.equal(solo.phase, "briefing");
  for (const id of solo.ids.slice(0, -1)) engine.action(game, game.players.find(p => p.id === id), { turn: -1, phase: "briefing", type: "ready" }, 3000);
  assert.equal(solo.phase, "briefing");
  engine.action(game, game.players.find(p => p.id === solo.ids.at(-1)), { turn: -1, phase: "briefing", type: "ready" }, 3000);
  assert.equal(solo.phase, "preview");
});
test("égalité : une seule attribution, priorité au joueur encore sans binôme", () => {
  const f=fixture();
  let match=opening(f);
  answer(f,{players:[f.players[0]],second:match.second});
  const firstMentor = f.players[0].mentor;
  assert.ok(firstMentor);
  advance(f);
  match=opening(f);
  answer(f,{players:[f.players[0],f.players[1]],second:match.second});
  assert.equal(f.players[0].mentor,firstMentor);
  assert.equal(f.players[1].mentor,match.pair.mentor);
  assert.equal(f.players[0].bag.length,2);
  assert.equal(f.table.chooser,null);
});
for (const decision of ["keep","swap","timeout"]) {
  test("deuxième paire individuelle : " + decision, () => {
    const f=fixture();
    const p=f.players[0];
    const one=opening(f);
    answer(f,{players:[p],second:one.second});
    const old=p.mentor;
    advance(f);
    const two=opening(f);
    const fresh=two.pair.mentor;
    answer(f,{players:[p],second:two.second});
    assert.equal(f.table.phase,"decision");
    assert.equal(engine.view(f.room,p).table.choose,true);
    assert.equal(engine.view(f.room,f.players[1]).table.choose,false);
    if (decision==="timeout") advance(f);
    else doAction(f,p,{type:"decision",keep:decision==="keep"});
    assert.equal(f.table.phase,"result");
    assert.equal(p.mentor,decision==="swap"?fresh:old);
    assert.equal(two.pair.mentor,decision==="swap"?old:fresh);
    assert.equal(two.pair.gone,false);
    assert.equal(p.bag.length,decision==="swap"?1:2);
  });
}
test("permute deux cases secrètement, la mauvaise carte est visible uniquement du votant",()=>{
  const f=fixture();
  const {first,second}=opening(f);
  const p=f.players[0];
  p.bag=["swap"];
  const wrong=f.table.deck.findIndex((v,i)=>i!==first && i!==second);
  doAction(f,p,{type:"power",slot:0,power:"swap",from:second,to:wrong});
  passPowers(f);
  doAction(f,p,{type:"vote",pos:second});
  const otherWrong = f.table.deck.findIndex((pair, pos) => pos !== second && pair !== f.table.deck[first]);
  for (const player of f.players.slice(1)) doAction(f, player, { type: "vote", pos: otherWrong });
  assert.ok(engine.view(f.room,p).table.cards[second].icon);
  assert.equal(engine.view(f.room,f.players[1]).table.cards[second].icon,null);
  assert.ok(!engine.view(f.room,p).roster.some(person=>"secret" in person));
});
test("bouclier, vol, saut de tour, double vote et mélange",()=>{
  const f=fixture(6,6,1);
  const [a,b,c,d,e,g]=f.players;
  assert.ok(f.table.pairs.some(p => p.kind === "empty"));
  const {first}=opening(f,"bonus");
  const power=(p,key,target)=>{p.bag=[key]; doAction(f,p,{type:"power",slot:0,power:key,target:target?.id});};
  b.bag=["shield","shuffle"];
  power(a,"skip",b); assert.deepEqual(b.bag,["shuffle"]);
  power(c,"steal",b); assert.deepEqual(c.bag,["shuffle"]); assert.deepEqual(b.bag,[]);
  power(d,"skip",a); assert.ok(f.table.skips.includes(a.id));
  power(e,"again");
  const before=[...f.table.deck];
  power(g,"shuffle");
  assert.equal(f.table.deck[first],before[first]);
  assert.deepEqual([...f.table.deck].sort(),before.sort());
  passPowers(f);
  assert.throws(()=>doAction(f,a,{type:"vote",pos:1}),/indisponible/);
  const positions=f.table.deck.flatMap((v,i)=>i===first?[]:[i]);
  doAction(f,e,{type:"vote",pos:positions[0]});
  doAction(f,e,{type:"vote",pos:positions[1]});
  assert.equal(f.table.votes[e.id].length,2);
});
test("paire bonus avec inventaire plein : choix du pouvoir à remplacer",()=>{
  const f=fixture();
  const p=f.players[0]; p.bag=["swap","skip"];
  const {second}=opening(f,"bonus");
  answer(f,{players:[p],second});
  const pending=p.pending; assert.ok(pending);
  doAction(f,p,{type:"inventory",slot:0});
  assert.deepEqual(p.bag,[pending,"skip"]);
  assert.equal(p.pending,null);
});

test("les tables sont séparées par classe et chaque filleul reçoit un parrain de sa classe", () => {
  const room = engine.room("111222");
  ["Awa","Bao","Cyr","Dia"].forEach((n, i) => engine.join(room, "t" + i, n, i < 2 ? "Eco" : "Math"));
  const mentors = [
    { Id: "1", classe: "Eco" }, { Id: "2", classe: "Eco" }, { Id: "3", classe: "Math" }, { Id: "4", classe: "Math" },
  ];
  engine.start(room, mentors, 1000);
  for (const table of room.tables) for (const id of table.ids) {
    engine.action(room, room.players.find(p => p.id === id), { turn: -1, phase: "briefing", type: "ready" }, 1000);
  }
  assert.equal(room.tables.length, 2);
  assert.deepEqual(room.tables.map(t => t.classe).sort(), ["Eco", "Math"]);
  const game = finishGame(room);
  assert.equal(game.status, "done");
  for (const p of game.players) {
    const ok = p.classe === "Eco" ? ["1", "2"] : ["3", "4"];
    assert.ok(ok.includes(p.mentor), p.name + " a reçu " + p.mentor);
  }
});

test("une classe sans parrain bloque le départ avec un message clair", () => {
  const room = engine.room("333444");
  engine.join(room, "a", "A", "Eco"); engine.join(room, "b", "B", "Eco"); engine.join(room, "c", "C", "Math");
  assert.throws(() => engine.start(room, [{ Id: "2", classe: "Math" }]), /Eco/);
  assert.equal(room.status, "lobby");
  assert.throws(() => engine.join(room, "d", "D", "Autre"), /classe/);
});

test("le binôme reste caché jusqu'à la finale puis se révèle dans l'ordre", () => {
  const f = fixture();
  const game = finishGame(f.room);
  const p = game.players[0];
  const before = engine.view(game, p);
  assert.equal(before.me.found, true);
  assert.equal("mentor" in before.me, false);
  assert.equal(before.me.revealed, false);
  assert.throws(() => engine.finale(game, "next"), /pas commencé/);
  engine.reveal(game, 5000);
  assert.equal(game.finale.shown, 1);
  assert.throws(() => engine.reveal(game, 5001), /déjà/);
  engine.tick(game, 5000 + 9000);
  assert.equal(game.finale.shown, 2);
  engine.finale(game, "pause", 20000);
  engine.tick(game, 99999);
  assert.equal(game.finale.shown, 2);
  engine.finale(game, "all", 30000);
  assert.equal(engine.view(game, p).finale.complete, true);
  assert.ok(game.players.every(q => engine.view(game, q).me.revealed));
});

test("les cartes restent cachées pendant le décompte de départ", () => {
  const f = fixture();
  const p = f.players[0];
  assert.ok(engine.view(f.room, p, false, 1000).table.cards.every(c => c.icon === null));
  assert.ok(engine.view(f.room, p, false, f.room.startAt + 1).table.cards.some(c => c.icon));
});

test("une table peut jouer plus de douze coups dans la première manche", () => {
  const f = fixture(2);
  const { table } = f;
  assert.ok([2, 3, 5].includes((table.roundEndsAt - table.startAt) / 60_000));
  table.roundEndsAt = table.startAt + 180_000;
  advance(f);
  for (let turn = 0; turn < 13; turn++) {
    const { second } = opening(f);
    answer(f, { players: [], second });
    advance(f);
  }
  assert.equal(table.turn, 13);
  assert.equal(table.round, 1);
  assert.equal(table.phase, "open");
});

test("à l'échéance, une seconde manche éventuelle recharge la table puis la termine", () => {
  const f = fixture();
  const { table, room } = f;
  table.roundCount = 2;
  const match = opening(f);
  answer(f, { players: [f.players[0]], second: match.second });
  const won = f.players[0].mentor;
  const remaining = [...table.reserve, ...table.pairs.filter(p => p.mentor && !p.gone).map(p => p.mentor)].sort();
  const firstDeadline = table.roundEndsAt;
  engine.tick(room, firstDeadline);
  assert.equal(table.round, 2);
  assert.equal(table.phase, "preview");
  assert.ok([2, 3, 5].includes((table.roundEndsAt - firstDeadline) / 60_000));
  assert.deepEqual(table.pairs.filter(p => p.mentor).map(p => p.mentor).sort(), remaining);
  assert.equal(f.players[0].mentor, won);
  const secondMatch = opening(f);
  f.now = table.roundEndsAt;
  answer(f, { players: [], second: secondMatch.second });
  advance(f);
  assert.equal(room.status, "done");
  assert.equal(table.round, 2);
  assert.ok(f.players.every(p => p.mentor));
});

test("l’ouverture, les pouvoirs et le vote attendent les joueurs sans chrono", () => {
  const f = fixture(2, 2, 1);
  const { room, table, players } = f;
  const [a, b] = players;
  advance(f);
  f.now = table.roundEndsAt + 60_000;
  engine.tick(room, f.now);
  assert.equal(table.phase, "open");
  assert.equal(engine.view(room, a).table.until, null);
  const match = opening(f);
  doAction(f, a, { type: "pass-power" });
  assert.throws(() => doAction(f, a, { type: "pass-power" }), /déjà enregistré/);
  f.now += 60_000;
  engine.tick(room, f.now);
  assert.equal(table.phase, "powers");
  assert.equal(engine.view(room, b).table.dur, 0);
  b.bag = ["again"];
  doAction(f, b, { type: "power", slot: 0, power: "again" });
  assert.equal(table.phase, "vote");
  doAction(f, a, { type: "vote", pos: match.second });
  doAction(f, b, { type: "vote", pos: match.second });
  f.now += 60_000;
  engine.tick(room, f.now);
  assert.equal(table.phase, "vote");
  const other = table.deck.findIndex(i => i !== table.deck[match.first]);
  doAction(f, b, { type: "vote", pos: other });
  assert.equal(table.phase, "result");
  advance(f);
  assert.equal(room.status, "done");
  assert.equal(table.round, 1);
  assert.ok(players.every(p => p.mentor));
});

test("deux joueurs gelés mutuellement passent directement au résultat", () => {
  const f = fixture(2);
  const [a, b] = f.players;
  opening(f);
  a.bag = ["skip"];
  b.bag = ["skip"];

  doAction(f, a, { type: "power", slot: 0, power: "skip", target: b.id });
  assert.equal(f.table.phase, "powers");
  doAction(f, b, { type: "power", slot: 0, power: "skip", target: a.id });
  assert.equal(f.table.phase, "result");
  assert.deepEqual(f.table.votes, {});
});

test("un plateau épuisé reste jouable sans ouvrir une nouvelle manche", () => {
  const f = fixture();
  const { table } = f;
  table.roundEndsAt = table.startAt + 300_000;
  for (let i = 0; i < 6; i++) {
    const pair = table.pairs.find(p => !p.gone);
    const matching = opening(f, pair.kind);
    const player = f.players.find(p => !p.mentor) || f.players[0];
    answer(f, { players: [player], second: matching.second });
    if (i < 5) advance(f);
  }
  assert.ok(table.pairs.every(p => p.gone));
  const deck = table.deck;
  advance(f);
  assert.equal(table.deck, deck);
  assert.equal(table.round, 1);
  assert.equal(table.phase, "open");
  assert.ok(table.pairs.every(p => !p.gone && p.mentor === null));
  assert.ok(f.players.some(p => p.mentor));
});

test("jeu classique : chaque groupe reçoit des parrains distincts de sa classe", () => {
  const { assign } = require("./classic");
  const parrains = [1, 2, 3, 4, 5, 6].map((i) => ({ Id: String(i), classe: i <= 3 ? "Eco" : "Math" }));
  const groups = [{ groupNumber: "1", classe: "Eco", players: ["a", "b", "c"] }, { groupNumber: "2", classe: "Eco", players: ["a", "b", "c"] },
    { groupNumber: "3", classe: "Math", players: ["a", "b"] }, { groupNumber: "4", classe: "Eco", players: ["a", "b", "c", "d", "e"] }];
  const res = assign(parrains, groups);
  assert.deepEqual([1, 2, 3, 4].map((n) => res[n].length), [3, 3, 2, 3]);
  for (const n of [1, 2, 3, 4]) assert.equal(new Set(res[n]).size, res[n].length);
  assert.ok(res[1].every((id) => ["1", "2", "3"].includes(id)));
  assert.ok(res[3].every((id) => ["4", "5", "6"].includes(id)));
  assert.deepEqual(assign([], [groups[0]])["1"], []);
});
