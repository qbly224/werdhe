// Fin de location immédiate (« Libérer maintenant ») et suppression d'un bien.
//  - Libérer termine la location et prévient le locataire : notification dans l'espace, push et e-mail.
//  - Supprimer n'efface jamais l'historique : un bien qui a déjà servi est retiré du site et des listes, mais ses
//    paiements, baux, quittances et états des lieux restent consultables (voir migration 029).
const db = require('../database');
const emailService = require('./emailService');
const { STATUTS_RETENANT } = require('./logementService');

const MOTIF_ANNONCE_RETIREE = 'L\'annonce a été retirée par le propriétaire.';
const CANDIDATURES_OUVERTES = ['en_attente', 'dossier_requis', 'en_examen', 'acceptee', 'echanges', 'caution_requise'];

function refus(statut, erreur) { return { statut: statut, erreur: erreur }; }

// Exécute `action(client)` dans une transaction. Un résultat { erreur } annule tout.
async function transaction(action) {
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const res = await action(client);
    await client.query(res && res.erreur ? 'ROLLBACK' : 'COMMIT');
    return res;
  } catch (err) {
    await client.query('ROLLBACK').catch(function() {});
    throw err;
  } finally {
    client.release();
  }
}

// Prévient une personne dans son espace, par push et par e-mail. Un envoi raté n'annule jamais l'opération.
async function prevenir(p) {
  try {
    await db.query(
      `INSERT INTO alertes (locataire_id, destinataire_id, logement_id, type, titre, description, priorite, statut, lu)
       VALUES ($1, $1, $2, $3, $4, $5, 'haute', 'active', FALSE)`,
      [p.destinataire_id, p.logement_id, p.type, p.titre, p.description]);
  } catch (err) { console.warn('[finBien] alerte:', err.message); }
  const { envoyerPush } = require('../routes/push');
  envoyerPush(p.destinataire_id, p.titre, p.description, p.url).catch(function() {});
  if (p.email) Promise.resolve(p.email()).catch(function(err) { console.warn('[finBien] e-mail:', err.message); });
}

// Termine la location en cours d'un bien. Renvoie { prevenus, sansCompte } ou { statut, erreur }.
async function libererBien(logementId, proprietaireId) {
  const fait = await transaction(async function(c) {
    const l = (await c.query(
      `SELECT l.id, l.titre, l.statut, l.proprietaire_id, u.prenom AS prop_prenom, u.nom AS prop_nom
         FROM logements l JOIN users u ON u.id = l.proprietaire_id
        WHERE l.id = $1 AND l.proprietaire_id = $2 AND l.supprime_le IS NULL FOR UPDATE OF l`,
      [logementId, proprietaireId])).rows[0];
    if (!l) return refus(403, 'Non autorisé');

    const finies = (await c.query(
      `UPDATE reservations r SET statut = 'terminee', updated_at = NOW() FROM users u
        WHERE r.logement_id = $1 AND r.statut = 'confirmee' AND u.id = r.locataire_id
        RETURNING r.id, r.locataire_id, u.prenom, u.email`, [logementId])).rows;
    const manuels = (await c.query(
      "UPDATE locataires_manuels SET statut = 'parti' WHERE logement_id = $1 AND statut <> 'parti' RETURNING id", [logementId])).rows;
    // Un second clic ne termine rien et ne prévient personne une deuxième fois.
    if (finies.length === 0 && manuels.length === 0 && l.statut !== 'loue') return refus(409, 'Aucune location en cours sur ce bien');

    const ids = finies.map(function(r) { return r.id; });
    await c.query("UPDATE preavis SET statut = 'termine' WHERE reservation_id = ANY($1::uuid[]) AND statut IN ('envoye', 'accuse')", [ids]);
    await c.query("UPDATE renouvellements_bail SET statut = 'expire', updated_at = NOW() WHERE reservation_id = ANY($1::uuid[]) AND statut = 'en_attente'", [ids]);
    // Un bien masqué par la limite du plan reste masqué : seul le statut qu'il retrouvera change.
    await c.query(
      `UPDATE logements SET
         statut = CASE WHEN masque_limite_plan THEN statut ELSE 'disponible' END,
         statut_avant_masque = CASE WHEN masque_limite_plan THEN 'disponible' ELSE statut_avant_masque END
       WHERE id = $1`, [logementId]);
    return { logement: l, finies: finies, sansCompte: manuels.length };
  });
  if (fait.erreur) return fait;

  const l = fait.logement;
  await Promise.all(fait.finies.map(function(r) {
    return prevenir({
      destinataire_id: r.locataire_id, logement_id: l.id, type: 'bail_expire',
      titre: 'Location terminée',
      description: l.prop_prenom + ' ' + l.prop_nom + ' a mis fin à votre location pour ' + l.titre + '. Vos paiements et vos documents restent dans votre espace.',
      url: '/dashboard/documents',
      email: function() { return emailService.emailLocationTerminee({ prenom: r.prenom, email: r.email }, { prenom: l.prop_prenom, nom: l.prop_nom }, { titre: l.titre }); },
    });
  }));
  return { prevenus: fait.finies.length, sansCompte: fait.sansCompte };
}

// Supprime un bien. proprietaireId null : suppression par l'admin.
// Renvoie { historique: true|false } ou { statut, erreur }.
async function supprimerBien(logementId, proprietaireId) {
  const fait = await transaction(async function(c) {
    const l = (await c.query(
      `SELECT id, titre, statut, proprietaire_id FROM logements
        WHERE id = $1 AND ($2::uuid IS NULL OR proprietaire_id = $2) AND supprime_le IS NULL FOR UPDATE`,
      [logementId, proprietaireId])).rows[0];
    if (!l) return refus(404, 'Logement non trouvé ou non autorisé');

    const etat = (await c.query(
      `SELECT
         EXISTS (SELECT 1 FROM reservations WHERE logement_id = $1 AND statut = 'confirmee')
           OR EXISTS (SELECT 1 FROM locataires_manuels WHERE logement_id = $1 AND statut <> 'parti') AS occupe,
         EXISTS (SELECT 1 FROM reservations WHERE logement_id = $1 AND statut = ANY($2::text[])) AS engage,
         EXISTS (SELECT 1 FROM reservations WHERE logement_id = $1)
           OR EXISTS (SELECT 1 FROM documents WHERE logement_id = $1)
           OR EXISTS (SELECT 1 FROM actes WHERE logement_id = $1)
           OR EXISTS (SELECT 1 FROM etats_des_lieux WHERE logement_id = $1)
           OR EXISTS (SELECT 1 FROM reclamations WHERE logement_id = $1)
           OR EXISTS (SELECT 1 FROM signalements WHERE logement_id = $1)
           OR EXISTS (SELECT 1 FROM locataires_manuels WHERE logement_id = $1) AS historique`,
      [logementId, STATUTS_RETENANT])).rows[0];
    if (etat.occupe || l.statut === 'loue') return refus(409, 'Ce bien est loué. Terminez d\'abord la location avec « Libérer maintenant ».');
    if (etat.engage) return refus(409, 'Une caution est déjà versée ou un bail est en cours pour ce bien. Terminez d\'abord cette candidature.');

    if (!etat.historique) {
      await c.query('DELETE FROM logements WHERE id = $1', [logementId]);
      return { historique: false };
    }
    const candidats = (await c.query(
      `UPDATE reservations r SET statut = 'refusee', motif_refus = $2, updated_at = NOW() FROM users u
        WHERE r.logement_id = $1 AND r.statut = ANY($3::text[]) AND u.id = r.locataire_id
        RETURNING r.locataire_id, u.prenom, u.email`, [logementId, MOTIF_ANNONCE_RETIREE, CANDIDATURES_OUVERTES])).rows;
    await c.query(
      `UPDATE logements SET supprime_le = NOW(), statut = 'suspendu', masque_limite_plan = FALSE, statut_avant_masque = NULL WHERE id = $1`,
      [logementId]);
    return { historique: true, logement: l, candidats: candidats };
  });
  if (fait.erreur || !fait.historique) return fait;

  const l = fait.logement;
  await Promise.all(fait.candidats.map(function(r) {
    return prevenir({
      destinataire_id: r.locataire_id, logement_id: l.id, type: 'autre',
      titre: 'Annonce retirée', description: l.titre + ' n\'est plus à louer. Votre candidature est fermée.', url: '/dashboard/reservations',
      email: function() { return emailService.emailCandidatureRefusee({ prenom: r.prenom, email: r.email }, { titre: l.titre }, MOTIF_ANNONCE_RETIREE); },
    });
  }));
  return { historique: true };
}

module.exports = { libererBien, supprimerBien };
