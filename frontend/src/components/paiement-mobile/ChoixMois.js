import { useTranslation } from 'react-i18next';

function gnf(n) { return new Intl.NumberFormat('fr-FR').format(n) + ' GNF'; }

// « Mois, année » d'un mois à partir de 'YYYY-MM-01' décalé de n mois.
function moisLibelle(debut, decalage, locale) {
  var an = parseInt(debut.slice(0, 4), 10), m0 = parseInt(debut.slice(5, 7), 10) - 1 + decalage;
  return new Date(an, m0, 15, 12).toLocaleDateString(locale, { month: 'long', year: 'numeric' });
}

var OPTIONS = [1, 2, 3, 6, 12];

// Choix du nombre de mois payés d'un coup (d'avance), avec la période couverte et le montant total.
// data : réponse de /paiements/mobile/ecran/:id (loyer, periode.debut, nb_mois_max).
export default function ChoixMois(props) {
  var tr = useTranslation('dashboard');
  var t = tr.t;
  var P = 'paiementMobile.avance.';
  var locale = tr.i18n.language === 'en' ? 'en-GB' : 'fr-FR';
  var data = props.data;
  var max = data.nb_mois_max || 3;
  var options = OPTIONS.filter(function(n) { return n <= max; });
  var n = props.value;
  var debut = data.periode && data.periode.debut;
  var periode = !debut ? '' : n === 1
    ? moisLibelle(debut, 0, locale)
    : t(P + 'periodeMulti', { debut: moisLibelle(debut, 0, locale), fin: moisLibelle(debut, n - 1, locale) });

  return (
    <fieldset className="pm-champ">
      <legend>{t(P + 'combienMois')}</legend>
      <div className="pm-choix" role="radiogroup" aria-label={t(P + 'combienMois')}>
        {options.map(function(o) {
          return (
            <button key={o} type="button" role="radio" aria-checked={n === o}
              className={'pm-choix__bouton' + (n === o ? ' on' : '')} onClick={function() { props.onChange(o); }}>
              {t(P + 'mois', { count: o })}
            </button>
          );
        })}
      </div>
      {periode && <p className="pm-aide" aria-live="polite">{t(P + 'periode')} <b>{periode}</b></p>}
      <p className="pm-montant" aria-live="polite">{t(P + 'montant')} <b>{gnf(data.totaux && data.totaux[n - 1] ? data.totaux[n - 1] : data.loyer * n)}</b></p>
      {options.length > 1 && <p className="pm-aide">{t(P + 'aide', { max: max })}</p>}
    </fieldset>
  );
}
