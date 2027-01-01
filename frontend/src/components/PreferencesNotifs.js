import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import api from '../services/api';

var P = 'ongletParametres.notifs.';
// Sujets utiles à chaque rôle (voir backend/src/services/preferencesNotif.js)
var SUJETS = {
  locataire:    ['loyers', 'bails', 'messages'],
  proprietaire: ['candidatures', 'loyers', 'bails', 'pannes', 'messages'],
};

// Choix des notifications facultatives, enregistrés sur le compte.
export default function PreferencesNotifs({ user, onFermer }) {
  var t = useTranslation('dashboard').t;
  var [prefs, setPrefs]   = useState(null);
  var [erreur, setErreur] = useState(false);
  var [envoi, setEnvoi]   = useState(false);

  useEffect(function() {
    api.get('/auth/preferences-notifications')
      .then(function(res) { setPrefs(res.data.preferences); })
      .catch(function() { setErreur(true); });
  }, []);

  function enregistrer() {
    setEnvoi(true);
    api.put('/auth/preferences-notifications', prefs)
      .then(function() { toast.success(t('ongletParametres.toastPreferencesSauvegardees')); onFermer(); })
      .catch(function() { toast.error(t(P + 'erreur')); })
      .finally(function() { setEnvoi(false); });
  }

  var sujets = user && user.role === 'locataire' ? SUJETS.locataire : SUJETS.proprietaire;

  function ligne(cle) {
    return (
      <div key={cle} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 14, padding: '12px 0', borderBottom: '1px solid var(--border)' }}>
        <div>
          <div id={'pref-' + cle} style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)' }}>{t(P + cle)}</div>
          {cle === 'email' && <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{t(P + 'emailAide')}</div>}
        </div>
        <button type="button" role="switch" aria-checked={prefs[cle]} aria-labelledby={'pref-' + cle} className="interrupteur"
          onClick={function() { setPrefs(function(p) { return Object.assign({}, p, { [cle]: !p[cle] }); }); }} />
      </div>
    );
  }

  return (
    <div className="dash-form-card" style={{ maxWidth: 560 }}>
      <h3>{t('ongletParametres.preferencesNotifs')}</h3>
      {erreur && <p role="alert" style={{ fontSize: 14, color: 'var(--danger)' }}>{t(P + 'erreurChargement')}</p>}
      {!prefs && !erreur && <p style={{ fontSize: 14, color: 'var(--text-muted)' }}>{t(P + 'chargement')}</p>}
      {prefs && ['email'].concat(sujets).map(ligne)}
      {prefs && <p style={{ fontSize: 12.5, color: 'var(--text-muted)', lineHeight: 1.6, margin: '12px 0 0' }}>{t(P + 'toujours')}</p>}
      <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
        {prefs && <button type="button" className="btn-green" disabled={envoi} onClick={enregistrer}>{t('ongletLocataires.form.sauvegarder')}</button>}
        <button type="button" className="btn-outline-green" onClick={onFermer}>{t('ongletLocataires.form.annuler')}</button>
      </div>
    </div>
  );
}
