import { useCallback, useEffect, useState } from 'react';
import { Layout } from '../components/Layout';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../services/api';

const ADMIN_ROLES = ['Administrator', 'Reception', 'Queue Supervisor'];

export function AdminsPage() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const { showToast } = useToast();
  const [admins, setAdmins] = useState([]);
  const [loading, setLoading] = useState(true);
  const [roleFilter, setRoleFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('Administrator');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [removeTarget, setRemoveTarget] = useState(null);
  const [removing, setRemoving] = useState(false);

  const fetchAdmins = useCallback(async () => {
    setLoading(true);
    try {
      const list = await apiRequest('/admins');
      setAdmins(Array.isArray(list) ? list : []);
    } catch (err) {
      showToast(err.message || 'Unable to fetch admin profiles.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    fetchAdmins();
  }, [fetchAdmins]);

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);

    try {
      await apiRequest('/admins', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          role,
          ...(password.trim() ? { password } : {})
        })
      });

      setName('');
      setEmail('');
      setRole('Administrator');
      setPassword('');
      showToast('Admin profile added successfully!', 'success');
      await fetchAdmins();
    } catch (err) {
      showToast(err.message || 'Unable to add admin profile.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRoleChange(admin, nextRole) {
    try {
      await apiRequest(`/admins/${admin.id}`, {
        method: 'PUT',
        body: JSON.stringify({ name: admin.name, role: nextRole })
      });
      showToast(`Updated ${admin.name}'s role to ${nextRole}.`, 'success');
      await fetchAdmins();
    } catch (err) {
      showToast(err.message || 'Unable to update role.', 'error');
    }
  }

  async function handleConfirmRemove() {
    if (!removeTarget) return;
    setRemoving(true);
    try {
      await apiRequest(`/admins/${removeTarget.id}`, { method: 'DELETE' });
      showToast('Admin profile removed successfully!', 'success');
      setRemoveTarget(null);
      await fetchAdmins();
    } catch (err) {
      showToast(err.message || 'Unable to remove admin profile.', 'error');
    } finally {
      setRemoving(false);
    }
  }

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredAdmins = admins.filter(admin => {
    if (roleFilter !== 'All' && (admin.role || 'Administrator') !== roleFilter) {
      return false;
    }
    if (normalizedQuery) {
      const hay = `${admin.name} ${admin.email} ${admin.role || ''}`.toLowerCase();
      if (!hay.includes(normalizedQuery)) return false;
    }
    return true;
  });

  return (
    <Layout
      title="Admin Profiles"
      subtitle="Manage clinic administrator profile listings"
    >
      <section className="panel">
        <h2>{t('Add Admin Profile')}</h2>

        <form onSubmit={handleSubmit}>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="adminName">{t('Full Name')}</label>
              <input
                id="adminName"
                required
                value={name}
                onChange={e => setName(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="adminEmail">{t('Email Address')}</label>
              <input
                id="adminEmail"
                type="email"
                required
                value={email}
                onChange={e => setEmail(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="adminRole">{t('Role')}</label>
              <select
                id="adminRole"
                value={role}
                onChange={e => setRole(e.target.value)}
              >
                {ADMIN_ROLES.map(roleOption => (
                  <option key={roleOption} value={roleOption}>
                    {t(roleOption)}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="adminPassword">
                {t('Password')} (optional, min 8 chars for login)
              </label>
              <input
                id="adminPassword"
                type="password"
                minLength={8}
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="Leave blank for directory-only profile"
              />
            </div>
          </div>

          <button className="btn" type="submit" disabled={submitting}>
            {submitting ? 'Saving...' : t('Add Admin Profile')}
          </button>
        </form>
      </section>

      <section className="panel">
        <div className="panel-header">
          <h2>{t('Admin Directory')}</h2>
          <div className="filter-pills">
            {['All', ...ADMIN_ROLES].map(r => (
              <button
                key={r}
                type="button"
                className={`filter-pill ${roleFilter === r ? 'active' : ''}`}
                onClick={() => setRoleFilter(r)}
              >
                {r === 'All' ? 'All' : t(r)}
              </button>
            ))}
          </div>
        </div>

        <div className="toolbar">
          <div className="toolbar-filters">
            <input
              type="search"
              className="toolbar-search"
              placeholder="Search admin name or email..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
            />
          </div>
        </div>

        {loading ? (
          <p className="muted">Loading admin profiles...</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{t('Name')}</th>
                  <th>{t('Email Address')}</th>
                  <th>{t('Role')}</th>
                  <th>Login Access</th>
                  <th>{t('Action')}</th>
                </tr>
              </thead>
              <tbody>
                {filteredAdmins.map(admin => {
                  const isCurrentUser = Number(admin.id) === Number(user?.id);
                  return (
                    <tr key={admin.id}>
                      <td>
                        <strong>{admin.name}</strong>
                        {isCurrentUser && (
                          <span className="pill consult" style={{ marginLeft: '8px' }}>
                            You
                          </span>
                        )}
                      </td>
                      <td>{admin.email}</td>
                      <td>
                        <select
                          aria-label={`Role for ${admin.name}`}
                          value={admin.role || 'Administrator'}
                          style={{
                            margin: 0,
                            width: 'auto',
                            minWidth: '150px',
                            padding: '6px 8px',
                            fontSize: '12px'
                          }}
                          onChange={e =>
                            handleRoleChange(admin, e.target.value)
                          }
                        >
                          {ADMIN_ROLES.map(r => (
                            <option key={r} value={r}>
                              {t(r)}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <span
                          className={`pill ${admin.can_login ? 'done' : 'cancelled'}`}
                        >
                          <span className="pill-dot" />
                          {admin.can_login ? 'Enabled' : 'Directory only'}
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn danger sm"
                          disabled={isCurrentUser}
                          onClick={() => setRemoveTarget(admin)}
                          title={
                            isCurrentUser
                              ? 'Cannot remove currently signed-in admin'
                              : undefined
                          }
                        >
                          {t('Remove')}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(removeTarget)}
        title="Remove Admin Profile"
        message={`${t('Remove this admin profile?')} (${removeTarget?.name || ''})`}
        confirmLabel="Remove"
        busy={removing}
        onCancel={() => setRemoveTarget(null)}
        onConfirm={handleConfirmRemove}
      />
    </Layout>
  );
}
