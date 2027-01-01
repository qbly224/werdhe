// Les deux aides du tableau de bord : « bienvenue » (présentation) et « visite » (visite guidée).
//  - « Ne plus afficher », ou aller jusqu'au bout : enregistré sur le compte, donc valable sur tous les appareils.
//  - « Plus tard » : l'aide revient à la prochaine connexion, jamais deux fois pendant la même.
import api from './api';

var CLE_VU = 'werdhe-tutoriels-vus';
var COLONNE = { bienvenue: 'onboarding_termine', visite: 'visite_terminee' };

function lire(cle) { try { return localStorage.getItem(cle); } catch (e) { return null; } }
function ecrire(cle, v) { try { localStorage.setItem(cle, v); } catch (e) { /* stockage indisponible */ } }
function cleLocale(guide, user) { return 'werdhe-tuto-' + guide + '-' + user.id; }

// Chaque connexion a son propre jeton : sa fin suffit à la reconnaître.
function connexion() { return (lire('token') || '').slice(-12); }

// Une seule aide par connexion : la visite n'arrive pas juste après la présentation.
export function dejaVuCetteConnexion() { return lire(CLE_VU) === connexion(); }
export function marquerVu() { ecrire(CLE_VU, connexion()); }

function enregistrer(guide, user) {
  ecrire(cleLocale(guide, user), 'true');
  api.patch('/auth/onboarding-termine', { guide: guide }).catch(function() { /* réessayé au prochain affichage */ });
}

export function estMasque(guide, user) {
  if (user[COLONNE[guide]]) return true;
  // Choix fait sur cet appareil mais pas encore connu du compte (hors ligne, ou ancienne version du site).
  var ancien = guide === 'visite' && lire('werdhe-tour-' + user.role + '-done');
  if (lire(cleLocale(guide, user)) || ancien) { enregistrer(guide, user); return true; }
  return false;
}

export function nePlusAfficher(guide, user, majUser) {
  enregistrer(guide, user);
  majUser({ [COLONNE[guide]]: true });
}
