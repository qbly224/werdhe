const db = require('../database');
const svc = require('./paiementMobileService');
const emailService = require('./emailService');
const { envoyerPush } = require('../routes/push');
const { JOUR_ECHEANCE } = require('../config/paiementMobile');

// Situation du loyer du mois et relance du locataire par le propriétaire.
// Règle : le loyer est payable avant le 5 du mois (ou à la date de début du bail, si elle est plus tardive,
// quand le bail commence en cours de mois).
// Un paiement « declare » (mobile, non confirmé) n'est jamais compté comme payé, mais n'est pas « en retard » :
// il attend la confirmation du propriétaire.

function pad2(n) { return String(n).padStart(2, '0'); }
function jourUTC(date) { return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()); }

// Retourne { statut, mois, libelle, echeance, jours_retard }
//   statut : 'paye' | 'declare' | 'a_payer' (échéance aujourd'hui) | 'en_retard' | 'a_venir' (bail pas encore commencé)
async function situationLoyerDuMois(reservationId, ctx, maintenant) {
  var d = maintenant || new Date();
  var cle = d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1);
  var echeance = cle + '-' + pad2(JOUR_ECHEANCE);
  var libelle = svc.libellePeriode(cle + '-01', 1);

  // Bail qui démarre en cours de mois : l'échéance est la date de début.
  var debutBail = ctx && ctx.date_debut ? new Date(ctx.date_debut) : null;
  if (debutBail && !isNaN(debutBail)) {
    if (jourUTC(debutBail) > jourUTC(d)) {
      return { statut: 'a_venir', mois: cle, libelle: libelle, echeance: null, jours_retard: 0 };
    }
    if (debutBail.getUTCFullYear() === d.getUTCFullYear() && debutBail.getUTCMonth() === d.getUTCMonth()) {
      echeance = cle + '-' + pad2(Math.max(JOUR_ECHEANCE, debutBail.getUTCDate()));
    }
  }

  var couverts = await svc.moisCouverts(reservationId);
  if (couverts.confirmes.has(cle) || couverts.anciens.has(cle)) {
    return { statut: 'paye', mois: cle, libelle: libelle, echeance: echeance, jours_retard: 0 };
  }
  if (couverts.declares.has(cle)) {
    return { statut: 'declare', mois: cle, libelle: libelle, echeance: echeance, jours_retard: 0 };
  }
  var jours = Math.floor((jourUTC(d) - Date.UTC(+echeance.slice(0, 4), +echeance.slice(5, 7) - 1, +echeance.slice(8, 10))) / 86400000);
  return {
    statut: jours > 0 ? 'en_retard' : 'a_payer',
    mois: cle, libelle: libelle, echeance: echeance, jours_retard: Math.max(0, jours),
  };
}

function erreur(statutHttp, message, extra) {
  var e = new Error(message);
  e.statutHttp = statutHttp;
  if (extra) e.extra = extra;
  return e;
}

var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
var TITRE_RELANCE = 'Relance de votre propriétaire';

// Le propriétaire relance le locataire d'un bail dont le loyer du mois n'est pas payé.
// p : { proprietaireId (effectif), reservationId | logementId }
async function relancerLocataire(p) {
  var reservationId = p.reservationId;
  if (!reservationId && p.logementId) {
    if (!UUID.test(String(p.logementId))) throw erreur(404, 'Bien introuvable');
    var r = await db.query(
      `SELECT r.id FROM reservations r JOIN logements l ON l.id = r.logement_id
        WHERE r.logement_id = $1 AND l.proprietaire_id = $2 AND r.statut = 'confirmee'
        ORDER BY r.created_at DESC LIMIT 1`, [p.logementId, p.proprietaireId]);
    if (r.rows.length === 0) throw erreur(404, 'Aucun locataire actif sur Werdhe pour ce bien : contactez-le directement.');
    reservationId = r.rows[0].id;
  }
  if (!reservationId || !UUID.test(String(reservationId))) throw erreur(400, 'Bail invalide');

  var ctx = await svc.contexteBail(reservationId);
  // 404 (et non 403) : on ne révèle rien d'un bail qui n'est pas le sien.
  if (!ctx || ctx.proprietaire_id !== p.proprietaireId) throw erreur(404, 'Bail introuvable');
  if (ctx.statut !== 'confirmee') throw erreur(409, 'Ce bail n\'est pas actif.');

  var situation = await situationLoyerDuMois(ctx.id, ctx);
  if (situation.statut === 'paye') throw erreur(409, 'Le loyer de ' + situation.libelle + ' est déjà payé.', { code: 'deja_paye' });
  if (situation.statut === 'declare') throw erreur(409, 'Le locataire a déclaré un paiement : vérifiez-le dans « À vérifier » avant de relancer.', { code: 'declare' });
  if (situation.statut === 'a_venir') throw erreur(409, 'Le bail n\'a pas encore commencé.', { code: 'a_venir' });

  var montant = svc.formaterGnf(Number(ctx.montant_total));
  var description = situation.statut === 'en_retard'
    ? 'Votre loyer de ' + situation.libelle + ' (' + montant + ') n\'a pas encore été reçu : ' + situation.jours_retard + ' jour' + (situation.jours_retard > 1 ? 's' : '') + ' de retard.'
    : 'Votre loyer de ' + situation.libelle + ' (' + montant + ') est à régler aujourd\'hui.';

  // Une relance par bail et par 24 h (verrou : deux clics simultanés n'envoient qu'un message).
  var client = await db.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', ['relance:' + ctx.id]);
    var recente = await client.query(
      `SELECT created_at FROM alertes
        WHERE destinataire_id = $1 AND logement_id = $2 AND type = 'loyer_retard' AND titre = $3
          AND created_at > NOW() - INTERVAL '24 hours'
        ORDER BY created_at DESC LIMIT 1`, [ctx.locataire_id, ctx.logement_id, TITRE_RELANCE]);
    if (recente.rows.length > 0) {
      await client.query('ROLLBACK');
      throw erreur(429, 'Vous avez déjà relancé ' + ctx.loc_prenom + ' dans les dernières 24 heures.', { code: 'deja_relance', derniere_relance: recente.rows[0].created_at });
    }
    await client.query(
      `INSERT INTO alertes (locataire_id, logement_id, destinataire_id, type, titre, description, priorite, statut, lu)
       VALUES ($1, $2, $1, 'loyer_retard', $3, $4, 'haute', 'active', FALSE)`,
      [ctx.locataire_id, ctx.logement_id, TITRE_RELANCE, description]);
    await client.query('COMMIT');
  } catch (err) {
    if (!err.statutHttp) await client.query('ROLLBACK').catch(function() {});
    throw err;
  } finally {
    client.release();
  }

  // E-mail et notification push : un échec d'envoi ne défait pas la relance (l'alerte dans l'application est enregistrée).
  var emailEnvoye = false;
  try {
    emailEnvoye = await emailService.emailRelanceLoyer(
      { prenom: ctx.loc_prenom, email: ctx.loc_email },
      { prenom: ctx.prop_prenom, nom: ctx.prop_nom },
      { titre: ctx.logement_titre },
      { montant: Number(ctx.montant_total), libelle: situation.libelle, jours_retard: situation.jours_retard, statut: situation.statut }
    );
  } catch (e) { console.warn('[Relance loyer] e-mail:', e.message); }
  envoyerPush(ctx.locataire_id, TITRE_RELANCE, description, '/dashboard/paiements').catch(function() {});

  return { message: 'Relance envoyée à ' + ctx.loc_prenom, locataire_prenom: ctx.loc_prenom, email_envoye: !!emailEnvoye, situation: situation };
}

// Situation du loyer du mois de chaque location active du locataire connecté.
async function situationsDuLocataire(locataireId) {
  var r = await db.query(
    `SELECT r.id FROM reservations r WHERE r.locataire_id = $1 AND r.statut = 'confirmee' ORDER BY r.created_at DESC`, [locataireId]);
  var sorties = [];
  for (var row of r.rows) {
    var ctx = await svc.contexteBail(row.id);
    if (!ctx) continue;
    var s = await situationLoyerDuMois(ctx.id, ctx);
    sorties.push(Object.assign({
      reservation_id: ctx.id, bien: ctx.logement_titre, loyer: Number(ctx.montant_total),
      proprietaire: ((ctx.prop_prenom || '') + ' ' + (ctx.prop_nom || '')).trim(),
    }, s));
  }
  return sorties;
}

module.exports = { situationLoyerDuMois, relancerLocataire, situationsDuLocataire, TITRE_RELANCE };
