import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../services/api';
import { LanguagePicker } from '../components/LanguagePicker';
import { FeedbackBanner } from '../components/FeedbackBanner';

const DEMO_ACCOUNTS = [
  {
    role: 'patient',
    label: 'Patient',
    subtitle: 'Ananya Sharma · Active queue + visit history',
    email: 'patient@cueuecare.com',
    password: 'Patient@12345'
  },
  {
    role: 'admin',
    label: 'Administrator',
    subtitle: 'CueueCare Admin · Full clinic operations',
    email: 'admin@cueuecare.com',
    password: 'Admin@12345'
  },
  {
    role: 'doctor',
    label: 'Doctor',
    subtitle: 'Dr. Asha Rao · Live consultation queue',
    email: 'asha.rao@cueuecare.com',
    password: 'Doctor@12345'
  }
];

function getHomePathForRole(role) {
  if (role === 'admin') return '/dashboard';
  if (role === 'doctor') return '/doctor-dashboard';
  return '/patient-dashboard';
}

export function LoginPage() {
  const { isAuthenticated, role, login } = useAuth();
  const { t } = useLanguage();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [loginType, setLoginType] = useState('patient');
  const [registerMode, setRegisterMode] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [clinicStats, setClinicStats] = useState({
    availableDoctors: 0,
    activeQueue: 0,
    acceptingAppointments: true
  });

  useEffect(() => {
    let active = true;
    apiRequest('/queue/public')
      .then(data => {
        if (!active) return;
        const doctors = Array.isArray(data.doctors) ? data.doctors : [];
        const queue = Array.isArray(data.queue) ? data.queue : [];
        setClinicStats({
          availableDoctors: doctors.filter(d => d.availability === 'Available')
            .length,
          activeQueue: queue.length,
          acceptingAppointments:
            data.accepting_appointments !== undefined
              ? Boolean(data.accepting_appointments)
              : true
        });
      })
      .catch(() => {
        // Non-blocking preview on login screen
      });
    return () => {
      active = false;
    };
  }, []);

  if (isAuthenticated) {
    return <Navigate to={getHomePathForRole(role)} replace />;
  }

  function showPatientLogin(keepEmail = false) {
    setLoginType('patient');
    setRegisterMode(false);
    setName('');
    setPhone('');
    if (!keepEmail) {
      setEmail('');
    }
    setPassword('');
  }

  function switchToRole(nextRole) {
    setLoginType(nextRole);
    setRegisterMode(false);
    setFeedback(null);
    setPassword('');
  }

  async function performLogin(loginEmail, loginPassword, loginRole) {
    const result = await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: loginEmail,
        password: loginPassword,
        role: loginRole
      })
    });

    login(result.user, result.token);
    showToast(`Welcome back, ${result.user.name}!`, 'success');
    navigate(getHomePathForRole(result.user.role), { replace: true });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFeedback(null);

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !password) {
      setFeedback({
        type: 'error',
        text: t('Please enter your email and password.')
      });
      return;
    }

    setSubmitting(true);
    try {
      if (registerMode) {
        if (!name.trim() || !phone.trim()) {
          throw new Error('Please enter your name and phone number.');
        }

        await apiRequest('/auth/patient/register', {
          method: 'POST',
          body: JSON.stringify({
            name: name.trim(),
            phone: phone.trim(),
            email: trimmedEmail,
            password
          })
        });

        showToast('Account created! Please sign in.', 'success');
        setFeedback({
          type: 'success',
          text: 'Patient account created successfully! Please login.'
        });
        showPatientLogin(true);
        return;
      }

      await performLogin(trimmedEmail, password, loginType);
    } catch (error) {
      setFeedback({
        type: 'error',
        text: error.message || 'Unable to connect to CueueCare server.'
      });
    } finally {
      setSubmitting(false);
    }
  }

  function handleFillDemo(account) {
    setFeedback(null);
    setLoginType(account.role);
    setRegisterMode(false);
    setEmail(account.email);
    setPassword(account.password);
  }

  async function handleQuickLogin(account) {
    setFeedback(null);
    setLoginType(account.role);
    setRegisterMode(false);
    setEmail(account.email);
    setPassword(account.password);
    setSubmitting(true);

    try {
      await performLogin(account.email, account.password, account.role);
    } catch (error) {
      const hint =
        error.status === 401
          ? ' Run "npm run db:init" inside backend/ to seed demo accounts.'
          : '';
      setFeedback({
        type: 'error',
        text: `${error.message || 'Unable to connect to CueueCare server.'}${hint}`
      });
    } finally {
      setSubmitting(false);
    }
  }

  const headingText = registerMode
    ? t('New Patient Registration')
    : loginType === 'admin'
      ? t('Admin Dashboard Login')
      : loginType === 'doctor'
        ? t('Doctor Login')
        : t('Patient / Customer Login');

  const descriptionText = registerMode
    ? t('Create your account to book clinic appointments.')
    : loginType === 'admin'
      ? t('Login to manage clinic operations.')
      : loginType === 'doctor'
        ? t('Login to view your consultation queue.')
        : t('Login to book appointments and track your queue.');

  const submitLabel = submitting
    ? registerMode
      ? 'Registering...'
      : 'Signing in...'
    : registerMode
      ? t('Create Patient Account')
      : loginType === 'admin'
        ? t('Login as Admin')
        : loginType === 'doctor'
          ? t('Login as Doctor')
          : t('Login as Patient / Customer');

  return (
    <div className="login-wrap">
      <header className="login-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <h2 style={{ color: '#0e2744', margin: 0 }}>
            <span style={{ color: '#059669' }}>✚</span> CueueCare
          </h2>
        </div>

        <div className="btn-group">
          <Link to="/display" className="btn secondary sm">
            ▢ {t('Waiting Display')}
          </Link>
          <LanguagePicker />
        </div>
      </header>

      <div className="login-grid">
        <section className="login-hero">
          <span className="hero-badge">
            {clinicStats.acceptingAppointments
              ? '● Real-Time Clinic Queue Platform · Open for Bookings'
              : '● Real-Time Clinic Queue · New Bookings Paused (Queue Active)'}
          </span>
          <h1>Smart Patient Flow & Live Waiting Room Coordination</h1>
          <p>
            Book clinic tokens online, track live queue positions, manage doctor
            availability, and monitor consultation rooms from one unified MySQL-backed
            portal.
          </p>

          <div className="hero-metrics">
            <div className="hero-metric">
              <strong>{clinicStats.availableDoctors}</strong>
              <span>Doctors Available</span>
            </div>
            <div className="hero-metric">
              <strong>{clinicStats.activeQueue}</strong>
              <span>Active Queue Today</span>
            </div>
            <div className="hero-metric">
              <strong>~10m</strong>
              <span>Avg Consult Est.</span>
            </div>
          </div>

          <ul className="hero-list">
            <li>
              <span>✓</span> Clinic-wide daily sequential queue tokens (Q001, Q002…)
            </li>
            <li>
              <span>✓</span> Priority urgent-attention flagging & 1-click Call Next
            </li>
            <li>
              <span>✓</span> Patient queue estimator & cancellation support
            </li>
            <li>
              <span>✓</span> English, हिन्दी & ಕನ್ನಡ multilingual interface
            </li>
          </ul>

          <Link to="/display" className="btn green">
            Open Live Waiting Room Display →
          </Link>
        </section>

        <div className="login-box">
          <section className="panel">
            <div className="role-tabs" role="tablist" aria-label="Login portal role">
              <button
                type="button"
                role="tab"
                aria-selected={loginType === 'patient'}
                className={`role-tab ${loginType === 'patient' ? 'active' : ''}`}
                onClick={() => switchToRole('patient')}
              >
                Patient
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={loginType === 'doctor'}
                className={`role-tab ${loginType === 'doctor' ? 'active' : ''}`}
                onClick={() => switchToRole('doctor')}
              >
                Doctor
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={loginType === 'admin'}
                className={`role-tab ${loginType === 'admin' ? 'active' : ''}`}
                onClick={() => switchToRole('admin')}
              >
                Admin
              </button>
            </div>

            <h2 style={{ textAlign: 'center', marginBottom: '4px' }}>
              {headingText}
            </h2>

            <p className="muted" style={{ textAlign: 'center', marginBottom: '16px' }}>
              {descriptionText}
            </p>

            <FeedbackBanner
              feedback={feedback}
              onDismiss={() => setFeedback(null)}
            />

            <form onSubmit={handleSubmit}>
              {registerMode && (
                <div className="form-grid">
                  <div className="field">
                    <label htmlFor="registerName">{t('Full Name')}</label>
                    <input
                      id="registerName"
                      type="text"
                      required
                      value={name}
                      onChange={event => setName(event.target.value)}
                      placeholder="Enter your full name"
                    />
                  </div>

                  <div className="field">
                    <label htmlFor="registerPhone">{t('Phone Number')}</label>
                    <input
                      id="registerPhone"
                      type="tel"
                      required
                      value={phone}
                      onChange={event => setPhone(event.target.value)}
                      placeholder="+91 98765 43210"
                    />
                  </div>
                </div>
              )}

              <div className="field">
                <label htmlFor="loginEmail">{t('Email Address')}</label>
                <input
                  id="loginEmail"
                  type="email"
                  required
                  value={email}
                  onChange={event => setEmail(event.target.value)}
                  placeholder="Enter your email"
                />
              </div>

              <div className="field">
                <label htmlFor="loginPassword">{t('Password')}</label>
                <div className="password-wrap">
                  <input
                    id="loginPassword"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={registerMode ? 8 : 6}
                    value={password}
                    onChange={event => setPassword(event.target.value)}
                    placeholder={
                      registerMode
                        ? 'Minimum 8 characters'
                        : 'Enter your password'
                    }
                  />
                  <button
                    type="button"
                    className="password-toggle"
                    onClick={() => setShowPassword(prev => !prev)}
                  >
                    {showPassword ? 'Hide' : 'Show'}
                  </button>
                </div>
              </div>

              <button
                className="btn"
                type="submit"
                disabled={submitting}
                style={{ width: '100%' }}
              >
                {submitLabel}
              </button>
            </form>

            {loginType === 'patient' && (
              <p style={{ textAlign: 'center', marginTop: '14px', marginBottom: 0 }}>
                <a
                  href="#toggle-register"
                  onClick={event => {
                    event.preventDefault();
                    setFeedback(null);
                    setRegisterMode(prev => !prev);
                  }}
                >
                  {registerMode
                    ? t('Already registered? Login here')
                    : t('New patient? Register here')}
                </a>
              </p>
            )}

            <div className="demo-box">
              <h3>{t('Demo Accounts & Quick Login')}</h3>
              <p className="muted" style={{ margin: 0 }}>
                {t('One-click login using seeded MySQL demo accounts:')}
              </p>

              <div className="demo-list">
                {DEMO_ACCOUNTS.map(account => (
                  <div className="demo-item" key={account.role}>
                    <div className="demo-meta">
                      <span className="demo-role">{t(account.label)}</span>
                      <div className="demo-creds">
                        <div>{account.subtitle}</div>
                        <code>{account.email}</code> / <code>{account.password}</code>
                      </div>
                    </div>
                    <div className="btn-group">
                      <button
                        type="button"
                        className="btn secondary sm"
                        disabled={submitting}
                        onClick={() => handleFillDemo(account)}
                      >
                        {t('Fill')}
                      </button>
                      <button
                        type="button"
                        className="btn green sm"
                        disabled={submitting}
                        onClick={() => handleQuickLogin(account)}
                      >
                        {t('Quick Login')}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
