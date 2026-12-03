import { repartir } from "./repartition";

const parrain = (Id, classe) => ({ id: String(Id), Id: String(Id), classe });
const groupe = (groupNumber, classe, n) => ({
  groupNumber,
  classe,
  players: Array.from({ length: n }, (_, i) => `J${i}`),
});

test("chaque groupe reçoit autant de parrains distincts que de joueurs, de sa classe", () => {
  const parrains = [1, 2, 3, 4, 5, 6].map((i) => parrain(i, i <= 3 ? "Eco" : "Math"));
  const res = repartir(parrains, [groupe("1", "Eco", 3), groupe("2", "Eco", 3), groupe("3", "Math", 2)]);

  res.forEach((r, i) => {
    const attendu = [3, 3, 2][i];
    expect(r.listParrain).toHaveLength(attendu);
    expect(new Set(r.listParrain.map((p) => p.Id)).size).toBe(attendu);
  });
  expect(res[0].listParrain.every((p) => p.classe === "Eco")).toBe(true);
  expect(res[2].listParrain.every((p) => p.classe === "Math")).toBe(true);
});

test("sans parrain dans la classe, termine sans boucle infinie", () => {
  const res = repartir([], [groupe("1", "Eco", 4)]);
  expect(res[0].listParrain).toEqual([]);
});

test("moins de parrains que de joueurs : le groupe reçoit chaque parrain une seule fois", () => {
  const res = repartir([parrain(1, "Eco"), parrain(2, "Eco")], [groupe("1", "Eco", 5)]);
  expect(res[0].listParrain).toHaveLength(2);
});
