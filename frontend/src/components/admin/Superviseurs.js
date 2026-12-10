/* eslint-disable */
import { useCallback, useEffect, useState } from 'react';
import api from '../../services/api';
import toast from 'react-hot-toast';
import { ShieldCheck, Mail, Ban, CheckCircle2, UserPlus, Send } from 'lucide-react';

var DROITS = [
  { id: 'voir_coordonnees', titre: 'Coordonnées complètes', aide: 'E-mails et téléphones des utilisateurs en entier. Fermé : ils s’affichent masqués (ex. aw***@gmail.com).' },
  { id: 'voir_revenus',     titre: 'Revenus et paiements', aide: 'Onglet Finances, paiements, montants et chiffre d’affaires. Fermé : tout est masqué.' },
  { id: 'voir_documents',   titre: 'Documents et pièces d’identité', aide: 'Contrats, quittances, pièces d’identité des utilisateurs. Fermé : inaccessibles.' },
];
var VIDE = { prenom: '', nom: '', email: '', voir_coordonnees: false, voir_revenus: false, voir_documents: false };

function dateHeure(v) {
  if (!v) return 'Jamais connecté';
  var d = new Date(v);
  return d.toLocaleDateString('fr-FR') + ' ' + d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

// Comptes superviseur : consultation seule de l'espace admin. L'administrateur choisit ici, compte par
// compte, ce qui est ouvert. Les messages privés ne sont jamais accessibles, quels que soient les droits.
export default function Superviseurs() {
  var [liste, setListe] = useState(null);
  var [formulaire, setFormulaire] = useState(null);   // null = fermé
  var [occupe, setOccupe] = useState(null);

  var charger = useCallback(function() {
    api.get('/admin/superviseurs')
      .then(function(res) { setListe(res.data.superviseurs || []); })
      .catch(function() { setListe([]); toast.error('Impossible de charger les superviseurs'); });
  }, []);
  useEffect(function() { charger(); }, [charger]);

  function creer(e) {
    e.preventDefault();
    setOccupe('nouveau');
    api.post('/admin/superviseurs', {
      prenom: formulaire.prenom, nom: formulaire.nom, email: formulaire.email,
      permissions: { voir_coordonnees: formulaire.voir_coordonnees, voir_revenus: formulaire.voir_revenus, voir_documents: formulaire.voir_documents },
    }).then(function(res) {
      if (res.data.invitation_envoyee) toast.success('Compte créé, invitation envoyée par e-mail'); else toast(res.data.message, { icon: '⚠️' });
      setFormulaire(null); charger();
    }).catch(function(err) {
      toast.error(err.response && err.response.data ? err.response.data.erreur : 'Création impossible');
    }).finally(function() { setOccupe(null); });
  }

  function basculerDroit(s, droit) {
    var corps = {}; corps[droit] = !s[droit];
    setOccupe(s.id);
    api.patch('/admin/superviseurs/' + s.id + '/permissions', corps)
      .then(function() { toast.success('Droits mis à jour'); charger(); })
      .catch(function(err) { toast.error(err.response && err.response.data ? err.response.data.erreur : 'Modification impossible'); })
      .finally(function() { setOccupe(null); });
  }

  function suspendre(s) {
    if (!s.suspendu && !window.confirm('Suspendre l’accès de ' + s.prenom + ' ' + s.nom + ' ? Il sera déconnecté immédiatement.')) return;
    setOccupe(s.id);
    api.patch('/admin/superviseurs/' + s.id + '/suspendre')
      .then(function(res) { toast.success(res.data.message); charger(); })
      .catch(function(err) { toast.error(err.response && err.response.data ? err.response.data.erreur : 'Action impossible'); })
      .finally(function() { setOccupe(null); });
  }

  function renvoyer(s) {
    setOccupe(s.id);
    api.post('/admin/superviseurs/' + s.id + '/invitation')
      .then(function() { toast.success('Invitation renvoyée à ' + s.email); charger(); })
      .catch(function(err) { toast.error(err.response && err.response.data ? err.response.data.erreur : 'Envoi impossible'); })
      .finally(function() { setOccupe(null); });
  }

  var champ = { width: '100%', padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-secondary)', color: 'var(--text-primary)', fontSize: 14, boxSizing: 'border-box' };
  var carte = { background: 'var(--bg-secondary)', borderRadius: 12, padding: '16px 18px', boxShadow: '0 2px 8px rgba(0,0,0,0.05)' };

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 6 }}>
        <h2 style={{ margin: 0, fontSize: 18, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 8 }}><ShieldCheck size={20} strokeWidth={1.8} /> Superviseurs</h2>
        {!formulaire && (
          <button onClick={function() { setFormulaire(Object.assign({}, VIDE)); }} className="btn-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '9px 16px', borderRadius: 10, border: 'none', background: 'var(--green)', color: '#fff', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}>
            <UserPlus size={15} strokeWidth={2} /> Ajouter un superviseur
          </button>
        )}
      </div>
      <p style={{ margin: '0 0 16px', fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
        Un superviseur peut consulter l’espace d’administration, mais ne peut rien modifier : ni suspendre, ni supprimer, ni valider. Il se connecte avec son e-mail, son mot de passe et un code reçu par e-mail.
        Les messages privés ne lui sont jamais accessibles. Par défaut, il ne voit ni les coordonnées complètes, ni les revenus, ni les documents : vous ouvrez ce que vous voulez, quand vous voulez.
      </p>

      {formulaire && (
        <form onSubmit={creer} style={Object.assign({}, carte, { marginBottom: 16, display: 'grid', gap: 12 })}>
          <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--text-primary)' }}>Nouveau superviseur</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
            <label style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Prénom
              <input style={champ} value={formulaire.prenom} required maxLength={100} onChange={function(e) { setFormulaire(Object.assign({}, formulaire, { prenom: e.target.value })); }} />
            </label>
            <label style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Nom
              <input style={champ} value={formulaire.nom} required maxLength={100} onChange={function(e) { setFormulaire(Object.assign({}, formulaire, { nom: e.target.value })); }} />
            </label>
            <label style={{ fontSize: 12, color: 'var(--text-secondary)', gridColumn: '1 / -1' }}>Adresse e-mail (l’invitation y sera envoyée)
              <input style={champ} type="email" value={formulaire.email} required maxLength={255} placeholder="collaborateur@exemple.com" onChange={function(e) { setFormulaire(Object.assign({}, formulaire, { email: e.target.value })); }} />
            </label>
          </div>
          <div style={{ display: 'grid', gap: 8 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)' }}>Ce qu’il pourra voir en plus (modifiable à tout moment)</div>
            {DROITS.map(function(d) {
              return (
                <label key={d.id} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 13, color: 'var(--text-primary)', cursor: 'pointer' }}>
                  <input type="checkbox" checked={formulaire[d.id]} onChange={function(e) { var m = {}; m[d.id] = e.target.checked; setFormulaire(Object.assign({}, formulaire, m)); }} style={{ width: 16, height: 16, flex: 'none', margin: '2px 0 0', padding: 0 }} />
                  <span style={{ textAlign: 'left' }}><strong>{d.titre}</strong><br /><span style={{ color: 'var(--text-muted)', fontSize: 12 }}>{d.aide}</span></span>
                </label>
              );
            })}
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="submit" disabled={occupe === 'nouveau'} style={{ padding: '10px 18px', borderRadius: 10, border: 'none', background: 'var(--green)', color: '#fff', fontWeight: 700, fontSize: 13, cursor: 'pointer', opacity: occupe === 'nouveau' ? 0.6 : 1 }}>
              {occupe === 'nouveau' ? 'Création…' : 'Créer et envoyer l’invitation'}
            </button>
            <button type="button" onClick={function() { setFormulaire(null); }} style={{ padding: '10px 18px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--bg-secondary)', color: 'var(--text-secondary)', fontSize: 13, cursor: 'pointer' }}>Annuler</button>
          </div>
        </form>
      )}

      {liste === null && <div style={{ color: 'var(--text-muted)', fontSize: 14 }}>Chargement…</div>}
      {liste && liste.length === 0 && !formulaire && (
        <div style={Object.assign({}, carte, { color: 'var(--text-muted)', fontSize: 14, textAlign: 'center' })}>Aucun superviseur pour le moment.</div>
      )}
      <div style={{ display: 'grid', gap: 12 }}>
        {(liste || []).map(function(s) {
          return (
            <div key={s.id} style={Object.assign({}, carte, { opacity: s.suspendu ? 0.75 : 1 })}>
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--text-primary)' }}>{s.prenom} {s.nom}
                    {s.suspendu && <span style={{ marginLeft: 8, background: 'var(--danger-soft)', color: 'var(--danger)', borderRadius: 999, padding: '2px 10px', fontSize: 11 }}>Suspendu</span>}
                    {!s.suspendu && s.invitation_en_attente && <span style={{ marginLeft: 8, background: 'var(--warn-soft)', color: 'var(--warn)', borderRadius: 999, padding: '2px 10px', fontSize: 11 }}>Invitation en attente</span>}
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--text-secondary)', wordBreak: 'break-all' }}>{s.email}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>Dernière connexion : {dateHeure(s.derniere_connexion)}</div>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {s.invitation_en_attente && (
                    <button onClick={function() { renvoyer(s); }} disabled={occupe === s.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '7px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-secondary)', color: 'var(--text-secondary)', fontSize: 12, cursor: 'pointer' }}>
                      <Send size={13} strokeWidth={1.8} /> Renvoyer l’invitation
                    </button>
                  )}
                  {!s.invitation_en_attente && !s.derniere_connexion && (
                    <button onClick={function() { renvoyer(s); }} disabled={occupe === s.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '7px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-secondary)', color: 'var(--text-secondary)', fontSize: 12, cursor: 'pointer' }}>
                      <Mail size={13} strokeWidth={1.8} /> Envoyer une invitation
                    </button>
                  )}
                  <button onClick={function() { suspendre(s); }} disabled={occupe === s.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '7px 12px', borderRadius: 8, border: s.suspendu ? '0.5px solid var(--green-border)' : '0.5px solid var(--danger)', background: s.suspendu ? 'var(--green-light)' : 'var(--danger-soft)', color: s.suspendu ? 'var(--green)' : 'var(--danger)', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
                    {s.suspendu ? <CheckCircle2 size={13} strokeWidth={2} /> : <Ban size={13} strokeWidth={2} />} {s.suspendu ? 'Rétablir l’accès' : 'Suspendre l’accès'}
                  </button>
                </div>
              </div>
              <div style={{ display: 'grid', gap: 8, marginTop: 14, paddingTop: 12, borderTop: '0.5px solid var(--border)' }}>
                {DROITS.map(function(d) {
                  return (
                    <label key={d.id} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 13, color: 'var(--text-primary)', cursor: occupe === s.id ? 'wait' : 'pointer' }}>
                      <input type="checkbox" checked={!!s[d.id]} disabled={occupe === s.id} onChange={function() { basculerDroit(s, d.id); }} style={{ width: 16, height: 16, flex: 'none', margin: '2px 0 0', padding: 0 }} />
                      <span style={{ textAlign: 'left' }}><strong>{d.titre}</strong> <span style={{ color: s[d.id] ? 'var(--green)' : 'var(--text-muted)', fontSize: 12 }}>· {s[d.id] ? 'ouvert' : 'masqué / fermé'}</span><br /><span style={{ color: 'var(--text-muted)', fontSize: 12 }}>{d.aide}</span></span>
                    </label>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
