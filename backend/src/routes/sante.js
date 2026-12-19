const express = require('express');
const router = express.Router();
const sante = require('../services/santeService');

// État des services pour les sondes externes : aucun détail sensible, seulement « ok / degrade / ko » par service.
//   200 + "statut":"ok"      : tout va bien ;
//   200 + "statut":"degrade" : une fonction annexe ne marche pas (e-mails, photos, notifications…) ;
//   503 + "statut":"panne"   : base de données ou configuration en panne.
// Une sonde qui cherche le mot « ok » (mot-clé) est alertée dès qu'un service est dégradé ; une sonde qui ne regarde que le
// code HTTP est alertée seulement en cas de panne.
router.get('/services', async (req, res) => {
  try {
    var rapport = await sante.controlerAvecCache(15000);
    res.set('Cache-Control', 'no-store');
    res.status(rapport.statut === 'panne' ? 503 : 200).json(sante.resume(rapport));
  } catch (err) {
    res.status(503).json({ statut: 'panne' });
  }
});

module.exports = router;
