import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { Building2, Key, ShieldCheck } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import Logo from '../components/Logo';
import './GoogleProfil.css';

var API_GOOGLE = 'https://api.werdhe.com/auth/google';
var P = 'googleProfil.';

function initiales(p) {
  return ((p.prenom || '').charAt(0) + (p.nom || '').charAt(0)).toUpperCase() || (p.email || '?').charAt(0).toUpperCase();
}

// Page « Quel est votre profil ? » : atteinte quand Google a identifié une adresse sans compte Werdhè, depuis la
// page de connexion. AUCUN compte n'existe à ce stade : il est créé seulement quand le profil est choisi.
// L'identité vient du jeton signé par le serveur ; le navigateur n'envoie que ce jeton et le profil choisi.
export default function GoogleProfil() {
  var t = useTranslation('public').t;
  var navigate = useNavigate();
  var { login } = useAuth();
  var jeton = useRef(null);
  var [etat, setEtat] = useState('chargement');   // chargement | pret | expire | existe
  var [profil, setProfil] = useState(null);
  var [role, setRole] = useState('');
  var [envoi, setEnvoi] = useState(false);
  var [erreur, setErreur] = useState('');

  // Le jeton est dans le fragment de l'adresse (#token=…) : on le lit puis on l'efface de la barre d'adresse.
  useEffect(function() {
    var frag = new URLSearchParams((window.location.hash || '').replace(/^#/, ''));
    jeton.current = frag.get('token');
    if (window.history && window.history.replaceState) window.history.replaceState(null, '', window.location.pathname);
    if (!jeton.current) { setEtat('expire'); return; }
    api.post('/auth/google/verifier', { token: jeton.current })
      .then(function(res) { setProfil(res.data.profil); setEtat('pret'); })
      .catch(function() { setEtat('expire'); });
  }, []);

  var creer = useCallback(function() {
    if (!role || envoi) return;
    setEnvoi(true); setErreur('');
    api.post('/auth/google/complete', { token: jeton.current, role: role })
      .then(function(res) {
        login(res.data.user, res.data.token);
        toast.success(t(P + (role === 'proprietaire' ? 'compteCreeProprietaire' : 'compteCreeLocataire')));
        navigate(role === 'proprietaire' ? '/onboarding/proprietaire' : '/onboarding/locataire');
      })
      .catch(function(err) {
        var d = err.response && err.response.data;
        if (d && d.code === 'compte_existant') { setEtat('existe'); }
        else if (d && (d.code === 'expire' || d.code === 'utilise')) { setEtat('expire'); }
        else setErreur((d && d.erreur) || t(P + 'erreur'));
        setEnvoi(false);
      });
  }, [role, envoi, login, navigate, t]);

  // « Annuler » : le jeton est invalidé côté serveur (aucun compte n'a été créé), retour à la connexion.
  function annuler() {
    var j = jeton.current; jeton.current = null;
    var fin = function() { navigate('/login'); };
    if (!j) return fin();
    api.post('/auth/google/annuler', { token: j }).then(fin, fin);
  }

  // « Utiliser un autre compte » : on invalide le jeton, puis Google propose de choisir un autre compte.
  function autreCompte() {
    var j = jeton.current; jeton.current = null;
    var aller = function() { window.location.href = API_GOOGLE + '?flux=connexion&autre=1'; };
    if (!j) return aller();
    api.post('/auth/google/annuler', { token: j }).then(aller, aller);
  }

  var ROLES = [
    { val: 'proprietaire', Icone: Building2, titre: t(P + 'roles.proprietaire.titre'), desc: t(P + 'roles.proprietaire.desc') },
    { val: 'locataire', Icone: Key, titre: t(P + 'roles.locataire.titre'), desc: t(P + 'roles.locataire.desc') },
  ];
  var libelleBouton = !role ? t(P + 'choisirProfil') : t(P + (role === 'proprietaire' ? 'creerProprietaire' : 'creerLocataire'));

  return (
    <div className="gp">
      <header className="gp__entete">
        <Link to="/" className="gp__logo" aria-label="Werdhe"><Logo size={34} showText={true} darkBg={false} /></Link>
      </header>

      <main className="gp__page">
        <div className="gp__carte">
          {etat === 'chargement' && <p className="gp__muted" role="status" aria-busy="true">{t(P + 'chargement')}</p>}

          {(etat === 'expire' || etat === 'existe') && (
            <div className="gp__expire" role="alert">
              <h1 className="gp__titre">{t(P + (etat === 'existe' ? 'compteExistantTitre' : 'expireTitre'))}</h1>
              <p className="gp__texte">{t(P + (etat === 'existe' ? 'compteExistantTexte' : 'expire'))}</p>
              <Link to="/login" className="gp__bouton">{t(P + 'retourConnexion')}</Link>
            </div>
          )}

          {etat === 'pret' && profil && (
            <>
              <div className="gp__identite">
                {profil.photo
                  ? <img className="gp__avatar" src={profil.photo} alt="" referrerPolicy="no-referrer" width="48" height="48" />
                  : <span className="gp__avatar gp__avatar--initiales" aria-hidden="true">{initiales(profil)}</span>}
                <div className="gp__identite-texte">
                  <b>{(profil.prenom + ' ' + profil.nom).trim() || profil.email}</b>
                  <span>{profil.email}</span>
                </div>
              </div>

              <h1 className="gp__titre">{t(P + 'titre')}</h1>
              <p className="gp__texte">{t(P + 'texte')}</p>

              <div role="radiogroup" aria-label={t(P + 'titre')} className="gp__roles">
                {ROLES.map(function(r) {
                  var sel = role === r.val;
                  return (
                    <button key={r.val} type="button" role="radio" aria-checked={sel}
                      className={'gp__role' + (sel ? ' on' : '')} onClick={function() { setRole(r.val); setErreur(''); }}>
                      <span className="gp__role-icone" aria-hidden="true"><r.Icone size={24} strokeWidth={1.5} /></span>
                      <span className="gp__role-texte"><b>{r.titre}</b><small>{r.desc}</small></span>
                      <span className="gp__radio" aria-hidden="true" />
                    </button>
                  );
                })}
              </div>

              <p className="gp__mention"><ShieldCheck size={16} strokeWidth={1.75} aria-hidden="true" /> {t(P + 'mention')}</p>

              {erreur && <p className="gp__erreur" role="alert">{erreur}</p>}

              <button type="button" className="gp__bouton" disabled={!role || envoi} onClick={creer}>
                {envoi ? t(P + 'creation') : libelleBouton}
              </button>

              <div className="gp__liens">
                <button type="button" className="gp__lien" onClick={annuler}>{t(P + 'annuler')}</button>
                <button type="button" className="gp__lien" onClick={autreCompte}>{t(P + 'autreCompte')}</button>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
