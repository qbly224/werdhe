// Suivi de l'état des services : contrôles, historique et alertes.
//   - controler()   : vérifie chaque dépendance (base, e-mails, photos, notifications, tâches planifiées…) ;
//   - enregistrer() : garde une trace dans sante_evenements quand l'état change, et prévient l'administrateur par e-mail ;
//   - planifier()   : relance ce contrôle toutes les 5 minutes tant que le serveur est réveillé.
// Limite à connaître : un serveur endormi (plan gratuit) ou arrêté ne peut pas s'alerter lui-même. Une sonde externe
// (voir docs/SURVEILLANCE.md) reste nécessaire pour détecter une panne totale.
const db = require('../database');

var DEMARRE_LE = new Date();
var INTERVALLE_CONTROLE_MS = 5 * 60 * 1000;
var DELAI_ALERTE_MS = 30 * 60 * 1000;     // pas plus d'une alerte « dégradé / panne » toutes les 30 minutes
var TIMEOUT_MS = 4000;

var etat = {
  dernierEtat: null,          // dernier état global enregistré ('ok' | 'degrade' | 'panne')
  derniereAlerte: 0,
  derniereAlerteEnvoyee: null,
  battementCron: 0,
  erreurs: [],                // erreurs 5xx récentes (anneau de 50)
  emails: [],                 // issues d'envoi récentes { date, ok, message }
  cache: {},                  // résultats de contrôles lents (Cloudinary)
  candidatDegrade: false,     // « dégradé » vu une première fois : confirmé seulement s'il persiste au contrôle suivant
};

// ─── Collecte en mémoire ─────────────────────────────────────────────────
function battement() { etat.battementCron = Date.now(); }

function noterErreur(methode, chemin, statut, message) {
  etat.erreurs.push({ date: new Date().toISOString(), methode: methode, chemin: String(chemin || '').slice(0, 120), statut: statut, message: message ? String(message).slice(0, 160) : undefined });
  if (etat.erreurs.length > 50) etat.erreurs.shift();
}

function noterEmail(ok, message) {
  etat.emails.push({ date: Date.now(), ok: !!ok, message: ok ? undefined : String(message || '').slice(0, 160) });
  if (etat.emails.length > 100) etat.emails.shift();
}

function avecDelai(promesse, ms) {
  return new Promise(function(resolve, reject) {
    var t = setTimeout(function() { reject(new Error('délai dépassé (' + Math.round(ms / 1000) + ' s)')); }, ms);
    promesse.then(function(v) { clearTimeout(t); resolve(v); }, function(e) { clearTimeout(t); reject(e); });
  });
}

function service(id, nom, statut, detail, latence) {
  var s = { id: id, nom: nom, statut: statut, detail: detail };
  if (latence !== undefined) s.latence_ms = latence;
  return s;
}

// ─── Contrôles ───────────────────────────────────────────────────────────
async function controleBase() {
  var debut = Date.now();
  try {
    await avecDelai(db.query('SELECT 1'), TIMEOUT_MS);
    var ms = Date.now() - debut;
    return service('base', 'Base de données', ms > 1500 ? 'degrade' : 'ok', ms > 1500 ? 'Réponse lente' : 'Connectée', ms);
  } catch (err) {
    return service('base', 'Base de données', 'ko', 'Injoignable : ' + err.message);
  }
}

function controleEmails() {
  if (!process.env.RESEND_API_KEY) return service('emails', 'E-mails (Resend)', 'ko', 'Clé Resend absente : aucun e-mail ne peut partir');
  var depuis = Date.now() - 60 * 60 * 1000;
  var recents = etat.emails.filter(function(e) { return e.date >= depuis; });
  var echecs = recents.filter(function(e) { return !e.ok; });
  if (echecs.length >= 3 && echecs.length >= recents.length / 2) {
    return service('emails', 'E-mails (Resend)', 'ko', echecs.length + ' envois échoués sur ' + recents.length + ' depuis 1 h : ' + echecs[echecs.length - 1].message);
  }
  if (echecs.length > 0) return service('emails', 'E-mails (Resend)', 'degrade', echecs.length + ' envoi(s) échoué(s) sur ' + recents.length + ' depuis 1 h');
  return service('emails', 'E-mails (Resend)', 'ok', recents.length ? recents.length + ' envoi(s) réussi(s) depuis 1 h' : 'Configuré (aucun envoi récent)');
}

async function controlePhotos() {
  if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
    return service('photos', 'Photos (Cloudinary)', 'ko', 'Configuration absente : les photos ne peuvent pas être envoyées');
  }
  var c = etat.cache.photos;
  if (c && Date.now() - c.date < 5 * 60 * 1000) return c.resultat;
  var debut = Date.now(), resultat;
  try {
    await avecDelai(require('cloudinary').v2.api.ping(), TIMEOUT_MS);
    resultat = service('photos', 'Photos (Cloudinary)', 'ok', 'Joignable', Date.now() - debut);
  } catch (err) {
    resultat = service('photos', 'Photos (Cloudinary)', 'ko', 'Injoignable : ' + (err.message || (err.error && err.error.message) || 'erreur'));
  }
  etat.cache.photos = { date: Date.now(), resultat: resultat };
  return resultat;
}

function controleNotifications() {
  var ok = !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
  return service('notifications', 'Notifications push', ok ? 'ok' : 'degrade', ok ? 'Clés configurées' : 'Clés VAPID absentes : pas de notifications sur téléphone');
}

function controleGoogle() {
  var ok = !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && process.env.GOOGLE_CALLBACK_URL);
  return service('google', 'Connexion Google', ok ? 'ok' : 'degrade', ok ? 'Configurée' : 'Configuration absente : le bouton « Continuer avec Google » ne fonctionnera pas');
}

var DELAI_DEMARRAGE_S = 150;   // les tâches planifiées battent une fois par minute : on leur laisse le temps de démarrer

async function controleTaches() {
  if (!etat.battementCron) {
    var depuis = Math.round((Date.now() - DEMARRE_LE.getTime()) / 1000);
    return depuis <= DELAI_DEMARRAGE_S
      ? service('taches', 'Tâches planifiées', 'ok', 'Démarrage en cours')
      : service('taches', 'Tâches planifiées', 'ko', 'Jamais démarrées depuis ' + depuis + ' s (rappels de loyer et quittances à risque)');
  }
  var age = Math.round((Date.now() - etat.battementCron) / 1000);
  if (age <= 180) {
    var bilan;
    try { bilan = await require('./tachesQuotidiennes').bilanDuJour(); }
    catch (err) { return service('taches', 'Tâches planifiées', 'degrade', 'Suivi des envois du matin illisible : ' + err.message); }
    var heure = function(d) { return new Date(d).toISOString().slice(11, 16).replace(':', ' h '); };
    if (bilan.matin) return service('taches', 'Tâches planifiées', 'ok', 'Actives. Envois du matin faits à ' + heure(bilan.matin) + (bilan.reveil ? ' (serveur réveillé automatiquement)' : ''));
    // Après 9 h 30, un serveur allumé depuis 10 minutes aurait dû tout rattraper.
    var tard = new Date().toISOString().slice(11, 16) >= '09:30' && Date.now() - DEMARRE_LE.getTime() > 10 * 60 * 1000;
    return service('taches', 'Tâches planifiées', tard ? 'degrade' : 'ok', tard ? 'Les envois du matin ne sont pas terminés' : 'Actives. Envois du matin pas encore faits');
  }
  return service('taches', 'Tâches planifiées', 'ko', 'Arrêtées : dernier battement il y a ' + age + ' s (rappels de loyer et quittances à risque)');
}

function controleConfiguration() {
  var requises = ['JWT_SECRET', 'DATABASE_URL'];
  var manquantes = requises.filter(function(v) { return !process.env[v]; });
  return manquantes.length
    ? service('configuration', 'Configuration du serveur', 'ko', 'Variables manquantes : ' + manquantes.join(', '))
    : service('configuration', 'Configuration du serveur', 'ok', 'Variables obligatoires présentes');
}

function controleErreurs() {
  var depuis = Date.now() - 15 * 60 * 1000;
  var n = etat.erreurs.filter(function(e) { return new Date(e.date).getTime() >= depuis; }).length;
  if (n >= 20) return service('erreurs', 'Erreurs du serveur (15 min)', 'ko', n + ' erreurs serveur : un défaut est probablement en cours');
  if (n >= 5) return service('erreurs', 'Erreurs du serveur (15 min)', 'degrade', n + ' erreurs serveur');
  return service('erreurs', 'Erreurs du serveur (15 min)', 'ok', n === 0 ? 'Aucune' : n + ' erreur(s)');
}

// Calcule l'état de tous les services. Une panne de la base ou de la configuration = « panne » ;
// tout autre service défaillant = « degrade » (le site tourne, mais une fonction ne marche pas).
async function controler() {
  var base = await controleBase();
  var autres = await Promise.all([controleEmails(), controlePhotos(), controleNotifications(), controleGoogle(), controleTaches(), controleConfiguration(), controleErreurs()]);
  var services = [base].concat(autres);
  var critique = services.filter(function(s) { return (s.id === 'base' || s.id === 'configuration') && s.statut === 'ko'; });
  var global = critique.length ? 'panne' : (services.some(function(s) { return s.statut !== 'ok'; }) ? 'degrade' : 'ok');
  return {
    statut: global,
    verifie_le: new Date().toISOString(),
    services: services,
    serveur: {
      demarre_le: DEMARRE_LE.toISOString(),
      uptime_s: Math.round(process.uptime()),
      memoire_mb: Math.round(process.memoryUsage().rss / 1024 / 1024),
      version: (process.env.RENDER_GIT_COMMIT || '').slice(0, 7) || null,
      node: process.version,
    },
  };
}

// Version courte, sans détail, pour les sondes externes : { statut, services: { base: 'ok', ... } }
function resume(rapport) {
  var s = {};
  rapport.services.forEach(function(x) { s[x.id] = x.statut; });
  return { statut: rapport.statut, verifie_le: rapport.verifie_le, services: s };
}

var cacheRapport = null;
async function controlerAvecCache(ttlMs) {
  if (cacheRapport && Date.now() - cacheRapport.date < (ttlMs || 15000)) return cacheRapport.rapport;
  var rapport = await controler();
  cacheRapport = { date: Date.now(), rapport: rapport };
  return rapport;
}

// ─── Historique et alertes ───────────────────────────────────────────────
async function inserer(type, statut, details) {
  try {
    await db.query('INSERT INTO sante_evenements (type, statut, details) VALUES ($1, $2, $3)', [type, statut, JSON.stringify(details || {})]);
    return true;
  } catch (err) {
    console.warn('[Santé] historique non enregistré :', err.message);
    return false;
  }
}

async function enregistrerDemarrage() {
  await inserer('demarrage', null, { version: (process.env.RENDER_GIT_COMMIT || '').slice(0, 7) || null, node: process.version });
  try {
    var r = await db.query(`SELECT statut FROM sante_evenements WHERE type = 'etat' ORDER BY cree_le DESC LIMIT 1`);
    etat.dernierEtat = r.rows[0] ? r.rows[0].statut : null;
  } catch (e) { /* table absente : pas d'historique */ }
}

function problemes(rapport) {
  return rapport.services.filter(function(s) { return s.statut !== 'ok'; }).map(function(s) { return { id: s.id, nom: s.nom, statut: s.statut, detail: s.detail }; });
}

// Enregistre le changement d'état et prévient l'administrateur. Retourne true si une alerte est partie.
async function enregistrer(rapport) {
  var avant = etat.dernierEtat;
  var apres = rapport.statut;
  if (avant === apres) { etat.candidatDegrade = false; return false; }
  // Un « dégradé » passager (réveil du serveur, petit raté d'envoi) ne doit ni polluer l'historique ni déclencher
  // d'alerte : il doit être constaté deux contrôles de suite. Une panne ou un retour à la normale comptent tout de suite.
  if (apres === 'degrade' && !etat.candidatDegrade) { etat.candidatDegrade = true; return false; }
  etat.candidatDegrade = false;
  etat.dernierEtat = apres;
  var details = { problemes: problemes(rapport) };
  await inserer('etat', apres, details);

  var maintenant = Date.now();
  var degrade = apres !== 'ok';
  if (degrade && maintenant - etat.derniereAlerte < DELAI_ALERTE_MS) return false;
  if (!degrade && avant === null) return false;                       // premier contrôle après démarrage : rien à annoncer
  if (!degrade && !etat.derniereAlerteEnvoyee) return false;          // retour à la normale d'un incident jamais signalé
  try {
    var envoye = await require('./emailService').emailAlerteSante({ statut: apres, avant: avant, problemes: details.problemes, date: rapport.verifie_le });
    if (degrade) etat.derniereAlerte = maintenant;
    etat.derniereAlerteEnvoyee = degrade ? { date: rapport.verifie_le, statut: apres } : null;
    return envoye !== false;
  } catch (err) {
    console.warn('[Santé] alerte non envoyée :', err.message);
    return false;
  }
}

async function controleEtEnregistre() {
  var rapport = await controler();
  cacheRapport = { date: Date.now(), rapport: rapport };
  await enregistrer(rapport).catch(function(e) { console.warn('[Santé]', e.message); });
  return rapport;
}

async function historique() {
  try {
    var [evts, compte] = await Promise.all([
      db.query(`SELECT cree_le, type, statut, details FROM sante_evenements ORDER BY cree_le DESC LIMIT 40`),
      db.query(`SELECT COUNT(*) FILTER (WHERE cree_le >= NOW() - INTERVAL '24 hours')::int AS d24,
                       COUNT(*) FILTER (WHERE cree_le >= NOW() - INTERVAL '7 days')::int AS d7
                  FROM sante_evenements WHERE type = 'demarrage'`),
    ]);
    return { disponible: true, evenements: evts.rows, demarrages_24h: compte.rows[0].d24, demarrages_7j: compte.rows[0].d7 };
  } catch (err) {
    return { disponible: false, evenements: [], demarrages_24h: null, demarrages_7j: null, erreur: err.message };
  }
}

function planifier() {
  var t0 = setTimeout(function() { controleEtEnregistre().catch(function() {}); }, 30 * 1000);
  var t = setInterval(function() { controleEtEnregistre().catch(function() {}); }, INTERVALLE_CONTROLE_MS);
  if (t0.unref) t0.unref();
  if (t.unref) t.unref();
}

function etatInterne() { return { dernierEtat: etat.dernierEtat, derniereAlerteEnvoyee: etat.derniereAlerteEnvoyee, erreurs: etat.erreurs.slice(-10).reverse() }; }

module.exports = {
  battement, noterErreur, noterEmail, controler, controlerAvecCache, controleEtEnregistre, resume, enregistrer,
  enregistrerDemarrage, historique, planifier, etatInterne,
  _test: { etat: etat, reinitialiser: function() { etat.dernierEtat = null; etat.derniereAlerte = 0; etat.derniereAlerteEnvoyee = null; etat.erreurs = []; etat.emails = []; etat.cache = {}; etat.battementCron = 0; etat.candidatDegrade = false; cacheRapport = null; },
    vieillirDemarrage: function(s) { DEMARRE_LE = new Date(Date.now() - s * 1000); } },
};
