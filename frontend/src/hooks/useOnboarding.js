import { useState, useEffect } from 'react';
import { estMasque, dejaVuCetteConnexion, marquerVu, nePlusAfficher } from '../services/tutoriels';

// Visite guidée du tableau de bord. Textes : logements.json, tourTooltip.etapes.<role>.<id>
var ETAPES = {
  proprio: [
    { id: 'sidebar',       position: 'right'  },
    { id: 'menu-bas',      position: 'bottom' },
    { id: 'header-tabs',   position: 'bottom' },
    { id: 'kpis',          position: 'bottom' },
    { id: 'ajouter-bien',  position: 'bottom' },
    { id: 'recherche',     position: 'bottom' },
    { id: 'notifications', position: 'bottom' },
  ],
  locataire: [
    { id: 'sidebar',       position: 'right'  },
    { id: 'menu-bas',      position: 'bottom' },
    { id: 'kpis',          position: 'bottom' },
    { id: 'recherche',     position: 'bottom' },
    { id: 'notifications', position: 'bottom' },
  ],
};

// Élément réellement visible : le menu latéral et la recherche n'existent pas sur téléphone, le menu du bas seulement là.
function visible(id) {
  var el = document.querySelector('[data-tour="' + id + '"]');
  if (!el) return false;
  var r = el.getBoundingClientRect();
  return r.width > 20 && r.height > 0 && r.right > 20 && r.left < window.innerWidth;
}

// pret : le tableau de bord est affiché et rien d'autre n'est ouvert par-dessus.
export default function useOnboarding(user, majUser, pret) {
  var role = user && user.role === 'locataire' ? 'locataire' : 'proprio';
  var [etapes, setEtapes] = useState([]);
  var [etape, setEtape]   = useState(0);
  var [demande, setDemande] = useState(false); // relancée depuis les Paramètres
  var actif = etapes.length > 0;

  useEffect(function() {
    if (!user || !pret || actif) return undefined;
    if (!demande && (dejaVuCetteConnexion() || estMasque('visite', user))) return undefined;
    // On laisse la page se charger, et on attend si une fenêtre est ouverte.
    var minuteur = setInterval(function() {
      if (document.querySelector('.modal-overlay')) return;
      clearInterval(minuteur);
      marquerVu();
      setDemande(false);
      setEtape(0);
      setEtapes(ETAPES[role].filter(function(e) { return visible(e.id); }));
    }, demande ? 300 : 1500);
    return function() { clearInterval(minuteur); };
  }, [user, pret, actif, demande, role]);

  // Changer d'onglet referme la visite : elle ne doit jamais recouvrir une autre page.
  useEffect(function() { if (!pret) setEtapes([]); }, [pret]);

  function plusTard() { setEtapes([]); }
  function masquer() { setEtapes([]); nePlusAfficher('visite', user, majUser); }

  return {
    actif: actif, etape: etape, role: role,
    etapeActuelle: etapes[etape], totalEtapes: etapes.length,
    suivant: function() { if (etape < etapes.length - 1) setEtape(etape + 1); else masquer(); },
    plusTard: plusTard,
    masquer: masquer,
    relancer: function() { setDemande(true); },
  };
}
