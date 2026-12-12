/* eslint-disable */
import { useEffect } from 'react';
import { Helmet } from 'react-helmet-async';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { SITE_URL } from '../config/site';

export default function SEO({
  titre,
  description,
  image,
  url,
  type = 'website',
  noIndex = false,
  jsonLd = null
}) {
  var chemin = useLocation().pathname;
  // Les balises par défaut de index.html (lues sans JavaScript) sont retirées dès qu'une page pose les siennes :
  // sinon le robot verrait deux descriptions, deux titres Open Graph, etc.
  useEffect(function() {
    var statiques = document.querySelectorAll('[data-seo-defaut]');
    for (var i = 0; i < statiques.length; i++) statiques[i].parentNode.removeChild(statiques[i]);
  }, []);
  var t = useTranslation('admin').t;
  var titreFinal = titre
    ? titre + ' · Werdhe'
    : t('seo.titreParDefaut');

  var descFinal = description || t('seo.descriptionParDefaut');

  var imageFinal = image || SITE_URL + '/og-image.png';
  var urlFinal   = url || (SITE_URL + (chemin === '/' ? '' : chemin.replace(/\/+$/, '')));
  var blocs      = jsonLd ? (Array.isArray(jsonLd) ? jsonLd : [jsonLd]) : [];

  return (
    <Helmet>
      {/* Basique */}
      <title>{titreFinal}</title>
      <meta name="description" content={descFinal} />
      <link rel="canonical" href={urlFinal} />
      {noIndex && <meta name="robots" content="noindex, nofollow" />}

      {/* Open Graph (Facebook, WhatsApp) */}
      <meta property="og:title"       content={titreFinal} />
      <meta property="og:description" content={descFinal} />
      <meta property="og:image"       content={imageFinal} />
      <meta property="og:url"         content={urlFinal} />
      <meta property="og:type"        content={type} />
      <meta property="og:site_name"   content="Werdhe" />
      <meta property="og:locale"      content="fr_FR" />

      {/* Twitter Card */}
      <meta name="twitter:card"        content="summary_large_image" />
      <meta name="twitter:title"       content={titreFinal} />
      <meta name="twitter:description" content={descFinal} />
      <meta name="twitter:image"       content={imageFinal} />

      {/* Données structurées (schema.org) */}
      {blocs.map(function(b, i) { return <script key={i} type="application/ld+json">{JSON.stringify(b)}</script>; })}

      {/* Mobile */}
      <meta name="theme-color" content="#1B6B3A" />
    </Helmet>
  );
}