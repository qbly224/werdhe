/* eslint-disable */
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronDown, Check } from 'lucide-react';
import SEO from '../components/SEO';
import SiteHeader from '../components/SiteHeader';
import SiteFooter from '../components/SiteFooter';
import { SITE_URL } from '../config/site';

// Pages d'atterrissage pour les recherches « location en Guinée », « location immobilière à Conakry » et
// « gestion immobilière en Guinée ». Le contenu (titres, textes, questions) est dans i18n/locales/*/seo.json.
// Elles décrivent uniquement ce que la plateforme fait réellement.
var PAGES = {
  trouverLogement: { chemin: '/trouver-un-logement',       cta: 'locataire', voirAussi: ['locationGuinee', 'locationConakry', 'estimation', 'blog'] },
  locationGuinee:  { chemin: '/location-guinee',              cta: 'locataire', voirAussi: ['trouverLogement', 'locationConakry', 'gestion', 'estimation'] },
  locationConakry: { chemin: '/location-immobiliere-conakry', cta: 'locataire', voirAussi: ['trouverLogement', 'locationGuinee', 'gestion', 'estimation'], recherche: 'Conakry' },
  gestion:         { chemin: '/gestion-immobiliere-guinee',   cta: 'proprietaire', voirAussi: ['locationGuinee', 'locationConakry', 'tarifs', 'blog'] },
};
var CHEMINS = { trouverLogement: '/trouver-un-logement', locationGuinee: '/location-guinee', locationConakry: '/location-immobiliere-conakry', gestion: '/gestion-immobiliere-guinee', blog: '/blog', estimation: '/estimation', tarifs: '/pricing' };

export default function PageReferencement(props) {
  var t = useTranslation('seo').t;
  var cle = props.cle;
  var cfg = PAGES[cle];
  var sections = t(cle + '.sections', { returnObjects: true }) || [];
  var faq = t(cle + '.faq', { returnObjects: true }) || [];
  var url = SITE_URL + cfg.chemin;

  var jsonLd = [
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: t('commun.filAriane'), item: SITE_URL + '/' },
      { '@type': 'ListItem', position: 2, name: t(cle + '.h1'), item: url },
    ] },
    { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map(function(f) {
      return { '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } };
    }) },
  ];

  var lienLogements = '/logements' + (cfg.recherche ? '?search=' + encodeURIComponent(cfg.recherche) : '');

  return (
    <div style={{ fontFamily: 'var(--font-body)', background: '#F7F8F7', minHeight: '100vh' }}>
      <SEO titre={t(cle + '.titre')} description={t(cle + '.description')} url={url} jsonLd={jsonLd} />
      <SiteHeader />

      <header style={{ background: 'linear-gradient(135deg, #14251A 0%, #1B6B3A 100%)', color: '#fff', padding: '48px 20px 56px' }}>
        <div style={{ maxWidth: 860, margin: '0 auto' }}>
          <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 'clamp(28px, 5vw, 42px)', lineHeight: 1.15, margin: '0 0 16px', letterSpacing: -0.5 }}>{t(cle + '.h1')}</h1>
          <p style={{ fontSize: 'clamp(15px, 2.4vw, 18px)', lineHeight: 1.65, margin: '0 0 26px', opacity: 0.92, maxWidth: 760 }}>{t(cle + '.intro')}</p>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            {cfg.cta === 'locataire' ? (
              <>
                <Link to={lienLogements} className="ds-btn ds-btn--primary" style={{ background: '#F5A623', color: '#14251A', fontWeight: 700, padding: '12px 22px', borderRadius: 10, textDecoration: 'none' }}>{t('commun.voirLogements')}</Link>
                <Link to="/inscription?role=locataire" style={{ color: '#fff', border: '1px solid rgba(255,255,255,0.5)', padding: '12px 22px', borderRadius: 10, textDecoration: 'none', fontWeight: 600 }}>{t('commun.creerCompteLocataire')}</Link>
              </>
            ) : (
              <>
                <Link to="/inscription?role=proprietaire" style={{ background: '#F5A623', color: '#14251A', fontWeight: 700, padding: '12px 22px', borderRadius: 10, textDecoration: 'none' }}>{t('commun.publierBien')}</Link>
                <Link to="/pricing" style={{ color: '#fff', border: '1px solid rgba(255,255,255,0.5)', padding: '12px 22px', borderRadius: 10, textDecoration: 'none', fontWeight: 600 }}>{t('commun.voirTarifs')}</Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main style={{ maxWidth: 860, margin: '0 auto', padding: '32px 20px 8px' }}>
        {sections.map(function(s, i) {
          return (
            <section key={i} style={{ background: '#fff', borderRadius: 14, padding: '24px 24px 20px', marginBottom: 16, boxShadow: '0 2px 10px rgba(0,0,0,0.04)' }}>
              <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 22, margin: '0 0 10px', color: '#1B2B22' }}>{s.titre}</h2>
              <p style={{ margin: '0 0 10px', color: '#444', lineHeight: 1.7, fontSize: 15 }}>{s.texte}</p>
              {s.points && (
                <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 8 }}>
                  {s.points.map(function(p, j) {
                    return (
                      <li key={j} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', color: '#444', fontSize: 15, lineHeight: 1.6 }}>
                        <Check size={18} strokeWidth={2.2} color="#1B6B3A" style={{ flex: 'none', marginTop: 3 }} aria-hidden="true" /><span>{p}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          );
        })}

        <section style={{ marginBottom: 16 }} aria-labelledby="faq-titre">
          <h2 id="faq-titre" style={{ fontFamily: 'var(--font-display)', fontSize: 22, margin: '18px 0 12px', color: '#1B2B22' }}>{t('commun.faqTitre')}</h2>
          {faq.map(function(f, i) {
            return (
              <details key={i} style={{ background: '#fff', borderRadius: 12, padding: '14px 18px', marginBottom: 10, boxShadow: '0 2px 10px rgba(0,0,0,0.04)' }}>
                <summary style={{ cursor: 'pointer', fontWeight: 700, color: '#1B2B22', fontSize: 15, listStyle: 'none', display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center' }}>
                  <span>{f.q}</span><ChevronDown size={18} strokeWidth={2} aria-hidden="true" style={{ flex: 'none' }} />
                </summary>
                <p style={{ margin: '10px 0 2px', color: '#444', lineHeight: 1.7, fontSize: 15 }}>{f.a}</p>
              </details>
            );
          })}
        </section>

        <nav aria-label={t('commun.voirAussi')} style={{ margin: '24px 0 40px' }}>
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 18, margin: '0 0 10px', color: '#1B2B22' }}>{t('commun.voirAussi')}</h2>
          <ul style={{ display: 'flex', flexWrap: 'wrap', gap: 10, listStyle: 'none', padding: 0, margin: 0 }}>
            {cfg.voirAussi.map(function(k) {
              return <li key={k}><Link to={CHEMINS[k]} style={{ display: 'inline-block', background: '#fff', border: '1px solid #DDE6DF', borderRadius: 999, padding: '8px 16px', color: '#1B6B3A', fontWeight: 600, fontSize: 14, textDecoration: 'none' }}>{t('commun.liens.' + k)}</Link></li>;
            })}
          </ul>
        </nav>
      </main>

      <SiteFooter />
    </div>
  );
}
