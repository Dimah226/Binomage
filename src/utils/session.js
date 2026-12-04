// État de la partie en cours, conservé dans le sessionStorage du navigateur.
const GROUP = "groupNumber";
const PLAYERS = "playerNumber";
const PARRAINS = "parrainIds";
const TOKEN = "adminToken";

export const getGroupNumber = () => sessionStorage.getItem(GROUP) || "";
export const getPlayerCount = () => parseInt(sessionStorage.getItem(PLAYERS), 10) || 0;

export const saveGroup = (groupNumber, playerCount) => {
  sessionStorage.setItem(GROUP, groupNumber);
  sessionStorage.setItem(PLAYERS, String(playerCount));
};

export const getParrainIds = () => {
  try {
    const ids = JSON.parse(sessionStorage.getItem(PARRAINS));
    return Array.isArray(ids) ? ids : [];
  } catch {
    return [];
  }
};
export const saveParrainIds = (ids) => sessionStorage.setItem(PARRAINS, JSON.stringify(ids));

// Efface la partie en cours (le numéro de groupe est gardé pour préremplir le formulaire suivant)
export const resetGame = () => {
  sessionStorage.removeItem(PLAYERS);
  sessionStorage.removeItem(PARRAINS);
};

export const getAdminToken = () => sessionStorage.getItem(TOKEN) || "";
export const saveAdminToken = (token) => sessionStorage.setItem(TOKEN, token);
export const clearAdminToken = () => sessionStorage.removeItem(TOKEN);

export const hasGroup = () => getPlayerCount() > 0 && getGroupNumber() !== "";
export const hasParrains = () => getParrainIds().length > 0;
export const isAdmin = () => getAdminToken() !== "";
