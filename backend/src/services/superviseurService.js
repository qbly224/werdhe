// Rôle « superviseur » : consultation seule de l'espace admin.
// Tout est vérifié CÔTÉ SERVEUR : les droits sont relus en base à chaque requête (un jeton encore
// valide ne suffit pas si le compte a été suspendu ou si ses droits ont changé), et le masquage
// des données est appliqué dans les réponses de l'API, jamais seulement dans l'interface.
const db = require('../database');

const PERMISSIONS = ['voir_coordonnees', 'voir_revenus', 'voir_documents'];
const TOUT = { voir_coordonnees: true, voir_revenus: true, voir_documents: true };
const RIEN = { voir_coordonnees: false, voir_revenus: false, voir_documents: false };

function normaliserPermissions(p) {
  var r = {};
  PERMISSIONS.forEach(function(k) { r[k] = !!(p && p[k] === true); });
  return r;
}

// Droits effectifs de l'utilisateur du jeton, relus en base. Retourne null si l'accès doit être refusé.
async function droitsDe(user) {
  if (!user) return null;
  if (user.role === 'admin') {
    var a = await db.query('SELECT role, suspendu FROM users WHERE id = $1', [user.id]);
    if (a.rows.length === 0 || a.rows[0].role !== 'admin' || a.rows[0].suspendu === true) return null;
    return { role: 'admin', lectureSeule: false, permissions: Object.assign({}, TOUT) };
  }
  if (user.role === 'superviseur') {
    var r = await db.query(
      `SELECT u.role, u.suspendu, p.voir_coordonnees, p.voir_revenus, p.voir_documents
         FROM users u LEFT JOIN permissions_superviseur p ON p.user_id = u.id
        WHERE u.id = $1`, [user.id]);
    if (r.rows.length === 0 || r.rows[0].role !== 'superviseur' || r.rows[0].suspendu === true) return null;
    return { role: 'superviseur', lectureSeule: true, permissions: normaliserPermissions(r.rows[0]) };
  }
  return null;
}

// Middleware : admin OU superviseur, droits relus en base, posés sur req.droits.
async function lectureAdmin(req, res, next) {
  try {
    var d = await droitsDe(req.user);
    if (!d) return res.status(403).json({ erreur: 'Accès réservé à l\'équipe Werdhe' });
    req.droits = d;
    if (d.lectureSeule) {
      // Garde-fou central : toute réponse JSON destinée à un superviseur passe par le masquage,
      // même si une route oublie de le faire.
      var envoyerJson = res.json.bind(res);
      res.json = function(corps) { return envoyerJson(appliquerDroits(d, corps)); };
    }
    next();
  } catch (err) {
    console.error('[lectureAdmin]', err.message);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

// Middleware : exige une permission (l'admin les a toutes).
function exigerPermission(nom, message) {
  return function(req, res, next) {
    if (req.droits && req.droits.permissions[nom]) return next();
    return res.status(403).json({ erreur: message || 'Cette information n\'est pas ouverte à votre compte', code: 'PERMISSION_REFUSEE', permission: nom });
  };
}

// ─── Masquage ─────────────────────────────────────────────────────────────
function masquerEmail(e) {
  if (e == null || e === '') return e;
  var s = String(e), i = s.indexOf('@');
  if (i < 1) return '***';
  return s.slice(0, Math.min(2, i)) + '***' + s.slice(i);
}
function masquerTelephone(t) {
  if (t == null || t === '') return t;
  var chiffres = String(t).replace(/\D/g, '');
  if (chiffres.length < 4) return '***';
  return '••• •• •• ' + chiffres.slice(-2);
}
var RE_EMAIL = /[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}/g;
var RE_TEL = /\+?\d[\d ().\-]{7,}\d/g;
// Les e-mails sont masqués dans tout texte ; les numéros de téléphone seulement dans les champs de
// texte libre (sinon on abîmerait des dates ou des identifiants).
function masquerTexte(s, texteLibre) {
  var r = String(s).replace(RE_EMAIL, masquerEmail);
  return texteLibre ? r.replace(RE_TEL, masquerTelephone) : r;
}

var CLES_EMAIL = /(^|_)(email|mail)$/i;
var CLES_TEL = /(^|_)(tel|telephone|phone|numero_expediteur)$/i;
var CLES_TEXTE_LIBRE = /^(details?|description|message|motif|motif_refus|commentaire|contenu|note)$/i;
var CLES_SECRETES = /^(mot_de_passe|password|token|google_id|reset_token)$/i;

// Parcourt récursivement un objet/tableau et masque e-mails et téléphones, retire les secrets.
function masquerCoordonnees(valeur) {
  if (Array.isArray(valeur)) return valeur.map(masquerCoordonnees);
  if (valeur && typeof valeur === 'object' && !(valeur instanceof Date)) {
    var r = {};
    Object.keys(valeur).forEach(function(k) {
      var v = valeur[k];
      if (CLES_SECRETES.test(k)) return;
      if (typeof v === 'string' && CLES_EMAIL.test(k)) r[k] = masquerEmail(v);
      else if (typeof v === 'string' && CLES_TEL.test(k)) r[k] = masquerTelephone(v);
      else if (typeof v === 'string') r[k] = masquerTexte(v, CLES_TEXTE_LIBRE.test(k));
      else r[k] = masquerCoordonnees(v);
    });
    return r;
  }
  return valeur;
}

// Retire les secrets (toujours, pour le superviseur) : hash de mot de passe, identifiant Google, pièces d'identité.
function retirerSecrets(valeur, avecIdentite) {
  if (Array.isArray(valeur)) return valeur.map(function(v) { return retirerSecrets(v, avecIdentite); });
  if (valeur && typeof valeur === 'object' && !(valeur instanceof Date)) {
    var r = {};
    Object.keys(valeur).forEach(function(k) {
      if (CLES_SECRETES.test(k)) return;
      if (k === 'identite' && !avecIdentite) return;
      r[k] = retirerSecrets(valeur[k], avecIdentite);
    });
    return r;
  }
  return valeur;
}

var RE_MONTANT = /(montant|revenu|revenus|volume|commission|total_paiements|encaisse|en_attente_montant|prix_mensuel|valeur_mensuelle)/i;
// Masque les montants (null) dans une réponse, récursivement.
function retirerMontants(valeur) {
  if (Array.isArray(valeur)) return valeur.map(retirerMontants);
  if (valeur && typeof valeur === 'object' && !(valeur instanceof Date)) {
    var r = {};
    Object.keys(valeur).forEach(function(k) {
      if (RE_MONTANT.test(k) && (typeof valeur[k] === 'number' || typeof valeur[k] === 'string')) r[k] = null;
      else r[k] = retirerMontants(valeur[k]);
    });
    return r;
  }
  return valeur;
}

// Applique à une réponse JSON les masquages correspondant aux droits (admin : inchangée).
function appliquerDroits(droits, corps, options) {
  if (!droits || !droits.lectureSeule) return corps;
  var o = options || {};
  var r = retirerSecrets(corps, droits.permissions.voir_documents);
  if (!droits.permissions.voir_coordonnees) r = masquerCoordonnees(r);
  if (!droits.permissions.voir_revenus && !o.garderMontants) r = retirerMontants(r);
  return r;
}

module.exports = {
  PERMISSIONS, TOUT, RIEN, normaliserPermissions, droitsDe, lectureAdmin, exigerPermission,
  masquerEmail, masquerTelephone, masquerTexte, masquerCoordonnees, retirerSecrets, retirerMontants, appliquerDroits,
};
