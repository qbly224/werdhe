const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcrypt');
const db = require('../database');
const emailService = require('./emailService');
const audit = require('./auditService');

// Connexion / inscription avec Google.
//
// Trois jetons, tous signés côté serveur avec une clé DÉRIVÉE de JWT_SECRET (jamais JWT_SECRET lui-même :
// un jeton d'ici ne peut donc pas servir de jeton de session, et inversement) :
//  - « état » OAuth : signé + lié au navigateur par un cookie (protection CSRF), 10 minutes ;
//  - « profil Google » : identité renvoyée par Google, à confirmer par le choix du profil, 15 minutes,
//    UN SEUL usage ; le navigateur n'envoie jamais d'identité, seulement ce jeton et le rôle choisi ;
//  - la session (JWT habituel), émise comme pour une connexion normale.

var ROLES_AUTORISES = ['proprietaire', 'locataire'];   // jamais « admin » ni « les_deux » par cette voie
var VALIDITE_ETAT_S = 10 * 60;
var VALIDITE_PROFIL_S = 15 * 60;

function cle() {
  return crypto.createHmac('sha256', String(process.env.JWT_SECRET || '')).update('werdhe:google-oauth:v1').digest();
}

function erreur(statutHttp, message, code) {
  var e = new Error(message);
  e.statutHttp = statutHttp;
  e.code = code;
  return e;
}

// ── État OAuth + cookie anti-CSRF ─────────────────────────────────────
function creerEtat(flux, role) {
  var nonce = crypto.randomBytes(18).toString('hex');
  var etat = jwt.sign({ typ: 'google_etat', flux: flux, role: role || null, nonce: nonce }, cle(), { expiresIn: VALIDITE_ETAT_S });
  return { etat: etat, nonce: nonce };
}

// Retourne { flux, role } ou lève une erreur si l'état est invalide, expiré, ou non lié à ce navigateur.
function verifierEtat(etat, nonceCookie) {
  var p;
  try { p = jwt.verify(String(etat || ''), cle()); } catch (e) { throw erreur(400, 'État invalide ou expiré', 'etat_invalide'); }
  if (p.typ !== 'google_etat' || !nonceCookie) throw erreur(400, 'État invalide', 'etat_invalide');
  var a = Buffer.from(String(p.nonce)), b = Buffer.from(String(nonceCookie));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) throw erreur(400, 'État invalide', 'etat_invalide');
  return { flux: p.flux === 'inscription' ? 'inscription' : 'connexion', role: ROLES_AUTORISES.indexOf(p.role) !== -1 ? p.role : null };
}

function lireCookie(req, nom) {
  var brut = req.headers && req.headers.cookie;
  if (!brut) return null;
  var parts = brut.split(';');
  for (var i = 0; i < parts.length; i++) {
    var kv = parts[i].trim();
    if (kv.indexOf(nom + '=') === 0) return decodeURIComponent(kv.slice(nom.length + 1));
  }
  return null;
}

// ── Jeton « profil Google » à usage unique ────────────────────────────
var utilises = new Map();   // jti → expiration (ms). Un compte déjà créé est de toute façon refusé en base.
setInterval(function() {
  var maintenant = Date.now();
  utilises.forEach(function(exp, jti) { if (exp < maintenant) utilises.delete(jti); });
}, 5 * 60 * 1000).unref();

function photoAcceptee(url) {
  try {
    var u = new URL(String(url || ''));
    return u.protocol === 'https:' && /(^|\.)googleusercontent\.com$/.test(u.hostname) ? u.toString() : null;
  } catch (e) { return null; }
}

function creerJetonProfil(profil) {
  var jti = crypto.randomBytes(16).toString('hex');
  return jwt.sign({
    typ: 'google_profil', jti: jti,
    google_id: String(profil.googleId), email: String(profil.email).toLowerCase(),
    prenom: String(profil.prenom || '').slice(0, 100), nom: String(profil.nom || '').slice(0, 100),
    photo: photoAcceptee(profil.photo),
  }, cle(), { expiresIn: VALIDITE_PROFIL_S });
}

function lireJetonProfil(token) {
  var p;
  try { p = jwt.verify(String(token || ''), cle()); }
  catch (e) { throw erreur(410, 'La session a expiré, reconnectez-vous avec Google.', 'expire'); }
  if (p.typ !== 'google_profil' || !p.jti) throw erreur(400, 'Jeton invalide', 'invalide');
  if (utilises.has(p.jti)) throw erreur(410, 'Ce lien a déjà été utilisé.', 'utilise');
  return p;
}

// Consomme le jeton (synchrone : deux requêtes simultanées ne peuvent pas passer toutes les deux).
function consommer(p) { utilises.set(p.jti, (p.exp || 0) * 1000 + 60 * 1000); }
function rendre(p) { utilises.delete(p.jti); }

function apercuProfil(p) {
  return { prenom: p.prenom, nom: p.nom, email: p.email, photo: p.photo || null };
}

// ── Comptes ───────────────────────────────────────────────────────────
async function trouverUtilisateur(googleId, email) {
  var r = await db.query('SELECT * FROM users WHERE google_id = $1 OR LOWER(email) = LOWER($2) LIMIT 1', [googleId, email]);
  return r.rows[0] || null;
}

async function lierGoogle(user, googleId) {
  if (!user.google_id) {
    await db.query('UPDATE users SET google_id = $1 WHERE id = $2 AND google_id IS NULL', [googleId, user.id]);
  }
}

// Création du compte : mêmes étapes que l'inscription classique (e-mail de bienvenue, plan Gratuit pour un propriétaire).
async function creerCompte(p, role, ip) {
  if (ROLES_AUTORISES.indexOf(role) === -1) throw erreur(400, 'Profil invalide', 'role_invalide');
  // Mot de passe inutilisable : un compte Google se connecte par Google (ou définit un mot de passe via « mot de passe oublié »).
  var inutilisable = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10);
  var r = await db.query(
    `INSERT INTO users (email, prenom, nom, google_id, role, mot_de_passe) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
    [p.email, p.prenom || '', p.nom || '', p.google_id, role, inutilisable]
  );
  var user = r.rows[0];
  emailService.emailBienvenue(user).catch(console.warn);
  if (role === 'proprietaire') {
    await db.query(`INSERT INTO abonnements (user_id, plan, statut) VALUES ($1, 'gratuit', 'actif')`, [user.id]).catch(console.warn);
  }
  await audit.log(user.id, 'inscription', { email: user.email, role: user.role, via: 'google' }, ip).catch(console.warn);
  return user;
}

function emettreSession(user) {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role, nom: user.nom, prenom: user.prenom, plan: user.plan || 'gratuit', onboarding_termine: user.onboarding_termine || false, visite_terminee: user.visite_terminee || false },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  );
}

function utilisateurPublic(user) {
  return { id: user.id, nom: user.nom, prenom: user.prenom, email: user.email, role: user.role, telephone: user.telephone, plan: user.plan || 'gratuit', onboarding_termine: user.onboarding_termine || false, visite_terminee: user.visite_terminee || false };
}

module.exports = {
  ROLES_AUTORISES, erreur, creerEtat, verifierEtat, lireCookie,
  creerJetonProfil, lireJetonProfil, consommer, rendre, apercuProfil,
  trouverUtilisateur, lierGoogle, creerCompte, emettreSession, utilisateurPublic,
};
