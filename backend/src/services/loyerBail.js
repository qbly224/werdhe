const db = require('../database');
const { JOUR_ECHEANCE } = require('../config/paiementMobile');

// Loyer d'une location mois par mois, en tenant compte des renouvellements acceptés.
// Le nouveau loyer vaut à partir de la date d'effet : avant, le locataire paie (et reçoit ses quittances)
// à l'ancien montant, même s'il paie plusieurs mois d'avance.
// Un mois est désigné par sa clé « AAAA-MM ».

function pad2(n) { return String(n).padStart(2, '0'); }
function cleDe(annee, mois0) { return (annee + Math.floor(mois0 / 12)) + '-' + pad2((mois0 % 12) + 1); }
function cleCourante(maintenant) { var d = maintenant || new Date(); return cleDe(d.getUTCFullYear(), d.getUTCMonth()); }

// Premier mois dû au nouveau loyer : celui de la date d'effet si elle tombe au plus tard le jour
// de l'échéance (le 5), sinon le mois suivant.
function premierMois(dateEffet) {
  var an = +dateEffet.slice(0, 4), m0 = +dateEffet.slice(5, 7) - 1, jour = +dateEffet.slice(8, 10);
  return cleDe(an, jour <= JOUR_ECHEANCE ? m0 : m0 + 1);
}

// Révisions de loyer issues des renouvellements acceptés, dans l'ordre de prise d'effet.
async function revisions(reservationId, q) {
  var r = await (q || db).query(
    `SELECT id, nouveau_prix, loyer_avant, to_char(date_effet, 'YYYY-MM-DD') AS date_effet
       FROM renouvellements_bail
      WHERE reservation_id = $1 AND statut = 'accepte' AND nouveau_prix IS NOT NULL AND date_effet IS NOT NULL
      ORDER BY date_effet, updated_at`, [reservationId]);
  return r.rows.map(function(x) {
    return { id: x.id, mois: premierMois(x.date_effet), apres: Number(x.nouveau_prix), avant: x.loyer_avant != null ? Number(x.loyer_avant) : null };
  });
}

// Loyer du mois `cle`. base : loyer enregistré sur la location (sert quand aucun renouvellement n'existe).
function loyerDuMois(base, revs, cle) {
  if (!revs || revs.length === 0) return Number(base);
  var loyer = null;
  revs.forEach(function(r) { if (r.mois <= cle) loyer = r.apres; });
  if (loyer !== null) return loyer;
  return revs[0].avant != null ? revs[0].avant : Number(base);
}

// Totaux à payer pour 1, 2, … max mois à partir de `debut` (« AAAA-MM-JJ »).
function totaux(base, revs, debut, max) {
  var an = +debut.slice(0, 4), m0 = +debut.slice(5, 7) - 1, somme = 0, res = [];
  for (var i = 0; i < max; i++) { somme += loyerDuMois(base, revs, cleDe(an, m0 + i)); res.push(somme); }
  return res;
}

// Dernier loyer convenu, y compris s'il n'est pas encore en vigueur (base de la négociation suivante).
function loyerConvenu(base, revs) {
  return revs && revs.length ? revs[revs.length - 1].apres : Number(base);
}

// Met à jour le loyer des locations dont un renouvellement a pris effet. Rejouable sans risque.
// Appelée au démarrage du serveur et toutes les heures.
async function appliquerRevisionsEchues(maintenant) {
  var cle = cleCourante(maintenant);
  var dues = await db.query(
    `SELECT rn.id, rn.reservation_id, rn.nouveau_prix, to_char(rn.date_effet, 'YYYY-MM-DD') AS date_effet
       FROM renouvellements_bail rn JOIN reservations r ON r.id = rn.reservation_id
      WHERE rn.statut = 'accepte' AND rn.loyer_applique_le IS NULL AND rn.date_effet IS NOT NULL
        AND rn.nouveau_prix IS NOT NULL AND r.statut = 'confirmee'
      ORDER BY rn.date_effet, rn.updated_at`);
  var n = 0;
  for (var rn of dues.rows) {
    if (premierMois(rn.date_effet) > cle) continue;
    // Une seule requête : la révision n'est marquée appliquée que si le loyer est bien mis à jour.
    var fait = await db.query(
      `WITH marque AS (
         UPDATE renouvellements_bail SET loyer_applique_le = NOW() WHERE id = $1 AND loyer_applique_le IS NULL RETURNING reservation_id, nouveau_prix)
       UPDATE reservations r SET montant_total = m.nouveau_prix, updated_at = NOW() FROM marque m WHERE r.id = m.reservation_id`, [rn.id]);
    n += fait.rowCount;
  }
  return n;
}

module.exports = { premierMois, cleDe, cleCourante, revisions, loyerDuMois, totaux, loyerConvenu, appliquerRevisionsEchues };
