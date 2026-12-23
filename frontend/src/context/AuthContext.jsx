import { createContext, useCallback, useContext, useState } from 'react';

const AuthContext = createContext(null);

function readStoredUser() {
  try {
    const raw = sessionStorage.getItem('clinicUser');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => sessionStorage.getItem('clinicToken'));
  const [user, setUser] = useState(() => readStoredUser());

  const login = useCallback((userData, nextToken) => {
    sessionStorage.setItem('clinicToken', nextToken);
    sessionStorage.setItem('clinicRole', userData.role);
    sessionStorage.setItem('clinicEmail', userData.email);
    sessionStorage.setItem('clinicUser', JSON.stringify(userData));
    setToken(nextToken);
    setUser(userData);
  }, []);

  const logout = useCallback(() => {
    sessionStorage.removeItem('clinicToken');
    sessionStorage.removeItem('clinicRole');
    sessionStorage.removeItem('clinicEmail');
    sessionStorage.removeItem('clinicUser');
    setToken(null);
    setUser(null);
  }, []);

  const updateUser = useCallback(patch => {
    setUser(prev => {
      if (!prev) return prev;
      const changed = Object.entries(patch).some(
        ([key, value]) => prev[key] !== value
      );
      if (!changed) return prev;
      const updated = { ...prev, ...patch };
      sessionStorage.setItem('clinicUser', JSON.stringify(updated));
      return updated;
    });
  }, []);

  return (
    <AuthContext.Provider
      value={{
        token,
        user,
        role: user?.role || null,
        isAuthenticated: Boolean(token && user),
        login,
        logout,
        updateUser
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
