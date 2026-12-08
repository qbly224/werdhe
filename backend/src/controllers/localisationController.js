const db = require('../database');

// Référentiel géographique : régions (Conakry = zone spéciale) → préfectures → communes
// (communes de Conakry ou sous-préfectures) → quartiers (suggestions non exhaustives).
// Les identifiants sont numériques et stables ; les noms ne servent jamais de clés.

function idValide(valeur) {
  var n = Number(valeur);
  return Number.isInteger(n) && n > 0 && n < 2147483647 ? n : null;
}

// Récupérer toutes les régions (la zone spéciale de Conakry en premier)
const getRegions = async (req, res) => {
  try {
    const result = await db.query(
      `SELECT id, nom, type, statut, alias
         FROM regions WHERE actif = TRUE
        ORDER BY (type = 'zone_speciale') DESC, nom`
    );
    res.json({ regions: result.rows });
  } catch (err) {
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
};

// Récupérer les préfectures d'une région
const getPrefectures = async (req, res) => {
  try {
    const regionId = idValide(req.params.region_id);
    if (!regionId) return res.json({ prefectures: [] });
    const result = await db.query(
      `SELECT id, nom, region_id, statut, alias
         FROM prefectures WHERE region_id = $1 AND actif = TRUE ORDER BY nom`,
      [regionId]
    );
    res.json({ prefectures: result.rows });
  } catch (err) {
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
};

// Récupérer les communes d'une préfecture (communes de Conakry ou sous-préfectures, selon le champ « type »)
const getCommunes = async (req, res) => {
  try {
    const prefectureId = idValide(req.params.prefecture_id);
    if (!prefectureId) return res.json({ communes: [] });
    const result = await db.query(
      `SELECT id, nom, prefecture_id, type, statut, alias
         FROM communes WHERE prefecture_id = $1 AND actif = TRUE ORDER BY nom`,
      [prefectureId]
    );
    res.json({ communes: result.rows });
  } catch (err) {
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
};

// Sous-préfectures d'une préfecture (compatibilité avec l'ancienne route)
const getSousPrefectures = async (req, res) => {
  try {
    const prefectureId = idValide(req.params.prefecture_id);
    if (!prefectureId) return res.json({ sous_prefectures: [] });
    const result = await db.query(
      `SELECT id, nom FROM communes
        WHERE prefecture_id = $1 AND type = 'sous_prefecture' AND actif = TRUE ORDER BY nom`,
      [prefectureId]
    );
    res.json({ sous_prefectures: result.rows });
  } catch (err) {
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
};

// Suggestions de quartiers d'une commune (non exhaustives : le propriétaire peut saisir le sien)
const getQuartiers = async (req, res) => {
  try {
    const communeId = idValide(req.params.commune_id);
    if (!communeId) return res.json({ quartiers: [] });
    const result = await db.query(
      `SELECT id, nom FROM quartiers WHERE commune_id = $1 AND actif = TRUE ORDER BY nom`,
      [communeId]
    );
    res.json({ quartiers: result.rows });
  } catch (err) {
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
};

// Vérifie qu'une localisation est cohérente : la préfecture appartient à la région, la commune à la
// préfecture. Renvoie un message d'erreur, ou null si tout est cohérent (champs vides acceptés).
async function verifierCoherence(regionId, prefectureId, communeId) {
  const region = regionId ? idValide(regionId) : null;
  const prefecture = prefectureId ? idValide(prefectureId) : null;
  const commune = communeId ? idValide(communeId) : null;
  if ((regionId && !region) || (prefectureId && !prefecture) || (communeId && !commune)) {
    return 'Localisation invalide';
  }
  if (commune && !prefecture) return 'Choisissez la préfecture avant la commune';
  if (prefecture && !region) return 'Choisissez la région avant la préfecture';
  if (prefecture) {
    const p = await db.query('SELECT region_id FROM prefectures WHERE id = $1 AND actif = TRUE', [prefecture]);
    if (p.rows.length === 0 || p.rows[0].region_id !== region) return 'Cette préfecture n\'appartient pas à la région choisie';
  } else if (region) {
    const r = await db.query('SELECT 1 FROM regions WHERE id = $1 AND actif = TRUE', [region]);
    if (r.rows.length === 0) return 'Région inconnue';
  }
  if (commune) {
    const c = await db.query('SELECT prefecture_id FROM communes WHERE id = $1 AND actif = TRUE', [commune]);
    if (c.rows.length === 0 || c.rows[0].prefecture_id !== prefecture) return 'Cette commune n\'appartient pas à la préfecture choisie';
  }
  return null;
}

module.exports = { getRegions, getPrefectures, getCommunes, getSousPrefectures, getQuartiers, verifierCoherence };
