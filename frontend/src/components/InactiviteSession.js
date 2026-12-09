import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import './InactiviteSession.css';

// Déconnexion automatique après une période sans activité (1 h par défaut), pour protéger les comptes
// utilisés sur un téléphone ou un ordinateur partagé.
//  - « Activité » = clic, touche, toucher, défilement, mouvement de la souris. Les rafraîchissements automatiques
//    de l'application en arrière-plan ne comptent pas.
//  - La dernière activité est partagée entre les onglets (localStorage) : une activité dans un onglet
//    garde les autres connectés ; elle est aussi vérifiée à l'ouverture et au retour sur l'onglet, donc un
//    téléphone laissé une heure en veille (ou l'application fermée puis rouverte) est bien déconnecté.
//  - Un avertissement de 2 minutes propose de rester connecté.
var DELAI_MS = (parseInt(process.env.REACT_APP_INACTIVITE_MINUTES, 10) || 60) * 60 * 1000;
var AVERTISSEMENT_MS = Math.min(2 * 60 * 1000, Math.floor(DELAI_MS / 2));
var CLE = 'werdhe_derniere_activite';
var ECRITURE_MIN_MS = 15 * 1000;   // on n'écrit pas dans le stockage à chaque mouvement de souris
var EVENEMENTS = ['pointerdown', 'keydown', 'touchstart', 'scroll', 'mousemove', 'wheel'];

function lire() {
  try { var v = parseInt(localStorage.getItem(CLE), 10); return isNaN(v) ? null : v; } catch (e) { return null; }
}
function ecrire(t) { try { localStorage.setItem(CLE, String(t)); } catch (e) { /* stockage indisponible : on garde la valeur en mémoire */ } }
function effacer() { try { localStorage.removeItem(CLE); } catch (e) { /* rien */ } }

function minutesSecondes(ms) {
  var s = Math.max(0, Math.ceil(ms / 1000));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

export default function InactiviteSession() {
  var t = useTranslation('common').t;
  var auth = useAuth();
  var connecte = !!(auth && auth.user);
  var chargement = !!(auth && auth.loading);
  // Références stables : le contexte et la fonction de traduction changent à chaque rendu, pas la logique.
  var outils = useRef({});
  outils.current = { logout: auth && auth.logout, t: t };
  var derniere = useRef(Date.now());
  var avertissementOuvert = useRef(false);
  var [reste, setReste] = useState(null);   // ms avant déconnexion quand l'avertissement est affiché
  var boutonRef = useRef(null);

  var deconnecter = useCallback(function() {
    avertissementOuvert.current = false;
    setReste(null);
    effacer();
    // Les pages protégées renvoient d'elles-mêmes vers la connexion quand il n'y a plus d'utilisateur.
    if (outils.current.logout) outils.current.logout();
    toast(outils.current.t('session.expiree'), { duration: 9000 });
  }, []);

  var marquerActivite = useCallback(function() {
    var maintenant = Date.now();
    derniere.current = maintenant;
    var stocke = lire();
    if (stocke === null || maintenant - stocke >= ECRITURE_MIN_MS) ecrire(maintenant);
  }, []);

  var resterConnecte = useCallback(function() {
    avertissementOuvert.current = false;
    setReste(null);
    var maintenant = Date.now();
    derniere.current = maintenant;
    ecrire(maintenant);
  }, []);

  useEffect(function() {
    // Tant que la session enregistrée n'est pas relue au démarrage, on ne touche à rien : l'horodatage de la
    // dernière activité sert justement à détecter une application rouverte après plus d'une heure.
    if (chargement) return undefined;
    if (!connecte) { effacer(); avertissementOuvert.current = false; setReste(null); return undefined; }

    // À l'ouverture : une activité trop ancienne (application fermée plus d'une heure) déconnecte aussitôt.
    var stocke = lire();
    if (stocke !== null && Date.now() - stocke >= DELAI_MS) { deconnecter(); return undefined; }
    var depart = Date.now();
    if (stocke === null) ecrire(depart);
    derniere.current = stocke !== null ? stocke : depart;

    function surEvenement() {
      // Pendant l'avertissement, seul le bouton « Rester connecté » prolonge la session.
      if (avertissementOuvert.current) return;
      marquerActivite();
    }
    EVENEMENTS.forEach(function(e) { window.addEventListener(e, surEvenement, { passive: true, capture: true }); });

    function verifier() {
      // L'activité d'un autre onglet est lue dans le stockage partagé.
      var partage = lire();
      var derniereActivite = Math.max(derniere.current, partage === null ? 0 : partage);
      var inactif = Date.now() - derniereActivite;
      if (inactif >= DELAI_MS) { deconnecter(); return; }
      if (inactif >= DELAI_MS - AVERTISSEMENT_MS) {
        avertissementOuvert.current = true;
        setReste(DELAI_MS - inactif);
      } else if (avertissementOuvert.current) {
        // Une activité dans un autre onglet a prolongé la session.
        avertissementOuvert.current = false;
        setReste(null);
      }
    }
    var intervalle = setInterval(verifier, 1000);
    function auRetour() { if (document.visibilityState === 'visible') verifier(); }
    document.addEventListener('visibilitychange', auRetour);
    window.addEventListener('focus', verifier);
    window.addEventListener('pageshow', verifier);

    return function() {
      clearInterval(intervalle);
      EVENEMENTS.forEach(function(e) { window.removeEventListener(e, surEvenement, { capture: true }); });
      document.removeEventListener('visibilitychange', auRetour);
      window.removeEventListener('focus', verifier);
      window.removeEventListener('pageshow', verifier);
    };
  }, [connecte, chargement, deconnecter, marquerActivite]);

  // Focus sur le bouton quand l'avertissement apparaît
  var visible = reste !== null;
  useEffect(function() { if (visible && boutonRef.current) boutonRef.current.focus(); }, [visible]);

  if (!connecte || !visible) return null;
  return (
    <div className="ins" role="presentation">
      <div className="ins__fenetre" role="alertdialog" aria-modal="true" aria-labelledby="ins-titre" aria-describedby="ins-texte">
        <h2 id="ins-titre">{t('session.avertissementTitre')}</h2>
        <p id="ins-texte">{t('session.avertissementTexte')}</p>
        <p className="ins__compte" aria-hidden="true">{minutesSecondes(reste)}</p>
        <div className="ins__actions">
          <button type="button" className="ins__principal" ref={boutonRef} onClick={resterConnecte}>{t('session.rester')}</button>
          <button type="button" className="ins__secondaire" onClick={deconnecter}>{t('session.seDeconnecter')}</button>
        </div>
      </div>
    </div>
  );
}
