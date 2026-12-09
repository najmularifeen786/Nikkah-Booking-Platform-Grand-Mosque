import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Globe, Menu, ShieldCheck, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { Button } from '../common/UIPrimitives';
import NotificationBell from './NotificationBell';

export default function Navbar() {
  const { user, isAdmin, logout } = useAuth();
  const { t, toggleLang } = useLanguage();
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  const navLinkClass = ({ isActive }) =>
    `text-sm font-medium transition-colors ${
      isActive ? 'text-mosque-emerald font-semibold' : 'text-slate-600 hover:text-mosque-emerald'
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
        <Link to="/" className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-mosque-emerald text-white font-bold">
            GM
          </div>
          <div>
            <p className="text-sm font-bold text-slate-900 leading-tight">{t.brand}</p>
            <p className="text-xs text-mosque-gold font-medium">{t.subtitle}</p>
          </div>
        </Link>

        <nav aria-label="Primary" className="hidden lg:flex items-center gap-6">
          <NavLink to="/" className={navLinkClass}>{t.navHome}</NavLink>
          <NavLink to="/instructions" className={navLinkClass}>{t.navInstructions}</NavLink>
          <NavLink to="/faqs" className={navLinkClass}>{t.navFaqs}</NavLink>
          <NavLink to="/contact" className={navLinkClass}>{t.navContact}</NavLink>
          <NavLink to="/apply" className={navLinkClass}>{t.navApply}</NavLink>
          {user && user.role === 'Applicant' && (
            <NavLink to="/dashboard" className={navLinkClass}>{t.navDashboard}</NavLink>
          )}
          {isAdmin && (
            <NavLink to="/admin" className={navLinkClass}>
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="h-4 w-4" /> {t.navAdmin}
              </span>
            </NavLink>
          )}
        </nav>

        <div className="hidden lg:flex items-center gap-3">
          <Button variant="ghost" size="sm" onClick={toggleLang} aria-label="Toggle language">
            <Globe className="h-4 w-4" /> {t.langSwitch}
          </Button>
          {user ? (
            <div className="flex items-center gap-3">
              <span className="text-xs text-slate-600">
                {user.fullName} <span className="text-slate-400">({user.role})</span>
              </span>
              <Button variant="secondary" size="sm" onClick={handleLogout}>{t.navLogout}</Button>
            </div>
          ) : (
            <>
              <Link to="/login"><Button variant="secondary" size="sm">{t.navLogin}</Button></Link>
              <Link to="/register"><Button size="sm">{t.navRegister}</Button></Link>
            </>
          )}
        </div>

        <NotificationBell userId={user?._id} />

        <button
          type="button"
          className="lg:hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100"
          aria-label="Toggle navigation menu"
          onClick={() => setMobileOpen((v) => !v)}
        >
          {mobileOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-4 lg:hidden space-y-3">
          <div className="flex flex-col gap-2">
            <NavLink to="/" onClick={() => setMobileOpen(false)} className={navLinkClass}>{t.navHome}</NavLink>
            <NavLink to="/instructions" onClick={() => setMobileOpen(false)} className={navLinkClass}>{t.navInstructions}</NavLink>
            <NavLink to="/faqs" onClick={() => setMobileOpen(false)} className={navLinkClass}>{t.navFaqs}</NavLink>
            <NavLink to="/contact" onClick={() => setMobileOpen(false)} className={navLinkClass}>{t.navContact}</NavLink>
            <NavLink to="/apply" onClick={() => setMobileOpen(false)} className={navLinkClass}>{t.navApply}</NavLink>
            {user?.role === 'Applicant' && (
              <NavLink to="/dashboard" onClick={() => setMobileOpen(false)} className={navLinkClass}>{t.navDashboard}</NavLink>
            )}
            {isAdmin && (
              <NavLink to="/admin" onClick={() => setMobileOpen(false)} className={navLinkClass}>{t.navAdmin}</NavLink>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100">
            <Button variant="ghost" size="sm" onClick={toggleLang}>
              <Globe className="h-4 w-4" /> {t.langSwitch}
            </Button>
            {user ? (
              <Button variant="secondary" size="sm" onClick={handleLogout}>{t.navLogout}</Button>
            ) : (
              <>
                <Link to="/login" onClick={() => setMobileOpen(false)}>
                  <Button variant="secondary" size="sm">{t.navLogin}</Button>
                </Link>
                <Link to="/register" onClick={() => setMobileOpen(false)}>
                  <Button size="sm">{t.navRegister}</Button>
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
