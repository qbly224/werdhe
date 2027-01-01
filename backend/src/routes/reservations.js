const express = require('express');
const { activerLocation } = require('../services/bailService');
const transitions = require('../services/reservationTransitions');
const { reserverLogement, libererSiPlusReserve, STATUTS_RETENANT } = require('../services/logementService');
const router = express.Router();
const crypto = require('crypto');
const db = require('../database');
const verifierToken = require('../middleware/auth');
const {
  creerReservation,
  getMesReservations,
  getReservationsProprietaire,
  traiterReservation,
  annulerReservation
} = require('../controllers/reservationController');
const { envoyerNotification } = require('./push');
const emailService = require('../services/emailService');
const { calculerScore } = require('../services/scoreService');
// Toutes les routes réservations sont protégées
// Un utilisateur doit être connecté pour réserver
var { envoyerPush } = require('./push');
// Locataire
router.post('/', verifierToken, creerReservation);
// ─── HISTORIQUE COMPLET LOCATAIRE ────────────────────────────────
router.get('/historique', verifierToken, async (req, res) => {
  try {
    var [locations, paiements, notations, stats] = await Promise.all([
      db.query(`
        SELECT r.*,
          l.titre as logement_titre,
          l.ville as logement_ville,
          l.adresse as logement_adresse,
          l.prix_mensuel,
          l.photos,
          l.categorie,
          l.nb_chambres,
          l.superficie,
          u.prenom as prop_prenom,
          u.nom as prop_nom,
          u.telephone as prop_telephone,
          u.note_moyenne as prop_note
        FROM reservations r
        JOIN logements l ON r.logement_id = l.id
        JOIN users u ON l.proprietaire_id = u.id
        WHERE r.locataire_id = $1
        ORDER BY r.created_at DESC
      `, [req.user.id]),

      db.query(`
        SELECT p.*, to_char(p.periode_debut, 'YYYY-MM-DD') AS periode_debut_txt,
          l.titre as logement_titre
        FROM paiements p
        JOIN reservations r ON p.reservation_id = r.id
        JOIN logements l ON r.logement_id = l.id
        WHERE r.locataire_id = $1
        ORDER BY p.created_at DESC
      `, [req.user.id]),

      db.query(`
        SELECT n.*,
          u.prenom as auteur_prenom, u.nom as auteur_nom,
          l.titre as logement_titre
        FROM notations n
        JOIN users u ON n.auteur_id = u.id
        JOIN reservations r ON n.reservation_id = r.id
        JOIN logements l ON r.logement_id = l.id
        WHERE n.cible_id = $1 OR n.auteur_id = $1
        ORDER BY n.created_at DESC
      `, [req.user.id]),

      db.query(`
        SELECT
          COUNT(DISTINCT r.id) as nb_locations_total,
          COUNT(DISTINCT r.id) FILTER (WHERE r.statut = 'confirmee') as nb_actives,
          COUNT(DISTINCT r.id) FILTER (WHERE r.statut = 'terminee')  as nb_terminees,
          COALESCE(SUM(p.montant) FILTER (WHERE p.statut IN ('complete', 'confirme')), 0) as total_paye,
          COUNT(DISTINCT p.id) FILTER (WHERE p.statut IN ('complete', 'confirme'))  as nb_paiements,
          COALESCE(AVG(n.note) FILTER (WHERE n.cible_id = $1), 0)    as note_moyenne_recue
        FROM reservations r
        LEFT JOIN paiements p ON p.reservation_id = r.id
        LEFT JOIN notations n ON n.reservation_id = r.id
        WHERE r.locataire_id = $1
      `, [req.user.id]),
    ]);

    res.json({
      locations: locations.rows,
      paiements: paiements.rows,
      notations: notations.rows,
      stats:     stats.rows[0],
    });
  } catch (err) {
    console.error('[GET /reservations/historique]', err.message);
    res.status(500).json({ erreur: err.message });
  }
});
router.get('/mes-reservations', verifierToken, async (req, res) => {
  try {
    var result = await db.query(
  `SELECT r.*,
     l.titre       as logement_titre,
     l.ville       as logement_ville,
     l.adresse     as logement_adresse,
     l.prix_mensuel,
     l.nb_chambres,
     l.superficie,
     l.photos,
     l.categorie,
     l.id          as logement_id,
     l.proprietaire_id,
     u.nom         as prop_nom,
     u.prenom      as prop_prenom,
     u.telephone   as prop_telephone,
     u.email       as prop_email,
     -- Dernier paiement
     (SELECT MAX(p.created_at) FROM paiements p WHERE p.reservation_id = r.id AND p.statut IN ('complete', 'confirme')) as dernier_paiement,
     -- Nombre de paiements effectués
     (SELECT COUNT(*) FROM paiements p WHERE p.reservation_id = r.id AND p.statut IN ('complete', 'confirme')) as nb_paiements
   FROM reservations r
   JOIN logements l ON r.logement_id = l.id
   JOIN users u ON l.proprietaire_id = u.id
   WHERE r.locataire_id = $1
   ORDER BY r.created_at DESC`,
  [req.user.id]
);
    res.json({ reservations: result.rows });
  } catch (err) {
    console.error('[GET /mes-reservations]', err.message);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
});

router.patch('/:id/annuler', verifierToken, annulerReservation);

// Propriétaire
router.get('/proprietaire', verifierToken, getReservationsProprietaire);
router.patch('/:id/traiter', verifierToken, traiterReservation);

// Voir une réservation par son ID (locataire ou proprio)
router.get('/:id/detail', verifierToken, async (req, res) => {
  try {
    const { id } = req.params;
    const result = await db.query(
      `SELECT r.*,
         l.titre as logement_titre, l.ville as logement_ville,
         l.prix_mensuel, l.adresse,
         l.proprietaire_id,
         u_loc.nom    as locataire_nom,
         u_loc.prenom as locataire_prenom,
         u_loc.email  as locataire_email,
         u_loc.telephone as locataire_telephone,
         u_prop.nom    as prop_nom,
         u_prop.prenom as prop_prenom,
         u_prop.telephone as prop_tel,
         u_prop.email  as prop_email
       FROM reservations r
       JOIN logements l     ON r.logement_id   = l.id
       JOIN users u_loc     ON r.locataire_id  = u_loc.id
       JOIN users u_prop    ON l.proprietaire_id = u_prop.id
       WHERE r.id = $1
         AND (r.locataire_id = $2 OR l.proprietaire_id = $2)`,
      [id, req.user.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ erreur: 'Réservation non trouvée' });
    }
    res.json({ reservation: result.rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
});

// Locataire soumet son dossier (change statut en "en_examen")
router.patch('/:id/soumettre-dossier', verifierToken, async (req, res) => {
  try {
    const { id } = req.params;
    const check = await db.query(
      'SELECT id FROM reservations WHERE id = $1 AND locataire_id = $2',
      [id, req.user.id]
    );
    if (check.rows.length === 0) {
      return res.status(403).json({ erreur: 'Non autorisé' });
    }
    const maj = await db.query(
      'UPDATE reservations SET statut = $1, updated_at = NOW() WHERE id = $2 AND statut = ANY($3::text[])',
      ['en_examen', id, transitions.DOSSIER_ATTENDU]
    );
    if (maj.rowCount === 0) return res.status(409).json({ erreur: 'Le dossier n\'est pas demandé pour cette candidature' });
    res.json({ message: 'Dossier soumis', statut: 'en_examen' });
  } catch (err) {
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
});

// Signer le bail (proprio ou locataire)
router.patch('/:id/signer-bail', verifierToken, async (req, res) => {
  try {
    const { id } = req.params;
    const { nom_complet, accepte } = req.body;

    if (!nom_complet || !nom_complet.trim()) {
      return res.status(400).json({ erreur: 'Le nom complet est requis pour signer' });
    }
    if (accepte !== true) {
      return res.status(400).json({ erreur: 'Vous devez accepter les termes du bail pour signer' });
    }

    const resa = await db.query(
      `SELECT r.*, l.proprietaire_id
       FROM reservations r
       JOIN logements l ON r.logement_id = l.id
       WHERE r.id = $1`,
      [id]
    );
    if (resa.rows.length === 0) {
      return res.status(404).json({ erreur: 'Réservation non trouvée' });
    }
    const r = resa.rows[0];
    const estProprio   = req.user.id === r.proprietaire_id;
    const estLocataire = req.user.id === r.locataire_id;

    if (!estProprio && !estLocataire) {
      return res.status(403).json({ erreur: 'Non autorisé' });
    }

    const role = estProprio ? 'proprietaire' : 'locataire';

    // Le bail se signe désormais avec ses conditions particulières (acte « bail ») :
    // l'ancienne signature simple est refusée dès qu'un tel acte existe.
    const acteBail = await db.query(
      `SELECT 1 FROM actes WHERE type = 'bail' AND reservation_id = $1 AND statut <> 'annule' LIMIT 1`, [id]
    ).catch(function() { return { rows: [] }; });
    if (acteBail.rows.length > 0) {
      return res.status(409).json({ erreur: 'Ce bail se signe avec ses conditions particulières : ouvrez le bail depuis la location.' });
    }

    // Chacun à son tour : le propriétaire après la caution, le locataire après la signature du propriétaire.
    const signables = estProprio ? ['caution_payee', 'bail_en_cours'] : ['bail_signe_proprio'];
    if (!signables.includes(r.statut)) {
      return res.status(409).json({ erreur: 'Ce bail n\'est pas prêt à être signé' + (estLocataire && r.statut === 'bail_en_cours' ? ' : le propriétaire doit signer en premier' : '') });
    }

    const dejaSigne = await db.query(
      `SELECT id FROM signatures_bail WHERE reservation_id = $1 AND signataire_id = $2`,
      [id, req.user.id]
    );
    if (dejaSigne.rows.length > 0) {
      return res.status(400).json({ erreur: 'Vous avez déjà signé ce bail' });
    }

    let nouveauStatut = r.statut;
    if (estProprio) {
      nouveauStatut = 'bail_signe_proprio';
    } else if (estLocataire) {
      // Locataire signe en dernier → location confirmée
      nouveauStatut = 'confirmee';

      await activerLocation(r);
    }

    await db.query(
      'UPDATE reservations SET statut = $1, bail_signe = TRUE, updated_at = NOW() WHERE id = $2',
      [nouveauStatut, id]
    );

    // Enregistrer la preuve de signature électronique (nom, IP, user-agent, horodatage)
    const ipAdresse = (req.headers['x-forwarded-for'] || req.ip || '').toString().split(',')[0].trim();
    const userAgent = req.headers['user-agent'] || '';
    const hashSignature = crypto
      .createHash('sha256')
      .update([id, req.user.id, nom_complet.trim(), new Date().toISOString()].join('|'))
      .digest('hex');

    await db.query(
      `INSERT INTO signatures_bail
         (reservation_id, signataire_id, role, nom_complet, ip_adresse, user_agent, hash_signature)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [id, req.user.id, role, nom_complet.trim(), ipAdresse, userAgent, hashSignature]
    ).catch(function(err) {
      console.warn('[Signature bail] Non enregistrée:', err.message);
    });

    const signatures = await db.query(
      `SELECT role, nom_complet, signe_at FROM signatures_bail WHERE reservation_id = $1`,
      [id]
    );

    res.json({
      message: 'Bail signé',
      statut: nouveauStatut,
      signatures: signatures.rows,
      bail_complet: nouveauStatut === 'confirmee',
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
});

// ─── STATUT DE SIGNATURE DU BAIL ──────────────────────────────────
router.get('/:id/signatures', verifierToken, async (req, res) => {
  try {
    const { id } = req.params;
    const check = await db.query(
      `SELECT r.locataire_id, l.proprietaire_id
       FROM reservations r
       JOIN logements l ON r.logement_id = l.id
       WHERE r.id = $1`,
      [id]
    );
    if (check.rows.length === 0) {
      return res.status(404).json({ erreur: 'Réservation non trouvée' });
    }
    const r = check.rows[0];
    if (req.user.id !== r.locataire_id && req.user.id !== r.proprietaire_id) {
      return res.status(403).json({ erreur: 'Non autorisé' });
    }

    const signatures = await db.query(
      `SELECT role, nom_complet, signe_at FROM signatures_bail WHERE reservation_id = $1 ORDER BY signe_at`,
      [id]
    );
    res.json({ signatures: signatures.rows });
  } catch (err) {
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
});

// ─── VOIR UNE RÉSERVATION PAR SON ID ─────────────────────────────
// Utilisé par ReservationLocataire.js pour charger les données réelles
router.get('/:id', verifierToken, async (req, res) => {
  try {
    const { id } = req.params;

    const result = await db.query(
      `SELECT
         r.*,
         l.titre          AS logement_titre,
         l.adresse        AS logement_adresse,
         l.ville          AS logement_ville,
         l.prix_mensuel,
         l.nb_chambres,
         l.superficie,
         l.proprietaire_id,
         u_loc.nom        AS locataire_nom,
         u_loc.prenom     AS locataire_prenom,
         u_loc.email      AS locataire_email,
         u_loc.telephone  AS locataire_telephone,
         u_prop.nom       AS prop_nom,
         u_prop.prenom    AS prop_prenom,
         u_prop.email     AS prop_email,
         u_prop.telephone AS prop_tel
       FROM reservations r
       JOIN logements l    ON r.logement_id    = l.id
       JOIN users u_loc    ON r.locataire_id   = u_loc.id
       JOIN users u_prop   ON l.proprietaire_id = u_prop.id
       WHERE r.id = $1
         AND (r.locataire_id = $2 OR l.proprietaire_id = $2)`,
      [id, req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ erreur: 'Réservation non trouvée' });
    }

    res.json({ reservation: result.rows[0] });

  } catch (err) {
    console.error('GET /reservations/:id', err.message);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
});

// ─── DÉCISION DU PROPRIÉTAIRE ─────────────────────────────────────
// Accepter / Refuser / Demander le dossier
router.patch('/:id/decision', verifierToken, async (req, res) => {
  try {
    const { id }           = req.params;
    const { decision, motif } = req.body;

    const departs = transitions.departsPour(transitions.DECISIONS, decision);
    if (!departs) return res.status(400).json({ erreur: 'Décision invalide' });

    const check = await db.query(
      `SELECT r.id, r.locataire_id, r.logement_id, l.proprietaire_id, l.titre as logement_titre,
              l.ville as logement_ville, l.prix_mensuel,
              u_loc.prenom as locataire_prenom, u_loc.nom as locataire_nom, u_loc.email as locataire_email,
              u_prop.prenom as prop_prenom, u_prop.nom as prop_nom
       FROM reservations r
       JOIN logements l ON r.logement_id = l.id
       JOIN users u_loc ON r.locataire_id = u_loc.id
       JOIN users u_prop ON l.proprietaire_id = u_prop.id
       WHERE r.id = $1 AND l.proprietaire_id = $2`,
      [id, req.user.id]
    );

    if (check.rows.length === 0) {
      return res.status(403).json({ erreur: 'Non autorisé' });
    }

    const r = check.rows[0];

    const nouveauStatut = decision;

    const maj = await db.query(
      `UPDATE reservations SET statut = $1, motif_refus = $2, updated_at = NOW() WHERE id = $3 AND statut = ANY($4::text[])`,
      [nouveauStatut, motif || null, id, departs]
    );
    if (maj.rowCount === 0) {
      return res.status(409).json({ erreur: 'Cette décision n\'est plus possible à cette étape. Actualisez la page.' });
    }

    // Une réservation abandonnée libère le logement si c'était la seule à le retenir.
    if (['refusee', 'annulee', 'terminee'].includes(nouveauStatut)) {
      await libererSiPlusReserve(db, check.rows[0].logement_id).catch(function(err) {
        console.warn('[Logement] Libération après décision:', err.message);
      });
    }

    // ── Notification pour le LOCATAIRE ──────────────────────────
    var titreNotif = '';
    var descNotif  = '';

    if (decision === 'acceptee') {
      titreNotif = '🎉 Candidature acceptée !';
      descNotif  = 'Votre dossier pour ' + r.logement_titre + ' a été accepté. Passez aux échanges.';
    } else if (decision === 'dossier_requis') {
      titreNotif = '📁 Dossier demandé';
      descNotif  = 'Le propriétaire de ' + r.logement_titre + ' demande votre dossier complet.';
    } else if (decision === 'refusee') {
      titreNotif = '❌ Candidature refusée';
      descNotif  = 'Votre candidature pour ' + r.logement_titre + ' n\'a pas été retenue.' + (motif ? ' Motif : ' + motif : '');
    } else if (decision === 'bail_en_cours') {
      titreNotif = '📝 Bail prêt à signer';
      descNotif  = 'Le bail pour ' + r.logement_titre + ' est prêt. Signez-le pour finaliser votre location.';
    }

    if (titreNotif) {
      await db.query(
        `INSERT INTO alertes
           (proprietaire_id, destinataire_id, logement_id, type, titre, description, priorite)
         SELECT $1, $2, r.logement_id, 'bail_bientot', $3, $4, 'haute'
         FROM reservations r WHERE r.id = $5`,
        [r.proprietaire_id, r.locataire_id, titreNotif, descNotif, id]
      ).catch(function(err) {
        console.warn('[Notif locataire] Non bloquant:', err.message);
      });
    }

    // Envoyer une notification push au locataire
    if (titreNotif) {
      envoyerNotification(r.locataire_id, titreNotif, descNotif, '/dashboard/reservations');
    }
    envoyerPush(
      r.locataire_id,
      '✅ Candidature acceptée !',
      'Votre candidature pour ' + r.logement_titre + ' a été acceptée !',
      '/dashboard/reservations'
    ).catch(console.warn);
    
    if (decision === 'acceptee') {
       emailService.emailCandidatureAcceptee(
        { prenom: r.locataire_prenom, email: r.locataire_email },
        { prenom: r.prop_prenom, nom: r.prop_nom },
        { titre: r.logement_titre, ville: r.logement_ville, prix_mensuel: r.prix_mensuel }
      ).catch(console.warn);
   } else if (decision === 'refusee') {
     emailService.emailCandidatureRefusee(
      { prenom: r.locataire_prenom, email: r.locataire_email },
      { titre: r.logement_titre },
      motif || null
    ).catch(console.warn);
   }

    res.json({ message: 'Décision enregistrée', statut: nouveauStatut });

  } catch (err) {
    console.error('PATCH /reservations/:id/decision', err.message);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
});

// ─── CHANGER LE STATUT (transitions autorisées uniquement) ────────
// Utilisé pour : passer en caution_requise, echanges, bail_en_cours
router.patch('/:id/statut', verifierToken, async (req, res) => {
  try {
    const { id } = req.params;
    const { statut } = req.body;

    // Récupérer la réservation et le proprio du logement
    const resa = await db.query(
      `SELECT r.*, l.proprietaire_id
       FROM reservations r
       JOIN logements l ON r.logement_id = l.id
       WHERE r.id = $1`,
      [id]
    );

    if (resa.rows.length === 0) {
      return res.status(404).json({ erreur: 'Réservation non trouvée' });
    }

    const r = resa.rows[0];
    const estProprietaire = req.user.id === r.proprietaire_id;
    const estLocataire    = req.user.id === r.locataire_id;

    // Un tiers n'a aucun droit sur la réservation (404 : on ne révèle pas qu'elle existe).
    if (!estProprietaire && !estLocataire) {
      return res.status(404).json({ erreur: 'Réservation non trouvée' });
    }

    const departs = transitions.departsPour(
      estProprietaire ? transitions.PAR_PROPRIETAIRE : transitions.PAR_LOCATAIRE, statut);
    if (!departs) {
      return res.status(400).json({ erreur: 'Transition non autorisée vers ' + statut });
    }

    // Le statut de départ est contrôlé dans la mise à jour elle-même : deux requêtes simultanées ne passent pas.
    const maj = await db.query(
      'UPDATE reservations SET statut = $1, updated_at = NOW() WHERE id = $2 AND statut = ANY($3::text[])',
      [statut, id, departs]
    );
    if (maj.rowCount === 0) {
      return res.status(409).json({
        erreur: statut === 'caution_requise'
          ? 'La caution n\'est possible qu\'après acceptation de votre candidature'
          : 'Ce changement n\'est pas possible à cette étape'
      });
    }

    res.json({ message: 'Statut mis à jour', statut });

  } catch (err) {
    console.error('PATCH /reservations/:id/statut', err.message);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
});

// ─── LOCATAIRE SOUMET SON DOSSIER ─────────────────────────────────
// Upload du dossier locataire avec fichiers
const multer = require('multer');
const uploadDossier = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

router.post('/:id/dossier', verifierToken, uploadDossier.fields([
  { name: 'cni',    maxCount: 1 },
  { name: 'emploi', maxCount: 1 },
  { name: 'paie',   maxCount: 1 },
  { name: 'garant', maxCount: 1 },
]), async (req, res) => {
  try {
    console.log('[Dossier] Fichiers reçus:', Object.keys(req.files || {}));
    console.log('[Dossier] Réservation ID:', req.params.id);
    const { id } = req.params;

    const check = await db.query(
      'SELECT id, statut FROM reservations WHERE id = $1 AND locataire_id = $2',
      [id, req.user.id]
    );
    if (check.rows.length === 0) {
      return res.status(403).json({ erreur: 'Non autorisé' });
    }
    // Avant tout envoi de fichier : une candidature refusée ou déjà conclue ne repart pas en examen.
    if (!transitions.DOSSIER_ATTENDU.includes(check.rows[0].statut)) {
      return res.status(409).json({ erreur: 'Le dossier n\'est pas demandé pour cette candidature' });
    }

   const { cloudinary } = require('../services/cloudinaryService');
    var urls = {};

    // Uploader chaque fichier sur Cloudinary
    var champs = ['cni', 'emploi', 'paie', 'garant'];
    for (var i = 0; i < champs.length; i++) {
      var champ = champs[i];
      if (!req.files || !req.files[champ] || !req.files[champ][0]) continue;

      var fichier = req.files[champ][0];
      var isImage = fichier.mimetype.startsWith('image/');
      var buffer  = fichier.buffer.toString('base64');
      var dataUri = 'data:' + fichier.mimetype + ';base64,' + buffer;

      try {
        var uploadResult = await cloudinary.uploader.upload(dataUri, {
          folder:        'werdhe/dossiers',
          resource_type: isImage ? 'image' : 'raw',
          type:          'upload',
          access_mode:   'public',
          public_id:     'doc_' + champ + '_' + id + '_' + Date.now()
        });
        var fileUrl = uploadResult.secure_url;
        if (!isImage) {
          fileUrl = fileUrl.replace('/raw/upload/', '/raw/upload/fl_attachment/');
        }
        urls['doc_' + champ + '_url'] = fileUrl;
        console.log('[Dossier] Upload', champ, ':', fileUrl);
      } catch (uploadErr) {
        console.warn('[Dossier] Upload', champ, 'échoué:', uploadErr.message);
      }
    }

    // Mettre à jour le statut et les URLs en base
    const maj = await db.query(
      `UPDATE reservations SET
         statut          = 'en_examen',
         doc_cni_url     = COALESCE($1, doc_cni_url),
         doc_emploi_url  = COALESCE($2, doc_emploi_url),
         doc_paie_url    = COALESCE($3, doc_paie_url),
         doc_garant_url  = COALESCE($4, doc_garant_url),
         updated_at      = NOW()
       WHERE id = $5 AND statut = ANY($6::text[])`,
      [
        urls.doc_cni_url    || null,
        urls.doc_emploi_url || null,
        urls.doc_paie_url   || null,
        urls.doc_garant_url || null,
        id,
        transitions.DOSSIER_ATTENDU
      ]
    );
    if (maj.rowCount === 0) return res.status(409).json({ erreur: 'Le dossier n\'est pas demandé pour cette candidature' });

    res.json({ message: 'Dossier soumis', statut: 'en_examen', urls });

  } catch (err) {
    console.error('[POST dossier]', err.message);
    res.status(500).json({ erreur: 'Erreur serveur : ' + err.message });
  }
});

// Route pour visualiser un document de dossier
router.get('/:id/document/:champ', verifierToken, async (req, res) => {
  try {
    const { id, champ } = req.params;

    var colonnes = {
      cni:    'doc_cni_url',
      emploi: 'doc_emploi_url',
      paie:   'doc_paie_url',
      garant: 'doc_garant_url'
    };

    var colonne = colonnes[champ];
    if (!colonne) return res.status(400).json({ erreur: 'Champ invalide' });

    var result = await db.query(
      `SELECT r.${colonne}
       FROM reservations r
       JOIN logements l ON r.logement_id = l.id
       WHERE r.id = $1
         AND (l.proprietaire_id = $2 OR r.locataire_id = $2)`,
      [id, req.user.id]
    );

    if (!result.rows[0] || !result.rows[0][colonne]) {
      return res.status(404).json({ erreur: 'Document non trouvé' });
    }

    var url = result.rows[0][colonne];

    // Rediriger vers l'URL Cloudinary
    res.redirect(url);

  } catch (err) {
    console.error('[GET document]', err.message);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
});

// ─── LOCATAIRE PAIE LA CAUTION ────────────────────────────────────
// Le logement passe en « reserve » : il disparaît de la recherche et plus personne
// ne peut candidater ou verser de caution dessus jusqu'au bail ou à l'abandon.
router.patch('/:id/payer-caution', verifierToken, async (req, res) => {
  const client = await db.connect();
  try {
    const { id } = req.params;
    const { mode_paiement } = req.body;

    await client.query('BEGIN');

    // Verrou sur la réservation puis sur le logement : deux cautions simultanées
    // sur le même logement ne peuvent pas passer toutes les deux.
    const resa = await client.query(
      'SELECT id, logement_id, statut FROM reservations WHERE id = $1 AND locataire_id = $2 FOR UPDATE',
      [id, req.user.id]
    );
    if (resa.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(403).json({ erreur: 'Non autorisé' });
    }
    const r = resa.rows[0];

    if (r.statut === 'caution_payee') {
      await client.query('ROLLBACK');
      return res.json({ message: 'Caution déjà enregistrée', statut: 'caution_payee' });
    }
    if (r.statut !== 'caution_requise') {
      await client.query('ROLLBACK');
      return res.status(409).json({ erreur: 'La caution n\'est pas demandée pour cette réservation' });
    }

    const log = await client.query('SELECT id, statut FROM logements WHERE id = $1 FOR UPDATE', [r.logement_id]);
    const statutLogement = log.rows.length ? log.rows[0].statut : null;
    if (statutLogement === 'loue' || statutLogement === 'suspendu' || statutLogement === null) {
      await client.query('ROLLBACK');
      return res.status(409).json({ erreur: 'Ce logement n\'est plus disponible' });
    }
    if (statutLogement === 'reserve') {
      const autre = await client.query(
        'SELECT 1 FROM reservations WHERE logement_id = $1 AND id <> $2 AND statut = ANY($3::text[]) LIMIT 1',
        [r.logement_id, id, STATUTS_RETENANT]
      );
      if (autre.rows.length > 0) {
        await client.query('ROLLBACK');
        return res.status(409).json({ erreur: 'Ce logement vient d\'être réservé par un autre locataire' });
      }
    }

    await client.query(
      `UPDATE reservations
       SET statut                = 'caution_payee',
           mode_paiement_caution = $1,
           date_paiement_caution = NOW(),
           updated_at            = NOW()
       WHERE id = $2`,
      [mode_paiement || 'non_precise', id]
    );
    await reserverLogement(client, r.logement_id);

    await client.query('COMMIT');
    res.json({ message: 'Caution enregistrée', statut: 'caution_payee' });

  } catch (err) {
    await client.query('ROLLBACK').catch(function() {});
    console.error('PATCH /reservations/:id/payer-caution', err.message);
    res.status(500).json({ erreur: 'Erreur serveur' });
  } finally {
    client.release();
  }
});
module.exports = router;