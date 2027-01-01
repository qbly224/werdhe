const jwt = require('jsonwebtoken');
const db  = require('../database');

// Compte de test exempté du blocage en lecture seule (abonnement impayé)
var EMAIL_EXEMPT_BLOCAGE = 'loc@gmail.com';
var METHODES_ECRITURE = ['POST', 'PUT', 'PATCH', 'DELETE'];

module.exports = function verifierToken(req, res, next) {
  var token = null;
  var authHeader = req.headers['authorization'];

  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.split(' ')[1];
  } else if (req.query.token) {
    token = req.query.token;
  }

  if (!token) {
    return res.status(401).json({ erreur: 'Accès refusé - Token manquant' });
  }

  try {
    var decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded;

    // Le compte est relu en base à chaque requête : un jeton encore valide ne suffit pas si le compte
    // a été suspendu ou supprimé, ou si son rôle a changé depuis la connexion.
    db.query('SELECT role, suspendu, abonnement_bloque FROM users WHERE id = $1', [decoded.id])
      .then(function(result) {
        var compte = result.rows[0];
        if (!compte) {
          return res.status(401).json({ erreur: 'Compte introuvable. Reconnectez-vous.', code: 'COMPTE_INTROUVABLE' });
        }
        // 401 (et non 403) : l'application efface la session et renvoie à la connexion, qui affiche le motif.
        if (compte.suspendu === true) {
          return res.status(401).json({ erreur: 'Compte suspendu. Contactez le support.', code: 'COMPTE_SUSPENDU' });
        }
        req.user.role = compte.role;

        // Compte superviseur : consultation seule. Aucune écriture, nulle part, quelle que soit la route.
        if (compte.role === 'superviseur' && METHODES_ECRITURE.includes(req.method)) {
          return res.status(403).json({ erreur: 'Compte superviseur : consultation seule, aucune modification possible', code: 'LECTURE_SEULE' });
        }

        // Abonnement impayé (bloqué au J+5) : lecture seule — aucune nouvelle
        // action n'est autorisée, quelle qu'elle soit, à l'exception du compte
        // de test, des comptes admin, et des routes de paiement/renouvellement
        // de l'abonnement lui-même (sinon un compte bloqué ne pourrait plus
        // jamais régler sa facture pour se débloquer).
        if (
          compte.abonnement_bloque &&
          METHODES_ECRITURE.includes(req.method) &&
          compte.role !== 'admin' &&
          decoded.email !== EMAIL_EXEMPT_BLOCAGE &&
          !req.originalUrl.startsWith('/abonnements')
        ) {
          return res.status(403).json({
            erreur: 'Votre abonnement est impayé, votre compte est en lecture seule. Renouvelez votre abonnement pour continuer.',
            code:   'ABONNEMENT_BLOQUE'
          });
        }

        next();
      })
      .catch(function(err) {
        // Sans pouvoir vérifier le compte, on n'ouvre pas l'accès.
        console.error('[verifierToken] Vérification du compte:', err.message);
        if (!res.headersSent) res.status(503).json({ erreur: 'Service momentanément indisponible. Réessayez.' });
      });
  } catch (err) {
    return res.status(403).json({ erreur: 'Token invalide ou expiré' });
  }
};