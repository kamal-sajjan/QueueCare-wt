import { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { LanguagePicker } from './LanguagePicker';

const ADMIN_NAV = [
  { to: '/dashboard', icon: '▦', label: 'Dashboard' },
  { to: '/queue', icon: '☷', label: 'Live Queue' },
  { to: '/patients', icon: '♙', label: 'Patients' },
  { to: '/doctors', icon: '⚕', label: 'Doctors' },
  { to: '/appointments', icon: '▣', label: 'Appointments' },
  { to: '/admins', icon: '♧', label: 'Admin Profiles' },
  { to: '/display', icon: '▢', label: 'Waiting Display' }
];

const PATIENT_NAV = [
  { to: '/patient-dashboard', icon: '♙', label: 'Patient Dashboard' },
  { to: '/display', icon: '▢', label: 'Waiting Display' }
];

const DOCTOR_NAV = [
  { to: '/doctor-dashboard', icon: '⚕', label: 'Doctor Dashboard' },
  { to: '/display', icon: '▢', label: 'Waiting Display' }
];

const PORTAL_LABELS = {
  admin: 'Admin Portal',
  patient: 'Patient Portal',
  doctor: 'Doctor Portal'
};

function getInitials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function Layout({ title, subtitle, headerExtra, children }) {
  const { role, user, logout } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems =
    role === 'patient'
      ? PATIENT_NAV
      : role === 'doctor'
        ? DOCTOR_NAV
        : ADMIN_NAV;

  const portalLabel = PORTAL_LABELS[role] || 'Admin Portal';

  function handleLogout() {
    logout();
    navigate('/', { replace: true });
  }

  return (
    <div className="layout">
      {mobileMenuOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside className={`sidebar ${mobileMenuOpen ? 'open' : ''}`}>
        <div className="brand-row">
          <div className="brand">
            <span>✚</span> CueueCare
          </div>
          <button
            type="button"
            className="mobile-close-btn"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation"
          >
            ×
          </button>
        </div>

        <nav className="nav">
          {navItems.map(item => (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setMobileMenuOpen(false)}
              className={({ isActive }) => (isActive ? 'active' : '')}
            >
              <span className="nav-icon" aria-hidden="true">
                {item.icon}
              </span>
              <span>{t(item.label)}</span>
            </NavLink>
          ))}
          <button type="button" className="nav-logout" onClick={handleLogout}>
            <span className="nav-icon" aria-hidden="true">
              ↪
            </span>
            <span>{t('Logout')}</span>
          </button>
        </nav>

        <div className="side-card">
          <div className="side-card-title">{t('Clinic Workspace')}</div>
          <div className="side-card-sub">CueueCare</div>
          <div className="side-card-meta">{t(portalLabel)}</div>
        </div>
      </aside>

      <div className="main-shell">
        <header className="top-bar">
          <div className="top-bar-left">
            <button
              type="button"
              className="menu-toggle-btn"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
            >
              ☰
            </button>
            <div>
              <h1>{t(title)}</h1>
              <p className="sub">{t(subtitle)}</p>
            </div>
          </div>

          <div className="top-actions">
            {headerExtra}
            <LanguagePicker />
            <div className="user-chip">
              <span className="user-avatar" aria-hidden="true">
                {getInitials(user?.name)}
              </span>
              <div className="user-chip-text">
                <strong>{user?.name || t(portalLabel)}</strong>
                <span>{t(portalLabel)}</span>
              </div>
            </div>
          </div>
        </header>

        <main className="main">
          {children}

          <footer className="footer">
            CueueCare · {t('Clinic Operations Portal')}
          </footer>
        </main>
      </div>
    </div>
  );
}
