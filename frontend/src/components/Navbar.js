/* eslint-disable */
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { LogOut, LayoutDashboard } from 'lucide-react';
import Logo from './Logo';
import LanguageSwitcher from './LanguageSwitcher';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import './Navbar.css';

export default function Navbar() {
  var auth     = useAuth();
  var user     = auth.user;
  var navigate = useNavigate();
  var t        = useTranslation('common').t;

  function handleLogout() {
    auth.logout();
    toast.success(t('messages.deconnexionReussie'));
    navigate('/');
  }

  return (
    <nav className="site-navbar" style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid #EBEBEB', padding: '10px 24px', minHeight: 58, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', rowGap: 8, position: 'sticky', top: 0, zIndex: 100 }}>
      <Link to="/" style={{ textDecoration: 'none' }}>
        <Logo size={34} showText={true} darkBg={false} />
      </Link>

      <div className="site-navbar-actions" style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', rowGap: 8 }}>
        <Link to="/logements" className="site-navbar-logements" style={{ fontSize: 13, color: 'var(--text-secondary)', textDecoration: 'none', fontWeight: 500 }}>
          {t('nav.logements')}
        </Link>
        {user ? (
          <>
            <Link to={user.role === 'superviseur' ? '/admin' : '/dashboard'} className="site-navbar-espace" aria-label={t('nav.monEspace')} title={t('nav.monEspace')} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: 'var(--text-secondary)', textDecoration: 'none', fontWeight: 500 }}>
              <LayoutDashboard size={17} strokeWidth={1.5} /> <span className="site-navbar-espace-texte">{t('nav.monEspace')}</span>
            </Link>
            <div className="site-navbar-user" style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 12px', background: 'var(--surface-soft)', borderRadius: 16, fontSize: 13 }}>
              <div style={{ width: 26, height: 26, flexShrink: 0, background: 'var(--green)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: 11, fontWeight: 700 }}>
                {((user.prenom || '').charAt(0) + (user.nom || '').charAt(0)).toUpperCase()}
              </div>
              <span className="site-navbar-nom" style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{user.prenom}</span>
            </div>
            <button type="button" onClick={handleLogout} className="site-navbar-deco" aria-label={t('nav.deconnexion')} title={t('nav.deconnexion')}
              style={{ width: 36, height: 36, flexShrink: 0, padding: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', borderRadius: 10, border: 'none', background: 'var(--danger-soft)', color: 'var(--danger)', cursor: 'pointer' }}>
              <LogOut size={17} strokeWidth={1.75} aria-hidden="true" />
            </button>
            <LanguageSwitcher />
          </>
        ) : (
          <>
            <LanguageSwitcher />
            <Link to="/login" style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid var(--green)', color: 'var(--green)', textDecoration: 'none', fontSize: 13, fontWeight: 600 }}>
              {t('nav.connexion')}
            </Link>
            <Link to="/inscription" style={{ padding: '8px 14px', borderRadius: 8, background: 'var(--green)', color: '#fff', textDecoration: 'none', fontSize: 13, fontWeight: 700 }}>
              {t('nav.inscription')}
            </Link>
          </>
        )}
      </div>
    </nav>
  );
}