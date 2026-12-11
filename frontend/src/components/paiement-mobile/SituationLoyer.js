import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Clock, CheckCircle2 } from 'lucide-react';
import api from '../../services/api';
import './PaiementMobile.css';

function gnf(n) { return new Intl.NumberFormat('fr-FR').format(n) + ' GNF'; }

// Bandeau « Votre loyer du mois » pour le locataire : en retard, à régler aujourd'hui, ou paiement déclaré
// en attente de confirmation. Rien n'est affiché quand le loyer est payé. La situation vient du serveur
// (même règle que les relances : un paiement « déclaré » n'est jamais compté comme payé).
export default function SituationLoyer(props) {
  var t = useTranslation('dashboard').t;
  var P = 'paiementMobile.situation.';
  var [liste, setListe] = useState(null);

  useEffect(function() {
    var annule = false;
    api.get('/relances/mon-loyer')
      .then(function(res) { if (!annule) setListe(res.data.locations || []); })
      .catch(function() { if (!annule) setListe([]); });
    return function() { annule = true; };
  }, []);

  var aMontrer = (liste || []).filter(function(l) { return l.statut === 'en_retard' || l.statut === 'a_payer' || l.statut === 'declare'; });
  if (aMontrer.length === 0) return null;

  return (
    <div className="pm-bandeaux">
      {aMontrer.map(function(l) {
        var type = l.statut === 'en_retard' ? 'retard' : l.statut === 'declare' ? 'declare' : 'aujourdhui';
        var Icone = type === 'retard' ? AlertTriangle : type === 'declare' ? CheckCircle2 : Clock;
        return (
          <section key={l.reservation_id} className={'pm-bandeau pm-bandeau--' + type} role={type === 'retard' ? 'alert' : 'status'}>
            <span className="pm-bandeau__icone" aria-hidden="true"><Icone size={22} strokeWidth={1.75} /></span>
            <div className="pm-bandeau__texte">
              <b>{t(P + type + 'Titre', { mois: l.libelle })}</b>
              <span>
                {type === 'retard' && t(P + 'retardTexte', { count: l.jours_retard, montant: gnf(l.loyer), bien: l.bien })}
                {type === 'aujourdhui' && t(P + 'aujourdhuiTexte', { montant: gnf(l.loyer), bien: l.bien })}
                {type === 'declare' && t(P + 'declareTexte', { proprio: l.proprietaire || t(P + 'votrProprio'), montant: gnf(l.loyer) })}
              </span>
            </div>
            {props.onVoir && (
              <button type="button" className="pm-btn pm-btn--contour pm-bandeau__bouton" onClick={props.onVoir}>
                {t(P + (type === 'declare' ? 'voirPaiement' : 'regler'))}
              </button>
            )}
          </section>
        );
      })}
    </div>
  );
}
