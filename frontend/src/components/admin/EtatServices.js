/* eslint-disable */
import { useCallback, useEffect, useState } from 'react';
import api from '../../services/api';
import toast from 'react-hot-toast';
import { Activity, AlertTriangle, CheckCircle2, XCircle, RefreshCw, Copy, Server, History } from 'lucide-react';

var STATUTS = {
  ok:      { label: 'Tout fonctionne', couleur: 'var(--green)', fond: 'var(--green-light)', icone: CheckCircle2 },
  degrade: { label: 'Fonctionnement dégradé', couleur: 'var(--warn)', fond: 'var(--warn-soft)', icone: AlertTriangle },
  panne:   { label: 'Panne', couleur: 'var(--danger)', fond: 'var(--danger-soft)', icone: XCircle },
};
var SERVICE = {
  ok:      { label: 'OK', couleur: 'var(--green)', fond: 'var(--green-light)' },
  degrade: { label: 'Dégradé', couleur: 'var(--warn)', fond: 'var(--warn-soft)' },
  ko:      { label: 'Hors service', couleur: 'var(--danger)', fond: 'var(--danger-soft)' },
};
var SONDES = [
  { nom: 'Le site', url: 'https://www.werdhe.com', regle: 'Alerte si le code HTTP n\'est pas 200.' },
  { nom: 'L\'API et ses services', url: 'https://api.werdhe.com/health/services', regle: 'Type « mot-clé » : alerte si le texte "statut":"ok" est absent (service dégradé ou en panne). Serveur payant seulement : garde l\'API allumée.' },
  { nom: 'Le sitemap (base de données)', url: 'https://www.werdhe.com/sitemap.xml', regle: 'Type « mot-clé » : alerte si le texte <urlset est absent. Serveur payant seulement : réveille l\'API.' },
];

function duree(s) {
  if (s == null) return '—';
  if (s < 90) return s + ' s';
  if (s < 5400) return Math.round(s / 60) + ' min';
  if (s < 172800) return Math.round(s / 3600) + ' h';
  return Math.round(s / 86400) + ' j';
}
function quand(iso) {
  var d = new Date(iso.indexOf('Z') === -1 && iso.indexOf('+') === -1 ? iso + 'Z' : iso);
  return d.toLocaleDateString('fr-FR') + ' ' + d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

// Vue d'ensemble de l'état des services : contrôles en direct, serveur, historique des incidents et des
// redémarrages, erreurs récentes, et mode d'emploi de la surveillance externe.
export default function EtatServices() {
  var [d, setD] = useState(null);
  var [erreur, setErreur] = useState('');
  var [chargement, setChargement] = useState(false);

  var charger = useCallback(function() {
    setChargement(true);
    api.get('/admin/sante')
      .then(function(res) { setD(res.data); setErreur(''); })
      .catch(function(err) { setErreur((err.response && err.response.data && err.response.data.erreur) || 'Impossible de joindre le serveur'); })
      .finally(function() { setChargement(false); });
  }, []);
  useEffect(function() { charger(); var t = setInterval(charger, 30000); return function() { clearInterval(t); }; }, [charger]);

  function copier(texte) {
    try { navigator.clipboard.writeText(texte); toast.success('Adresse copiée'); } catch (e) { toast.error('Copie impossible'); }
  }

  var carte = { background: 'var(--bg-secondary)', borderRadius: 12, padding: '16px 18px', boxShadow: '0 2px 8px rgba(0,0,0,0.05)' };
  var titre = { margin: '0 0 12px', fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 8 };

  if (!d && !erreur) return <div style={{ color: 'var(--text-muted)', fontSize: 14 }}>Chargement… (le serveur peut mettre jusqu'à une minute à se réveiller)</div>;
  if (!d) return (
    <div style={Object.assign({}, carte, { color: 'var(--danger)' })}>
      <b>{erreur}</b>
      <p style={{ margin: '8px 0 12px', color: 'var(--text-secondary)', fontSize: 13 }}>Si vous voyez ce message, l'API ne répond pas : c'est exactement ce qu'une sonde externe vous signalerait par e-mail.</p>
      <button onClick={charger} style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-secondary)', cursor: 'pointer' }}>Réessayer</button>
    </div>
  );

  var g = STATUTS[d.statut] || STATUTS.degrade;
  var GIcone = g.icone;
  var h = d.historique || {};

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
        <h2 style={{ margin: 0, fontSize: 18, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 8 }}><Activity size={20} strokeWidth={1.8} /> État des services</h2>
        <button onClick={charger} disabled={chargement} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-secondary)', color: 'var(--text-secondary)', fontSize: 13, cursor: 'pointer' }}>
          <RefreshCw size={14} strokeWidth={1.8} /> {chargement ? 'Vérification…' : 'Vérifier maintenant'}
        </button>
      </div>

      <div role="status" style={{ background: g.fond, color: g.couleur, borderRadius: 12, padding: '16px 18px', marginBottom: 16, display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <GIcone size={28} strokeWidth={1.8} />
        <div>
          <div style={{ fontWeight: 800, fontSize: 17 }}>{g.label}</div>
          <div style={{ fontSize: 12, opacity: 0.85 }}>Contrôle du {quand(d.verifie_le)} · actualisé toutes les 30 secondes</div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 12, marginBottom: 16 }}>
        {d.services.map(function(s) {
          var c = SERVICE[s.statut] || SERVICE.degrade;
          return (
            <div key={s.id} style={Object.assign({}, carte, { borderLeft: '4px solid ' + c.couleur })}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                <b style={{ fontSize: 14, color: 'var(--text-primary)' }}>{s.nom}</b>
                <span style={{ background: c.fond, color: c.couleur, borderRadius: 999, padding: '2px 10px', fontSize: 11, fontWeight: 700, whiteSpace: 'nowrap' }}>{c.label}</span>
              </div>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>{s.detail}</div>
              {s.latence_ms != null && <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>Temps de réponse : {s.latence_ms} ms</div>}
            </div>
          );
        })}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 12, marginBottom: 16 }}>
        <div style={carte}>
          <h3 style={titre}><Server size={16} strokeWidth={1.8} /> Serveur</h3>
          <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '6px 14px', fontSize: 13 }}>
            <dt style={{ color: 'var(--text-muted)' }}>Allumé depuis</dt><dd style={{ margin: 0, fontWeight: 600 }}>{duree(d.serveur.uptime_s)} <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(le {quand(d.serveur.demarre_le)})</span></dd>
            <dt style={{ color: 'var(--text-muted)' }}>Redémarrages</dt><dd style={{ margin: 0, fontWeight: 600 }}>{h.demarrages_24h == null ? '—' : h.demarrages_24h + ' en 24 h · ' + h.demarrages_7j + ' en 7 jours'}</dd>
            <dt style={{ color: 'var(--text-muted)' }}>Mémoire</dt><dd style={{ margin: 0, fontWeight: 600 }}>{d.serveur.memoire_mb} Mo</dd>
            <dt style={{ color: 'var(--text-muted)' }}>Version</dt><dd style={{ margin: 0, fontWeight: 600 }}>{d.serveur.version || '—'}</dd>
          </dl>
          <p style={{ margin: '10px 0 0', fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5 }}>
            Un redémarrage = un réveil après sommeil (plan gratuit de l'hébergeur), un déploiement ou un plantage. Beaucoup de redémarrages dans la journée signalent que le serveur s'endort : un plan payant l'évite.
          </p>
        </div>

        <div style={carte}>
          <h3 style={titre}><AlertTriangle size={16} strokeWidth={1.8} /> Erreurs récentes du serveur</h3>
          {d.erreurs_recentes && d.erreurs_recentes.length > 0 ? (
            <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 6, fontSize: 12 }}>
              {d.erreurs_recentes.map(function(e, i) {
                return <li key={i} style={{ color: 'var(--text-secondary)' }}><span style={{ color: 'var(--text-muted)' }}>{quand(e.date)}</span> · <b>{e.statut}</b> {e.methode} {e.chemin}</li>;
              })}
            </ul>
          ) : <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>Aucune erreur depuis le dernier démarrage.</p>}
        </div>
      </div>

      <div style={Object.assign({}, carte, { marginBottom: 16 })}>
        <h3 style={titre}><History size={16} strokeWidth={1.8} /> Historique des incidents et redémarrages</h3>
        {h.disponible === false ? (
          <p style={{ margin: 0, fontSize: 13, color: 'var(--warn)' }}>L'historique n'est pas encore disponible (une mise à jour de la base de données est en attente). Les contrôles en direct ci-dessus fonctionnent déjà.</p>
        ) : h.evenements && h.evenements.length > 0 ? (
          <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 8 }}>
            {h.evenements.map(function(e, i) {
              var estEtat = e.type === 'etat';
              var c = estEtat ? (STATUTS[e.statut] || STATUTS.degrade) : { label: 'Redémarrage', couleur: 'var(--text-muted)', fond: 'var(--surface-soft)' };
              var pb = estEtat && e.details && e.details.problemes ? e.details.problemes : [];
              return (
                <li key={i} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', flexWrap: 'wrap', fontSize: 13 }}>
                  <span style={{ color: 'var(--text-muted)', minWidth: 120 }}>{quand(e.cree_le)}</span>
                  <span style={{ background: c.fond, color: c.couleur, borderRadius: 999, padding: '1px 10px', fontSize: 11, fontWeight: 700 }}>{estEtat ? (e.statut === 'ok' ? 'Retour à la normale' : c.label) : c.label}</span>
                  {pb.length > 0 && <span style={{ color: 'var(--text-secondary)' }}>{pb.map(function(p) { return p.nom + ' (' + p.detail + ')'; }).join(' · ')}</span>}
                </li>
              );
            })}
          </ul>
        ) : <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>Rien à signaler pour le moment.</p>}
      </div>

      <div style={Object.assign({}, carte, { marginBottom: 16 })}>
        <h3 style={titre}>Page d'état publique : sans connexion</h3>
        <p style={{ margin: '0 0 10px', fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
          Si vous n'arrivez plus à vous connecter, ouvrez cette page : elle ne dépend pas du serveur, donc elle s'affiche même en cas de panne et vous dit si l'API répond. Mettez-la en favori ou sur l'écran d'accueil de votre téléphone.
        </p>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', background: 'var(--surface-soft)', borderRadius: 10, padding: '10px 12px' }}>
          <a href="/etat" target="_blank" rel="noopener noreferrer" style={{ fontSize: 13, fontFamily: 'monospace', color: 'var(--green)', wordBreak: 'break-all' }}>https://www.werdhe.com/etat</a>
          <button onClick={function() { copier('https://www.werdhe.com/etat'); }} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '4px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-secondary)', fontSize: 12, cursor: 'pointer' }}><Copy size={12} strokeWidth={1.8} /> Copier</button>
        </div>
      </div>

      <div style={carte}>
        <h3 style={titre}>Surveillance externe (pour être prévenu même si tout est arrêté)</h3>
        <p style={{ margin: '0 0 12px', fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
          Ce tableau de bord ne peut pas vous prévenir si le serveur est éteint ou endormi. Pour cela, créez gratuitement un compte chez UptimeRobot ou Better Stack et ajoutez l'adresse du site, avec une alerte par e-mail ou Telegram. N'ajoutez les deux autres que si le serveur passe sur un plan payant : chaque visite le garde allumé et consomme vos heures gratuites Render.
          Lorsqu'un service secondaire tombe alors que le serveur est allumé, vous recevez en plus un e-mail automatique de Werdhe (au plus un toutes les 30 minutes).
        </p>
        <div style={{ display: 'grid', gap: 10 }}>
          {SONDES.map(function(s) {
            return (
              <div key={s.url} style={{ background: 'var(--surface-soft)', borderRadius: 10, padding: '10px 12px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <b style={{ fontSize: 13 }}>{s.nom}</b>
                  <button onClick={function() { copier(s.url); }} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '4px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-secondary)', fontSize: 12, cursor: 'pointer' }}><Copy size={12} strokeWidth={1.8} /> Copier</button>
                </div>
                <code style={{ display: 'block', fontSize: 12, margin: '4px 0', wordBreak: 'break-all', color: 'var(--text-primary)' }}>{s.url}</code>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{s.regle}</div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
