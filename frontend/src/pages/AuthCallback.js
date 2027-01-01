/* eslint-disable */
import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';

export default function AuthCallback() {
  var t               = useTranslation('public').t;
  var navigate       = useNavigate();
  var [params]       = useSearchParams();
  var auth           = useAuth();

  useEffect(function() {
    // Le jeton arrive dans le fragment de l'adresse (#token=…) : il n'est pas envoyé aux serveurs. Repli sur ?token=.
    var frag   = new URLSearchParams((window.location.hash || '').replace(/^#/, ''));
    var lire   = function(cle) { return frag.get(cle) || params.get(cle); };
    var token  = lire('token');
    var error  = lire('error');
    var prenom = lire('prenom');
    var role   = lire('role');
    var nouveau = lire('nouveau') === '1';
    if (window.history && window.history.replaceState) window.history.replaceState(null, '', window.location.pathname);

    if (error) {
      toast.error(t('authCallback.connexionEchouee'));
      navigate('/login');
      return;
    }

    if (!token) {
      navigate('/login');
      return;
    }

    // Décoder le token pour récupérer les infos
    try {
      var payload = JSON.parse(atob(token.split('.')[1]));
      var user = {
        id:                 payload.id,
        email:              payload.email,
        role:               payload.role,
        nom:                payload.nom,
        prenom:             payload.prenom,
        plan:               payload.plan || 'gratuit',
        onboarding_termine: payload.onboarding_termine || false,
        visite_terminee:    payload.visite_terminee || false
      };

      localStorage.setItem('token', token);
      localStorage.setItem('user', JSON.stringify(user));

      if (auth.login) auth.login(user, token);

      if (nouveau) {
        // Compte créé à l'instant avec le profil choisi : mêmes premiers pas que l'inscription par e-mail
        toast.success(t(user.role === 'proprietaire' ? 'authCallback.compteCreeProprietaire' : 'authCallback.compteCreeLocataire'));
        navigate(user.role === 'proprietaire' ? '/onboarding/proprietaire' : '/onboarding/locataire');
      } else {
        toast.success(t('authCallback.bienvenue', { prenom: prenom || user.prenom }));
        navigate('/dashboard');
      }

    } catch (err) {
      console.error('[AuthCallback]', err.message);
      toast.error(t('authCallback.erreurConnexion'));
      navigate('/login');
    }
  }, []);

  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', fontFamily: 'var(--font-body)', flexDirection: 'column', gap: 16 }}>
      <div style={{ width: 44, height: 44, border: '3px solid #E8F5E9', borderTop: '3px solid #1B6B3A', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
      <p style={{ color: '#888', fontSize: 15 }}>{t('authCallback.connexionEnCours')}</p>
      <style>{`@keyframes spin { from{transform:rotate(0deg)} to{transform:rotate(360deg)} }`}</style>
    </div>
  );
}