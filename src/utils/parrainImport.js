// Lecture d'une liste de parrains collée depuis Excel / un CSV : séparateur et colonnes détectés automatiquement.
const norm = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

const HEADERS = {
  nom: ["nom", "noms", "nom prenoms", "nom et prenoms", "nom complet", "prenom", "prenoms", "name", "parrain"],
  contact: ["contact", "tel", "telephone", "numero", "whatsapp", "phone"],
  chambre: ["chambre", "salle", "room", "logement"],
  sexe: ["sexe", "genre", "sex", "h/f"],
  classe: ["classe", "filiere", "classe/filiere", "class", "serie"],
};

function splitLine(line, sep) {
  const out = [];
  let cur = "", quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') quoted = false;
      else cur += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) { out.push(cur); cur = ""; }
    else cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

const toSexe = (v) => {
  const s = norm(v);
  if (/^(h|m|homme|garcon|masculin|male|g)$/.test(s)) return "H";
  if (/^(f|femme|fille|feminin|female)$/.test(s)) return "F";
  return "";
};
const toClasse = (v) => {
  const s = norm(v);
  if (/^(eco|economie|ecos|ge|gestion)/.test(s)) return "Eco";
  if (/^(math|maths|mathematiques|mathematique|mp|pc)/.test(s)) return "Math";
  return "";
};

// Renvoie { rows: [{ line, Nom_Prenoms, Contact, Chambre, sexe, classe, error }], columns: [...] }
export function parseParrains(raw) {
  const lines = raw.split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return { rows: [], columns: [] };
  const sep = ["\t", ";", ","].find((s) => lines[0].includes(s)) || "\t";
  const cells = lines.map((l) => splitLine(l, sep));

  let order = ["nom", "contact", "chambre", "sexe", "classe"];
  let first = 0;
  const mapped = cells[0].map((c) => Object.keys(HEADERS).find((k) => HEADERS[k].includes(norm(c))) || null);
  if (mapped.includes("nom") && mapped.filter(Boolean).length >= 2) {
    order = mapped;
    first = 1;
  } else {
    // Sans en-tête : repérer sexe et classe par leur contenu, le reste suit l'ordre habituel.
    const width = Math.max(...cells.map((r) => r.length));
    const guess = Array(width).fill(null);
    for (let c = 0; c < width; c++) {
      const col = cells.map((r) => r[c] || "").filter(Boolean);
      if (col.length && col.every((v) => toSexe(v))) guess[c] = "sexe";
      else if (col.length && col.every((v) => toClasse(v))) guess[c] = "classe";
    }
    const rest = ["nom", "contact", "chambre"].filter((k) => !guess.includes(k));
    for (let c = 0; c < width; c++) if (!guess[c]) guess[c] = rest.shift() || null;
    order = guess;
  }

  const rows = cells.slice(first).map((r, i) => {
    const get = (k) => (r[order.indexOf(k)] || "").trim();
    const row = {
      line: i + 1,
      Nom_Prenoms: get("nom"),
      Contact: get("contact"),
      Chambre: get("chambre"),
      sexe: toSexe(get("sexe")),
      classe: toClasse(get("classe")),
    };
    row.error = !row.Nom_Prenoms ? "nom manquant" : !row.sexe ? "sexe à corriger (H ou F)" : !row.classe ? "classe à corriger (Eco ou Math)" : "";
    return row;
  });
  return { rows, columns: order.filter(Boolean) };
}

// Redimensionne une photo (côté le plus long : 800 px) et la renvoie en JPEG.
export function resizePhoto(file, max = 800) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.naturalWidth * k);
      canvas.height = Math.round(img.naturalHeight * k);
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Photo illisible."))), "image/jpeg", 0.85);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Ce fichier n'est pas une image lisible.")); };
    img.src = url;
  });
}
