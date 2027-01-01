const cron      = require('node-cron');
const { declarer, rattraper } = require('./tachesQuotidiennes');
const db        = require('../database');
const { Resend } = require('resend');
const emailService = require('./emailService');
const { notifier } = require('./preferencesNotif');
const { verrouillerBiensExcedentaires } = require('./abonnementService');
const adminAbonnementService = require('./adminAbonnementService');

var resend = new Resend(process.env.RESEND_API_KEY);

// ════════════════════════════════════════════════════════
// Les tâches « declarer(...) » passent une fois par jour, à l'heure dite ou au réveil suivant : voir tachesQuotidiennes.js.
// ════════════════════════════════════════════════════════
// CRON 1 — Rappels loyer J-3 (le loyer est payable avant le 5 du mois : rappel le 2)
// Tourne tous les jours à 8h du matin
// ════════════════════════════════════════════════════════
declarer('rappels_loyer', '08:00', async function() {
  console.log('[CRON] Rappels loyer J-3 — ' + new Date().toLocaleDateString('fr-FR'));
  try {
    // Trouver les locations dont le loyer est dû dans 3 jours
    var result = await db.query(
      `SELECT
         r.id as reservation_id,
         r.locataire_id,
         r.montant_total as loyer,
         l.titre as logement_titre,
         l.adresse,
         u_loc.nom as loc_nom, u_loc.prenom as loc_prenom,
         u_loc.email as loc_email,
         u_prop.nom as prop_nom, u_prop.prenom as prop_prenom,
         u_prop.email as prop_email
       FROM reservations r
       JOIN logements l ON r.logement_id = l.id
       JOIN users u_loc ON r.locataire_id = u_loc.id
       JOIN users u_prop ON l.proprietaire_id = u_prop.id
       WHERE r.statut = 'confirmee'
         AND r.bail_signe = TRUE
         AND EXTRACT(DAY FROM NOW()) = 2
         AND u_prop.plan IN ('pro', 'agence')
         AND NOT EXISTS (
           SELECT 1 FROM paiements p
           WHERE p.reservation_id = r.id
             AND p.mode_paiement = 'mobile_money_declare'
             AND p.statut IN ('declare', 'confirme')
             AND DATE_TRUNC('month', NOW()) >= DATE_TRUNC('month', p.periode_debut)
             AND DATE_TRUNC('month', NOW()) < DATE_TRUNC('month', p.periode_debut) + (p.nb_mois * INTERVAL '1 month')
         )
         AND NOT EXISTS (
           SELECT 1 FROM paiements p2
           WHERE p2.reservation_id = r.id
             AND p2.mode_paiement <> 'mobile_money_declare'
             AND p2.statut IN ('complete', 'confirme')
             AND DATE_TRUNC('month', p2.created_at) = DATE_TRUNC('month', NOW())
         )`
      // Le 2 de chaque mois = 3 jours avant l'échéance du 5
      // Alertes automatiques réservées aux plans Pro/Agence
    );

    for (var r of result.rows) {
      // Email au locataire
      await notifier({ userId: r.locataire_id, sujet: 'loyers', push: { titre: 'Rappel : loyer dû dans 3 jours', corps: r.logement_titre + ' : à régler avant le 5 du mois.', url: '/dashboard/paiements' }, email: function() { return resend.emails.send({
        from: process.env.EMAIL_FROM || 'Werdhe <onboarding@resend.dev>',
        to: r.loc_email,
        subject: 'Rappel : votre loyer est dû dans 3 jours',
        html: `
          <div style="font-family:sans-serif;max-width:500px;margin:0 auto">
            <div style="background:#1B6B3A;padding:20px;border-radius:10px 10px 0 0">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="width:34px;height:34px;"><img src="https://werdhe.com/logo192.png" width="34" height="34" alt="Werdhe" style="display:block;border-radius:9px;width:34px;height:34px;" /></td><td style="padding-left:9px;vertical-align:middle;font-family:-apple-system,'Segoe UI',Arial,sans-serif;font-weight:800;font-size:17px;color:#fff;">Werdhe</td></tr></table>
            </div>
            <div style="background:#fff;padding:24px;border-radius:0 0 10px 10px;border:1px solid #e0e0e0">
              <p>Bonjour <b>${r.loc_prenom}</b>,</p>
              <p>Votre loyer pour <b>${r.logement_titre}</b> est dû dans <b>3 jours</b> (avant le 5 du mois).</p>
              <div style="background:#E8F5E9;padding:16px;border-radius:8px;margin:16px 0;text-align:center">
                <div style="font-size:24px;font-weight:800;color:#1B6B3A">${new Intl.NumberFormat('fr-FR').format(r.loyer)} GNF</div>
                <div style="color:#555;font-size:13px">à régler avant le 5 du mois</div>
              </div>
              <p>Payez directement depuis votre <a href="https://werdhe.com/dashboard" style="color:#1B6B3A">tableau de bord Werdhe</a>.</p>
              <p style="color:#888;font-size:12px">Werdhe · Plateforme immobilière Guinée</p>
            </div>
          </div>
        `
      }); } });

      // Créer une alerte dans la DB
      await db.query(
        `INSERT INTO alertes (proprietaire_id, logement_id, type, titre, description, priorite)
         SELECT l.proprietaire_id, r.logement_id, 'loyer_retard', 'Rappel loyer J-3', $2, 'normale'
         FROM reservations r
         JOIN logements l ON r.logement_id = l.id
         WHERE r.id = $1`,
        [r.reservation_id, r.loc_prenom + ' ' + r.loc_nom + ' : loyer de ' + new Intl.NumberFormat('fr-FR').format(r.loyer) + ' GNF dû dans 3 jours']
      );

      // Notification dans l'application pour le locataire (en plus de l'e-mail)
      await db.query(
        `INSERT INTO alertes (locataire_id, logement_id, destinataire_id, type, titre, description, priorite, statut, lu)
         SELECT r.locataire_id, r.logement_id, r.locataire_id, 'loyer_retard', 'Rappel : loyer dû dans 3 jours', $2, 'normale', 'active', FALSE
           FROM reservations r WHERE r.id = $1`,
        [r.reservation_id, 'Votre loyer de ' + new Intl.NumberFormat('fr-FR').format(r.loyer) + ' GNF pour ' + r.logement_titre + ' est à régler avant le 5 du mois.']
      ).catch(console.warn);

      console.log('[CRON] Rappel envoyé à ' + r.loc_email);
    }

    console.log('[CRON] ' + result.rows.length + ' rappel(s) envoyé(s)');
  } catch (err) {
    console.error('[CRON] Erreur rappels loyer:', err.message);
  }
});

// ════════════════════════════════════════════════════════
// CRON 2 — Renouvellements de bail à J-30
// Tourne tous les jours à 8h20
// ════════════════════════════════════════════════════════
declarer('fins_de_bail', '08:20', async function() {
  console.log('[CRON] Vérification renouvellements bail — ' + new Date().toLocaleDateString('fr-FR'));
  try {
    var result = await db.query(
      `SELECT
         r.id, r.date_fin, r.duree_mois, r.montant_total, r.locataire_id,
         l.titre as logement_titre, l.proprietaire_id,
         u_loc.nom as loc_nom, u_loc.prenom as loc_prenom, u_loc.email as loc_email,
         u_prop.nom as prop_nom, u_prop.prenom as prop_prenom, u_prop.email as prop_email
       FROM reservations r
       JOIN logements l ON r.logement_id = l.id
       JOIN users u_loc ON r.locataire_id = u_loc.id
       JOIN users u_prop ON l.proprietaire_id = u_prop.id
       WHERE r.statut = 'confirmee'
         AND r.date_fin IS NOT NULL
         AND r.date_fin BETWEEN NOW() AND NOW() + INTERVAL '30 days'
         AND r.renouvellement_notifie IS DISTINCT FROM TRUE
         AND u_prop.plan IN ('pro', 'agence')`
    );

    for (var r of result.rows) {
      var dateFin = new Date(r.date_fin).toLocaleDateString('fr-FR');

      // Notifier le propriétaire
      await notifier({ userId: r.proprietaire_id, sujet: 'bails', push: { titre: 'Bail bientôt terminé', corps: r.logement_titre + ' : le bail se termine le ' + dateFin + '.', url: '/dashboard/biens' }, email: function() { return resend.emails.send({
        from: process.env.EMAIL_FROM || 'Werdhe <onboarding@resend.dev>',
        to: r.prop_email,
        subject: 'Bail expirant dans 30 jours pour ' + r.logement_titre,
        html: `
          <div style="font-family:sans-serif;max-width:500px;margin:0 auto">
            <div style="background:#1B6B3A;padding:20px;border-radius:10px 10px 0 0">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="width:34px;height:34px;"><img src="https://werdhe.com/logo192.png" width="34" height="34" alt="Werdhe" style="display:block;border-radius:9px;width:34px;height:34px;" /></td><td style="padding-left:9px;vertical-align:middle;font-family:-apple-system,'Segoe UI',Arial,sans-serif;font-weight:800;font-size:17px;color:#fff;">Werdhe</td></tr></table>
            </div>
            <div style="background:#fff;padding:24px;border-radius:0 0 10px 10px;border:1px solid #e0e0e0">
              <p>Bonjour <b>${r.prop_prenom}</b>,</p>
              <p>Le bail de <b>${r.loc_prenom} ${r.loc_nom}</b> pour <b>${r.logement_titre}</b> expire le <b>${dateFin}</b>.</p>
              <p>Connectez-vous pour décider du renouvellement :</p>
              <a href="https://werdhe.com/dashboard" style="display:inline-block;background:#1B6B3A;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:700">Gérer le renouvellement →</a>
            </div>
          </div>
        `
      }); } });

      // Notifier le locataire
      await notifier({ userId: r.locataire_id, sujet: 'bails', push: { titre: 'Bail bientôt terminé', corps: r.logement_titre + ' : votre bail se termine le ' + dateFin + '.', url: '/dashboard/mes-locations' }, email: function() { return resend.emails.send({
        from: process.env.EMAIL_FROM || 'Werdhe <onboarding@resend.dev>',
        to: r.loc_email,
        subject: 'Votre bail expire dans 30 jours',
        html: `
          <div style="font-family:sans-serif;max-width:500px;margin:0 auto">
            <div style="background:#1B6B3A;padding:20px;border-radius:10px 10px 0 0">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="width:34px;height:34px;"><img src="https://werdhe.com/logo192.png" width="34" height="34" alt="Werdhe" style="display:block;border-radius:9px;width:34px;height:34px;" /></td><td style="padding-left:9px;vertical-align:middle;font-family:-apple-system,'Segoe UI',Arial,sans-serif;font-weight:800;font-size:17px;color:#fff;">Werdhe</td></tr></table>
            </div>
            <div style="background:#fff;padding:24px;border-radius:0 0 10px 10px;border:1px solid #e0e0e0">
              <p>Bonjour <b>${r.loc_prenom}</b>,</p>
              <p>Votre bail pour <b>${r.logement_titre}</b> expire le <b>${dateFin}</b>.</p>
              <p>Si vous souhaitez rester, contactez votre propriétaire via Werdhe.</p>
              <a href="https://werdhe.com/dashboard" style="display:inline-block;background:#1B6B3A;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:700">Mon tableau de bord →</a>
            </div>
          </div>
        `
      }); } });

      // Marquer comme notifié
      await db.query(
        'UPDATE reservations SET renouvellement_notifie = TRUE WHERE id = $1',
        [r.id]
      );

      // Alerte dans le dashboard
      await db.query(
        `INSERT INTO alertes (proprietaire_id, logement_id, type, titre, description, priorite)
         VALUES ($1, (SELECT logement_id FROM reservations WHERE id = $2), 'bail_bientot',
           'Bail expirant dans 30 jours',
           $3, 'haute')`,
        [r.proprietaire_id, r.id, r.logement_titre + ', ' + r.loc_prenom + ' ' + r.loc_nom + ' · Expire le ' + dateFin]
      );
    }

    console.log('[CRON] ' + result.rows.length + ' renouvellement(s) notifié(s)');
  } catch (err) {
    console.error('[CRON] Erreur renouvellements:', err.message);
  }
});

console.log('[CRON] Service de rappels démarré ✅');

// ════════════════════════════════════════════════════════
// CRON 3 — Rappel préavis J-5
// Tourne tous les jours à 8h25
// ════════════════════════════════════════════════════════
declarer('departs_j5', '08:25', async function() {
  console.log('[CRON] Vérification préavis J-5 — ' + new Date().toLocaleDateString('fr-FR'));
  try {
    var result = await db.query(
      `SELECT
         p.*,
         r.locataire_id,
         l.titre as logement_titre, l.proprietaire_id,
         u_loc.nom as loc_nom, u_loc.prenom as loc_prenom, u_loc.email as loc_email,
         u_prop.nom as prop_nom, u_prop.prenom as prop_prenom, u_prop.email as prop_email
       FROM preavis p
       JOIN reservations r ON p.reservation_id = r.id
       JOIN logements l ON r.logement_id = l.id
       JOIN users u_loc ON r.locataire_id = u_loc.id
       JOIN users u_prop ON l.proprietaire_id = u_prop.id
       WHERE p.statut = 'envoye'
         AND p.date_sortie_estimee IS NOT NULL
         AND p.date_sortie_estimee::date = (CURRENT_DATE + INTERVAL '5 days')::date
         AND u_prop.plan IN ('pro', 'agence')`
    );

    for (var p of result.rows) {
      var dateSortie = new Date(p.date_sortie_estimee).toLocaleDateString('fr-FR');

      // Email au locataire
      try {
        const { Resend } = require('resend');
        const resend = new Resend(process.env.RESEND_API_KEY);
        await resend.emails.send({
          from:    process.env.EMAIL_FROM || 'Werdhe <onboarding@resend.dev>',
          to:      p.loc_email,
          subject: 'Rappel : votre départ est dans 5 jours',
          html: `
            <div style="font-family:sans-serif;max-width:500px;margin:0 auto">
              <div style="background:#C62828;padding:20px;border-radius:12px 12px 0 0">
                <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="width:34px;height:34px;"><img src="https://werdhe.com/logo192.png" width="34" height="34" alt="Werdhe" style="display:block;border-radius:9px;width:34px;height:34px;" /></td><td style="padding-left:9px;vertical-align:middle;font-family:-apple-system,'Segoe UI',Arial,sans-serif;font-weight:800;font-size:17px;color:#fff;">Werdhe · Rappel important</td></tr></table>
              </div>
              <div style="background:#fff;padding:24px;border-radius:0 0 12px 12px;border:1px solid #e0e0e0">
                <p>Bonjour <b>${p.loc_prenom}</b>,</p>
                <div style="background:#FFEBEE;border:1px solid #FFCDD2;border-radius:10px;padding:16px;margin:16px 0;text-align:center">
                  <div style="font-size:32px;font-weight:800;color:#C62828">J-5</div>
                  <div style="color:#555;font-size:13px">Votre départ de <b>${p.logement_titre}</b> est prévu le <b>${dateSortie}</b></div>
                </div>
                <p>Pensez à :</p>
                <ul style="color:#555;font-size:13px;line-height:2">
                  <li>Préparer vos affaires</li>
                  <li>Remettre les clés au propriétaire</li>
                  <li>Planifier l'état des lieux de sortie</li>
                </ul>
                <a href="https://werdhe.com/dashboard"
                   style="display:inline-block;background:#1B6B3A;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:700">
                  Accéder à mon espace →
                </a>
              </div>
            </div>
          `
        });
        console.log('[CRON J-5] Email envoyé à ' + p.loc_email);
      } catch (emailErr) {
        console.warn('[CRON J-5] Email non envoyé:', emailErr.message);
      }

      // Notification plateforme pour les deux
      await db.query(
        `INSERT INTO alertes
           (proprietaire_id, logement_id, type, titre, description, priorite)
         VALUES ($1, $2, 'loyer_retard', $3, $4, 'haute')`,
        [
          p.proprietaire_id,
          (await db.query('SELECT logement_id FROM reservations WHERE id = $1', [p.reservation_id])).rows[0].logement_id,
          '⚠️ Départ imminent J-5 pour ' + p.logement_titre,
          p.loc_prenom + ' ' + p.loc_nom + ' · Sortie prévue le ' + dateSortie
        ]
      );

      // Notif locataire
      await db.query(
        `INSERT INTO alertes
           (proprietaire_id, destinataire_id, logement_id, type, titre, description, priorite)
         VALUES ($1, $2, $3, 'loyer_retard', $4, $5, 'haute')`,
        [
          p.proprietaire_id,
          p.locataire_id,
          (await db.query('SELECT logement_id FROM reservations WHERE id = $1', [p.reservation_id])).rows[0].logement_id,
          '⚠️ Votre départ est dans 5 jours',
          'Logement : ' + p.logement_titre + ' · Date de sortie : ' + dateSortie
        ]
      );
    }

    console.log('[CRON J-5] ' + result.rows.length + ' rappel(s) envoyé(s)');
  } catch (err) {
    console.error('[CRON J-5] Erreur:', err.message);
  }
});

// ════════════════════════════════════════════════════════
// CRON 4 — Mise en demeure automatique J+5 loyer impayé
// Tourne le 10 de chaque mois à 7h
// ════════════════════════════════════════════════════════
declarer('loyers_impayes', '07:00', async function() {
  console.log('[CRON] Vérification loyers impayés J+5');
  try {
    // Trouver les locations actives dont le loyer du mois courant n'est pas payé
    // et dont on est le 10 du mois (J+5 après l'échéance du 5)
    // (tâche déclarée pour le 10 seulement, voir la fin de ce bloc)

    var result = await db.query(
      `SELECT
         r.id as reservation_id,
         r.locataire_id,
         r.montant_total as loyer,
         l.titre as logement_titre,
         l.proprietaire_id,
         u_loc.nom as loc_nom, u_loc.prenom as loc_prenom,
         u_loc.email as loc_email, u_loc.telephone as loc_tel,
         u_prop.nom as prop_nom, u_prop.prenom as prop_prenom,
         u_prop.email as prop_email
       FROM reservations r
       JOIN logements l ON r.logement_id = l.id
       JOIN users u_loc ON r.locataire_id = u_loc.id
       JOIN users u_prop ON l.proprietaire_id = u_prop.id
       WHERE r.statut = 'confirmee'
         AND r.bail_signe = TRUE
         AND u_prop.plan IN ('pro', 'agence')
         AND NOT EXISTS (
           SELECT 1 FROM paiements p
           WHERE p.reservation_id = r.id
             AND (
               (p.mode_paiement <> 'mobile_money_declare'
                 AND p.statut IN ('complete', 'confirme')
                 AND DATE_TRUNC('month', p.created_at) = DATE_TRUNC('month', NOW()))
               -- Déclaration mobile en attente ou confirmée couvrant ce mois : pas de relance
               OR (p.mode_paiement = 'mobile_money_declare'
                 AND p.statut IN ('declare', 'confirme')
                 AND DATE_TRUNC('month', NOW()) >= DATE_TRUNC('month', p.periode_debut)
                 AND DATE_TRUNC('month', NOW()) < DATE_TRUNC('month', p.periode_debut) + (p.nb_mois * INTERVAL '1 month'))
             )
         )`
    );

    for (var loc of result.rows) {
      // Envoyer mise en demeure par email
      if (process.env.RESEND_API_KEY) {
        try {
          const { Resend } = require('resend');
          const resend = new Resend(process.env.RESEND_API_KEY);

          // Email au locataire
          await resend.emails.send({
            from:    process.env.EMAIL_FROM || 'Werdhe <onboarding@resend.dev>',
            to:      loc.loc_email,
            subject: 'Mise en demeure : loyer impayé',
            html: `
              <div style="font-family:sans-serif;max-width:500px;margin:0 auto">
                <div style="background:#B71C1C;padding:20px;border-radius:12px 12px 0 0">
                  <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 8px;"><tr>
                    <td style="width:30px;height:30px;"><img src="https://werdhe.com/logo192.png" width="30" height="30" alt="Werdhe" style="display:block;border-radius:8px;width:30px;height:30px;" /></td>
                    <td style="padding-left:8px;vertical-align:middle;font-family:-apple-system,'Segoe UI',Arial,sans-serif;font-weight:700;font-size:14px;color:rgba(255,255,255,0.85);">Werdhe</td>
                  </tr></table>
                  <h2 style="color:#fff;margin:0;font-size:19px;">Mise en demeure</h2>
                </div>
                <div style="background:#fff;padding:24px;border-radius:0 0 12px 12px;border:1px solid #e0e0e0">
                  <p>Bonjour <b>${loc.loc_prenom}</b>,</p>
                  <p>Votre loyer du mois en cours pour <b>${loc.logement_titre}</b> n'a pas été reçu.</p>
                  <div style="background:#FFEBEE;border:1px solid #FFCDD2;border-radius:8px;padding:16px;margin:16px 0">
                    <div style="font-size:20px;font-weight:700;color:#B71C1C">
                      ${new Intl.NumberFormat('fr-FR').format(loc.loyer)} GNF
                    </div>
                    <div style="color:#555;font-size:13px">à régler immédiatement</div>
                  </div>
                  <p>Sans règlement sous <b>48h</b>, une procédure de résiliation pourra être engagée.</p>
                  <a href="https://werdhe.com/dashboard"
                     style="display:inline-block;background:#B71C1C;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:700">
                    Payer maintenant →
                  </a>
                </div>
              </div>
            `
          });

          // Email au propriétaire
          await notifier({ userId: loc.proprietaire_id, sujet: 'loyers', push: { titre: 'Loyer impayé', corps: loc.logement_titre + ' : ' + loc.loc_prenom + ' ' + loc.loc_nom, url: '/dashboard/paiements' }, email: function() { return resend.emails.send({
            from:    process.env.EMAIL_FROM || 'Werdhe <onboarding@resend.dev>',
            to:      loc.prop_email,
            subject: 'Loyer impayé pour ' + loc.logement_titre,
            html: `
              <div style="font-family:sans-serif;max-width:500px;margin:0 auto">
                <div style="background:#E65100;padding:20px;border-radius:12px 12px 0 0">
                  <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="width:34px;height:34px;"><img src="https://werdhe.com/logo192.png" width="34" height="34" alt="Werdhe" style="display:block;border-radius:9px;width:34px;height:34px;" /></td><td style="padding-left:9px;vertical-align:middle;font-family:-apple-system,'Segoe UI',Arial,sans-serif;font-weight:800;font-size:17px;color:#fff;">Werdhe · Alerte loyer</td></tr></table>
                </div>
                <div style="background:#fff;padding:24px;border-radius:0 0 12px 12px;border:1px solid #e0e0e0">
                  <p>Bonjour <b>${loc.prop_prenom}</b>,</p>
                  <p>Le loyer de <b>${loc.loc_prenom} ${loc.loc_nom}</b> pour <b>${loc.logement_titre}</b> n'a pas été payé ce mois-ci.</p>
                  <p>Une mise en demeure automatique a été envoyée au locataire.</p>
                  <a href="https://werdhe.com/dashboard"
                     style="display:inline-block;background:#1B6B3A;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:700">
                    Voir mon dashboard →
                  </a>
                </div>
              </div>
            `
          }); } });
        } catch (emailErr) {
          console.warn('[CRON J+5] Email:', emailErr.message);
        }
      }

      // Notification dans l'application pour le locataire
      await db.query(
        `INSERT INTO alertes (locataire_id, logement_id, destinataire_id, type, titre, description, priorite, statut, lu)
         SELECT r.locataire_id, r.logement_id, r.locataire_id, 'loyer_retard', 'Loyer impayé : à régler immédiatement', $2, 'haute', 'active', FALSE
           FROM reservations r WHERE r.id = $1`,
        [loc.reservation_id, 'Votre loyer de ' + new Intl.NumberFormat('fr-FR').format(loc.loyer) + ' GNF pour ' + loc.logement_titre + ' n\'a pas été reçu ce mois-ci.']
      ).catch(console.warn);

      // Alerte dans le dashboard propriétaire
      await db.query(
        `INSERT INTO alertes
           (proprietaire_id, logement_id, type, titre, description, priorite)
         VALUES ($1, $2, 'loyer_retard', $3, $4, 'haute')`,
        [
          loc.proprietaire_id,
          (await db.query('SELECT logement_id FROM reservations WHERE id = $1', [loc.reservation_id])).rows[0].logement_id,
          '⚠️ Loyer impayé J+5 pour ' + loc.logement_titre,
          loc.loc_prenom + ' ' + loc.loc_nom + ' · Mise en demeure envoyée automatiquement'
        ]
      ).catch(console.warn);
    }

    console.log('[CRON J+5]', result.rows.length, 'mise(s) en demeure envoyée(s)');
  } catch (err) {
    console.error('[CRON J+5] Erreur:', err.message);
  }
}, function(d) { return d.getUTCDate() === 10; });

// ════════════════════════════════════════════════════════
// CRON 5 — Nettoyage OTP expirés (toutes les heures)
// ════════════════════════════════════════════════════════
cron.schedule('0 * * * *', async function() {
  try {
    var result = await db.query(
      'DELETE FROM otp_telephone WHERE expire_at < NOW() OR utilise = TRUE'
    );
    if (result.rowCount > 0) {
      console.log('[CRON] ' + result.rowCount + ' OTP expirés supprimés');
    }
  } catch (err) {
    console.warn('[CRON OTP]', err.message);
  }
  // Loyers renouvelés : le nouveau montant s'applique à sa date d'effet.
  try { await require('./loyerBail').appliquerRevisionsEchues(); }
  catch (err) { console.warn('[CRON loyers renouvelés]', err.message); }
});

// ════════════════════════════════════════════════════════
// CRON 6 — Nettoyage logs anciens (tous les dimanches)
// ════════════════════════════════════════════════════════
declarer('nettoyage_journaux', '02:00', async function() {
  try {
    var result = await db.query(
      'DELETE FROM logs_audit WHERE created_at < NOW() - INTERVAL \'90 days\''
    );
    console.log('[CRON] ' + result.rowCount + ' logs anciens supprimés');
    await db.query("DELETE FROM taches_quotidiennes WHERE jour < CURRENT_DATE - 90");
  } catch (err) {
    console.warn('[CRON Logs]', err.message);
  }
}, function(d) { return d.getUTCDay() === 0; });

// ════════════════════════════════════════════════════════
// CRON 7 — Relances abonnement impayé J+3 puis J+5 (blocage)
// Tourne tous les jours à 8h30
// ════════════════════════════════════════════════════════
declarer('abonnements_impayes', '08:30', async function() {
  console.log('[CRON] Vérification abonnements impayés — ' + new Date().toLocaleDateString('fr-FR'));
  try {
    // Relance J+3 : abonnement échu depuis 3 jours ou plus (rattrape un passage manqué,
    // le service gratuit Render pouvant dormir à l'heure du CRON), sans dépasser le stade du blocage
    var rappelsJ3 = await db.query(
      `SELECT a.id, a.user_id, a.plan, u.nom, u.prenom, u.email
       FROM abonnements a
       JOIN users u ON a.user_id = u.id
       WHERE a.statut IN ('actif', 'essai')
         AND a.date_fin::date <= (CURRENT_DATE - INTERVAL '3 days')::date
         AND a.date_fin::date > (CURRENT_DATE - INTERVAL '5 days')::date
         AND a.source <> 'offert'
         AND a.rappel_j3_envoye IS NOT TRUE`
    );

    for (var r3 of rappelsJ3.rows) {
      try {
        await resend.emails.send({
          from:    process.env.EMAIL_FROM || 'Werdhe <onboarding@resend.dev>',
          to:      r3.email,
          subject: 'Votre abonnement Werdhe a expiré',
          html: `
            <div style="font-family:sans-serif;max-width:500px;margin:0 auto">
              <div style="background:#F5A623;padding:20px;border-radius:10px 10px 0 0">
                <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="width:34px;height:34px;"><img src="https://werdhe.com/logo192.png" width="34" height="34" alt="Werdhe" style="display:block;border-radius:9px;width:34px;height:34px;" /></td><td style="padding-left:9px;vertical-align:middle;font-family:-apple-system,'Segoe UI',Arial,sans-serif;font-weight:800;font-size:17px;color:#1B2B22;">Werdhe</td></tr></table>
              </div>
              <div style="background:#fff;padding:24px;border-radius:0 0 10px 10px;border:1px solid #e0e0e0">
                <p>Bonjour <b>${r3.prenom}</b>,</p>
                <p>Votre abonnement <b>${r3.plan}</b> est arrivé à échéance il y a 3 jours.</p>
                <p>Réglez votre abonnement par Mobile Money pour continuer à profiter de toutes les fonctionnalités.</p>
                <p style="color:#B71C1C;font-weight:700">Sans règlement, votre accès sera bloqué dans 2 jours.</p>
                <a href="https://werdhe.com/dashboard/parametres" style="display:inline-block;background:#1B6B3A;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:700">Régler mon abonnement →</a>
              </div>
            </div>
          `
        });
      } catch (emailErr) {
        console.warn('[CRON Abonnement J+3] Email non envoyé:', emailErr.message);
      }

      await db.query('UPDATE abonnements SET rappel_j3_envoye = TRUE WHERE id = $1', [r3.id]);

      await db.query(
        `INSERT INTO alertes (proprietaire_id, destinataire_id, type, titre, description, priorite)
         VALUES ($1, $1, 'autre', $2, $3, 'haute')`,
        [r3.user_id, '⏰ Abonnement expiré depuis 3 jours', 'Plan ' + r3.plan + ', réglez pour éviter le blocage']
      ).catch(console.warn);
    }

    // Relance finale + blocage J+5 : abonnement échu depuis 5 jours ou plus
    // (le drapeau rappel_j5_envoye garantit un seul traitement par abonnement)
    var blocagesJ5 = await db.query(
      `SELECT a.id, a.user_id, a.plan, u.nom, u.prenom, u.email
       FROM abonnements a
       JOIN users u ON a.user_id = u.id
       WHERE a.statut IN ('actif', 'essai')
         AND a.date_fin::date <= (CURRENT_DATE - INTERVAL '5 days')::date
         AND a.source <> 'offert'
         AND a.rappel_j5_envoye IS NOT TRUE`
    );

    for (var r5 of blocagesJ5.rows) {
      try {
        await resend.emails.send({
          from:    process.env.EMAIL_FROM || 'Werdhe <onboarding@resend.dev>',
          to:      r5.email,
          subject: 'Accès Werdhe bloqué : abonnement impayé',
          html: `
            <div style="font-family:sans-serif;max-width:500px;margin:0 auto">
              <div style="background:#B71C1C;padding:20px;border-radius:10px 10px 0 0">
                <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 8px;"><tr>
                  <td style="width:30px;height:30px;"><img src="https://werdhe.com/logo192.png" width="30" height="30" alt="Werdhe" style="display:block;border-radius:8px;width:30px;height:30px;" /></td>
                  <td style="padding-left:8px;vertical-align:middle;font-family:-apple-system,'Segoe UI',Arial,sans-serif;font-weight:700;font-size:14px;color:rgba(255,255,255,0.85);">Werdhe</td>
                </tr></table>
                <h2 style="color:#fff;margin:0;font-size:19px;">Accès bloqué</h2>
              </div>
              <div style="background:#fff;padding:24px;border-radius:0 0 10px 10px;border:1px solid #e0e0e0">
                <p>Bonjour <b>${r5.prenom}</b>,</p>
                <p>Votre abonnement <b>${r5.plan}</b> est resté impayé 5 jours après son échéance.</p>
                <p>Votre accès à Werdhe est désormais bloqué. Contactez <a href="mailto:contact@werdhe.com">contact@werdhe.com</a> ou réglez votre abonnement pour le réactiver.</p>
              </div>
            </div>
          `
        });
      } catch (emailErr) {
        console.warn('[CRON Abonnement J+5] Email non envoyé:', emailErr.message);
      }

      await db.query(
        `UPDATE abonnements SET rappel_j5_envoye = TRUE, statut = 'impaye' WHERE id = $1`,
        [r5.id]
      );
      await db.query(
        `UPDATE users SET plan = 'gratuit', abonnement_bloque = TRUE WHERE id = $1`,
        [r5.user_id]
      );

      // Masquer automatiquement les biens excédant la limite du plan gratuit
      // (les plus récents restent visibles, rien n'est supprimé)
      try {
        await verrouillerBiensExcedentaires(r5.user_id, 'gratuit');
      } catch (maskErr) {
        console.warn('[CRON Abonnement J+5] Masquage biens:', maskErr.message);
      }

      await db.query(
        `INSERT INTO alertes (proprietaire_id, destinataire_id, type, titre, description, priorite)
         VALUES ($1, $1, 'autre', $2, $3, 'haute')`,
        [r5.user_id, '🔒 Accès bloqué : abonnement impayé', 'Plan ' + r5.plan + ', contactez le support pour réactiver']
      ).catch(console.warn);
    }

    console.log('[CRON Abonnements] ' + rappelsJ3.rows.length + ' relance(s) J+3, ' + blocagesJ5.rows.length + ' blocage(s) J+5');
  } catch (err) {
    console.error('[CRON Abonnements] Erreur:', err.message);
  }
});

// ════════════════════════════════════════════════════════
// CRON 8 — Alertes avant expiration de l'abonnement : J-7, J-3, J-1
// Tourne tous les jours à 8h15
// ════════════════════════════════════════════════════════
declarer('abonnements_expiration', '08:15', async function() {
  console.log('[CRON] Alertes expiration abonnement — ' + new Date().toLocaleDateString('fr-FR'));
  try {
    var paliers = [
      { jours: 7, colonne: 'rappel_j7_avant_envoye', priorite: 'normale' },
      { jours: 3, colonne: 'rappel_j3_avant_envoye', priorite: 'haute' },
      { jours: 1, colonne: 'rappel_j1_avant_envoye', priorite: 'haute' },
    ];

    for (var palier of paliers) {
      var result = await db.query(
        `SELECT a.id, a.user_id, a.plan, a.date_fin, u.nom, u.prenom, u.email
         FROM abonnements a
         JOIN users u ON a.user_id = u.id
         WHERE a.statut IN ('actif', 'essai')
           AND a.date_fin::date = (CURRENT_DATE + INTERVAL '${palier.jours} days')::date
           AND a.source <> 'offert'
           AND a.${palier.colonne} IS NOT TRUE`
      );

      for (var r of result.rows) {
        var dateFin = new Date(r.date_fin).toLocaleDateString('fr-FR');
        var libelleJours = palier.jours + ' jour' + (palier.jours > 1 ? 's' : '');

        try {
          await resend.emails.send({
            from:    process.env.EMAIL_FROM || 'Werdhe <onboarding@resend.dev>',
            to:      r.email,
            subject: 'Votre abonnement Werdhe expire dans ' + libelleJours,
            html: `
              <div style="font-family:sans-serif;max-width:500px;margin:0 auto">
                <div style="background:#F5A623;padding:20px;border-radius:10px 10px 0 0">
                  <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="width:34px;height:34px;"><img src="https://werdhe.com/logo192.png" width="34" height="34" alt="Werdhe" style="display:block;border-radius:9px;width:34px;height:34px;" /></td><td style="padding-left:9px;vertical-align:middle;font-family:-apple-system,'Segoe UI',Arial,sans-serif;font-weight:800;font-size:17px;color:#1B2B22;">Werdhe</td></tr></table>
                </div>
                <div style="background:#fff;padding:24px;border-radius:0 0 10px 10px;border:1px solid #e0e0e0">
                  <p>Bonjour <b>${r.prenom}</b>,</p>
                  <p>Votre abonnement <b>${r.plan}</b> expire le <b>${dateFin}</b> (dans <b>${libelleJours}</b>).</p>
                  <p>Renouvelez dès maintenant pour ne pas perdre l'accès à vos fonctionnalités et éviter le masquage automatique de vos biens au-delà de la limite du plan gratuit.</p>
                  <a href="https://werdhe.com/dashboard/parametres" style="display:inline-block;background:#1B6B3A;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:700">Renouveler mon abonnement →</a>
                </div>
              </div>
            `
          });
        } catch (emailErr) {
          console.warn('[CRON Expiration J-' + palier.jours + '] Email non envoyé:', emailErr.message);
        }

        await db.query('UPDATE abonnements SET ' + palier.colonne + ' = TRUE WHERE id = $1', [r.id]);

        await db.query(
          `INSERT INTO alertes (proprietaire_id, destinataire_id, type, titre, description, priorite)
           VALUES ($1, $1, 'autre', $2, $3, $4)`,
          [
            r.user_id,
            'Abonnement expire dans ' + libelleJours,
            'Plan ' + r.plan + ', expire le ' + dateFin + '. Renouvelez pour ne pas perdre l\'accès.',
            palier.priorite
          ]
        ).catch(console.warn);
      }

      if (result.rows.length > 0) {
        console.log('[CRON Expiration J-' + palier.jours + ']', result.rows.length, 'alerte(s) envoyée(s)');
      }
    }
  } catch (err) {
    console.error('[CRON Expiration abonnement] Erreur:', err.message);
  }
});

// ════════════════════════════════════════════════════════
// CRON 9 — Rapport financier mensuel automatique (plan Agence)
// Tourne le 1er de chaque mois à 8h15
// ════════════════════════════════════════════════════════
declarer('rapport_mensuel', '08:15', async function() {
  console.log('[CRON] Rapport financier mensuel — ' + new Date().toLocaleDateString('fr-FR'));
  try {
    var { genererRapportFinancierPDF } = require('./rapportService');
    var result = await db.query(
      `SELECT id, prenom, email FROM users WHERE plan = 'agence'`
    );

    var periode = new Date().toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
    var nbEnvoyes = 0;

    for (var u of result.rows) {
      try {
        var pdfBuffer = await genererRapportFinancierPDF(u.id);
        var ok = await emailService.emailRapportMensuel(u, periode, pdfBuffer);
        if (ok) nbEnvoyes++;
      } catch (err) {
        console.warn('[CRON Rapport mensuel] Échec pour ' + u.email + ':', err.message);
      }
    }

    console.log('[CRON Rapport mensuel]', nbEnvoyes, '/', result.rows.length, 'rapport(s) envoyé(s)');
  } catch (err) {
    console.error('[CRON Rapport mensuel] Erreur:', err.message);
  }
}, function(d) { return d.getUTCDate() === 1; });

// ════════════════════════════════════════════════════════
// CRON 10 — Accès offerts : expiration et rappel J-7
// Tourne tous les jours à 8h05, et une fois au démarrage du serveur : le
// service gratuit Render s'endort, une exécution manquée est donc rattrapée
// au réveil (les requêtes ciblent « échéance dépassée », pas « exactement hier »).
// ════════════════════════════════════════════════════════
async function traiterAccesOfferts() {
  try {
    var bilan = await adminAbonnementService.traiterOffresExpirees();
    if (bilan.expirees > 0 || bilan.rappels > 0) {
      console.log('[CRON Accès offerts] ' + bilan.expirees + ' expiré(s), ' + bilan.rappels + ' rappel(s) J-7');
    }
  } catch (err) {
    console.error('[CRON Accès offerts] Erreur:', err.message);
  }
}
declarer('acces_offerts', '08:05', traiterAccesOfferts);
setTimeout(traiterAccesOfferts, 60 * 1000);

// ════════════════════════════════════════════════════════
// CRON 11 — Rappel d'accusé de réception d'un préavis (48 h)
// Un préavis envoyé sans accusé de réception depuis 48 h : alerte + e-mail
// au destinataire, une seule fois. Tourne toutes les heures.
// ════════════════════════════════════════════════════════
async function rappelsAccusePreavis() {
  try {
    var { enregistrerEvenement } = require('./documentService');
    var { esc } = require('./documentTemplates');
    var result = await db.query(
      `SELECT p.id, p.document_id, p.type, p.date_sortie_estimee,
              r.locataire_id, l.proprietaire_id, l.id as logement_id, l.titre as logement_titre,
              u_loc.prenom as loc_prenom, u_loc.email as loc_email,
              u_prop.prenom as prop_prenom, u_prop.email as prop_email
       FROM preavis p
       JOIN reservations r ON p.reservation_id = r.id
       JOIN logements l ON r.logement_id = l.id
       JOIN users u_loc ON r.locataire_id = u_loc.id
       JOIN users u_prop ON l.proprietaire_id = u_prop.id
       WHERE p.statut = 'envoye'
         AND p.accuse_at IS NULL
         AND p.rappel_envoye_at IS NULL
         AND p.created_at < NOW() - INTERVAL '48 hours'`
    );

    for (var p of result.rows) {
      var versProprio = p.type === 'locataire';
      var destId = versProprio ? p.proprietaire_id : p.locataire_id;
      var destEmail = versProprio ? p.prop_email : p.loc_email;
      var destPrenom = versProprio ? p.prop_prenom : p.loc_prenom;
      var dateDepart = p.date_sortie_estimee ? new Date(p.date_sortie_estimee).toLocaleDateString('fr-FR') : '';

      await db.query(
        `INSERT INTO alertes (proprietaire_id, destinataire_id, logement_id, type, titre, description, priorite)
         VALUES ($1, $2, $3, 'bail_bientot', $4, $5, 'haute')`,
        [p.proprietaire_id, destId, p.logement_id,
          'Rappel : accusez réception du préavis pour ' + p.logement_titre,
          'Un préavis (départ le ' + dateDepart + ') attend votre accusé de réception depuis plus de 48 h.']
      );

      if (process.env.RESEND_API_KEY && destEmail) {
        try {
          const { Resend } = require('resend');
          const resend = new Resend(process.env.RESEND_API_KEY);
          await resend.emails.send({
            from: process.env.EMAIL_FROM || 'Werdhe <onboarding@resend.dev>',
            to: destEmail,
            subject: 'Rappel : accusez réception du préavis pour ' + p.logement_titre,
            html: '<div style="font-family:sans-serif;max-width:500px;margin:0 auto;padding:24px">' +
              '<p>Bonjour <b>' + esc(destPrenom) + '</b>,</p>' +
              '<p>Un préavis concernant <b>' + esc(p.logement_titre) + '</b> (départ prévu le <b>' + esc(dateDepart) + '</b>) vous a été envoyé il y a plus de 48 h et n\'a pas encore fait l\'objet d\'un accusé de réception.</p>' +
              '<p><a href="https://werdhe.com/dashboard" style="display:inline-block;background:#1B6B3A;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:700">Accuser réception →</a></p></div>'
          });
        } catch (e) {
          console.warn('[CRON préavis] e-mail non envoyé:', e.message);
        }
      }

      await db.query('UPDATE preavis SET rappel_envoye_at = NOW() WHERE id = $1', [p.id]);
      if (p.document_id) await enregistrerEvenement(p.document_id, 'rappel', null, { destinataire: destEmail || null });
    }
    if (result.rows.length) console.log('[CRON] Rappels d\'accusé de réception envoyés : ' + result.rows.length);
  } catch (err) {
    console.error('[CRON préavis] Erreur:', err.message);
  }
}
cron.schedule('40 * * * *', rappelsAccusePreavis);
declarer('accuses_preavis', '08:30', rappelsAccusePreavis); // au moins une fois par jour si le serveur dort

// Le serveur vient de (re)démarrer : ce qui aurait dû partir plus tôt aujourd'hui part maintenant.
setTimeout(function() { rattraper(); }, Number(process.env.DELAI_RATTRAPAGE_MS) || 15 * 1000);
cron.schedule('10 * * * *', function() { return rattraper(); });

module.exports = { rappelsAccusePreavis };

// ═════════════════════════════════════════════════
// CRON — Paiement mobile déclaré : quittances des confirmations dont l'envoi n'a pas eu lieu
// (fenêtre d'annulation écoulée, serveur redémarré entre-temps). Chaque minute.
// ═════════════════════════════════════════════════
cron.schedule('* * * * *', async function() {
  require('./santeService').battement();   // « le serveur est vivant » (suivi de l'état des services)
  try {
    var n = await require('./paiementMobileService').balayerQuittances();
    if (n > 0) console.log('[CRON] Quittances mobiles traitées :', n);
  } catch (err) {
    console.error('[CRON] Balayage quittances mobiles :', err.message);
  }
});
