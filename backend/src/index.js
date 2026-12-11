const express   = require('express');
const cors      = require('cors');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
const app       = express();
// Render utilise un proxy - nécessaire pour express-rate-limit
app.set('trust proxy', 1);
// Rate limiter strict pour auth
var authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { erreur: 'Trop de tentatives de connexion. Réessayez dans 15 minutes.' },
  skipSuccessfulRequests: true,
});
app.use('/auth/login', authLimiter);
app.use('/auth/register', authLimiter);
app.use('/auth/inscription', authLimiter);

// Limiter les tentatives de connexion (10 par minute par IP)
const limiteurConnexion = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  message: { erreur: 'Trop de tentatives. Réessayez dans 1 minute.' },
  standardHeaders: true,
  legacyHeaders: false,
});

// Limiter les requêtes API générales (100 par minute par IP)
const limiteurAPI = rateLimit({
  windowMs: 60 * 1000,
  max: 100,
  message: { erreur: 'Trop de requêtes. Réessayez dans 1 minute.' },
});

require('dotenv').config();
require('./services/cronService');

const db = require('./database');

// ── Routes ──────────────────────────────────────────────────────
const authRoutes         = require('./routes/auth');
const logementRoutes     = require('./routes/logements');
const reservationRoutes  = require('./routes/reservations');
const paiementRoutes     = require('./routes/paiements');
const localisationRoutes = require('./routes/localisation');
const photoRoutes        = require('./routes/photos');
const documentRoutes     = require('./routes/documents');
const locataireRoutes    = require('./routes/locataires');
const alerteRoutes       = require('./routes/alertes');
const messagesRoutes     = require('./routes/messages');
const reclamationsRoutes = require('./routes/reclamations');
const scoresRoutes       = require('./routes/scores');
const adminRoutes        = require('./routes/admin');
const preavisRoutes      = require('./routes/preavis');
const abonnementRoutes = require('./routes/abonnements');
const notationsRoutes = require('./routes/notations');
const blogRoutes = require('./routes/blog');
const estimationRoutes = require('./routes/estimation');
const statsRoutes = require('./routes/stats');
const equipeRoutes = require('./routes/equipe');
const supportRoutes = require('./routes/support');
const chatbotRoutes = require('./routes/chatbot');
const adminAbonnementsRoutes = require('./routes/adminAbonnements');
const relancesLoyerRoutes = require('./routes/relancesLoyer');

// ── Vérifier les variables d'environnement obligatoires ──────────
var ENV_REQUISES = ['JWT_SECRET', 'DATABASE_URL'];
var manquantes = ENV_REQUISES.filter(function(v) { return !process.env[v]; });
if (manquantes.length > 0) {
  console.error('Variables d\'environnement manquantes:', manquantes.join(', '));
  process.exit(1);
}
console.log('✅ Variables d\'environnement vérifiées');

// Désactiver console.log en production
if (process.env.NODE_ENV === 'production') {
  console.log = function() {};
}
// Headers de sécurité
app.use(function(req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});
const logger = require('./services/loggerService');

// Middleware de logging des requêtes
app.use(function(req, res, next) {
  var debut = Date.now();
  res.on('finish', function() {
    logger.requete(req, res, Date.now() - debut);
  });
  next();
});

const PORT = process.env.PORT || 3000;
// Headers de cache pour les assets statiques
app.use(function(req, res, next) {
  if (req.path.match(/\.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2)$/)) {
    res.setHeader('Cache-Control', 'public, max-age=31536000'); // 1 an
  } else if (req.path.startsWith('/logements') && req.method === 'GET') {
    res.setHeader('Cache-Control', 'public, max-age=120'); // 2 minutes
  } else if (req.path.startsWith('/localisation') && req.method === 'GET') {
    res.setHeader('Cache-Control', 'public, max-age=3600'); // régions/préfectures/communes de Guinée : quasi statiques (1 h pour voir vite une mise à jour du référentiel)
  } else {
    res.setHeader('Cache-Control', 'no-cache');
  }
  next();
});
// ── CORS — DOIT ÊTRE EN PREMIER ──────────────────────────────────
app.use(cors({
  origin: function(origin, callback) {
    var allowed = [
      'https://werdhe.com',
      'https://www.werdhe.com',
      'https://werdhe.vercel.app',
      'http://localhost:3000',
      'http://localhost:3001'
    ];
    if (!origin || allowed.indexOf(origin) !== -1) {
      callback(null, true);
    } else {
      console.warn('[CORS] Origine refusée :', origin);
      // Ne jamais passer d'Error au callback : cors() la ferait remonter
      // comme une exception non gérée (500 au lieu d'un simple refus),
      // ce qui provoque un échec de preflight OPTIONS illisible côté
      // client au lieu d'un refus CORS propre.
      callback(null, false);
    }
  },
  methods:      ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials:  true
}));
// Rate limiter global — APRÈS CORS
app.use(rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 500,
  message: { erreur: 'Trop de requêtes. Réessayez dans 15 minutes.' },
  standardHeaders: true,
  legacyHeaders: false,
  skip: function(req) {
    return req.method === 'OPTIONS';
  },
}));

const { router: pushRoutes } = require('./routes/push');
app.use('/push', pushRoutes);

const rapportsRoutes = require('./routes/rapports');
app.use('/rapports', rapportsRoutes);

const renouvellements = require('./routes/renouvellements');
app.use('/renouvellements', renouvellements);

const passport = require('./config/passport');
app.use(passport.initialize());
// Compresser toutes les réponses (gzip)
app.use(compression({
  level: 6,
  threshold: 1024,
  filter: function(req, res) {
    if (req.headers['x-no-compression']) return false;
    return compression.filter(req, res);
  }
}));
// ── Body parser — AVANT les routes ───────────────────────────────
// `verify` conserve le corps brut dans req.rawBody : nécessaire pour
// vérifier la signature HMAC du webhook Djomy (POST /paiements/webhook/djomy),
// qui porte sur les octets exacts reçus et non sur le JSON reparsé.
app.use(express.json({
  limit: '10mb',
  verify: function(req, res, buf) { req.rawBody = buf; }
}));
// Appliquer les limites
app.use('/api', limiteurAPI);
app.use('/auth/connexion',              limiteurConnexion);
app.use('/auth/login',                  limiteurConnexion);
app.use('/auth/telephone/envoyer-otp',  limiteurConnexion);
app.use('/auth/telephone/verifier-otp', limiteurConnexion);
app.use('/auth/admin/verifier-2fa',     limiteurConnexion);
app.use(express.urlencoded({ extended: true }));

// ── Routes ───────────────────────────────────────────────────────
app.use('/auth',              authRoutes);
app.use('/logements',         logementRoutes);
app.use('/logements',         photoRoutes);
app.use('/reservations',      reservationRoutes);
app.use('/paiements/mobile',  require('./routes/paiementsMobile'));
app.use('/paiements',         paiementRoutes);
app.use('/relances',          relancesLoyerRoutes);
app.use('/localisation',      localisationRoutes);
app.use('/documents',         documentRoutes);
app.use('/locataires-manuels', locataireRoutes);
app.use('/alertes',           alerteRoutes);
app.use('/messages',          messagesRoutes);
app.use('/reclamations',      reclamationsRoutes);
app.use('/scores',            scoresRoutes);
app.use('/admin/superviseurs', require('./routes/adminSuperviseurs'));
app.use('/admin',             adminRoutes);
app.use('/admin',             adminAbonnementsRoutes);
app.use('/preavis',           preavisRoutes);
app.use('/etats-des-lieux',   require('./routes/etatsDesLieux'));
app.use('/actes',             require('./routes/actes'));
app.use('/abonnements', abonnementRoutes);
app.use('/notations', notationsRoutes);
app.use('/blog', blogRoutes);
app.use('/estimation', estimationRoutes);
app.use('/stats', statsRoutes);
app.use('/avis', require('./routes/avis'));
app.use('/equipe', equipeRoutes);
app.use('/support', supportRoutes);
app.use('/chatbot', chatbotRoutes);

// ── Routes de test ───────────────────────────────────────────────
app.get('/', (req, res) => {
  res.json({
    status:  'ok',
    service: 'Werdhe API',
    version: '1.0.0',
    date:    new Date().toISOString()
  });
});

// Health check pour Render / monitoring
app.get('/health', async (req, res) => {
  try {
    var debut = Date.now();
    await db.query('SELECT 1');
    var duree = Date.now() - debut;
    res.json({
      status:   'healthy',
      database: 'connected',
      latence:  duree + 'ms',
      uptime:   Math.round(process.uptime()) + 's',
      memoire:  Math.round(process.memoryUsage().heapUsed / 1024 / 1024) + 'MB',
      date:     new Date().toISOString()
    });
  } catch (err) {
    res.status(503).json({
      status:   'unhealthy',
      database: 'disconnected',
      erreur:   err.message
    });
  }
});

app.get('/test-db', async (req, res) => {
  try {
    const result = await db.query('SELECT COUNT(*) FROM users');
    res.json({
      message:          'Base de données connectée !',
      nb_utilisateurs:  result.rows[0].count
    });
  } catch (err) {
    res.status(500).json({ erreur: err.message });
  }
});

app.get('/sitemap.xml', async (req, res) => {
  try {
    var logements = await db.query(
      `SELECT id, updated_at FROM logements WHERE statut = 'disponible' LIMIT 1000`
    );
    var articles = await db.query(
      `SELECT slug, updated_at FROM articles_blog WHERE publie = TRUE LIMIT 1000`
    ).catch(function() { return { rows: [] }; });
    var xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n';
    [
      { loc: 'https://werdhe.com/',         priority: '1.0', changefreq: 'daily'  },
      { loc: 'https://werdhe.com/logements', priority: '0.9', changefreq: 'hourly' },
      { loc: 'https://werdhe.com/pricing',   priority: '0.7', changefreq: 'monthly'},
      { loc: 'https://werdhe.com/blog',      priority: '0.8', changefreq: 'daily'  },
      { loc: 'https://werdhe.com/estimation',priority: '0.7', changefreq: 'monthly'},
    ].forEach(function(u) {
      xml += `  <url><loc>${u.loc}</loc><changefreq>${u.changefreq}</changefreq><priority>${u.priority}</priority></url>\n`;
    });
    logements.rows.forEach(function(l) {
      xml += `  <url><loc>https://werdhe.com/logements/${l.id}</loc><changefreq>weekly</changefreq><priority>0.8</priority></url>\n`;
    });
    articles.rows.forEach(function(a) {
      xml += `  <url><loc>https://werdhe.com/blog/${a.slug}</loc><changefreq>monthly</changefreq><priority>0.6</priority></url>\n`;
    });
    xml += '</urlset>';
    res.setHeader('Content-Type', 'application/xml');
    res.send(xml);
  } catch (err) { res.status(500).send('Erreur'); }
});

// ── Démarrage ────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log('Serveur démarré sur le port ' + PORT);
});