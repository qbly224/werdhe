// Plan du site (sitemap.xml) : pages publiques, annonces disponibles et articles publiés.
// Sert de point d'entrée aux moteurs de recherche. Le domaine de référence (SITE_URL) est celui des
// balises « canonical » du site : il doit rester identique partout.
const SITE_URL = (process.env.SITE_URL || 'https://www.werdhe.com').replace(/\/+$/, '');

const PAGES = [
  { chemin: '/',                              changefreq: 'daily',   priority: '1.0' },
  { chemin: '/logements',                     changefreq: 'hourly',  priority: '0.9' },
  { chemin: '/trouver-un-logement',             changefreq: 'weekly',  priority: '0.9' },
  { chemin: '/location-guinee',               changefreq: 'weekly',  priority: '0.9' },
  { chemin: '/location-immobiliere-conakry',  changefreq: 'weekly',  priority: '0.9' },
  { chemin: '/gestion-immobiliere-guinee',    changefreq: 'weekly',  priority: '0.9' },
  { chemin: '/blog',                          changefreq: 'daily',   priority: '0.8' },
  { chemin: '/estimation',                    changefreq: 'monthly', priority: '0.7' },
  { chemin: '/pricing',                       changefreq: 'monthly', priority: '0.7' },
  { chemin: '/a-propos',                      changefreq: 'monthly', priority: '0.5' },
  { chemin: '/contact',                       changefreq: 'monthly', priority: '0.5' },
];

function echapper(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}
function jour(d) {
  if (!d) return null;
  var date = new Date(d);
  return isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
}
function url(loc, changefreq, priority, lastmod) {
  return '  <url><loc>' + echapper(loc) + '</loc>' + (lastmod ? '<lastmod>' + lastmod + '</lastmod>' : '') +
    '<changefreq>' + changefreq + '</changefreq><priority>' + priority + '</priority></url>\n';
}

async function genererSitemap(db) {
  // La table logements n'a pas de colonne updated_at : on date les annonces avec created_at.
  var logements = await db.query(
    `SELECT id, created_at FROM logements
      WHERE statut = 'disponible' AND COALESCE(masque, FALSE) = FALSE
      ORDER BY created_at DESC LIMIT 2000`
  );
  var articles = await db.query(
    `SELECT slug, updated_at, created_at FROM articles_blog WHERE publie = TRUE ORDER BY created_at DESC LIMIT 2000`
  ).catch(function() { return { rows: [] }; });

  var xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n';
  PAGES.forEach(function(p) { xml += url(SITE_URL + p.chemin, p.changefreq, p.priority); });
  logements.rows.forEach(function(l) { xml += url(SITE_URL + '/logements/' + l.id, 'weekly', '0.8', jour(l.created_at)); });
  articles.rows.forEach(function(a) { xml += url(SITE_URL + '/blog/' + encodeURIComponent(a.slug), 'monthly', '0.6', jour(a.updated_at || a.created_at)); });
  return xml + '</urlset>\n';
}

module.exports = { genererSitemap, SITE_URL, PAGES };
