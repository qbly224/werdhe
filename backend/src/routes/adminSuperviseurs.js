// Gestion des comptes « superviseur » (consultation seule) — réservé à l'administrateur.
// Le superviseur ne reçoit jamais de mot de passe : une invitation e-mail lui permet de le choisir.
const express = require('express');
const crypto  = require('crypto');
const bcrypt  = require('bcrypt');
const Joi     = require('joi');
const router  = express.Router();
const db      = require('../database');
const verifierToken = require('../middleware/auth');
const audit   = require('../services/auditService');
const emailService = require('../services/emailService');
const { PERMISSIONS, normaliserPermissions } = require('../services/superviseurService');

const VALIDITE_INVITATION_H = 72;

// Le rôle est relu en base : un JWT d'admin encore valide ne suffit pas si le compte a perdu son rôle.
async function exigerAdmin(req, res, next) {
  try {
    if (!req.user || req.user.role !== 'admin') return res.status(403).json({ erreur: 'Accès réservé aux administrateurs' });
    var r = await db.query('SELECT role, suspendu FROM users WHERE id = $1', [req.user.id]);
    if (r.rows.length === 0 || r.rows[0].role !== 'admin' || r.rows[0].suspendu === true) {
      return res.status(403).json({ erreur: 'Accès réservé aux administrateurs' });
    }
    next();
  } catch (err) {
    console.error('[Superviseurs] vérification admin:', err.message);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}
var garde = [verifierToken, exigerAdmin];

function gerer(action) {
  return async function(req, res) {
    try { await action(req, res); }
    catch (err) {
      if (err.statutHttp) return res.status(err.statutHttp).json({ erreur: err.message });
      console.error('[Superviseurs]', req.method, req.originalUrl, err.message);
      res.status(500).json({ erreur: 'Erreur serveur' });
    }
  };
}
function refuser(statut, message) { var e = new Error(message); e.statutHttp = statut; return e; }

const schemaPermissions = Joi.object({
  voir_coordonnees: Joi.boolean().default(false),
  voir_revenus:     Joi.boolean().default(false),
  voir_documents:   Joi.boolean().default(false),
}).default({});

const schemaCreation = Joi.object({
  email:  Joi.string().trim().lowercase().email().max(255).required(),
  prenom: Joi.string().trim().min(1).max(100).required(),
  nom:    Joi.string().trim().min(1).max(100).required(),
  permissions: schemaPermissions,
});
const schemaModification = Joi.object({
  voir_coordonnees: Joi.boolean(),
  voir_revenus:     Joi.boolean(),
  voir_documents:   Joi.boolean(),
}).min(1);

function valider(schema, corps) {
  var r = schema.validate(corps || {}, { abortEarly: true, stripUnknown: true });
  if (r.error) throw refuser(400, r.error.details[0].message);
  return r.value;
}

async function envoyerInvitation(user, ip) {
  var token = crypto.randomBytes(32).toString('hex');
  var expireAt = new Date(Date.now() + VALIDITE_INVITATION_H * 3600 * 1000);
  // Une seule invitation valide à la fois
  await db.query('UPDATE reinitialisations_mot_de_passe SET utilise = TRUE WHERE user_id = $1 AND utilise = FALSE', [user.id]);
  await db.query(
    'INSERT INTO reinitialisations_mot_de_passe (user_id, token, expire_at, ip_address) VALUES ($1, $2, $3, $4)',
    [user.id, token, expireAt, ip]
  );
  var lien = (process.env.FRONTEND_URL || 'https://werdhe.com') + '/reset-password?token=' + token;
  var envoye = await emailService.emailInvitationSuperviseur(user, lien, VALIDITE_INVITATION_H);
  return envoye !== false;
}

const SELECT_SUPERVISEUR = `
  SELECT u.id, u.prenom, u.nom, u.email, u.suspendu, u.created_at,
         COALESCE(p.voir_coordonnees, FALSE) AS voir_coordonnees,
         COALESCE(p.voir_revenus, FALSE)     AS voir_revenus,
         COALESCE(p.voir_documents, FALSE)   AS voir_documents,
         (SELECT MAX(l.created_at) FROM logs_audit l WHERE l.user_id = u.id AND l.action = 'superviseur_login_2fa') AS derniere_connexion,
         EXISTS (SELECT 1 FROM reinitialisations_mot_de_passe r WHERE r.user_id = u.id AND r.utilise = FALSE AND r.expire_at > NOW()) AS invitation_en_attente
    FROM users u LEFT JOIN permissions_superviseur p ON p.user_id = u.id
   WHERE u.role = 'superviseur'`;

router.get('/', garde, gerer(async function(req, res) {
  var r = await db.query(SELECT_SUPERVISEUR + ' ORDER BY u.created_at DESC');
  res.json({ superviseurs: r.rows });
}));

router.post('/', garde, gerer(async function(req, res) {
  var d = valider(schemaCreation, req.body);
  var existe = await db.query('SELECT id FROM users WHERE LOWER(email) = $1', [d.email]);
  if (existe.rows.length > 0) throw refuser(409, 'Cette adresse e-mail est déjà utilisée par un compte Werdhe');

  var perms = normaliserPermissions(d.permissions);
  // Mot de passe aléatoire inutilisable : le superviseur choisira le sien via l'invitation.
  var hash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10);
  var client = await db.connect();
  var user;
  try {
    await client.query('BEGIN');
    var ins = await client.query(
      `INSERT INTO users (email, prenom, nom, role, mot_de_passe, onboarding_termine, plan)
       VALUES ($1, $2, $3, 'superviseur', $4, TRUE, 'gratuit') RETURNING id, email, prenom, nom`,
      [d.email, d.prenom, d.nom, hash]
    );
    user = ins.rows[0];
    await client.query(
      `INSERT INTO permissions_superviseur (user_id, voir_coordonnees, voir_revenus, voir_documents, cree_par)
       VALUES ($1, $2, $3, $4, $5)`,
      [user.id, perms.voir_coordonnees, perms.voir_revenus, perms.voir_documents, req.user.id]
    );
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(function() {});
    throw err;
  } finally {
    client.release();
  }
  await audit.log(req.user.id, 'superviseur_cree', { superviseur_id: user.id, email: user.email, permissions: perms }, req.ip);
  var envoye = await envoyerInvitation(user, req.ip);
  res.status(201).json({ message: envoye ? 'Compte créé, invitation envoyée' : 'Compte créé, mais l\'e-mail d\'invitation n\'a pas pu être envoyé : utilisez « Renvoyer l\'invitation »', invitation_envoyee: envoye, id: user.id });
}));

router.patch('/:id/permissions', garde, gerer(async function(req, res) {
  var d = valider(schemaModification, req.body);
  var u = await db.query(`SELECT id FROM users WHERE id = $1 AND role = 'superviseur'`, [req.params.id]);
  if (u.rows.length === 0) throw refuser(404, 'Superviseur introuvable');
  var avant = await db.query('SELECT * FROM permissions_superviseur WHERE user_id = $1', [req.params.id]);
  var courant = normaliserPermissions(avant.rows[0]);
  var apres = Object.assign({}, courant);
  PERMISSIONS.forEach(function(k) { if (typeof d[k] === 'boolean') apres[k] = d[k]; });
  await db.query(
    `INSERT INTO permissions_superviseur (user_id, voir_coordonnees, voir_revenus, voir_documents, cree_par)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (user_id) DO UPDATE SET voir_coordonnees = $2, voir_revenus = $3, voir_documents = $4, modifie_le = NOW()`,
    [req.params.id, apres.voir_coordonnees, apres.voir_revenus, apres.voir_documents, req.user.id]
  );
  await audit.log(req.user.id, 'superviseur_permissions', { superviseur_id: req.params.id, avant: courant, apres: apres }, req.ip);
  res.json({ message: 'Droits mis à jour', permissions: apres });
}));

router.patch('/:id/suspendre', garde, gerer(async function(req, res) {
  var u = await db.query(`SELECT suspendu FROM users WHERE id = $1 AND role = 'superviseur'`, [req.params.id]);
  if (u.rows.length === 0) throw refuser(404, 'Superviseur introuvable');
  var nouveau = !u.rows[0].suspendu;
  await db.query('UPDATE users SET suspendu = $1 WHERE id = $2', [nouveau, req.params.id]);
  await audit.log(req.user.id, nouveau ? 'superviseur_suspendu' : 'superviseur_reactive', { superviseur_id: req.params.id }, req.ip);
  res.json({ message: nouveau ? 'Accès suspendu' : 'Accès rétabli', suspendu: nouveau });
}));

router.post('/:id/invitation', garde, gerer(async function(req, res) {
  var u = await db.query(`SELECT id, email, prenom, nom FROM users WHERE id = $1 AND role = 'superviseur'`, [req.params.id]);
  if (u.rows.length === 0) throw refuser(404, 'Superviseur introuvable');
  var envoye = await envoyerInvitation(u.rows[0], req.ip);
  await audit.log(req.user.id, 'superviseur_invitation', { superviseur_id: req.params.id }, req.ip);
  if (!envoye) throw refuser(502, 'L\'e-mail n\'a pas pu être envoyé. Réessayez dans un instant.');
  res.json({ message: 'Invitation renvoyée' });
}));

module.exports = router;
