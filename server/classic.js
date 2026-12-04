// Jeu classique : répartition automatique des parrains entre les groupes, par classe (Eco / Math).
// - un parrain n'est jamais donné deux fois au même groupe ;
// - les parrains sont tirés à tour de rôle (pioche mélangée, rechargée quand elle est vide) : usage équilibré ;
// - si une classe a moins de parrains que de joueurs dans un groupe, celui-ci en reçoit moins.
const { randomInt } = require("node:crypto");

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Renvoie { [groupNumber]: [IdParrain, ...] }
function assign(parrains, groups) {
  const pools = {};
  const draw = (classe, already) => {
    const all = parrains.filter((p) => p.classe === classe).map((p) => p.Id);
    const pool = (pools[classe] ||= []);
    let index = pool.findIndex((id) => !already.includes(id));
    if (index === -1 && all.length > 0) {
      pool.push(...shuffle(all));
      index = pool.findIndex((id) => !already.includes(id));
    }
    return index === -1 ? null : pool.splice(index, 1)[0];
  };
  const result = {};
  for (const g of groups) {
    const ids = [];
    for (let i = 0; i < g.players.length; i++) {
      const id = draw(g.classe, ids);
      if (id === null) break;
      ids.push(id);
    }
    result[g.groupNumber] = ids;
  }
  return result;
}

module.exports = { assign };
