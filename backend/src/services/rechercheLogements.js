// Recherche de logements : comprend les mots (sans accents ni majuscules), le type de bien, le nombre de
// chambres et le budget dans une même phrase. Ex. « Villa à Kipé, autour de 3M GNF », « studio à Matam sous 1,5M ».

// Types proposés au visiteur -> catégories enregistrées sur les annonces.
var FAMILLES = {
  appartement: ['appartement'],
  villa:       ['villa_luxe', 'villa_standard', 'maison_moderne'],
  maison:      ['maison_moderne', 'maison_banco', 'maison_chantier', 'concession', 'villa_luxe', 'villa_standard'],
  studio:      ['studio_moderne'],
  chambre:     ['chambre_habitant', 'chambre_cour'],
  duplex:      ['duplex'],
  bureau:      ['bureau'],
  boutique:    ['boutique', 'local_commercial'],
};
// Mots de la recherche -> famille (français et anglais, singulier et pluriel).
var MOTS_TYPE = {
  appartement: 'appartement', appartements: 'appartement', appart: 'appartement', apartment: 'appartement', apartments: 'appartement', flat: 'appartement',
  villa: 'villa', villas: 'villa', maison: 'maison', maisons: 'maison', house: 'maison', houses: 'maison',
  studio: 'studio', studios: 'studio', chambre: 'chambre', chambres: 'chambre', room: 'chambre', rooms: 'chambre',
  duplex: 'duplex', bureau: 'bureau', bureaux: 'bureau', office: 'bureau', offices: 'bureau',
  boutique: 'boutique', boutiques: 'boutique', shop: 'boutique',
};
var MOTS_VIDES = new Set(('a au aux d de des du en et l la le les un une ou par pour sur dans avec pres vers chez je cherche louer location locations ' +
  'logement logements gnf fg franc francs guineens mois maximum minimum max min budget prix the in at for rent to of near with and my month').split(' '));

function normaliser(t) {
  return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’`-]/g, ' ').replace(/\s+/g, ' ').trim();
}

// Même normalisation côté base (l'extension « unaccent » n'est pas installée).
function sqlNormaliser(expr) {
  return `translate(lower(${expr}), 'àâäáãéèêëíìîïóòôöõúùûüçñ''’\`-', 'aaaaaeeeeiiiiooooouuuucn    ')`;
}

// Région de l'annonce ; les anciennes annonces sans région la déduisent de leur commune.
var SQL_REGION = `COALESCE(reg.nom, (SELECT r2.nom FROM communes c2 JOIN prefectures p2 ON p2.id = c2.prefecture_id
  JOIN regions r2 ON r2.id = p2.region_id WHERE lower(c2.nom) = lower(l.ville) LIMIT 1), '')`;
var JOINTURES = `LEFT JOIN regions reg ON reg.id = l.region_id
  LEFT JOIN prefectures pref ON pref.id = l.prefecture_id
  LEFT JOIN communes com ON com.id = l.commune_id`;
var SQL_LIEUX = sqlNormaliser(`concat_ws(' ', l.ville, com.nom, pref.nom, ${SQL_REGION})`);
var SQL_TEXTE = sqlNormaliser(`concat_ws(' ', l.titre, l.quartier, l.adresse, l.ville, l.description, com.nom, pref.nom, ${SQL_REGION})`);

var NOMBRE = '(\\d{1,3}(?: \\d{3})+|\\d+(?:[.,]\\d+)?) ?(millions?|million|mille|m|k)?(?![a-z0-9²])';

function montant(chiffres, unite) {
  var n = /^\d{1,3}( \d{3})+$/.test(chiffres) ? Number(chiffres.replace(/ /g, '')) : Number(chiffres.replace(',', '.'));
  if (/^m/.test(unite || '') && unite !== 'mille') n *= 1000000;
  else if (unite === 'k' || unite === 'mille') n *= 1000;
  return Math.round(n);
}

// Texte libre -> { mots, familles, prixMin, prixMax, chambresMin, superficieMin }
function analyser(texte) {
  var t = normaliser(String(texte || '').slice(0, 200)).replace(/[;:!?()"«»]/g, ' ');
  var res = { mots: [], familles: [], prixMin: null, prixMax: null, chambresMin: null, superficieMin: null };
  function extraire(motif, action) {
    t = t.replace(new RegExp(motif, 'g'), function() { return action(Array.prototype.slice.call(arguments)) === false ? arguments[0] : ' '; });
  }
  extraire('(\\d+) ?m(?:2|²)(?![a-z0-9])', function(m) { res.superficieMin = Number(m[1]); });
  extraire('(\\d{1,2}) ?(?:chambres?|ch|bedrooms?)(?![a-z0-9])', function(m) { res.chambresMin = Number(m[1]); });
  extraire('(?:sous|moins de|jusqu a|max(?:imum)?|under|below|up to|less than|<) ?' + NOMBRE, function(m) { res.prixMax = montant(m[1], m[2]); });
  extraire('(?:plus de|au moins|a partir de|min(?:imum)?|over|more than|from|>) ?' + NOMBRE, function(m) { res.prixMin = montant(m[1], m[2]); });
  extraire('(?:autour de|environ|vers|around|about|~)? ?' + NOMBRE, function(m) {
    var n = montant(m[1], m[2]);
    if (n < 50000) return false;            // « F3 », « 12 »… : pas un loyer, on garde le mot
    if (res.prixMin !== null || res.prixMax !== null) return;
    res.prixMin = Math.round(n * 0.75); res.prixMax = Math.round(n * 1.25);
  });
  t.replace(/[.,]/g, ' ').split(' ').forEach(function(mot) {
    if (!mot || MOTS_VIDES.has(mot)) return;
    if (MOTS_TYPE[mot]) { if (res.familles.indexOf(MOTS_TYPE[mot]) === -1) res.familles.push(MOTS_TYPE[mot]); return; }
    if (res.mots.length < 8) res.mots.push(mot);
  });
  return res;
}

// Catégories pour un filtre de type : une famille (« villa ») ou une catégorie exacte (« villa_luxe »).
function categoriesPour(type) {
  return Object.prototype.hasOwnProperty.call(FAMILLES, type) ? FAMILLES[type] : [String(type)];
}

function motif(mot) { return '%' + mot.replace(/[\\%_]/g, '\\$&') + '%'; }

// Ajoute les conditions SQL de recherche. ajouter(valeur) enregistre un paramètre et renvoie « $n ».
function conditionsRecherche(texte, ajouter) {
  var a = analyser(texte), conds = [];
  if (a.familles.length) {
    var cats = [].concat.apply([], a.familles.map(categoriesPour));
    // Le type de bien, ou le mot dans le texte de l'annonce (« studio » dans le titre).
    conds.push('(l.categorie = ANY(' + ajouter(cats) + '::text[]) OR ' +
      a.familles.map(function(f) { return SQL_TEXTE + ' LIKE ' + ajouter(motif(f)); }).join(' OR ') + ')');
  }
  a.mots.forEach(function(mot) { conds.push(SQL_TEXTE + ' LIKE ' + ajouter(motif(mot))); });
  if (a.prixMin !== null)       conds.push('l.prix_mensuel >= ' + ajouter(a.prixMin));
  if (a.prixMax !== null)       conds.push('l.prix_mensuel <= ' + ajouter(a.prixMax));
  if (a.chambresMin !== null)   conds.push('l.nb_chambres >= ' + ajouter(a.chambresMin));
  if (a.superficieMin !== null) conds.push('l.superficie >= ' + ajouter(a.superficieMin));
  return conds;
}

// Filtre « ville » : commune, préfecture ou région (« Conakry » trouve Ratoma, Matam…).
function conditionVille(ville, ajouter) { return SQL_LIEUX + ' LIKE ' + ajouter(motif(normaliser(ville))); }

module.exports = { normaliser, analyser, categoriesPour, conditionsRecherche, conditionVille, JOINTURES };
