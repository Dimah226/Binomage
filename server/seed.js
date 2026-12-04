// Remplit la base avec des parrains de TEST (à remplacer par les vrais depuis la page admin ou ce fichier).
// Usage : npm run seed
const store = require("./db");

const icons = ["bxs-cat", "bxs-dog", "bxs-bone", "bxs-ghost", "bxs-rocket", "bxs-bolt", "bxs-heart", "bxs-star",
  "bxs-moon", "bxs-sun", "bxs-leaf", "bxs-bell", "bxs-crown", "bxs-cake", "bxs-flag", "bxs-diamond",
  "bxs-bug", "bxs-hot", "bxs-planet"];

icons.forEach((codeI, i) => {
  store.insertParrain({
    Id: i + 1,
    codeI,
    Nom_Prenoms: `Parrain Test ${i + 1}`,
    Contact: `00 00 00 ${String(i + 1).padStart(2, "0")}`,
    Chambre: `A${100 + i + 1}`,
    sexe: i % 2 === 0 ? "H" : "F",
    classe: i % 2 === 0 ? "Eco" : "Math",
  });
});
console.log(`${icons.length} parrains de test enregistrés.`);
