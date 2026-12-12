import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Logo from './Logo';
import './SiteFooter.css';

var NAV = [['logements', '/logements'], ['tarifs', '/pricing'], ['blog', '/blog'], ['estimation', '/estimation'], ['aPropos', '/a-propos']];
var RAPIDES = [['creerCompte', '/inscription'], ['contact', '/contact'], ['faq', '/a-propos#faq'], ['cgu', '/cgu'], ['confidentialite', '/confidentialite']];

// Largeur approximative d'un libellé à l'écran : les lettres étroites (i, l, t, f, j, r…) comptent moins
// que les larges (m, w, majuscules). Compter les caractères ne suffit pas pour ranger par largeur.
function largeur(texte) {
  var total = 0;
  for (var i = 0; i < texte.length; i++) {
    var c = texte.charAt(i);
    if ('ilj.,;:\'’ !|'.indexOf(c) !== -1) total += 0.45;
    else if ('tfrI()'.indexOf(c) !== -1) total += 0.65;
    else if ('mwMW'.indexOf(c) !== -1) total += 1.45;
    else if (c !== c.toLowerCase()) total += 1.15;
    else total += 1;
  }
  return total;
}

// Tri de la liste du plus étroit au plus large libellé (dans la langue affichée).
function parLongueur(liens, t, prefixe) {
  return liens.slice().sort(function(a, b) { return largeur(t(prefixe + a[0])) - largeur(t(prefixe + b[0])); });
}

// Pied de page commun des pages publiques.
export default function SiteFooter() {
  var t = useTranslation('public').t;
  var F = 'landingPage.footer.';
  return (
    <footer className="ds-footer">
      <div className="ds-footer__body">
        <div className="ds-footer__col">
          <Logo size={32} showText={true} darkBg={true} />
          <p>{t(F + 'desc')}</p>
        </div>
        <nav className="ds-footer__col" aria-label={t(F + 'navTitle')}>
          <h2>{t(F + 'navTitle')}</h2>
          <ul>{parLongueur(NAV, t, F + 'nav.').map(function(l) { return <li key={l[1]}><Link to={l[1]}>{t(F + 'nav.' + l[0])}</Link></li>; })}</ul>
        </nav>
        <nav className="ds-footer__col" aria-label={t(F + 'quickTitle')}>
          <h2>{t(F + 'quickTitle')}</h2>
          <ul>{parLongueur(RAPIDES, t, F + 'quick.').map(function(l) { return <li key={l[1]}><Link to={l[1]}>{t(F + 'quick.' + l[0])}</Link></li>; })}</ul>
        </nav>
        <div className="ds-footer__col">
          <h2>{t(F + 'infosTitle')}</h2>
          <div className="ds-footer__info">
            <span>{t(F + 'adresse')}</span>
            <span>{t(F + 'horaires')}<br />{t(F + 'support')}</span>
            <Link to="/contact" className="ds-btn ds-btn--secondary ds-btn--sm" style={{ color: '#fff', borderColor: 'rgba(255,255,255,.4)', justifySelf: 'start', marginTop: 6 }}>{t(F + 'contactBtn')}</Link>
          </div>
        </div>
      </div>
      <div className="ds-footer__bottom">
        <span>{t(F + 'copyright')}</span>
        <span>contact@werdhe.com</span>
      </div>
    </footer>
  );
}
