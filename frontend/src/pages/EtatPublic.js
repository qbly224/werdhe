/* eslint-disable */
import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, AlertTriangle, XCircle, WifiOff, RefreshCw, ExternalLink } from 'lucide-react';
import SEO from '../components/SEO';
import Logo from '../components/Logo';
import api from '../services/api';

// Page publique d'état, SANS connexion : https://www.werdhe.com/etat
// Elle est servie par le site (Vercel), pas par l'API : si l'API est arrêtée ou endormie, la page s'affiche quand même
// et le dit clairement. Elle ne montre que « OK / dégradé / hors service » par service, jamais de détail technique.
var NOMS = {
  base: 'Base de données', emails: 'E-mails', photos: 'Photos', notifications: 'Notifications push',
  google: 'Connexion Google', taches: 'Tâches planifiées (rappels, quittances)', configuration: 'Configuration', erreurs: 'Erreurs du serveur',
};
var ORDRE = ['base', 'emails', 'photos', 'notifications', 'google', 'taches', 'configuration', 'erreurs'];
var GLOBAL = {
  ok:      { titre: 'Tout fonctionne', texte: 'Tous les services répondent normalement.', couleur: '#1B6B3A', fond: '#E8F5E9', icone: CheckCircle2 },
  degrade: { titre: 'Fonctionnement dégradé', texte: 'Le site fonctionne, mais une fonction annexe ne répond pas comme prévu.', couleur: '#B26A00', fond: '#FFF4E0', icone: AlertTriangle },
  panne:   { titre: 'Panne', texte: 'Un service essentiel ne fonctionne pas : connexion et paiements peuvent être indisponibles.', couleur: '#B3261E', fond: '#FDECEA', icone: XCircle },
};
var PIECE = { ok: ['OK', '#1B6B3A', '#E8F5E9'], degrade: ['Dégradé', '#B26A00', '#FFF4E0'], ko: ['Hors service', '#B3261E', '#FDECEA'] };
var HEBERGEURS = [
  ['Site (Vercel)', 'https://www.vercel-status.com'], ['Serveur (Render)', 'https://status.render.com'], ['Base de données (Supabase)', 'https://status.supabase.com'],
  ['E-mails (Resend)', 'https://resend-status.com'], ['Photos (Cloudinary)', 'https://status.cloudinary.com'],
];

export default function EtatPublic() {
  var [etat, setEtat] = useState(null);          // { statut, services, verifie_le } ou null
  var [injoignable, setInjoignable] = useState(false);
  var [tentatives, setTentatives] = useState(0);
  var [en, setEn] = useState(true);
  var minuteur = useRef(null);

  var verifier = useCallback(function() {
    setEn(true);
    var ctrl = new AbortController();
    var coupe = setTimeout(function() { ctrl.abort(); }, 20000);
    // Pas de jeton ni d'intercepteur : appel direct à la route publique.
    return fetch(api.defaults.baseURL + '/health/services', { signal: ctrl.signal, cache: 'no-store' })
      .then(function(r) {
        return r.json().then(function(j) {
          if (j && j.statut && j.services) { setEtat(j); setInjoignable(false); setTentatives(0); }
          else throw new Error('réponse inattendue');
        });
      })
      .catch(function() { setInjoignable(true); setTentatives(function(n) { return n + 1; }); })
      .finally(function() { clearTimeout(coupe); setEn(false); });
  }, []);

  useEffect(function() {
    verifier();
    return function() { clearTimeout(minuteur.current); };
  }, [verifier]);

  // Actualisation : toutes les 30 s ; toutes les 10 s tant que le serveur ne répond pas (il se réveille peut-être).
  useEffect(function() {
    if (en) return;
    minuteur.current = setTimeout(verifier, injoignable ? 10000 : 30000);
    return function() { clearTimeout(minuteur.current); };
  }, [en, injoignable, verifier]);

  var g = injoignable && !etat ? null : (etat ? GLOBAL[etat.statut] || GLOBAL.degrade : null);
  var GIcone = g ? g.icone : WifiOff;

  return (
    <div style={{ fontFamily: 'var(--font-body)', background: '#F7F8F7', minHeight: '100vh', padding: '24px 16px 48px' }}>
      <SEO titre="État des services" noIndex={true} />
      <div style={{ maxWidth: 680, margin: '0 auto' }}>
        <div style={{ marginBottom: 20 }}><Logo size={32} showText={true} darkBg={false} /></div>
        <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 26, margin: '0 0 14px', color: '#1B2B22' }}>État des services Werdhe</h1>

        {injoignable ? (
          <div role="alert" style={{ background: '#FDECEA', color: '#B3261E', borderRadius: 14, padding: '18px 20px', marginBottom: 18, display: 'flex', gap: 14, alignItems: 'flex-start' }}>
            <WifiOff size={28} strokeWidth={1.8} style={{ flex: 'none', marginTop: 2 }} />
            <div>
              <div style={{ fontWeight: 800, fontSize: 18 }}>Le serveur ne répond pas</div>
              <p style={{ margin: '6px 0 0', fontSize: 14, lineHeight: 1.6 }}>
                {tentatives < 4
                  ? 'Il est peut-être en train de se réveiller (cela prend jusqu\'à une minute). Nouvelle vérification automatique dans quelques secondes…'
                  : 'Le serveur est injoignable depuis plusieurs minutes : la connexion et les fonctions du site sont indisponibles. Si vous êtes l\'administrateur, relancez un déploiement sur Render.'}
              </p>
              <p style={{ margin: '8px 0 0', fontSize: 12, opacity: 0.85 }}>Cette page, elle, fonctionne : elle ne dépend pas du serveur.</p>
            </div>
          </div>
        ) : !etat ? (
          <p style={{ color: '#666', fontSize: 14 }}>Vérification en cours… (jusqu'à une minute si le serveur dormait)</p>
        ) : (
          <div role="status" style={{ background: g.fond, color: g.couleur, borderRadius: 14, padding: '18px 20px', marginBottom: 18, display: 'flex', gap: 14, alignItems: 'flex-start' }}>
            <GIcone size={30} strokeWidth={1.8} style={{ flex: 'none' }} />
            <div>
              <div style={{ fontWeight: 800, fontSize: 19 }}>{g.titre}</div>
              <p style={{ margin: '4px 0 0', fontSize: 14, lineHeight: 1.6 }}>{g.texte}</p>
            </div>
          </div>
        )}

        {etat && !injoignable && (
          <ul style={{ listStyle: 'none', margin: '0 0 18px', padding: 0, background: '#fff', borderRadius: 14, boxShadow: '0 2px 10px rgba(0,0,0,0.05)' }}>
            {ORDRE.filter(function(id) { return etat.services[id]; }).map(function(id, i, tab) {
              var p = PIECE[etat.services[id]] || PIECE.degrade;
              return (
                <li key={id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '13px 18px', borderBottom: i < tab.length - 1 ? '1px solid #EEF1EE' : 'none', fontSize: 14, color: '#1B2B22' }}>
                  <span>{NOMS[id] || id}</span>
                  <span style={{ background: p[2], color: p[1], borderRadius: 999, padding: '2px 12px', fontSize: 12, fontWeight: 700 }}>{p[0]}</span>
                </li>
              );
            })}
          </ul>
        )}

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 26 }}>
          <span style={{ fontSize: 12, color: '#777' }}>{etat && !injoignable ? 'Dernier contrôle : ' + new Date(etat.verifie_le).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ' · actualisation automatique' : ' '}</span>
          <button onClick={verifier} disabled={en} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 8, border: '1px solid #DDE6DF', background: '#fff', color: '#1B2B22', fontSize: 13, cursor: 'pointer' }}>
            <RefreshCw size={14} strokeWidth={1.8} /> {en ? 'Vérification…' : 'Vérifier maintenant'}
          </button>
        </div>

        <h2 style={{ fontSize: 15, margin: '0 0 8px', color: '#1B2B22' }}>Si le problème vient d'un hébergeur</h2>
        <p style={{ margin: '0 0 10px', fontSize: 13, color: '#555', lineHeight: 1.6 }}>Chaque fournisseur publie sa propre page d'état :</p>
        <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 6 }}>
          {HEBERGEURS.map(function(h) {
            return <li key={h[1]}><a href={h[1]} target="_blank" rel="noopener noreferrer" style={{ color: '#1B6B3A', fontSize: 14, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 6 }}>{h[0]} <ExternalLink size={13} strokeWidth={1.8} aria-hidden="true" /></a></li>;
          })}
        </ul>
      </div>
    </div>
  );
}
