import { shuffle } from "./shuffle";

// Répartit les parrains entre les groupes, par classe (Eco / Math).
// - un parrain n'est jamais proposé deux fois au même groupe ;
// - les parrains sont tirés à tour de rôle (pioche mélangée, rechargée quand elle est vide),
//   donc ils sont utilisés de façon équilibrée entre les groupes ;
// - si une classe n'a pas assez de parrains pour un groupe, celui-ci en reçoit moins.
export function repartir(parrains, groups) {
  const pools = {};

  const tirer = (classe, deja) => {
    const tous = parrains.filter((p) => p.classe === classe);
    const pool = (pools[classe] ??= []);
    let index = pool.findIndex((p) => !deja.includes(p));
    if (index === -1 && tous.length > 0) {
      pool.push(...shuffle(tous));
      index = pool.findIndex((p) => !deja.includes(p));
    }
    return index === -1 ? null : pool.splice(index, 1)[0];
  };

  return groups.map((g) => {
    const listParrain = [];
    for (let i = 0; i < g.players.length; i++) {
      const parrain = tirer(g.classe, listParrain);
      if (!parrain) break;
      listParrain.push(parrain);
    }
    return { gNumber: g.groupNumber, gClasse: g.classe, listParrain };
  });
}
