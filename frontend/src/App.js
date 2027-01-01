import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider, useAuth } from './context/AuthContext';
import Login from './pages/Login';
import Register from './pages/Register';
import OTP from './pages/OTP';
import OnboardingProprietaire from './pages/OnboardingProprietaire';
import OnboardingLocataire from './pages/OnboardingLocataire';
import Profil from './pages/Profil';
import Reserver from './pages/Reserver';
import AjouterLogement from './pages/AjouterLogement';
import ReservationLocataire from './pages/ReservationLocataire';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import LoginTelephone from './pages/LoginTelephone';
import LandingPage from './pages/LandingPage';
import ProfilPublic from './pages/ProfilPublic';
import AuthCallback from './pages/AuthCallback';
import GoogleProfil from './pages/GoogleProfil';
import Login2FA from './pages/Login2FA';
import { HelmetProvider } from 'react-helmet-async';
import NotFound from './pages/NotFound';
import React, { lazy, Suspense, useEffect } from 'react';
import CookieBanner from './components/CookieBanner';
import ChatbotWidget from './components/ChatbotWidget';
import ConnexionBanner from './components/ConnexionBanner';
import InstallPwaBanner from './components/InstallPwaBanner';
import InactiviteSession from './components/InactiviteSession';
import Logo from './components/Logo';
import i18n from './i18n';
import api from './services/api';
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() { return { hasError: true }; }
  componentDidCatch(error, info) { console.error('[ErrorBoundary]', error, info); }
  render() {
    if (this.state.hasError) {
      return (
        <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', fontFamily: 'var(--font-body)', background: '#F7F8F7', padding: 24, textAlign: 'center' }}>
          <div style={{ marginBottom: 20 }}>
            <Logo size={64} showText={false} />
          </div>
          <h2 style={{ fontSize: 22, fontWeight: 800, color: '#1B2B22', margin: '0 0 10px' }}>{i18n.t('erreurBoundary.titre', { ns: 'common' })}</h2>
          <p style={{ fontSize: 14, color: '#888', margin: '0 0 24px' }}>{i18n.t('erreurBoundary.texte', { ns: 'common' })}</p>
          <button onClick={function() { window.location.reload(); }}
            style={{ padding: '12px 24px', borderRadius: 10, border: 'none', background: '#1B6B3A', color: '#fff', fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>
            {i18n.t('boutons.rechargerPage', { ns: 'common' })}
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
var Dashboard       = lazy(function() { return import('./pages/Dashboard'); });
var EtatPublic = lazy(function() { return import('./pages/EtatPublic'); });
var PageReferencement = lazy(function() { return import('./pages/PageReferencement'); });
var Admin           = lazy(function() { return import('./pages/Admin'); });
var Logements       = lazy(function() { return import('./pages/Logements'); });
var LogementDetail  = lazy(function() { return import('./pages/LogementDetail'); });
var Pricing         = lazy(function() { return import('./pages/Pricing'); });
var APropos         = lazy(function() { return import('./pages/APropos'); });
var Contact         = lazy(function() { return import('./pages/Contact'); });
var CGU             = lazy(function() { return import('./pages/CGU'); });
var Confidentialite = lazy(function() { return import('./pages/Confidentialite'); });
var Blog            = lazy(function() { return import('./pages/Blog'); });
var BlogArticle      = lazy(function() { return import('./pages/BlogArticle'); });
var Estimation       = lazy(function() { return import('./pages/Estimation'); });
var RejoindreEquipe  = lazy(function() { return import('./pages/RejoindreEquipe'); });
var VerifierDocument = lazy(function() { return import('./pages/VerifierDocument'); });
var SignerActe = lazy(function() { return import('./pages/SignerActe'); });

function RoutePrivee(props) {
  var auth = useAuth();
  var loc = useLocation();
  if (auth.loading) return null;
  // On garde la page demandée (lien d'un e-mail, candidature…) pour y revenir après la connexion.
  if (!auth.user) {
    if (auth.sortie) return <Navigate to={auth.sortie} replace />;
    var cible = loc.pathname + loc.search;
    return <Navigate to={cible === '/dashboard' ? '/login' : '/login?redirect=' + encodeURIComponent(cible)} replace />;
  }
  // Un superviseur n'a pas d'espace locataire/propriétaire : seul l'espace admin (consultation) lui est ouvert.
  if (auth.user.role === 'superviseur' && !loc.pathname.startsWith('/admin')) return <Navigate to="/admin" replace />;
  return props.children;
}

// Remonte en haut de page à chaque changement de page (sauf lien vers une ancre #...).
function RetourEnHaut() {
  var loc = useLocation();
  useEffect(function() {
    if (loc.hash) {
      var id = decodeURIComponent(loc.hash.slice(1));
      var t = setTimeout(function() {
        var el = document.getElementById(id);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
      return function() { clearTimeout(t); };
    }
    window.scrollTo(0, 0);
  }, [loc.pathname, loc.hash]);
  return null;
}

function App() {
  useEffect(function() {
    // Le backend (plan gratuit Render) se met en veille après une période
    // d'inactivité et prend 30 à 60s à redémarrer. On le réveille dès le
    // chargement de l'app pour que la première vraie action de
    // l'utilisateur (chatbot, paiement...) n'attende pas ce délai à froid.
    api.get('/health').catch(function() {});
  }, []);

  return (
    <ErrorBoundary>
    <HelmetProvider>
      <AuthProvider>
        <BrowserRouter>
        <RetourEnHaut />
          <Toaster position="top-right" />
          <ConnexionBanner />
          <InstallPwaBanner />
          <CookieBanner />
          <ChatbotWidget />
          <InactiviteSession />
  <Suspense fallback={
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', fontFamily: 'var(--font-body)' }}>
     <div style={{ textAlign: 'center' }}>
      <div style={{ width: 44, height: 44, border: '3px solid #E8F5E9', borderTop: '3px solid #1B6B3A', borderRadius: '50%', animation: 'spin 0.8s linear infinite', margin: '0 auto 16px' }} />
      <div style={{ fontSize: 14, color: '#888' }}>Chargement...</div>
      <style>{`@keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}`}</style>
    </div>
  </div>
}>
          <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/accueil" element={<Navigate to="/" replace />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/inscription" element={<Register />} />
          <Route path="/otp" element={<OTP />} />
          <Route path="/onboarding/proprietaire" element={<OnboardingProprietaire />} />
          <Route path="/onboarding/locataire" element={<OnboardingLocataire />} />
          <Route path="/logements" element={<Logements />} />
          <Route path="/logements/:id" element={<LogementDetail />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/dashboard/:onglet?" element={<RoutePrivee><Dashboard /></RoutePrivee>} />
          <Route path="/profil" element={<RoutePrivee><Profil /></RoutePrivee>} />
          <Route path="/logements/:id/reserver" element={<RoutePrivee><Reserver /></RoutePrivee>} />
          <Route path="/reservation/:id" element={<ReservationLocataire />} />
          <Route path="/logements/ajouter" element={<RoutePrivee><AjouterLogement /></RoutePrivee>} />
          <Route path="/admin" element={<RoutePrivee><Admin /></RoutePrivee>} />
          <Route path="/pricing" element={<Pricing />} />
          <Route path="/login-telephone" element={<LoginTelephone />} />
          <Route path="/proprietaire/:id" element={<ProfilPublic />} />
          <Route path="/auth/callback" element={<AuthCallback />} />
          <Route path="/auth/google/profil" element={<GoogleProfil />} />
          <Route path="/admin/2fa" element={<Login2FA />} />
          <Route path="/cgu" element={<CGU />} />
          <Route path="/confidentialite" element={<Confidentialite />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/etat" element={<EtatPublic />} />
          <Route path="/a-propos" element={<APropos />} />
          <Route path="/blog" element={<Blog />} />
          <Route path="/blog/:slug" element={<BlogArticle />} />
          <Route path="/estimation" element={<Estimation />} />
          <Route path="/trouver-un-logement" element={<PageReferencement cle="trouverLogement" />} />
          <Route path="/location-guinee" element={<PageReferencement cle="locationGuinee" />} />
          <Route path="/location-immobiliere-conakry" element={<PageReferencement cle="locationConakry" />} />
          <Route path="/gestion-immobiliere-guinee" element={<PageReferencement cle="gestion" />} />
          <Route path="/equipe/rejoindre" element={<RoutePrivee><RejoindreEquipe /></RoutePrivee>} />
          <Route path="/verifier/:numero" element={<VerifierDocument />} />
          <Route path="/signer/:jeton" element={<SignerActe />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
  </Suspense>      
        </BrowserRouter>
      </AuthProvider>
    </HelmetProvider>
    </ErrorBoundary>
  );
}

export default App;