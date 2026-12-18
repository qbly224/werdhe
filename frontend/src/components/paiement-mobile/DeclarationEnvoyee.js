import { useTranslation } from 'react-i18next';
import { Check, Circle } from 'lucide-react';

function gnf(n) { return new Intl.NumberFormat('fr-FR').format(n) + ' GNF'; }

// Écran de confirmation après l'envoi d'une déclaration (mobile ou espèces).
//   titre : titre affiché ; paiement : réponse de l'API ; onAccueil : retour à l'accueil du tableau de bord.
export default function DeclarationEnvoyee(props) {
  var t = useTranslation('dashboard').t;
  var P = 'paiementMobile.declarer.';
  var p = props.paiement;
  return (
    <div className="pm-ecran">
      <div className="pm-succes">
        <span className="pm-succes__icone" aria-hidden="true"><Check size={28} strokeWidth={1.75} /></span>
        <h2 className="pm-titre">{props.titre}</h2>
        <p className="pm-succes__montant">{gnf(p.montant)}</p>
        <p className="pm-muted">{props.libelleMode} · {p.periode_libelle}</p>
      </div>

      <ol className="pm-frise" aria-label={t(P + 'friseAria')}>
        <li className="pm-frise__etape pm-frise__etape--fait">
          <span className="pm-frise__point" aria-hidden="true"><Check size={14} strokeWidth={2} /></span>
          <div><b>{t(P + 'frise.declare')}</b><small>{t(P + 'frise.declareQuand')}</small></div>
        </li>
        <li className="pm-frise__etape">
          <span className="pm-frise__point" aria-hidden="true"><Circle size={12} strokeWidth={1.75} /></span>
          <div><b>{t(P + 'frise.confirmation')}</b><small>{t(P + 'frise.confirmationQuand')}</small></div>
        </li>
        <li className="pm-frise__etape">
          <span className="pm-frise__point" aria-hidden="true"><Circle size={12} strokeWidth={1.75} /></span>
          <div><b>{t(P + 'frise.quittance')}</b><small>{t(P + 'frise.quittanceQuand')}</small></div>
        </li>
      </ol>

      <button type="button" className="pm-btn pm-btn--plein" onClick={props.onAccueil}>
        {t(P + 'retourAccueil')}
      </button>
    </div>
  );
}
