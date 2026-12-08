const express = require('express');
const rateLimit = require('express-rate-limit');
const router = express.Router();
const verifierToken = require('../middleware/auth');
const resoudreProprietaireEffectif = require('../middleware/equipe');
const loyer = require('../services/loyerService');

// Relance d'un loyer non payé par le propriétaire, et situation du loyer du mois pour le locataire.
// Tous les droits sont vérifiés ici, côté serveur.

var limiteurRelance = rateLimit({
  windowMs: 60 * 60 * 1000, max: 60, standardHeaders: true, legacyHeaders: false,
  keyGenerator: function(req) { return 'relance:' + (req.user && req.user.id); },
  validate: { keyGeneratorIpFallback: false },
  message: { erreur: 'Trop de tentatives. Réessayez plus tard.' },
});

function repondre(action) {
  return async function(req, res) {
    try { await action(req, res); }
    catch (err) {
      if (err.statutHttp) return res.status(err.statutHttp).json(Object.assign({ erreur: err.message }, err.extra || {}));
      console.error('[Relances loyer]', req.method, req.originalUrl, err.message);
      res.status(500).json({ erreur: 'Erreur serveur' });
    }
  };
}

// Propriétaire (ou membre actif d'une équipe agence : proprietaireEffectifId = le compte agence)
function exigerProprietaire(req, res, next) {
  var r = req.user && req.user.role;
  var estMembre = req.proprietaireEffectifId && req.proprietaireEffectifId !== req.user.id;
  if (r === 'proprietaire' || r === 'les_deux' || estMembre) return next();
  return res.status(403).json({ erreur: 'Réservé aux propriétaires.' });
}

router.post('/relancer', verifierToken, resoudreProprietaireEffectif, exigerProprietaire, limiteurRelance, repondre(async function(req, res) {
  var b = req.body || {};
  res.json(await loyer.relancerLocataire({
    proprietaireId: req.proprietaireEffectifId || req.user.id,
    reservationId: b.reservation_id, logementId: b.logement_id,
  }));
}));

router.get('/mon-loyer', verifierToken, repondre(async function(req, res) {
  res.json({ locations: await loyer.situationsDuLocataire(req.user.id) });
}));

module.exports = router;
