import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Camera, X } from 'lucide-react';
import api from '../../services/api';
import OperateurLogo from './OperateurLogo';
import ChoixMois from './ChoixMois';
import DeclarationEnvoyee from './DeclarationEnvoyee';

var TAILLE_MAX = 5 * 1024 * 1024;
var TYPES = ['image/jpeg', 'image/png', 'image/webp'];

// Écran « Déclarer un paiement » puis écran « Déclaration envoyée ».
export default function DeclarerPaiement(props) {
  var t = useTranslation('dashboard').t;
  var P = 'paiementMobile.declarer.';
  var data = props.data;                 // réponse de /paiements/mobile/ecran/:id
  var ops = data.operateurs;             // opérateurs acceptés par le propriétaire
  var [operateur, setOperateur] = useState(props.operateurInitial || (ops[0] && ops[0].operateur));
  var [nbMois, setNbMois] = useState(1);
  var [code, setCode] = useState('');
  var [capture, setCapture] = useState(null);
  var [envoi, setEnvoi] = useState(false);
  var [erreur, setErreur] = useState('');
  var [envoye, setEnvoye] = useState(null);
  var fichierRef = useRef(null);

  var opChoisi = ops.find(function(o) { return o.operateur === operateur; }) || ops[0];
  var codeVide = code.trim() === '';

  function choisirFichier(e) {
    var f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    if (TYPES.indexOf(f.type) === -1) return setErreur(t(P + 'erreurFormat'));
    if (f.size > TAILLE_MAX) return setErreur(t(P + 'erreurTaille'));
    setErreur(''); setCapture(f);
  }

  function envoyer(e) {
    e.preventDefault();
    if (codeVide || envoi || !opChoisi) return;
    setErreur(''); setEnvoi(true);
    var f = new FormData();
    f.append('reservation_id', data.reservation_id);
    f.append('operateur', opChoisi.operateur);
    f.append('nb_mois', String(nbMois));
    f.append('code_transaction', code.trim());
    if (capture) f.append('capture', capture);
    api.post('/paiements/mobile/declarer', f, { headers: { 'Content-Type': undefined } })
      .then(function(res) { setEnvoye(res.data.paiement); if (props.onEnvoye) props.onEnvoye(); })
      .catch(function(err) { setErreur((err.response && err.response.data && err.response.data.erreur) || t(P + 'erreurGenerique')); })
      .finally(function() { setEnvoi(false); });
  }

  // ── Confirmation « Déclaration envoyée » ──
  if (envoye) {
    return <DeclarationEnvoyee titre={t(P + 'envoyeeTitre')} paiement={envoye} libelleMode={envoye.operateur_label} onAccueil={props.onAccueil} />;
  }

  // ── Formulaire ──
  return (
    <form className="pm-ecran" onSubmit={envoyer} noValidate>
      <div className="pm-entete">
        <button type="button" className="pm-retour" onClick={props.onRetour} aria-label={t(P + 'retour')}>
          <ArrowLeft size={20} strokeWidth={1.75} aria-hidden="true" />
        </button>
        <div>
          <p className="pm-sous-titre">{t(P + 'sousTitre')}</p>
          <h2 className="pm-titre">{t(P + 'titre')}</h2>
        </div>
      </div>

      <fieldset className="pm-champ">
        <legend>{t(P + 'avecQuoi')}</legend>
        {ops.length > 1 ? (
          <div className="pm-choix pm-choix--ops" role="radiogroup" aria-label={t(P + 'avecQuoi')}>
            {ops.map(function(o) {
              var actif = o.operateur === operateur;
              return (
                <button key={o.operateur} type="button" role="radio" aria-checked={actif}
                  className={'pm-choix__bouton' + (actif ? ' on' : '')} onClick={function() { setOperateur(o.operateur); }}>
                  <OperateurLogo operateur={o.operateur} taille={32} />
                  {t('paiementMobile.nomCourt.' + o.operateur)}
                </button>
              );
            })}
          </div>
        ) : (
          opChoisi && (
            <p className="pm-fixe">
              <OperateurLogo operateur={opChoisi.operateur} taille={32} />
              {t(P + 'payeAvec', { operateur: t('paiementMobile.nomCourt.' + opChoisi.operateur), numero: opChoisi.numero })}
            </p>
          )
        )}
        {ops.length > 1 && opChoisi && <p className="pm-aide">{t(P + 'auNumero', { numero: opChoisi.numero })}</p>}
      </fieldset>

      <ChoixMois data={data} value={nbMois} onChange={setNbMois} />

      <div className="pm-champ">
        <label htmlFor="pm-code">{t(P + 'code')}</label>
        <input id="pm-code" className="ds-input" type="text" value={code} maxLength={40} autoComplete="off" autoCapitalize="characters"
          spellCheck={false} aria-describedby="pm-code-aide" aria-required="true" onChange={function(e) { setCode(e.target.value); }} />
        <p id="pm-code-aide" className="pm-aide">{t(P + 'codeAide1')}<br />{t(P + 'codeAide2')}</p>
      </div>

      <div className="pm-champ">
        <input ref={fichierRef} id="pm-capture" className="pm-fichier" type="file" accept="image/jpeg,image/png,image/webp" onChange={choisirFichier} />
        {capture ? (
          <div className="pm-capture">
            <Camera size={18} strokeWidth={1.75} aria-hidden="true" />
            <span className="pm-capture__nom">{capture.name}</span>
            <button type="button" className="pm-capture__retirer" onClick={function() { setCapture(null); }} aria-label={t(P + 'retirerCapture')}>
              <X size={16} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        ) : (
          <button type="button" className="pm-btn pm-btn--contour" onClick={function() { if (fichierRef.current) fichierRef.current.click(); }}>
            <Camera size={18} strokeWidth={1.75} aria-hidden="true" /> {t(P + 'ajouterCapture')}
          </button>
        )}
      </div>

      {erreur && <p className="pm-erreur" role="alert">{erreur}</p>}

      <button type="submit" className="pm-btn pm-btn--plein" disabled={codeVide || envoi}>
        {codeVide ? t(P + 'saisirCode') : t(P + 'envoyer')}
      </button>
    </form>
  );
}
