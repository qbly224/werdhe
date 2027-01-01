// Préférences de notification d'un compte (Paramètres → Notifications).
//  - « email » coupe tous les e-mails facultatifs ; les autres clés coupent un sujet entier (e-mail et push).
//  - Une clé absente vaut « activé ».
//  - Les alertes dans l'espace Werdhe restent toujours visibles.
//  - Ne passent PAS par ici, car toujours envoyés : sécurité du compte, documents, quittances, préavis, mises en demeure,
//    signatures, décisions sur une candidature, relance envoyée à la main par un propriétaire.
const db = require('../database');

const CLES = ['email', 'loyers', 'bails', 'pannes', 'messages', 'candidatures'];

function completer(brut) {
  const p = {};
  CLES.forEach(function(c) { p[c] = !(brut && brut[c] === false); });
  return p;
}

async function lire(userId) {
  const r = await db.query('SELECT preferences_notifications FROM users WHERE id = $1', [userId]);
  return completer(r.rows[0] && r.rows[0].preferences_notifications);
}

// Enregistre seulement les clés connues ; renvoie null si une valeur n'est pas un booléen.
async function enregistrer(userId, demande) {
  const choix = {};
  for (const c of CLES) {
    if (!demande || demande[c] === undefined) continue;
    if (typeof demande[c] !== 'boolean') return null;
    choix[c] = demande[c];
  }
  await db.query('UPDATE users SET preferences_notifications = preferences_notifications || $1::jsonb WHERE id = $2', [JSON.stringify(choix), userId]);
  return lire(userId);
}

// Envoie une notification facultative en respectant les choix du destinataire. N'échoue jamais.
// n : { userId, sujet, push: { titre, corps, url }, email: fonction qui envoie l'e-mail }
async function notifier(n) {
  try {
    const p = await lire(n.userId);
    if (!p[n.sujet]) return;
    if (n.push) {
      const { envoyerPush } = require('../routes/push');
      envoyerPush(n.userId, n.push.titre, n.push.corps, n.push.url).catch(function() {});
    }
    if (n.email && p.email) await n.email();
  } catch (err) { console.warn('[Notification ' + n.sujet + ']', err.message); }
}

module.exports = { CLES, lire, enregistrer, notifier };
