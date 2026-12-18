// Paiement mobile (Orange Money / MTN Mobile Money) : configuration et règles partagées.

// Le paiement mobile direct (depuis Werdhe) n'est pas encore intégré : le prestataire n'est pas choisi.
// Ce drapeau permet de l'activer plus tard sans refaire l'interface. Variable d'environnement
// PAIEMENT_MOBILE_DIRECT_ACTIF=true pour l'activer ; faux par défaut.
const PAIEMENT_MOBILE_DIRECT_ACTIF = String(process.env.PAIEMENT_MOBILE_DIRECT_ACTIF || '').toLowerCase() === 'true';

const OPERATEURS = {
  orange_money: { label: 'Orange Money' },
  mtn_momo:     { label: 'MTN Mobile Money' },
};

// Espèces : le locataire signale qu'il a remis l'argent en main propre, le propriétaire le confirme.
// Même circuit que les déclarations mobiles (période, confirmation, quittances par mois), sans code de
// transaction saisi : une référence « ESP-XXXXXX » est générée.
const ESPECES = 'especes';
const LABEL_ESPECES = 'Espèces';

// Délai pendant lequel le propriétaire peut annuler sa décision (confirmer / contester) avant que la
// quittance ne parte par e-mail et que le locataire soit prévenu.
const DELAI_ANNULATION_MS = 10 * 1000;

// Nombre maximum de mois payables d'avance en une fois (déclaration mobile ou espèces).
// Doit rester égal à la contrainte paiements_nb_mois_check (migration 026).
const NB_MOIS_MAX = 12;

// Le loyer est payable avant le 5 de chaque mois ; un rappel part 3 jours avant (le 2), une relance 5 jours après (le 10).
const JOUR_ECHEANCE = 5;

// Numéro guinéen : 9 chiffres commençant par 6. On accepte la saisie avec espaces, points, tirets
// et l'indicatif (+224 / 00224 / 224) et on renvoie les 9 chiffres, ou null si invalide.
function normaliserNumero(valeur) {
  if (valeur === undefined || valeur === null) return null;
  var chiffres = String(valeur).replace(/[\s.\-()]/g, '');
  chiffres = chiffres.replace(/^\+?224/, '').replace(/^00224/, '');
  return /^6\d{8}$/.test(chiffres) ? chiffres : null;
}

// Code de transaction : lettres, chiffres, point, tiret, soulignement ; 4 à 40 caractères.
function normaliserCode(valeur) {
  var code = String(valeur || '').trim();
  return /^[A-Za-z0-9._-]{4,40}$/.test(code) ? code : null;
}

module.exports = { PAIEMENT_MOBILE_DIRECT_ACTIF, OPERATEURS, ESPECES, LABEL_ESPECES, DELAI_ANNULATION_MS, NB_MOIS_MAX, JOUR_ECHEANCE, normaliserNumero, normaliserCode };
