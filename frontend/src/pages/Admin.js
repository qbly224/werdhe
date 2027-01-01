/* eslint-disable */
import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import {
  BarChart3, Users, Home, CalendarCheck, CreditCard, Ticket, Newspaper, ScrollText, Bell,
  UserPlus, Wallet, HelpCircle, KeyRound, Building2, CheckCircle2, DoorOpen, Clock,
  ClipboardList, Star, Zap, AlertTriangle, Trash2, RefreshCw, LayoutDashboard, Search,
  Lock, Ban, Unlock, Pause, Play, FileText, Flag, Download, EyeOff, Eye, MessageSquare, Pin, PinOff, Check, ShieldCheck, Activity,
} from 'lucide-react';
import Logo from '../components/Logo';
import PanneauAbonnement, { BadgeSource } from '../components/admin/PanneauAbonnement';
import DemandesAbonnement from '../components/admin/DemandesAbonnement';
import Superviseurs from '../components/admin/Superviseurs';
import EtatServices from '../components/admin/EtatServices';

var GNF = function(n) { return new Intl.NumberFormat('fr-FR').format(n) + ' GNF'; };

export default function Admin() {
  var navigate  = useNavigate();
  var auth      = useAuth();
  var user      = auth.user;
  var t         = useTranslation('admin').t;

  // Superviseur : mêmes écrans en consultation seule. Les droits viennent du serveur (/admin/moi),
  // qui reste le seul garde : ici on ne fait qu'adapter l'affichage.
  var estSuperviseur = !!(user && user.role === 'superviseur');
  var [droits, setDroits] = useState(null);
  var perms = (droits && droits.permissions) || { voir_coordonnees: false, voir_revenus: false, voir_documents: false };
  var peut = function(k) { return !estSuperviseur || !!perms[k]; };

  var [onglet, setOnglet]           = useState('stats');
  var [stats, setStats]             = useState(null);
  var [users, setUsers]             = useState([]);
  var [logements, setLogements]     = useState([]);
  var [reservations, setReservations] = useState([]);
  var [preavis, setPreavis]         = useState([]);
  var [revenus, setRevenus] = useState(null);
  var [alertes, setAlertes]         = useState([]);
  var [loading, setLoading]         = useState(true);
  var [searchUser, setSearchUser]   = useState('');
  var [filterRole, setFilterRole]   = useState('tous');
  var [filterStatut, setFilterStatut] = useState('tous');
  var [filterSource, setFilterSource] = useState('tous');
  var [panneauUserId, setPanneauUserId] = useState(null);
  var intervalRef = useRef(null);
  var [codesPromo, setCodesPromo]   = useState([]);
  var [logsAudit, setLogsAudit]     = useState([]);
  var [showPromoForm, setShowPromoForm] = useState(false);
  var [promoForm, setPromoForm]     = useState({ code: '', reduction_pct: 20, nb_utilisations_max: 100 });
  var [liveData, setLiveData]         = useState(null);
  var [lastUpdate, setLastUpdate]     = useState(null);
  var [autoRefresh, setAutoRefresh]   = useState(true);
  var [countdown, setCountdown]       = useState(30);
  var [articlesBlog, setArticlesBlog] = useState([]);
  var [showArticleForm, setShowArticleForm] = useState(false);
  var [editingArticleId, setEditingArticleId] = useState(null);
  var ARTICLE_VIDE = { titre: '', extrait: '', contenu: '', image_couverture: '', categorie: '', meta_description: '', publie: false };
  var [articleForm, setArticleForm] = useState(ARTICLE_VIDE);
  var [documents, setDocuments]     = useState([]);
  var [signalements, setSignalements] = useState([]);
  var [filterSignalement, setFilterSignalement] = useState('en_attente');
  var [avis, setAvis] = useState([]);
  var [avisCompte, setAvisCompte] = useState({ en_attente: 0, approuve: 0, masque: 0 });
  var [filterAvis, setFilterAvis] = useState('en_attente');
  var [reponses, setReponses] = useState({});

  useEffect(function() {
    if (user && user.role !== 'admin' && user.role !== 'superviseur') {
      navigate('/dashboard');
      return;
    }
    charger();

    // Refresh automatique toutes les 30 secondes
    intervalRef.current = setInterval(charger, 30000);
    return function() { clearInterval(intervalRef.current); };
  }, [user]);

  useEffect(function() {
  function chargerLive() {
    api.get('/admin/stats/live')
      .then(function(res) {
        setLiveData(res.data);
        setLastUpdate(new Date());
        setCountdown(30);
      })
      .catch(console.error);
  }

  chargerLive();

  var intervalRefresh  = null;
  var intervalCountdown = null;

  if (autoRefresh) {
    intervalRefresh = setInterval(chargerLive, 30000);
    intervalCountdown = setInterval(function() {
      setCountdown(function(c) { return c <= 1 ? 30 : c - 1; });
    }, 1000);
  }

  return function() {
    clearInterval(intervalRefresh);
    clearInterval(intervalCountdown);
  };
}, [autoRefresh]);

  function charger() {
    var moi = estSuperviseur
      ? api.get('/admin/moi').then(function(r) { return r.data; }).catch(function() { return null; })
      : Promise.resolve(null);
    moi.then(function(m) {
    if (m) setDroits(m);
    var P = estSuperviseur ? ((m && m.permissions) || {}) : { voir_coordonnees: true, voir_revenus: true, voir_documents: true };
    // Un superviseur ne demande pas ce qui lui est fermé (le serveur le refuserait de toute façon).
    var lire = function(url, vide, autorise) {
      if (autorise === false) return Promise.resolve({ data: vide });
      return api.get(url).catch(function() { return { data: vide }; });
    };
    return Promise.all([
      api.get('/admin/stats').catch(function(err) { console.error('[Admin] /admin/stats:', err.message); return { data: null }; }),
      api.get('/admin/users').catch(function(err) { console.error('[Admin] /admin/users:', err.message); return { data: { users: [] } }; }),
      api.get('/admin/logements').catch(function(err) { console.error('[Admin] /admin/logements:', err.message); return { data: { logements: [] } }; }),
      api.get('/admin/reservations').catch(function(err) { console.error('[Admin] /admin/reservations:', err.message); return { data: { reservations: [] } }; }),
      lire('/admin/preavis', { preavis: [] }),
      lire('/admin/revenus', null, P.voir_revenus),
      lire('/alertes', { alertes: [] }, !estSuperviseur),
      lire('/admin/codes-promo', { codes: [] }, !estSuperviseur),
      lire('/admin/logs', { logs: [] }),
      lire('/blog/admin/tous', { articles: [] }, !estSuperviseur),
      lire('/admin/documents', { documents: [] }, P.voir_documents),
      lire('/admin/signalements', { signalements: [] }),
      lire('/avis/admin/liste', { avis: [], compte: { en_attente: 0, approuve: 0, masque: 0 } }, !estSuperviseur),
    ]);
    }).then(function(results) {
      setStats(results[0].data);
      setUsers(results[1].data.users || []);
      setLogements(results[2].data.logements || []);
      setReservations(results[3].data.reservations || []);
      setPreavis(results[4].data.preavis || []);
      setRevenus(results[5].data || null);
      setAlertes(results[6].data.alertes || []);
      setCodesPromo(results[7].data.codes || []);
      setLogsAudit(results[8].data.logs   || []);
      setArticlesBlog(results[9].data.articles || []);
      setDocuments(results[10].data.documents || []);
      setSignalements(results[11].data.signalements || []);
      setAvis(results[12].data.avis || []);
      setAvisCompte(results[12].data.compte || { en_attente: 0, approuve: 0, masque: 0 });
    }).catch(function(err) {
      console.error('[Admin] Erreur chargement:', err.message);
    }).finally(function() { setLoading(false); });
  }

  function suspendreUser(id, estSuspendu) {
    if (!window.confirm(estSuspendu ? t('admin.users.confirmReactiver') : t('admin.users.confirmSuspendre'))) return;
    api.patch('/admin/users/' + id + '/suspendre')
      .then(function() {
        toast.success(estSuspendu ? t('admin.users.toastReactive') : t('admin.users.toastSuspendu'));
        charger();
      })
      .catch(function() { toast.error(t('admin.erreurs.generique')); });
  }

  function debloquerAbonnement(id) {
    if (!window.confirm(t('admin.users.confirmDebloquer'))) return;
    api.patch('/admin/users/' + id + '/debloquer-abonnement')
      .then(function() {
        toast.success(t('admin.users.toastDebloque'));
        charger();
      })
      .catch(function() { toast.error(t('admin.erreurs.generique')); });
  }

  function verifierLogement(id) {
    api.patch('/admin/logements/' + id + '/verifier')
      .then(function() { toast.success(t('admin.logements.toastVerifie')); charger(); })
      .catch(function() { toast.error(t('admin.erreurs.generique')); });
  }

  function supprimerLogement(id) {
    if (!window.confirm(t('admin.logements.confirmSupprimer'))) return;
    api.delete('/admin/logements/' + id)
      .then(function() { toast.success(t('admin.logements.toastSupprime')); charger(); })
      .catch(function(err) { toast.error((err.response && err.response.data && err.response.data.erreur) || t('admin.erreurs.generique')); });
  }

  function masquerLogement(id) {
    api.patch('/admin/logements/' + id + '/masquer')
      .then(function(res) {
        toast.success(res.data.masque ? t('admin.logements.toastMasque') : t('admin.logements.toastDemasque'));
        charger();
      })
      .catch(function() { toast.error(t('admin.erreurs.generique')); });
  }

  function telechargerDocument(id) {
    window.open((api.defaults.baseURL || '') + '/admin/documents/' + id + '/telecharger?token=' + localStorage.getItem('token'), '_blank');
  }

  function traiterSignalement(id, statut, suspendreProprietaire) {
    if (suspendreProprietaire && !window.confirm(t('admin.signalements.confirmSuspendre'))) return;
    api.patch('/admin/signalements/' + id + '/traiter', { statut: statut, suspendre_proprietaire: suspendreProprietaire || false })
      .then(function() { toast.success(t('admin.signalements.toastMisAJour')); charger(); })
      .catch(function() { toast.error(t('admin.erreurs.generique')); });
  }

  function modererAvis(id, changements, messageOk) {
    api.patch('/avis/admin/' + id, changements)
      .then(function() { toast.success(messageOk); charger(); })
      .catch(function(err) { toast.error((err.response && err.response.data && err.response.data.erreur) || t('admin.avis.erreur')); });
  }
  function supprimerAvis(id) {
    if (!window.confirm(t('admin.avis.confirmSuppression'))) return;
    api.delete('/avis/admin/' + id)
      .then(function() { toast.success(t('admin.avis.toastSupprime')); charger(); })
      .catch(function() { toast.error(t('admin.avis.erreur')); });
  }
  var avisFiltres = avis.filter(function(a) { return filterAvis === 'tous' || a.statut === filterAvis; });

  var signalementsFiltres = signalements.filter(function(s) {
    return filterSignalement === 'tous' || s.statut === filterSignalement;
  });

  function editerArticle(a) {
    setEditingArticleId(a.id);
    setArticleForm({
      titre: a.titre, extrait: a.extrait || '', contenu: a.contenu,
      image_couverture: a.image_couverture || '', categorie: a.categorie || '',
      meta_description: a.meta_description || '', publie: a.publie,
    });
    setShowArticleForm(true);
  }

  function sauvegarderArticle() {
    if (!articleForm.titre || !articleForm.contenu) {
      toast.error(t('admin.blog.erreurTitreContenu'));
      return;
    }
    var requete = editingArticleId
      ? api.put('/blog/' + editingArticleId, articleForm)
      : api.post('/blog', articleForm);
    requete
      .then(function() {
        toast.success(editingArticleId ? t('admin.blog.toastMisAJour') : t('admin.blog.toastCree'));
        setShowArticleForm(false);
        setEditingArticleId(null);
        setArticleForm(ARTICLE_VIDE);
        charger();
      })
      .catch(function(err) { toast.error(err.response?.data?.erreur || t('admin.erreurs.generique')); });
  }

  function supprimerArticle(id) {
    if (!window.confirm(t('admin.blog.confirmSupprimer'))) return;
    api.delete('/blog/' + id)
      .then(function() { toast.success(t('admin.blog.toastSupprime')); charger(); })
      .catch(function() { toast.error(t('admin.erreurs.generique')); });
  }

  function togglePublieArticle(a) {
    api.put('/blog/' + a.id, { publie: !a.publie })
      .then(function() {
        toast.success(a.publie ? t('admin.blog.toastDepublie') : t('admin.blog.toastPublie'));
        charger();
      })
      .catch(function() { toast.error(t('admin.erreurs.generique')); });
  }

  var usersFiltres = users.filter(function(u) {
    var matchSearch = !searchUser || (u.nom + ' ' + u.prenom + ' ' + u.email).toLowerCase().includes(searchUser.toLowerCase());
    var matchRole   = filterRole === 'tous' || u.role === filterRole;
    var matchSource = filterSource === 'tous' || u.source === filterSource;
    return matchSearch && matchRole && matchSource;
  });

  var reservationsFiltrees = reservations.filter(function(r) {
    return filterStatut === 'tous' || r.statut === filterStatut;
  });

var NAV = [
  { id: 'stats',        label: t('admin.nav.stats'),        icon: BarChart3 },
  { id: 'users',        label: t('admin.nav.users'),        icon: Users },
  { id: 'logements',    label: t('admin.nav.logements'),    icon: Home },
  { id: 'reservations', label: t('admin.nav.reservations'), icon: CalendarCheck },
  { id: 'revenus',      label: t('admin.nav.revenus'),      icon: Wallet },
  { id: 'abonnements',  label: t('admin.nav.abonnements'),  icon: CreditCard },
  { id: 'documents',    label: t('admin.nav.documents'),    icon: FileText },
  { id: 'signalements', label: t('admin.nav.signalements'), icon: Flag },
  { id: 'avis',         label: t('admin.nav.avis'),         icon: MessageSquare },
  { id: 'promos',       label: t('admin.nav.promos'),       icon: Ticket },
  { id: 'blog',         label: t('admin.nav.blog'),         icon: Newspaper },
  { id: 'logs',         label: t('admin.nav.logs'),         icon: ScrollText },
  { id: 'alertes',      label: t('admin.nav.alertes'),      icon: Bell },
  { id: 'superviseurs', label: t('admin.nav.superviseurs'), icon: ShieldCheck },
  { id: 'sante',        label: t('admin.nav.sante'),        icon: Activity },
].filter(function(n) {
  // Superviseur : jamais d'abonnements, avis, promos, blog, alertes ni de gestion des superviseurs ;
  // Finances et Documents seulement si l'administrateur les a ouverts.
  if (!estSuperviseur) return true;
  if (['abonnements', 'avis', 'promos', 'blog', 'alertes', 'superviseurs', 'sante'].indexOf(n.id) !== -1) return false;
  if (n.id === 'revenus') return !!perms.voir_revenus;
  if (n.id === 'documents') return !!perms.voir_documents;
  return true;
});

  var cfgStatuts = {
    en_attente:         { label: t('admin.statutsReservation.enAttente'),     color: 'var(--warn)', bg: 'var(--warn-soft)' },
    dossier_requis:     { label: t('admin.statutsReservation.dossierRequis'), color: 'var(--info)', bg: 'var(--info-soft)' },
    en_examen:          { label: t('admin.statutsReservation.enExamen'),      color: 'var(--info)', bg: 'var(--info-soft)' },
    acceptee:           { label: t('admin.statutsReservation.acceptee'),      color: 'var(--green)', bg: 'var(--green-light)' },
    echanges:           { label: t('admin.statutsReservation.echanges'),      color: 'var(--info)', bg: 'var(--info-soft)' },
    caution_requise:    { label: t('admin.statutsReservation.cautionRequise'), color: 'var(--warn)', bg: 'var(--warn-soft)' },
    caution_payee:      { label: t('admin.statutsReservation.cautionPayee'),  color: 'var(--green)', bg: 'var(--green-light)' },
    bail_en_cours:      { label: t('admin.statutsReservation.bailEnCours'),   color: 'var(--info)', bg: 'var(--info-soft)' },
    bail_signe_proprio: { label: t('admin.statutsReservation.bailSigne'),     color: 'var(--info)', bg: 'var(--info-soft)' },
    confirmee:          { label: t('admin.statutsReservation.active'),       color: 'var(--green)', bg: 'var(--green-light)' },
    refusee:            { label: t('admin.statutsReservation.refusee'),      color: 'var(--danger)', bg: 'var(--danger-soft)' },
    terminee:           { label: t('admin.statutsReservation.terminee'),     color: 'var(--text-muted)',    bg: 'var(--surface-soft)' },
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', fontFamily: 'var(--font-body)', flexDirection: 'column', gap: 12 }}>
        <Home size={32} strokeWidth={1.5} color="var(--green)" />
        <div style={{ color: 'var(--text-muted)' }}>{t('admin.loading')}</div>
      </div>
    );
  }

  return (
    <div style={{ fontFamily: 'var(--font-body)', display: 'flex', minHeight: '100vh', background: 'var(--surface-soft)' }}>

      {/* ── SIDEBAR ───────────────────────────────────────────── */}
      <div className="admin-sidebar" style={{ width: 220, background: '#1B2B22', minHeight: '100vh', padding: '0', flexShrink: 0, display: 'flex', flexDirection: 'column' }}>
        <div style={{ padding: '20px 16px', borderBottom: '0.5px solid rgba(255,255,255,0.1)' }}>
          <Logo size={26} showText={true} darkBg={true} />
          <div style={{ color: 'rgba(255,255,255,0.5)', fontSize: 11, marginTop: 3 }}>{estSuperviseur ? t('admin.sidebar.panneauSuperviseur') : t('admin.sidebar.panneauAdmin')}</div>
          <div style={{ marginTop: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
            <div style={{ width: 8, height: 8, background: 'var(--green)', borderRadius: '50%' }} />
            <span style={{ color: 'rgba(255,255,255,0.6)', fontSize: 11 }}>{t('admin.sidebar.syncInfo')}</span>
          </div>
        </div>

        <div style={{ padding: '12px 8px', flex: 1 }}>
          {NAV.map(function(n) {
            var actif = onglet === n.id;
            return (
              <button key={n.id} onClick={function() { setOnglet(n.id); }}
                style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 8, border: 'none', background: actif ? 'rgba(255,255,255,0.12)' : 'transparent', color: actif ? '#fff' : 'rgba(255,255,255,0.6)', fontSize: 13, fontWeight: actif ? 700 : 400, cursor: 'pointer', marginBottom: 4, textAlign: 'left' }}>
                <n.icon size={16} strokeWidth={1.5} />
                {n.label}
                {n.id === 'avis' && avisCompte.en_attente > 0 && (
                  <span style={{ marginLeft: 'auto', background: '#F5A623', color: '#1B2B22', borderRadius: 999, padding: '1px 8px', fontSize: 11, fontWeight: 700 }}>{avisCompte.en_attente}</span>
                )}
              </button>
            );
          })}
        </div>

        <div style={{ padding: '16px' }}>
          <button onClick={charger}
            style={{ width: '100%', background: 'rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.7)', border: 'none', borderRadius: 8, padding: '8px 0', fontSize: 12, cursor: 'pointer', marginBottom: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
            <RefreshCw size={13} strokeWidth={1.8} /> {t('admin.sidebar.actualiserMaintenant')}
          </button>
          <button onClick={function() { if (estSuperviseur) { auth.logout(); navigate('/'); } else { navigate('/dashboard'); } }}
            style={{ width: '100%', background: 'rgba(255,255,255,0.05)', color: 'rgba(255,255,255,0.5)', border: 'none', borderRadius: 8, padding: '8px 0', fontSize: 12, cursor: 'pointer' }}>
            {estSuperviseur ? t('admin.sidebar.deconnexion') : t('admin.sidebar.retourDashboard')}
          </button>
        </div>
      </div>

      {/* ── CONTENU ───────────────────────────────────────────── */}
      <div style={{ flex: 1, padding: 'clamp(12px, 3vw, 24px)', overflowY: 'auto', width: '100%', minWidth: 0 }}>
  {estSuperviseur && (
    <div role="note" style={{ background: 'var(--info-soft)', color: 'var(--info)', borderRadius: 10, padding: '10px 14px', marginBottom: 14, fontSize: 13, lineHeight: 1.5, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
      <Eye size={16} strokeWidth={1.8} />
      <strong>{t('admin.superviseur.bandeauTitre')}</strong>
      <span>{t('admin.superviseur.bandeauTexte')}</span>
      <span style={{ marginLeft: 'auto', display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {[['voir_coordonnees', 'coordonnees'], ['voir_revenus', 'revenus'], ['voir_documents', 'documents']].map(function(c) {
          return <span key={c[0]} style={{ background: 'var(--bg-secondary)', borderRadius: 999, padding: '2px 10px', fontSize: 11, fontWeight: 600, color: perms[c[0]] ? 'var(--green)' : 'var(--text-muted)' }}>{t('admin.superviseur.' + c[1])} : {perms[c[0]] ? t('admin.superviseur.ouvert') : t('admin.superviseur.masque')}</span>;
        })}
      </span>
    </div>
  )}
  {/* Menu mobile admin */}
  <div style={{ display: 'none' }} className="admin-mobile-menu">
    <div style={{ background: '#1B2B22', padding: '12px 16px', display: 'flex', gap: 8, overflowX: 'auto', marginBottom: 16, borderRadius: 8 }}>
      {NAV.map(function(n) {
        return (
          <button key={n.id} onClick={function() { setOnglet(n.id); }}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 8, border: 'none', background: onglet === n.id ? 'rgba(255,255,255,0.2)' : 'transparent', color: '#fff', fontSize: 12, cursor: 'pointer', whiteSpace: 'nowrap', fontWeight: onglet === n.id ? 700 : 400 }}>
            <n.icon size={14} strokeWidth={1.5} /> {n.label}
            {n.id === 'avis' && avisCompte.en_attente > 0 && (
              <span style={{ background: '#F5A623', color: '#1B2B22', borderRadius: 999, padding: '0 7px', fontSize: 11, fontWeight: 700 }}>{avisCompte.en_attente}</span>
            )}
          </button>
        );
      })}
    </div>
  </div>
  {onglet === 'stats' && (
  <div>
  {/* ─── BARRE TEMPS RÉEL ─────────────────────────────────────── */}
<div style={{ background: 'var(--bg-secondary)', borderRadius: 12, padding: '14px 20px', marginBottom: 16, boxShadow: '0 2px 8px rgba(0,0,0,0.05)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
    <div style={{ width: 10, height: 10, background: autoRefresh ? 'var(--green)' : '#aaa', borderRadius: '50%', animation: autoRefresh ? 'pulse 2s ease infinite' : 'none' }} />
    <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>
      {autoRefresh ? t('admin.stats.tempsReelActif') : t('admin.stats.pause')}
    </span>
    {lastUpdate && (
      <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
        {t('admin.stats.misAJour', { heure: lastUpdate.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) })}
      </span>
    )}
    {autoRefresh && (
      <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
        {t('admin.stats.rafraichissementDans')} <span style={{ color: countdown <= 10 ? 'var(--danger)' : 'var(--green)', fontWeight: 700 }}>{countdown}s</span>
      </span>
    )}
  </div>
  <button onClick={function() { setAutoRefresh(!autoRefresh); }}
    style={{ padding: '6px 14px', borderRadius: 16, border: '1px solid var(--border)', background: autoRefresh ? 'var(--danger-soft)' : 'var(--green-light)', color: autoRefresh ? 'var(--danger)' : 'var(--green)', fontSize: 12, fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
    {autoRefresh ? <Pause size={13} strokeWidth={2} /> : <Play size={13} strokeWidth={2} />}
    {autoRefresh ? t('admin.stats.boutonPause') : t('admin.stats.boutonReprendre')}
  </button>
</div>

{/* ─── ALERTES CRITIQUES ───────────────────────────────────── */}
{liveData && liveData.alertes_critiques > 0 && (
  <div style={{ background: 'var(--danger-soft)', border: '1px solid var(--danger)', borderRadius: 12, padding: '14px 18px', marginBottom: 16, display: 'flex', alignItems: 'center', gap: 12 }}>
    <AlertTriangle size={24} strokeWidth={1.5} color="var(--danger)" />
    <div>
      <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--danger)' }}>
        {t('admin.stats.alerteCritique', { count: liveData.alertes_critiques })}
      </div>
      <div style={{ fontSize: 12, color: 'var(--danger)' }}>{t('admin.stats.actionRequise')}</div>
    </div>
  </div>
)}

{/* ─── KPIs AUJOURD'HUI ────────────────────────────────────── */}
{liveData && (
  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12, marginBottom: 16 }}>
    {[
      { label: t('admin.stats.kpi.inscriptionsAujourdhui'), val: liveData.inscriptions_aujourdhui, icon: UserPlus, color: 'var(--green)', bg: 'var(--green-light)' },
      { label: t('admin.stats.kpi.candidaturesAujourdhui'), val: liveData.candidatures_aujourdhui, icon: CalendarCheck, color: 'var(--green)', bg: 'var(--green-light)' },
      { label: t('admin.stats.kpi.paiementsAujourdhui'),    val: liveData.paiements_aujourdhui ? liveData.paiements_aujourdhui.nb : null, icon: CreditCard, color: 'var(--green)', bg: 'var(--green-light)', masque: !liveData.paiements_aujourdhui },
      { label: t('admin.stats.kpi.volumeAujourdhui'),       val: liveData.paiements_aujourdhui ? new Intl.NumberFormat('fr-FR').format(liveData.paiements_aujourdhui.total) + ' GNF' : null, icon: Wallet, color: 'var(--green)', bg: 'var(--green-light)', masque: !liveData.paiements_aujourdhui },
    ].filter(function(k) { return !k.masque; }).map(function(k, i) {
      return (
        <div key={i} style={{ background: k.bg, borderRadius: 12, padding: '14px 16px', borderLeft: '4px solid ' + k.color }}>
          <div style={{ marginBottom: 6 }}><k.icon size={22} strokeWidth={1.5} color={k.color} /></div>
          <div style={{ fontSize: 20, fontWeight: 700, color: k.color }}>{k.val}</div>
          <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 4 }}>{k.label}</div>
        </div>
      );
    })}
  </div>
)}

{/* ─── ACTIVITÉ EN TEMPS RÉEL ──────────────────────────────── */}
{liveData && liveData.activite && liveData.activite.length > 0 && (
  <div style={{ background: 'var(--bg-secondary)', borderRadius: 12, padding: '18px 20px', marginBottom: 16, boxShadow: '0 2px 8px rgba(0,0,0,0.05)' }}>
    <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
      <Zap size={16} strokeWidth={1.5} /> {t('admin.stats.activiteRecente')}
    </div>
    <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
      {liveData.activite.map(function(a, i) {
        var cfg = {
          inscription: { icon: UserPlus, color: 'var(--green)', bg: 'var(--green-light)', label: t('admin.stats.activiteType.inscription') },
          candidature: { icon: CalendarCheck, color: 'var(--green)', bg: 'var(--green-light)', label: t('admin.stats.activiteType.candidature') },
          logement:    { icon: Home, color: 'var(--green)', bg: 'var(--green-light)', label: t('admin.stats.activiteType.logement')    },
          paiement:    { icon: Wallet, color: 'var(--green)', bg: 'var(--green-light)', label: t('admin.stats.activiteType.paiement')    },
        }[a.type] || { icon: HelpCircle, color: 'var(--text-muted)', bg: 'var(--surface-soft)', label: a.type };

        return (
          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', borderBottom: i < liveData.activite.length - 1 ? '0.5px solid #F5F5F5' : 'none' }}>
            <div style={{ width: 32, height: 32, background: cfg.bg, borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <cfg.icon size={16} strokeWidth={1.5} color={cfg.color} />
            </div>
            <div style={{ flex: 1 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: cfg.color, marginRight: 8 }}>{cfg.label}</span>
              <span style={{ fontSize: 13, color: 'var(--text-primary)' }}>{a.detail}</span>
            </div>
            <div style={{ fontSize: 11, color: '#aaa', flexShrink: 0 }}>
              {new Date(a.created_at).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })}
              {' '}
              {new Date(a.created_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
            </div>
          </div>
        );
      })}
    </div>
  </div>
  )}
  </div>
)}
        {/* ═══ VUE D'ENSEMBLE ═══════════════════════════════════ */}
        {onglet === 'stats' && stats && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
              <div>
                <h1 style={{ fontSize: 22, fontWeight: 700, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <LayoutDashboard size={18} strokeWidth={1.8} /> {t('admin.stats.titre')}
                </h1>
                <p style={{ color: 'var(--text-muted)', fontSize: 13, margin: '4px 0 0' }}>
                  {t('admin.stats.derniereMiseAJour', { heure: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) })}
                </p>
              </div>
              <button onClick={charger}
                style={{ background: 'var(--green)', color: '#fff', border: 'none', borderRadius: 8, padding: '8px 16px', fontSize: 13, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}>
                <RefreshCw size={14} strokeWidth={2} /> {t('admin.stats.actualiser')}
              </button>
            </div>

            {/* KPIs principaux */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 14, marginBottom: 24 }}>
              {[
                { label: t('admin.stats.kpiPrincipaux.utilisateurs'),      val: stats.total_users,         icon: Users, color: 'var(--green)', bg: 'var(--green-light)' },
                { label: t('admin.stats.kpiPrincipaux.proprietaires'),     val: stats.total_proprietaires, icon: KeyRound, color: 'var(--green)', bg: 'var(--green-light)' },
                { label: t('admin.stats.kpiPrincipaux.locataires'),        val: stats.total_locataires,    icon: Home, color: 'var(--green)', bg: 'var(--green-light)' },
                { label: t('admin.stats.kpiPrincipaux.logementsPublies'), val: stats.total_logements,     icon: Building2, color: 'var(--green)', bg: 'var(--green-light)' },
                { label: t('admin.stats.kpiPrincipaux.logementsLoues'),   val: stats.logements_loues,     icon: CheckCircle2, color: 'var(--green)', bg: 'var(--green-light)' },
                { label: t('admin.stats.kpiPrincipaux.reservations'),      val: stats.total_reservations,  icon: CalendarCheck, color: 'var(--green)', bg: 'var(--green-light)' },
                { label: t('admin.stats.kpiPrincipaux.locationsActives'), val: stats.total_confirmees,    icon: DoorOpen, color: 'var(--green)', bg: 'var(--green-light)' },
                { label: t('admin.stats.kpiPrincipaux.revenus'),      val: GNF(stats.revenus_plateforme || 0), icon: Wallet, color: 'var(--green)', bg: 'var(--green-light)', masque: !peut('voir_revenus') },
              ].filter(function(k) { return !k.masque; }).map(function(s, i) {
                return (
                  <div key={i} style={{ background: s.bg, borderRadius: 12, padding: 16, borderLeft: '4px solid ' + s.color }}>
                    <div style={{ marginBottom: 6 }}><s.icon size={24} strokeWidth={1.5} color={s.color} /></div>
                    <div style={{ fontSize: 20, fontWeight: 700, color: s.color }}>{s.val}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 4 }}>{s.label}</div>
                  </div>
                );
              })}
            </div>
            {/* Abonnements */}
<div style={{ background: 'var(--bg-secondary)', borderRadius: 12, padding: 20, boxShadow: '0 2px 8px rgba(0,0,0,0.05)', marginTop: 16 }}>
  <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 14 }}>{t('admin.stats.abonnementsActifs')}</div>
  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12 }}>
    {[
      { label: t('admin.plans.gratuit'),  val: stats.abonnements.gratuit, color: 'var(--text-muted)',    bg: 'var(--surface-soft)' },
      { label: t('admin.plans.essai'),    val: stats.abonnements.essai,   color: 'var(--warn)', bg: 'var(--warn-soft)' },
      { label: t('admin.plans.pro'),      val: stats.abonnements.pro,     color: 'var(--green)', bg: 'var(--green-light)' },
      { label: t('admin.plans.agence'),   val: stats.abonnements.agence,  color: 'var(--info)', bg: 'var(--info-soft)' },
    ].map(function(a, i) {
      return (
        <div key={i} style={{ background: a.bg, borderRadius: 8, padding: 14, textAlign: 'center' }}>
          <div style={{ fontSize: 26, fontWeight: 700, color: a.color }}>{a.val}</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>{a.label}</div>
        </div>
      );
    })}
  </div>
</div>

{/* Graphique inscriptions */}
{stats.evolution && stats.evolution.length > 0 && (
  <div style={{ background: 'var(--bg-secondary)', borderRadius: 12, padding: 20, boxShadow: '0 2px 8px rgba(0,0,0,0.05)', marginTop: 16 }}>
    <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 14 }}>{t('admin.stats.inscriptions6Mois')}</div>
    <div style={{ display: 'flex', gap: 6, alignItems: 'flex-end', height: 100 }}>
      {stats.evolution.map(function(m, i) {
        var max = Math.max.apply(null, stats.evolution.map(function(x) { return Number(x.nb_users); }));
        var pct = max > 0 ? Number(m.nb_users) / max : 0;
        return (
          <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
            <div style={{ fontSize: 10, color: 'var(--green)', fontWeight: 700 }}>{m.nb_users}</div>
            <div style={{ width: '100%', background: 'var(--green)', borderRadius: '4px 4px 0 0', height: Math.max(4, Math.round(pct * 80)) + 'px', transition: 'height .5s' }} />
            <div style={{ fontSize: 9, color: 'var(--text-muted)', textAlign: 'center' }}>{m.mois}</div>
          </div>
        );
      })}
    </div>
  </div>
)}

{/* Logs récents */}
{stats.logs_recents && stats.logs_recents.length > 0 && (
  <div style={{ background: 'var(--bg-secondary)', borderRadius: 12, padding: 20, boxShadow: '0 2px 8px rgba(0,0,0,0.05)', marginTop: 16 }}>
    <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 14 }}>{t('admin.stats.activiteRecente')}</div>
    {stats.logs_recents.map(function(l, i) {
      return (
        <div key={i} style={{ display: 'flex', gap: 12, padding: '8px 0', borderBottom: '0.5px solid #F5F5F5', alignItems: 'center' }}>
          <div style={{ width: 8, height: 8, background: l.action.includes('admin') ? '#9A5B00' : 'var(--green)', borderRadius: '50%', flexShrink: 0 }} />
          <div style={{ flex: 1 }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>{l.prenom} {l.nom}</span>
            <span style={{ fontSize: 12, color: 'var(--text-muted)', marginLeft: 8 }}>{l.action}</span>
          </div>
          <div style={{ fontSize: 11, color: '#aaa' }}>
            {new Date(l.created_at).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
          </div>
        </div>
      );
    })}
  </div>
)}

            {/* Graphique réservations */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
              <div style={{ background: 'var(--bg-secondary)', borderRadius: 12, padding: 20, boxShadow: '0 2px 8px rgba(0,0,0,0.05)' }}>
                <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 16 }}>{t('admin.stats.repartitionReservations')}</div>
                {[
                  { label: t('admin.stats.kpiPrincipaux.locationsActives'),      val: stats.total_confirmees,                                                                                                          color: 'var(--green)' },
                  { label: t('admin.stats.enCoursTraitement'), val: Math.max(0, stats.total_reservations - stats.total_confirmees - Math.floor(stats.total_reservations * 0.1)), color: 'var(--warn)' },
                  { label: t('admin.stats.refuseesAnnulees'),   val: Math.floor(stats.total_reservations * 0.1),                                                                  color: 'var(--danger)' },
                ].map(function(item) {
                  var pct = stats.total_reservations > 0 ? Math.round(item.val / stats.total_reservations * 100) : 0;
                  return (
                    <div key={item.label} style={{ marginBottom: 12 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5, fontSize: 12 }}>
                        <span style={{ color: 'var(--text-secondary)' }}>{item.label}</span>
                        <span style={{ fontWeight: 700, color: item.color }}>{item.val} ({pct}%)</span>
                      </div>
                      <div style={{ background: 'var(--bg-tertiary)', borderRadius: 4, height: 8, overflow: 'hidden' }}>
                        <div style={{ background: item.color, width: pct + '%', height: '100%', borderRadius: 4, transition: 'width .5s' }} />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div style={{ background: 'var(--bg-secondary)', borderRadius: 12, padding: 20, boxShadow: '0 2px 8px rgba(0,0,0,0.05)' }}>
                <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 16 }}>{t('admin.stats.alertesRecentes')}</div>
                {alertes.slice(0, 5).map(function(a, i) {
                  return (
                    <div key={i} style={{ display: 'flex', gap: 10, padding: '8px 0', borderBottom: '0.5px solid #F5F5F5' }}>
                      <span style={{ flexShrink: 0 }}>{a.type === 'loyer_retard' ? <AlertTriangle size={16} strokeWidth={1.5} color="var(--warn)" /> : <ClipboardList size={16} strokeWidth={1.5} color="var(--info)" />}</span>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)' }}>{a.titre}</div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{new Date(a.created_at).toLocaleDateString('fr-FR')}</div>
                      </div>
                    </div>
                  );
                })}
                {alertes.length === 0 && <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>{t('admin.stats.aucuneAlerte')}</div>}
              </div>
            </div>
          </div>
        )}

        {/* ═══ UTILISATEURS ════════════════════════════════════ */}
        {onglet === 'users' && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, flexWrap: 'wrap', gap: 12 }}>
              <div>
                <h1 style={{ fontSize: 22, fontWeight: 700, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Users size={18} strokeWidth={1.8} /> {t('admin.users.titre')}
                </h1>
                <p style={{ color: 'var(--text-muted)', fontSize: 13, margin: '4px 0 0' }}>{t('admin.users.compteur', { filtres: usersFiltres.length, total: users.length })}</p>
              </div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                  <Search size={14} strokeWidth={2} style={{ position: 'absolute', left: 12, color: '#aaa', pointerEvents: 'none' }} />
                  <input type="text" placeholder={t('admin.users.rechercherPlaceholder')} value={searchUser}
                    onChange={function(e) { setSearchUser(e.target.value); }}
                    style={{ padding: '9px 14px 9px 34px', borderRadius: 8, border: '0.5px solid var(--border)', fontSize: 13, outline: 'none', marginBottom: 0 }} />
                </div>
                <select value={filterRole} onChange={function(e) { setFilterRole(e.target.value); }}
                  style={{ padding: '9px 14px', borderRadius: 8, border: '0.5px solid var(--border)', fontSize: 13, outline: 'none', background: 'var(--bg-secondary)', width: 'auto', marginBottom: 0 }}>
                  <option value="tous">{t('admin.users.filtreTousRoles')}</option>
                  <option value="locataire">{t('admin.users.filtreLocataires')}</option>
                  <option value="proprietaire">{t('admin.users.filtreProprietaires')}</option>
                  <option value="admin">{t('admin.users.filtreAdmins')}</option>
                </select>
                <select aria-label="Filtrer par source d'abonnement" value={filterSource} onChange={function(e) { setFilterSource(e.target.value); }}
                  style={{ padding: '9px 14px', borderRadius: 8, border: '0.5px solid var(--border)', fontSize: 13, outline: 'none', background: 'var(--bg-secondary)', width: 'auto', marginBottom: 0 }}>
                  <option value="tous">Toutes les sources</option>
                  <option value="paye">Payé</option>
                  <option value="essai">Essai</option>
                  <option value="offert">Offert</option>
                </select>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {usersFiltres.map(function(u) {
                var initiales = ((u.prenom || 'U').charAt(0) + (u.nom || 'U').charAt(0)).toUpperCase();
                var roleColor = u.role === 'admin' ? '#1B2B22' : u.role === 'proprietaire' ? '#1B6B3A' : '#55655B';
                var nbResasUser = reservations.filter(function(r) { return r.locataire_id === u.id || r.proprietaire_id === u.id; }).length;
                return (
                  <div key={u.id} style={{ background: 'var(--bg-secondary)', borderRadius: 12, padding: 16, boxShadow: '0 2px 8px rgba(0,0,0,0.05)', display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap', opacity: u.suspendu ? 0.6 : 1 }}>
                    <div style={{ width: 44, height: 44, background: roleColor, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: 15, fontWeight: 700, flexShrink: 0 }}>
                      {initiales}
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>{u.prenom} {u.nom}</span>
                        {u.suspendu && <span style={{ background: 'var(--danger-soft)', color: 'var(--danger)', borderRadius: 16, padding: '2px 8px', fontSize: 11, fontWeight: 700 }}>{t('admin.users.suspendu')}</span>}
                        {u.abonnement_bloque && <span style={{ background: 'var(--warn-soft)', color: 'var(--warn)', borderRadius: 16, padding: '2px 8px', fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}><Lock size={11} strokeWidth={2} /> {t('admin.users.abonnementImpaye')}</span>}
                        {u.plan && u.plan !== 'gratuit' && <span style={{ background: 'var(--green-light)', color: 'var(--green)', borderRadius: 16, padding: '2px 8px', fontSize: 11, fontWeight: 700 }}>{u.plan}</span>}
                        <BadgeSource source={u.source} offertJusqu={u.offert_jusqu_au} />
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{u.email} · {u.telephone || 'N/A'}</div>
                      <div style={{ fontSize: 11, color: '#aaa', marginTop: 2 }}>
                        {t('admin.users.inscritLe', { date: new Date(u.created_at).toLocaleDateString('fr-FR'), count: nbResasUser })}
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span style={{ background: roleColor + '20', color: roleColor, borderRadius: 16, padding: '3px 12px', fontSize: 11, fontWeight: 700 }}>
                        {u.role}
                      </span>
                      {(u.role === 'proprietaire' || u.role === 'les_deux') && !estSuperviseur && (
                        <button onClick={function() { setPanneauUserId(u.id); }}
                          style={{ padding: '6px 12px', borderRadius: 8, border: '0.5px solid var(--green-border)', background: 'var(--bg-secondary)', color: 'var(--green)', fontSize: 11, cursor: 'pointer', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <CreditCard size={12} strokeWidth={2} /> Abonnement
                        </button>
                      )}
                      {u.role !== 'admin' && !estSuperviseur && (
                        <button onClick={function() { suspendreUser(u.id, u.suspendu); }}
                          style={{ padding: '6px 12px', borderRadius: 8, border: u.suspendu ? '0.5px solid var(--green-border)' : '0.5px solid var(--danger)', background: u.suspendu ? 'var(--green-light)' : 'var(--danger-soft)', color: u.suspendu ? 'var(--green)' : 'var(--danger)', fontSize: 11, cursor: 'pointer', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          {u.suspendu ? <CheckCircle2 size={12} strokeWidth={2} /> : <Ban size={12} strokeWidth={2} />}
                          {u.suspendu ? t('admin.users.reactiver') : t('admin.users.suspendre')}
                        </button>
                      )}
                      {u.abonnement_bloque && !estSuperviseur && (
                        <button onClick={function() { debloquerAbonnement(u.id); }}
                          style={{ padding: '6px 12px', borderRadius: 8, border: '0.5px solid #FFCC80', background: 'var(--warn-soft)', color: 'var(--warn)', fontSize: 11, cursor: 'pointer', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <Unlock size={12} strokeWidth={2} /> {t('admin.users.debloquer')}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ═══ LOGEMENTS ═══════════════════════════════════════ */}
        {onglet === 'logements' && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <div>
                <h1 style={{ fontSize: 22, fontWeight: 700, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Home size={18} strokeWidth={1.8} /> {t('admin.logements.titre')}
                </h1>
                <p style={{ color: 'var(--text-muted)', fontSize: 13, margin: '4px 0 0' }}>{t('admin.logements.compteur', { count: logements.length })}</p>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {logements.map(function(l) {
                var nbResas = reservations.filter(function(r) { return r.logement_id === l.id; }).length;
                return (
                  <div key={l.id} style={{ background: 'var(--bg-secondary)', borderRadius: 12, padding: 16, boxShadow: '0 2px 8px rgba(0,0,0,0.05)', display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
                    <div style={{ width: 44, height: 44, background: l.statut === 'loue' ? 'var(--green-light)' : 'var(--warn-soft)', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <Home size={20} strokeWidth={1.5} color={l.statut === 'loue' ? 'var(--green)' : 'var(--warn)'} />
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>{l.titre}</span>
                        {l.verifie && <span style={{ background: 'var(--green-light)', color: 'var(--green)', borderRadius: 16, padding: '2px 8px', fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}><CheckCircle2 size={11} strokeWidth={2} /> {t('admin.logements.verifie')}</span>}
                        {l.masque && <span style={{ background: 'var(--danger-soft)', color: 'var(--danger)', borderRadius: 16, padding: '2px 8px', fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}><EyeOff size={11} strokeWidth={2} /> {t('admin.logements.masque')}</span>}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{l.adresse}, {l.ville} · {GNF(l.prix_mensuel)}{t('admin.logements.parMois')}</div>
                      <div style={{ fontSize: 11, color: '#aaa', marginTop: 2 }}>
                        {t('admin.logements.proprietaireLabel', { prenom: l.prop_prenom, nom: l.prop_nom, count: nbResas })}
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ background: l.statut === 'loue' ? 'var(--green-light)' : 'var(--info-soft)', color: l.statut === 'loue' ? 'var(--green)' : 'var(--info)', borderRadius: 16, padding: '3px 10px', fontSize: 11, fontWeight: 700 }}>
                        {l.statut}
                      </span>
                      {!l.verifie && !estSuperviseur && (
                        <button onClick={function() { verifierLogement(l.id); }}
                          style={{ padding: '6px 12px', borderRadius: 8, background: 'var(--green)', color: '#fff', border: 'none', fontSize: 11, cursor: 'pointer', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <CheckCircle2 size={12} strokeWidth={2} /> {t('admin.logements.verifier')}
                        </button>
                      )}
                      {!estSuperviseur && (<>
                      <button onClick={function() { masquerLogement(l.id); }}
                        style={{ padding: '6px 12px', borderRadius: 8, border: '0.5px solid var(--border)', background: 'var(--bg-secondary)', fontSize: 11, cursor: 'pointer', fontWeight: 600, color: l.masque ? 'var(--green)' : 'var(--warn)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        {l.masque ? <Eye size={12} strokeWidth={2} /> : <EyeOff size={12} strokeWidth={2} />}
                        {l.masque ? t('admin.logements.demasquer') : t('admin.logements.masquer')}
                      </button>
                      <button onClick={function() { supprimerLogement(l.id); }}
                        style={{ padding: '6px 12px', borderRadius: 8, background: 'var(--danger-soft)', color: 'var(--danger)', border: '0.5px solid var(--danger)', cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
                        <Trash2 size={14} strokeWidth={1.8} />
                      </button>
                      </>)}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ═══ RÉSERVATIONS ════════════════════════════════════ */}
        {onglet === 'reservations' && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 10 }}>
              <div>
                <h1 style={{ fontSize: 22, fontWeight: 700, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <CalendarCheck size={18} strokeWidth={1.8} /> {t('admin.reservations.titre')}
                </h1>
                <p style={{ color: 'var(--text-muted)', fontSize: 13, margin: '4px 0 0' }}>{t('admin.reservations.compteur', { filtres: reservationsFiltrees.length, total: reservations.length })}</p>
              </div>
              <select value={filterStatut} onChange={function(e) { setFilterStatut(e.target.value); }}
                style={{ padding: '9px 14px', borderRadius: 8, border: '0.5px solid var(--border)', fontSize: 13, outline: 'none', background: 'var(--bg-secondary)' }}>
                <option value="tous">{t('admin.reservations.tousLesStatuts')}</option>
                {Object.keys(cfgStatuts).map(function(s) {
                  return <option key={s} value={s}>{cfgStatuts[s].label}</option>;
                })}
              </select>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', background: 'var(--bg-secondary)', borderRadius: 12, overflow: 'hidden', boxShadow: '0 2px 8px rgba(0,0,0,0.05)', fontSize: 13 }}>
                <thead>
                  <tr style={{ background: '#1B2B22' }}>
                    {[t('admin.reservations.colLocataire'), t('admin.reservations.colLogement'), t('admin.reservations.colProprietaire'), t('admin.reservations.colMontant'), t('admin.reservations.colStatut'), t('admin.reservations.colDate')].map(function(h) {
                      return <th key={h} style={{ color: '#fff', padding: '12px 14px', textAlign: 'left', fontWeight: 600, fontSize: 12 }}>{h}</th>;
                    })}
                  </tr>
                </thead>
                <tbody>
                  {reservationsFiltrees.map(function(r, i) {
                    var cfg = cfgStatuts[r.statut] || { label: r.statut, color: 'var(--text-muted)', bg: 'var(--surface-soft)' };
                    return (
                      <tr key={r.id} style={{ background: i % 2 === 0 ? 'var(--bg-secondary)' : 'var(--surface-soft)', borderBottom: '0.5px solid var(--border)' }}>
                        <td style={{ padding: '10px 14px', fontWeight: 600, color: 'var(--text-primary)' }}>{r.locataire_prenom} {r.locataire_nom}</td>
                        <td style={{ padding: '10px 14px', color: 'var(--text-secondary)' }}>{r.logement_titre}</td>
                        <td style={{ padding: '10px 14px', color: 'var(--text-muted)', fontSize: 12 }}>{r.prop_prenom} {r.prop_nom}</td>
                        <td style={{ padding: '10px 14px', fontWeight: 700, color: 'var(--green)' }}>{r.montant_total == null && estSuperviseur ? '—' : GNF(r.montant_total || 0)}</td>
                        <td style={{ padding: '10px 14px' }}>
                          <span style={{ background: cfg.bg, color: cfg.color, borderRadius: 16, padding: '3px 10px', fontSize: 11, fontWeight: 700 }}>
                            {cfg.label}
                          </span>
                        </td>
                        <td style={{ padding: '10px 14px', color: 'var(--text-muted)', fontSize: 12 }}>{new Date(r.created_at).toLocaleDateString('fr-FR')}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ═══ REVENUS ════════════════════════════════════ */}
{onglet === 'revenus' && (
  <div>
    <div style={{ marginBottom: 24 }}>
      <h1 style={{ fontSize: 22, fontWeight: 700, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
        <Wallet size={18} strokeWidth={1.8} /> {t('admin.revenus.titre')}
      </h1>
      <p style={{ color: 'var(--text-muted)', fontSize: 13, margin: '4px 0 0' }}>{t('admin.revenus.sousTitre')}</p>
    </div>

    {!revenus && (
      <div style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>{t('admin.revenus.chargement')}</div>
    )}

    {revenus && (function() {
      // Barres d'évolution sur 6 mois (même rendu pour les deux blocs)
      function evolution(lignes, vide, degrade, couleur) {
        if (!lignes || lignes.length === 0) return <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>{vide}</div>;
        var max = Math.max.apply(null, lignes.map(function(x) { return Number(x.montant); }));
        return lignes.map(function(m, i) {
          var pct = max > 0 ? Math.round(Number(m.montant) / max * 100) : 0;
          var moisLabel = new Date(m.mois).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
          return (
            <div key={i} style={{ marginBottom: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5, fontSize: 12 }}>
                <span style={{ color: 'var(--text-secondary)', textTransform: 'capitalize' }}>{moisLabel}</span>
                <span style={{ fontWeight: 700, color: couleur }}>{GNF(m.montant)}</span>
              </div>
              <div style={{ background: 'var(--bg-tertiary)', borderRadius: 4, height: 10, overflow: 'hidden' }}>
                <div style={{ background: degrade, width: pct + '%', height: '100%', borderRadius: 4, transition: 'width .5s' }} />
              </div>
            </div>
          );
        });
      }
      function tuiles(liste) {
        return (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14, marginBottom: 20 }}>
            {liste.map(function(s, i) {
              return (
                <div key={i} style={{ background: s.bg, borderRadius: 12, padding: 16, borderLeft: '4px solid ' + s.color }}>
                  <div style={{ marginBottom: 6 }}><s.icon size={24} strokeWidth={1.5} color={s.color} /></div>
                  <div style={{ fontSize: 20, fontWeight: 700, color: s.color }}>{s.val}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 4 }}>{s.label}</div>
                </div>
              );
            })}
          </div>
        );
      }
      return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 32 }}>

        {/* ─── Bloc 1 : ce que Werdhe gagne ─── */}
        <section>
          <div style={{ marginBottom: 14 }}>
            <h2 style={{ fontSize: 17, fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>{t('admin.revenus.revenusWerdhe.titre')}</h2>
            <p style={{ fontSize: 12.5, color: '#666', margin: '4px 0 0', lineHeight: 1.5 }}>{t('admin.revenus.revenusWerdhe.desc')}</p>
          </div>
          {tuiles([
            { label: t('admin.revenus.kpi.revenusAbonnements'), val: GNF(revenus.abonnements.revenus_abonnements || 0), icon: ClipboardList, color: 'var(--green)', bg: 'var(--green-light)' },
            { label: t('admin.revenus.kpi.abonnesPro'),         val: revenus.abonnements.nb_pro || 0,                   icon: Star,          color: 'var(--green)', bg: 'var(--green-light)' },
            { label: t('admin.revenus.kpi.abonnesAgence'),      val: revenus.abonnements.nb_agence || 0,                icon: Building2,     color: 'var(--green)', bg: 'var(--green-light)' },
          ])}

        {/* Répartition des comptes et comptes offerts (hors chiffre d'affaires) */}
        {(revenus.comptes || revenus.offerts) && (
          <div style={{ marginBottom: 20 }}>
            {revenus.comptes && (
              <div style={{ background: 'var(--bg-secondary)', borderRadius: 12, padding: 20, boxShadow: '0 2px 8px rgba(0,0,0,0.05)', marginBottom: 14 }}>
                <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 12 }}>Répartition des comptes</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 10 }}>
                  {[
                    { label: 'Payants',  val: revenus.comptes.payants,  color: 'var(--green)', bg: 'var(--green-light)' },
                    { label: 'En essai', val: revenus.comptes.essais,   color: 'var(--info)', bg: 'var(--info-soft)' },
                    { label: 'Offerts',  val: revenus.comptes.offerts,  color: 'var(--info)', bg: 'var(--info-soft)' },
                    { label: 'Gratuits', val: revenus.comptes.gratuits, color: '#666',    bg: 'var(--bg-tertiary)' },
                  ].map(function(c) {
                    return (
                      <div key={c.label} style={{ background: c.bg, borderRadius: 12, padding: '12px 14px' }}>
                        <div style={{ fontSize: 22, fontWeight: 700, color: c.color }}>{c.val || 0}</div>
                        <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 2 }}>{c.label}</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {revenus.offerts && (
              <div style={{ background: '#FBF5FC', border: '1px solid #E1BEE7', borderRadius: 12, padding: 20 }}>
                <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--info)', display: 'flex', alignItems: 'center', gap: 8 }}>
                  Comptes offerts
                  <span style={{ background: 'var(--info-soft)', borderRadius: 16, padding: '2px 10px', fontSize: 12 }}>{revenus.offerts.nb || 0}</span>
                </div>
                <p style={{ fontSize: 12, color: '#777', margin: '6px 0 14px', lineHeight: 1.5 }}>
                  Les comptes offerts ne comptent pas dans le chiffre d’affaires : ils sont présentés à part, avec la valeur mensuelle qu’ils représenteraient s’ils payaient.
                </p>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
                  <div style={{ background: 'var(--bg-secondary)', borderRadius: 12, padding: '12px 14px' }}>
                    <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--info)' }}>{GNF(revenus.offerts.valeur_mensuelle_non_facturee || 0)}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 2 }}>Valeur mensuelle non facturée</div>
                  </div>
                  <div style={{ background: 'var(--bg-secondary)', borderRadius: 12, padding: '12px 14px' }}>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.8 }}>
                      <div>Pro : <strong>{(revenus.offerts.par_plan && revenus.offerts.par_plan.pro) || 0}</strong></div>
                      <div>Agence : <strong>{(revenus.offerts.par_plan && revenus.offerts.par_plan.agence) || 0}</strong></div>
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 2 }}>Par plan</div>
                  </div>
                  <div style={{ background: 'var(--bg-secondary)', borderRadius: 12, padding: '12px 14px' }}>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.8 }}>
                      {[['collaborateur', 'Collaborateur'], ['partenaire', 'Partenaire'], ['pilote', 'Pilote'], ['geste_commercial', 'Geste commercial']].map(function(m) {
                        return <div key={m[0]}>{m[1]} : <strong>{(revenus.offerts.par_motif && revenus.offerts.par_motif[m[0]]) || 0}</strong></div>;
                      })}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 2 }}>Par motif</div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}


          <div style={{ background: 'var(--bg-secondary)', borderRadius: 12, padding: 20, boxShadow: '0 2px 8px rgba(0,0,0,0.05)' }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 16 }}>{t('admin.revenus.evolutionAbonnementsTitre')}</div>
            {evolution(revenus.evolution_abonnements, t('admin.revenus.aucunRevenu'), '#1B6B3A', '#1B6B3A')}
          </div>
        </section>

        {/* ─── Bloc 2 : ce qui transite entre propriétaires et locataires ─── */}
        <section style={{ background: 'var(--surface-soft)', border: '1px dashed #D5DBD6', borderRadius: 16, padding: 20 }}>
          <div style={{ marginBottom: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <h2 style={{ fontSize: 17, fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>{t('admin.revenus.paiementsPlateforme.titre')}</h2>
              <span style={{ background: '#ECEFEC', color: 'var(--text-secondary)', borderRadius: 16, padding: '3px 10px', fontSize: 11, fontWeight: 700 }}>{t('admin.revenus.paiementsPlateforme.badge')}</span>
            </div>
            <p style={{ fontSize: 12.5, color: '#666', margin: '6px 0 0', lineHeight: 1.5 }}>{t('admin.revenus.paiementsPlateforme.desc')}</p>
          </div>
          {tuiles([
            { label: t('admin.revenus.kpi.paiements'), val: GNF(revenus.paiements.total_paiements || 0), icon: Wallet,       color: 'var(--text-secondary)',    bg: 'var(--bg-secondary)' },
            { label: t('admin.revenus.kpi.encaisses'), val: GNF(revenus.paiements.encaisse || 0),         icon: CheckCircle2, color: 'var(--text-secondary)',    bg: 'var(--bg-secondary)' },
            { label: t('admin.revenus.kpi.enAttente'), val: GNF(revenus.paiements.en_attente || 0),       icon: Clock,        color: 'var(--warn)', bg: 'var(--bg-secondary)' },
          ])}
          <div style={{ background: 'var(--bg-secondary)', borderRadius: 12, padding: 20 }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 16 }}>{t('admin.revenus.evolutionTitre')}</div>
            {evolution(revenus.evolution_paiements, t('admin.revenus.aucunPaiement'), '#9AA59D', '#555')}
          </div>
        </section>
      </div>
      );
    })()}
  </div>
)}

        {/* ═══ ALERTES ═════════════════════════════════════════ */}
        {onglet === 'alertes' && (
          <div>
            <div style={{ marginBottom: 20 }}>
              <h1 style={{ fontSize: 22, fontWeight: 700, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Bell size={18} strokeWidth={1.8} /> {t('admin.alertes.titre')}
              </h1>
              <p style={{ color: 'var(--text-muted)', fontSize: 13, margin: '4px 0 0' }}>{t('admin.alertes.compteur', { count: alertes.length })}</p>
            </div>

            {alertes.length === 0 && (
              <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)', background: 'var(--bg-secondary)', borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                <CheckCircle2 size={16} strokeWidth={1.8} /> {t('admin.alertes.aucuneAlerte')}
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {alertes.map(function(a, i) {
                var couleur = a.priorite === 'haute' ? 'var(--danger)' : a.type === 'loyer_retard' ? 'var(--warn)' : 'var(--info)';
                return (
                  <div key={i} style={{ background: 'var(--bg-secondary)', borderRadius: 12, padding: 16, boxShadow: '0 2px 8px rgba(0,0,0,0.05)', borderLeft: '4px solid ' + couleur, display: 'flex', gap: 12 }}>
                    <span style={{ flexShrink: 0 }}>{a.type === 'loyer_retard' ? <AlertTriangle size={20} strokeWidth={1.5} color="var(--warn)" /> : a.type === 'bail_bientot' ? <ClipboardList size={20} strokeWidth={1.5} color="var(--info)" /> : <Bell size={20} strokeWidth={1.5} color="var(--text-secondary)" />}</span>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>{a.titre}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3 }}>{a.description}</div>
                      <div style={{ fontSize: 11, color: '#aaa', marginTop: 4 }}>
                        {new Date(a.created_at).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </div>
                    <span style={{ background: couleur + '20', color: couleur, borderRadius: 16, padding: '3px 10px', fontSize: 11, fontWeight: 700, alignSelf: 'flex-start', flexShrink: 0 }}>
                      {a.priorite || 'normale'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ═══ ABONNEMENTS ════════════════════════════════════════ */}
{onglet === 'abonnements' && (
  <div>
    <div style={{ marginBottom: 20 }}>
      <h1 style={{ fontSize: 22, fontWeight: 700, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
        <CreditCard size={18} strokeWidth={1.8} /> {t('admin.abonnements.titre')}
      </h1>
    </div>
    <DemandesAbonnement onChange={charger} />
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {users.filter(function(u) { return u.role !== 'admin'; }).map(function(u) {
        return (
          <div key={u.id} style={{ background: 'var(--bg-secondary)', borderRadius: 12, padding: 16, boxShadow: '0 2px 8px rgba(0,0,0,0.05)', display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>{u.prenom} {u.nom}</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{u.email} · {u.role}</div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ background: u.plan && u.plan !== 'gratuit' ? 'var(--green-light)' : 'var(--bg-tertiary)', color: u.plan && u.plan !== 'gratuit' ? 'var(--green)' : '#777', borderRadius: 16, padding: '3px 10px', fontSize: 12, fontWeight: 700, textTransform: 'capitalize' }}>{u.plan || 'gratuit'}</span>
              <BadgeSource source={u.source} offertJusqu={u.offert_jusqu_au} />
              {(u.role === 'proprietaire' || u.role === 'les_deux') && (
                <button onClick={function() { setPanneauUserId(u.id); }}
                  style={{ padding: '6px 12px', borderRadius: 8, border: '0.5px solid var(--green-border)', background: 'var(--bg-secondary)', color: 'var(--green)', fontSize: 12, cursor: 'pointer', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <CreditCard size={12} strokeWidth={2} /> Gérer l’abonnement
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  </div>
)}

{/* ═══ BLOG ════════════════════════════════════════════════ */}
{onglet === 'blog' && (
  <div>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
      <h1 style={{ fontSize: 22, fontWeight: 700, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
        <Newspaper size={18} strokeWidth={1.8} /> {t('admin.blog.titre')}
      </h1>
      <button onClick={function() {
          setEditingArticleId(null);
          setArticleForm(ARTICLE_VIDE);
          setShowArticleForm(!showArticleForm);
        }}
        style={{ background: 'var(--green)', color: '#fff', border: 'none', borderRadius: 8, padding: '9px 16px', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
        {t('admin.blog.nouvelArticle')}
      </button>
    </div>

    {showArticleForm && (
      <div style={{ background: 'var(--bg-secondary)', borderRadius: 12, padding: 20, marginBottom: 20, boxShadow: '0 2px 8px rgba(0,0,0,0.05)' }}>
        <h3 style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 14px' }}>
          {editingArticleId ? t('admin.blog.modifierArticle') : t('admin.blog.nouvelArticleTitre')}
        </h3>
        <div style={{ marginBottom: 12 }}>
          <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: 6 }}>{t('admin.blog.labelTitre')}</label>
          <input type="text" value={articleForm.titre}
            onChange={function(e) { setArticleForm(Object.assign({}, articleForm, { titre: e.target.value })); }}
            style={{ padding: '9px 12px', border: '1.5px solid var(--border)', borderRadius: 8, fontSize: 13, width: '100%', boxSizing: 'border-box' }} />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: 6 }}>{t('admin.blog.labelCategorie')}</label>
            <input type="text" placeholder={t('admin.blog.placeholderCategorie')} value={articleForm.categorie}
              onChange={function(e) { setArticleForm(Object.assign({}, articleForm, { categorie: e.target.value })); }}
              style={{ padding: '9px 12px', border: '1.5px solid var(--border)', borderRadius: 8, fontSize: 13, width: '100%', boxSizing: 'border-box' }} />
          </div>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: 6 }}>{t('admin.blog.labelImage')}</label>
            <input type="text" placeholder={t('admin.blog.placeholderUrl')} value={articleForm.image_couverture}
              onChange={function(e) { setArticleForm(Object.assign({}, articleForm, { image_couverture: e.target.value })); }}
              style={{ padding: '9px 12px', border: '1.5px solid var(--border)', borderRadius: 8, fontSize: 13, width: '100%', boxSizing: 'border-box' }} />
          </div>
        </div>
        <div style={{ marginBottom: 12 }}>
          <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: 6 }}>{t('admin.blog.labelExtrait')}</label>
          <textarea rows={2} value={articleForm.extrait}
            onChange={function(e) { setArticleForm(Object.assign({}, articleForm, { extrait: e.target.value })); }}
            style={{ padding: '9px 12px', border: '1.5px solid var(--border)', borderRadius: 8, fontSize: 13, width: '100%', boxSizing: 'border-box', fontFamily: 'inherit' }} />
        </div>
        <div style={{ marginBottom: 12 }}>
          <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: 6 }}>
            {t('admin.blog.labelContenu')} <span style={{ fontWeight: 400, color: '#aaa' }}>{t('admin.blog.hintContenu')}</span>
          </label>
          <textarea rows={10} value={articleForm.contenu}
            onChange={function(e) { setArticleForm(Object.assign({}, articleForm, { contenu: e.target.value })); }}
            style={{ padding: '9px 12px', border: '1.5px solid var(--border)', borderRadius: 8, fontSize: 13, width: '100%', boxSizing: 'border-box', fontFamily: 'var(--font-mono)' }} />
        </div>
        <div style={{ marginBottom: 16 }}>
          <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: 6 }}>{t('admin.blog.labelMetaDescription')}</label>
          <input type="text" maxLength={300} value={articleForm.meta_description}
            onChange={function(e) { setArticleForm(Object.assign({}, articleForm, { meta_description: e.target.value })); }}
            style={{ padding: '9px 12px', border: '1.5px solid var(--border)', borderRadius: 8, fontSize: 13, width: '100%', boxSizing: 'border-box' }} />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
          <input type="checkbox" id="articlePublie" checked={articleForm.publie}
            onChange={function(e) { setArticleForm(Object.assign({}, articleForm, { publie: e.target.checked })); }}
            style={{ width: 15, height: 15, cursor: 'pointer' }} />
          <label htmlFor="articlePublie" style={{ fontSize: 13, color: 'var(--text-secondary)', cursor: 'pointer' }}>{t('admin.blog.labelPublierImmediatement')}</label>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button onClick={sauvegarderArticle}
            style={{ background: 'var(--green)', color: '#fff', border: 'none', borderRadius: 8, padding: '10px 20px', fontWeight: 700, cursor: 'pointer', fontSize: 13 }}>
            {editingArticleId ? t('admin.blog.boutonMettreAJour') : t('admin.blog.boutonCreerArticle')}
          </button>
          <button onClick={function() { setShowArticleForm(false); setEditingArticleId(null); }}
            style={{ background: 'var(--surface-soft)', color: 'var(--text-secondary)', border: 'none', borderRadius: 8, padding: '10px 20px', fontWeight: 600, cursor: 'pointer', fontSize: 13 }}>
            {t('admin.blog.boutonAnnuler')}
          </button>
        </div>
      </div>
    )}

    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {articlesBlog.length === 0 && (
        <div style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)', background: 'var(--bg-secondary)', borderRadius: 12 }}>{t('admin.blog.aucunArticle')}</div>
      )}
      {articlesBlog.map(function(a) {
        return (
          <div key={a.id} style={{ background: 'var(--bg-secondary)', borderRadius: 12, padding: 16, boxShadow: '0 2px 8px rgba(0,0,0,0.05)', display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
            <div style={{ flex: 1, minWidth: 200 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>{a.titre}</span>
                <span style={{ background: a.publie ? 'var(--green-light)' : 'var(--warn-soft)', color: a.publie ? 'var(--green)' : 'var(--warn)', borderRadius: 16, padding: '2px 10px', fontSize: 11, fontWeight: 700 }}>
                  {a.publie ? t('admin.blog.statutPublie') : t('admin.blog.statutBrouillon')}
                </span>
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                {a.categorie || t('admin.blog.sansCategorie')} · {t('admin.blog.nbVues', { count: a.vues || 0 })} · /blog/{a.slug}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <button onClick={function() { togglePublieArticle(a); }}
                style={{ padding: '6px 12px', borderRadius: 8, border: '0.5px solid var(--border)', background: 'var(--bg-secondary)', fontSize: 12, cursor: 'pointer', fontWeight: 600, color: a.publie ? 'var(--warn)' : 'var(--green)' }}>
                {a.publie ? t('admin.blog.depublier') : t('admin.blog.publier')}
              </button>
              <button onClick={function() { editerArticle(a); }}
                style={{ padding: '6px 12px', borderRadius: 8, border: '0.5px solid var(--border)', background: 'var(--bg-secondary)', fontSize: 12, cursor: 'pointer', fontWeight: 600, color: 'var(--info)' }}>
                {t('admin.blog.modifier')}
              </button>
              <button onClick={function() { supprimerArticle(a.id); }}
                style={{ padding: '6px 12px', borderRadius: 8, border: '0.5px solid var(--danger)', background: 'var(--danger-soft)', fontSize: 12, cursor: 'pointer', fontWeight: 600, color: 'var(--danger)' }}>
                {t('admin.blog.supprimer')}
              </button>
            </div>
          </div>
        );
      })}
    </div>
  </div>
)}

{/* ═══ CODES PROMO ═════════════════════════════════════════ */}
{onglet === 'promos' && (
  <div>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
      <h1 style={{ fontSize: 22, fontWeight: 700, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
        <Ticket size={18} strokeWidth={1.8} /> {t('admin.promos.titre')}
      </h1>
      <button onClick={function() { setShowPromoForm(!showPromoForm); }}
        style={{ background: 'var(--green)', color: '#fff', border: 'none', borderRadius: 8, padding: '9px 16px', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
        {t('admin.promos.nouveauCode')}
      </button>
    </div>

    {showPromoForm && (
      <div style={{ background: 'var(--bg-secondary)', borderRadius: 12, padding: 20, marginBottom: 20, boxShadow: '0 2px 8px rgba(0,0,0,0.05)' }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12, marginBottom: 14 }}>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: 6 }}>{t('admin.promos.labelCode')}</label>
            <input type="text" placeholder={t('admin.promos.placeholderCode')} value={promoForm.code}
              onChange={function(e) { setPromoForm(Object.assign({}, promoForm, { code: e.target.value.toUpperCase() })); }}
              style={{ padding: '9px 12px', border: '1.5px solid var(--border)', borderRadius: 8, fontSize: 13, width: '100%', fontFamily: 'var(--font-mono)', letterSpacing: 1 }} />
          </div>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: 6 }}>{t('admin.promos.labelReduction')}</label>
            <input type="number" min="1" max="100" value={promoForm.reduction_pct}
              onChange={function(e) { setPromoForm(Object.assign({}, promoForm, { reduction_pct: e.target.value })); }}
              style={{ padding: '9px 12px', border: '1.5px solid var(--border)', borderRadius: 8, fontSize: 13, width: '100%' }} />
          </div>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: 6 }}>{t('admin.promos.labelNbMax')}</label>
            <input type="number" value={promoForm.nb_utilisations_max}
              onChange={function(e) { setPromoForm(Object.assign({}, promoForm, { nb_utilisations_max: e.target.value })); }}
              style={{ padding: '9px 12px', border: '1.5px solid var(--border)', borderRadius: 8, fontSize: 13, width: '100%' }} />
          </div>
        </div>
        <button
          onClick={function() {
            api.post('/admin/codes-promo', promoForm)
              .then(function() {
                toast.success(t('admin.promos.toastCree'));
                setShowPromoForm(false);
                setPromoForm({ code: '', reduction_pct: 20, nb_utilisations_max: 100 });
                charger();
              })
              .catch(function(err) { toast.error(err.response?.data?.erreur || t('admin.erreurs.generique')); });
          }}
          style={{ background: 'var(--green)', color: '#fff', border: 'none', borderRadius: 8, padding: '10px 20px', fontWeight: 700, cursor: 'pointer', fontSize: 13 }}>
          {t('admin.promos.boutonCreer')}
        </button>
      </div>
    )}

    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {codesPromo.map(function(c) {
        return (
          <div key={c.id} style={{ background: 'var(--bg-secondary)', borderRadius: 12, padding: 16, boxShadow: '0 2px 8px rgba(0,0,0,0.05)', display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap', opacity: c.actif ? 1 : 0.5 }}>
            <div style={{ background: 'var(--green-light)', border: '1.5px dashed var(--green-border)', borderRadius: 8, padding: '6px 14px' }}>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 15, fontWeight: 700, color: 'var(--green)', letterSpacing: 1 }}>{c.code}</span>
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>{t('admin.promos.reductionPlan', { pct: c.reduction_pct, plan: c.plan_cible })}</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                {t('admin.promos.utilisations', { nb: c.nb_utilisations, max: c.nb_utilisations_max })}
                {c.expire_at && ' · ' + t('admin.promos.expireLe', { date: new Date(c.expire_at).toLocaleDateString('fr-FR') })}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <span style={{ background: c.actif ? 'var(--green-light)' : 'var(--surface-soft)', color: c.actif ? 'var(--green)' : 'var(--text-muted)', borderRadius: 16, padding: '3px 10px', fontSize: 11, fontWeight: 700 }}>
                {c.actif ? t('admin.promos.actif') : t('admin.promos.inactif')}
              </span>
              <button
                onClick={function() {
                  api.patch('/admin/codes-promo/' + c.id + '/toggle')
                    .then(function() { charger(); })
                    .catch(function() { toast.error(t('admin.erreurs.generique')); });
                }}
                style={{ padding: '6px 12px', borderRadius: 8, border: '0.5px solid var(--border)', background: 'var(--bg-secondary)', fontSize: 12, cursor: 'pointer', fontWeight: 600, color: c.actif ? 'var(--danger)' : 'var(--green)' }}>
                {c.actif ? t('admin.promos.desactiver') : t('admin.promos.activer')}
              </button>
            </div>
          </div>
        );
      })}
    </div>
  </div>
)}

{/* ═══ LOGS AUDIT ══════════════════════════════════════════ */}
{onglet === 'superviseurs' && !estSuperviseur && (
  <Superviseurs />
)}

{onglet === 'sante' && !estSuperviseur && (
  <EtatServices />
)}

{onglet === 'logs' && (
  <div>
    <div style={{ marginBottom: 20 }}>
      <h1 style={{ fontSize: 22, fontWeight: 700, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
        <ClipboardList size={18} strokeWidth={1.8} /> {t('admin.logs.titre')}
      </h1>
      <p style={{ color: 'var(--text-muted)', fontSize: 13, margin: '4px 0 0' }}>{t('admin.logs.compteur', { count: logsAudit.length })}</p>
    </div>
    <div style={{ background: 'var(--bg-secondary)', borderRadius: 12, overflow: 'hidden', boxShadow: '0 2px 8px rgba(0,0,0,0.05)' }}>
      {logsAudit.map(function(l, i) {
        var actionColor = l.action.includes('admin') ? '#F5A623'
          : l.action.includes('connexion') ? '#1B6B3A'
          : l.action.includes('suspend') ? '#E53935'
          : '#1565C0';
        return (
          <div key={l.id} style={{ display: 'flex', gap: 14, padding: '12px 16px', borderBottom: '0.5px solid #F5F5F5', alignItems: 'flex-start', background: i % 2 === 0 ? 'var(--bg-secondary)' : 'var(--surface-soft)' }}>
            <div style={{ width: 8, height: 8, background: actionColor, borderRadius: '50%', flexShrink: 0, marginTop: 5 }} />
            <div style={{ flex: 1 }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>{l.prenom || '?'} {l.nom || ''}</span>
                <span style={{ background: actionColor + '20', color: actionColor, borderRadius: 16, padding: '2px 8px', fontSize: 11, fontWeight: 700 }}>{l.action}</span>
              </div>
              {l.email && <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{l.email}</div>}
              {l.ip_address && <div style={{ fontSize: 11, color: '#bbb', marginTop: 1 }}>{t('admin.logs.ip', { ip: l.ip_address })}</div>}
            </div>
            <div style={{ fontSize: 11, color: '#aaa', flexShrink: 0, textAlign: 'right' }}>
              {new Date(l.created_at).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })}<br/>
              {new Date(l.created_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
            </div>
          </div>
        );
      })}
    </div>
  </div>
)}

{/* ═══ DOCUMENTS ═══════════════════════════════════════════ */}
{onglet === 'documents' && (
  <div>
    <div style={{ marginBottom: 20 }}>
      <h1 style={{ fontSize: 22, fontWeight: 700, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
        <FileText size={18} strokeWidth={1.8} /> {t('admin.documents.titre')}
      </h1>
      <p style={{ color: 'var(--text-muted)', fontSize: 13, margin: '4px 0 0' }}>{t('admin.documents.compteur', { count: documents.length })}</p>
    </div>

    {documents.length === 0 && (
      <div style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)', background: 'var(--bg-secondary)', borderRadius: 12 }}>{t('admin.documents.aucunDocument')}</div>
    )}

    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {documents.map(function(d) {
        return (
          <div key={d.id} style={{ background: 'var(--bg-secondary)', borderRadius: 12, padding: 16, boxShadow: '0 2px 8px rgba(0,0,0,0.05)', display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
            <div style={{ width: 40, height: 40, background: 'var(--info-soft)', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <FileText size={18} strokeWidth={1.5} color="var(--info)" />
            </div>
            <div style={{ flex: 1, minWidth: 200 }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>{d.titre}</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                {d.type} {d.logement_titre ? '· ' + d.logement_titre : ''}
              </div>
              <div style={{ fontSize: 11, color: '#aaa', marginTop: 2 }}>
                {t('admin.documents.partiesLabel', {
                  loc: (d.loc_prenom || d.loc_nom) ? (d.loc_prenom + ' ' + d.loc_nom) : t('admin.documents.inconnu'),
                  prop: (d.prop_prenom || d.prop_nom) ? (d.prop_prenom + ' ' + d.prop_nom) : t('admin.documents.inconnu'),
                })}
                {' · '}{new Date(d.created_at).toLocaleDateString('fr-FR')}
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ background: 'var(--surface-soft)', color: 'var(--text-secondary)', borderRadius: 16, padding: '3px 10px', fontSize: 11, fontWeight: 700 }}>
                {d.statut}
              </span>
              <button onClick={function() { telechargerDocument(d.id); }}
                style={{ padding: '6px 12px', borderRadius: 8, background: 'var(--green)', color: '#fff', border: 'none', fontSize: 11, cursor: 'pointer', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Download size={12} strokeWidth={2} /> {t('admin.documents.telecharger')}
              </button>
            </div>
          </div>
        );
      })}
    </div>
  </div>
)}

{/* ═══ SIGNALEMENTS (pannes / réclamations) ════════════════ */}
{onglet === 'avis' && (
  <div>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, flexWrap: 'wrap', gap: 10 }}>
      <div>
        <h1 style={{ fontSize: 22, fontWeight: 700, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
          <MessageSquare size={18} strokeWidth={1.8} /> {t('admin.avis.titre')}
        </h1>
        <p style={{ color: 'var(--text-muted)', fontSize: 13, margin: '4px 0 0' }}>{t('admin.avis.compteur', { attente: avisCompte.en_attente, publies: avisCompte.approuve, masques: avisCompte.masque })}</p>
      </div>
      <select value={filterAvis} onChange={function(e) { setFilterAvis(e.target.value); }}
        style={{ padding: '9px 14px', borderRadius: 8, border: '0.5px solid var(--border)', fontSize: 13, outline: 'none', background: 'var(--bg-secondary)' }}>
        <option value="en_attente">{t('admin.avis.filtres.en_attente')}</option>
        <option value="approuve">{t('admin.avis.filtres.approuve')}</option>
        <option value="masque">{t('admin.avis.filtres.masque')}</option>
        <option value="tous">{t('admin.avis.filtres.tous')}</option>
      </select>
    </div>

    {avisFiltres.length === 0 && (
      <div style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)', background: 'var(--bg-secondary)', borderRadius: 12 }}>
        {t('admin.avis.aucun')}
      </div>
    )}

    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {avisFiltres.map(function(a) {
        var cfg = a.statut === 'approuve' ? { c: 'var(--green)', bg: 'var(--green-light)' } : a.statut === 'masque' ? { c: 'var(--text-secondary)', bg: 'var(--bg-tertiary)' } : { c: 'var(--warn)', bg: 'var(--warn-soft)' };
        var brouillon = reponses[a.id] !== undefined ? reponses[a.id] : (a.reponse || '');
        return (
          <div key={a.id} style={{ background: 'var(--bg-secondary)', borderRadius: 12, padding: 16, boxShadow: '0 2px 8px rgba(0,0,0,0.05)', borderLeft: '4px solid ' + cfg.c }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', alignItems: 'flex-start' }}>
              <div>
                <div style={{ display: 'flex', gap: 2 }} role="img" aria-label={t('admin.avis.noteSur5', { note: a.note })}>
                  {[1, 2, 3, 4, 5].map(function(i) { return <Star key={i} size={15} strokeWidth={1.5} fill={i <= a.note ? '#F5A623' : 'none'} color="#F5A623" />; })}
                </div>
                <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)', marginTop: 6 }}>
                  {a.prenom} {a.nom} <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}>· {a.email} · {a.role}</span>
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{new Date(a.created_at).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</div>
              </div>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                {a.epingle && <span style={{ background: 'var(--green-light)', color: 'var(--green)', borderRadius: 999, padding: '3px 10px', fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}><Pin size={11} strokeWidth={2} /> {t('admin.avis.epingle')}</span>}
                <span style={{ background: cfg.bg, color: cfg.c, borderRadius: 999, padding: '3px 10px', fontSize: 11, fontWeight: 700 }}>{t('admin.avis.statuts.' + a.statut)}</span>
              </div>
            </div>

            <p style={{ fontSize: 14, color: 'var(--text-primary)', lineHeight: 1.65, margin: '12px 0', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{a.texte}</p>

            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }} htmlFor={'rep-' + a.id}>{t('admin.avis.reponsePublique')}</label>
            <textarea id={'rep-' + a.id} rows={2} maxLength={1000} value={brouillon} placeholder={t('admin.avis.reponsePlaceholder')}
              onChange={function(e) { var v = e.target.value; setReponses(function(r0) { var n = Object.assign({}, r0); n[a.id] = v; return n; }); }}
              style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border)', fontSize: 13, fontFamily: 'inherit', resize: 'vertical', background: 'var(--bg-secondary)', color: 'var(--text-primary)' }} />

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
              {a.statut !== 'approuve' && (
                <button onClick={function() { modererAvis(a.id, { statut: 'approuve' }, t('admin.avis.toastApprouve')); }} className="btn-green" style={{ fontSize: 12, padding: '7px 12px', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Check size={13} strokeWidth={2} /> {t('admin.avis.approuver')}
                </button>
              )}
              {a.statut !== 'masque' && (
                <button onClick={function() { modererAvis(a.id, { statut: 'masque' }, t('admin.avis.toastMasque')); }} style={{ fontSize: 12, padding: '7px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-secondary)', color: 'var(--text-secondary)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 600 }}>
                  <EyeOff size={13} strokeWidth={1.8} /> {t('admin.avis.masquer')}
                </button>
              )}
              {a.statut === 'approuve' && (
                <button onClick={function() { modererAvis(a.id, { epingle: !a.epingle }, a.epingle ? t('admin.avis.toastDesepingle') : t('admin.avis.toastEpingle')); }} style={{ fontSize: 12, padding: '7px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-secondary)', color: 'var(--text-secondary)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 600 }}>
                  {a.epingle ? <PinOff size={13} strokeWidth={1.8} /> : <Pin size={13} strokeWidth={1.8} />} {a.epingle ? t('admin.avis.desepingler') : t('admin.avis.epingler')}
                </button>
              )}
              <button onClick={function() { modererAvis(a.id, { reponse: brouillon }, t('admin.avis.toastReponse')); }} disabled={brouillon === (a.reponse || '')} style={{ fontSize: 12, padding: '7px 12px', borderRadius: 8, border: '1px solid var(--green)', background: 'transparent', color: 'var(--green)', cursor: brouillon === (a.reponse || '') ? 'default' : 'pointer', opacity: brouillon === (a.reponse || '') ? 0.5 : 1, fontWeight: 600 }}>
                {t('admin.avis.enregistrerReponse')}
              </button>
              <button onClick={function() { supprimerAvis(a.id); }} style={{ fontSize: 12, padding: '7px 12px', borderRadius: 8, border: '1px solid var(--danger)', background: 'transparent', color: 'var(--danger)', cursor: 'pointer', marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 600 }}>
                <Trash2 size={13} strokeWidth={1.8} /> {t('admin.avis.supprimer')}
              </button>
            </div>
          </div>
        );
      })}
    </div>
  </div>
)}

{onglet === 'signalements' && (
  <div>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, flexWrap: 'wrap', gap: 10 }}>
      <div>
        <h1 style={{ fontSize: 22, fontWeight: 700, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
          <Flag size={18} strokeWidth={1.8} /> {t('admin.signalements.titre')}
        </h1>
        <p style={{ color: 'var(--text-muted)', fontSize: 13, margin: '4px 0 0' }}>{t('admin.signalements.compteur', { filtres: signalementsFiltres.length, total: signalements.length })}</p>
      </div>
      <select value={filterSignalement} onChange={function(e) { setFilterSignalement(e.target.value); }}
        style={{ padding: '9px 14px', borderRadius: 8, border: '0.5px solid var(--border)', fontSize: 13, outline: 'none', background: 'var(--bg-secondary)' }}>
        <option value="tous">{t('admin.signalements.tousLesStatuts')}</option>
        <option value="ouvert">{t('admin.signalements.statutOuvert')}</option>
        <option value="en_cours">{t('admin.signalements.statutEnCours')}</option>
        <option value="resolu">{t('admin.signalements.statutResolu')}</option>
      </select>
    </div>

    {signalementsFiltres.length === 0 && (
      <div style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)', background: 'var(--bg-secondary)', borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
        <CheckCircle2 size={16} strokeWidth={1.8} /> {t('admin.signalements.aucunSignalement')}
      </div>
    )}

    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {signalementsFiltres.map(function(s) {
        var couleur = s.statut === 'resolu' ? 'var(--green)' : s.statut === 'en_cours' ? 'var(--info)' : 'var(--danger)';
        return (
          <div key={s.id} style={{ background: 'var(--bg-secondary)', borderRadius: 12, padding: 16, boxShadow: '0 2px 8px rgba(0,0,0,0.05)', borderLeft: '4px solid ' + couleur, display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={{ flexShrink: 0 }}><Flag size={18} strokeWidth={1.5} color={couleur} /></span>
            <div style={{ flex: 1, minWidth: 220 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>{s.titre}</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{s.description}</div>
              <div style={{ fontSize: 11, color: '#aaa', marginTop: 4 }}>
                {t('admin.signalements.infosLabel', {
                  logement: s.logement_titre || t('admin.documents.inconnu'),
                  loc: (s.loc_prenom || s.loc_nom) ? (s.loc_prenom + ' ' + s.loc_nom) : t('admin.documents.inconnu'),
                  prop: (s.prop_prenom || s.prop_nom) ? (s.prop_prenom + ' ' + s.prop_nom) : t('admin.documents.inconnu'),
                })}
                {' · '}{new Date(s.created_at).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', hour: '2-digit', minute: '2-digit' })}
              </div>
            </div>
            <span style={{ background: couleur + '20', color: couleur, borderRadius: 16, padding: '3px 10px', fontSize: 11, fontWeight: 700, flexShrink: 0 }}>
              {s.statut}
            </span>
            {!estSuperviseur && (
            <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
              {s.statut !== 'en_cours' && s.statut !== 'resolu' && (
                <button onClick={function() { traiterSignalement(s.id, 'en_cours'); }}
                  style={{ padding: '6px 12px', borderRadius: 8, border: '0.5px solid var(--border)', background: 'var(--bg-secondary)', fontSize: 11, cursor: 'pointer', fontWeight: 600, color: 'var(--info)' }}>
                  {t('admin.signalements.marquerEnCours')}
                </button>
              )}
              {s.statut !== 'resolu' && (
                <button onClick={function() { traiterSignalement(s.id, 'resolu'); }}
                  style={{ padding: '6px 12px', borderRadius: 8, background: 'var(--green)', color: '#fff', border: 'none', fontSize: 11, cursor: 'pointer', fontWeight: 600 }}>
                  {t('admin.signalements.marquerResolu')}
                </button>
              )}
              {s.proprietaire_id && (
                <button onClick={function() { traiterSignalement(s.id, s.statut, true); }}
                  style={{ padding: '6px 12px', borderRadius: 8, background: 'var(--danger-soft)', color: 'var(--danger)', border: '0.5px solid var(--danger)', fontSize: 11, cursor: 'pointer', fontWeight: 600 }}>
                  {t('admin.signalements.suspendreProprietaire')}
                </button>
              )}
            </div>
            )}
          </div>
        );
      })}
    </div>
  </div>
)}

      </div>

      {panneauUserId && (
        <PanneauAbonnement userId={panneauUserId} onClose={function() { setPanneauUserId(null); }} onChange={charger} />
      )}
    </div>
  );
}