import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft } from 'lucide-react';
import api from '../../services/api';
import ChoixMois from './ChoixMois';
import DeclarationEnvoyee from './DeclarationEnvoyee';

// Écran « Signaler un paiement en espèces » : le locataire indique combien de mois il a remis au propriétaire
// (jusqu'à plusieurs mois d'avance) ; le propriétaire confirme la réception, puis une quittance par mois part par e-mail.
export default function SignalerEspeces(props) {
  var t = useTranslation('dashboard').t;
  var P = 'paiementMobile.especesEcran.';
  var data = props.data;
  var [nbMois, setNbMois] = useState(1);
  var [envoi, setEnvoi] = useState(false);
  var [erreur, setErreur] = useState('');
  var [envoye, setEnvoye] = useState(null);

  function envoyer(e) {
    e.preventDefault();
    if (envoi) return;
    setErreur(''); setEnvoi(true);
    api.post('/paiements/mobile/especes', { reservation_id: data.reservation_id, nb_mois: nbMois })
      .then(function(res) { setEnvoye(res.data.paiement); if (props.onEnvoye) props.onEnvoye(); })
      .catch(function(err) { setErreur((err.response && err.response.data && err.response.data.erreur) || t(P + 'erreurGenerique')); })
      .finally(function() { setEnvoi(false); });
  }

  if (envoye) {
    return <DeclarationEnvoyee titre={t(P + 'envoyeeTitre')} paiement={envoye} libelleMode={t(P + 'libelle')} onAccueil={props.onAccueil} />;
  }

  return (
    <form className="pm-ecran" onSubmit={envoyer} noValidate>
      <div className="pm-entete">
        <button type="button" className="pm-retour" onClick={props.onRetour} aria-label={t('paiementMobile.declarer.retour')}>
          <ArrowLeft size={20} strokeWidth={1.75} aria-hidden="true" />
        </button>
        <div>
          <p className="pm-sous-titre">{t(P + 'sousTitre')}</p>
          <h2 className="pm-titre">{t(P + 'titre')}</h2>
        </div>
      </div>

      <p className="pm-aide">{t(P + 'info')}</p>

      <ChoixMois data={data} value={nbMois} onChange={setNbMois} />

      {erreur && <p className="pm-erreur" role="alert">{erreur}</p>}

      <button type="submit" className="pm-btn pm-btn--plein" disabled={envoi}>{t(P + 'envoyer')}</button>
    </form>
  );
}
