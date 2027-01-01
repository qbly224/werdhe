// Envois et contrôles qui doivent passer UNE fois par jour (rappels de loyer, impayés, fins de bail…).
//
// Le serveur gratuit s'endort sans visite : une tâche planifiée à 8 h ne part pas s'il dort à 8 h. Ici :
//  - à l'heure dite, si le serveur est réveillé, la tâche passe normalement ;
//  - sinon elle est rattrapée au réveil suivant, le jour même (rattraper(), appelé au démarrage) ;
//  - chaque passage est réservé dans `taches_quotidiennes` : jamais deux fois le même jour, même avec deux serveurs
//    en parallèle pendant un déploiement ;
//  - quand toutes les tâches du jour sont passées, la ligne « matin » est écrite. Supabase la regarde vers 8 h 35 et ne
//    réveille le serveur que si elle manque (migration 032). Un jour avec des visites le matin, il n'y a aucun réveil.
//
// Heures en UTC, comme à Conakry.
const cron = require('node-cron');
const db = require('../database');

const TACHES = [];
let enCours = Promise.resolve();

function aujourdhui(d) { return d.toISOString().slice(0, 10); }
function heureDe(d) { return d.toISOString().slice(11, 16); }

// quand(date) : facultatif, pour une tâche qui ne concerne que certains jours.
function declarer(nom, heure, action, quand) {
  const tache = { nom: nom, heure: heure, action: action, quand: quand || function() { return true; } };
  TACHES.push(tache);
  const hm = heure.split(':').map(Number);
  cron.schedule(hm[1] + ' ' + hm[0] + ' * * *', function() { return enFile(function() { return executer(tache, new Date()); }); });
}

// Une tâche à la fois : les envois ne se chevauchent pas.
function enFile(f) {
  enCours = enCours.then(f).catch(function(err) { console.error('[Tâches du jour]', err.message); });
  return enCours;
}

async function executer(tache, maintenant) {
  if (!tache.quand(maintenant)) return false;
  const jour = aujourdhui(maintenant);
  const pris = await db.query(
    'INSERT INTO taches_quotidiennes (jour, nom) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING nom', [jour, tache.nom]);
  if (pris.rowCount === 0) return false;
  try { await tache.action(); }
  catch (err) { console.error('[Tâches du jour] ' + tache.nom + ':', err.message); }
  await db.query('UPDATE taches_quotidiennes SET terminee_le = NOW() WHERE jour = $1 AND nom = $2', [jour, tache.nom]);
  await noterMatin(maintenant);
  return true;
}

// Toutes les tâches prévues aujourd'hui sont passées : plus besoin de réveiller le serveur.
async function noterMatin(maintenant) {
  const jour = aujourdhui(maintenant);
  const attendues = TACHES.filter(function(t) { return t.quand(maintenant); }).map(function(t) { return t.nom; });
  await db.query(
    `INSERT INTO taches_quotidiennes (jour, nom, terminee_le)
     SELECT $1::date, 'matin', NOW()
      WHERE (SELECT COUNT(*) FROM taches_quotidiennes WHERE jour = $1::date AND nom = ANY($2::text[]) AND terminee_le IS NOT NULL) = $3::int
     ON CONFLICT DO NOTHING`, [jour, attendues, attendues.length]);
}

// Au démarrage puis chaque heure : passe les tâches du jour dont l'heure est dépassée et qui n'ont pas eu lieu.
function rattraper(date) {
  return enFile(async function() {
    const maintenant = date || new Date();
    const dues = TACHES.filter(function(t) { return t.heure <= heureDe(maintenant); })
      .sort(function(a, b) { return a.heure < b.heure ? -1 : a.heure > b.heure ? 1 : 0; });
    const faites = [];
    for (const t of dues) if (await executer(t, maintenant)) faites.push(t.nom);
    if (dues.length === TACHES.length) await noterMatin(maintenant);
    if (faites.length) console.log('[Tâches du jour] Rattrapées : ' + faites.join(', '));
    return faites;
  });
}

// Pour « État des services » : { matin: date|null, reveil: date|null }
async function bilanDuJour() {
  const r = await db.query(
    `SELECT MAX(terminee_le) FILTER (WHERE nom = 'matin') AS matin, MAX(commencee_le) FILTER (WHERE nom = 'reveil') AS reveil
       FROM taches_quotidiennes WHERE jour = $1`, [aujourdhui(new Date())]);
  return r.rows[0];
}

module.exports = { declarer, rattraper, bilanDuJour, TACHES };
