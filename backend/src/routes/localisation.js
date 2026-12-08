const express = require('express');
const router = express.Router();
const {
  getRegions,
  getPrefectures,
  getCommunes,
  getSousPrefectures,
  getQuartiers
} = require('../controllers/localisationController');

router.get('/regions', getRegions);
router.get('/prefectures/:region_id', getPrefectures);
router.get('/communes/:prefecture_id', getCommunes);
router.get('/sous-prefectures/:prefecture_id', getSousPrefectures);
router.get('/quartiers/:commune_id', getQuartiers);

module.exports = router;
