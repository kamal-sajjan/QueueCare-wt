const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';

/**
 * Performs an HTTP JSON request against the CueueCare Node.js backend,
 * attaching the current JWT token from sessionStorage when present.
 */
export async function apiRequest(path, options = {}) {
  const token = sessionStorage.getItem('clinicToken');
  const headers = {
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers
  };

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers
  });

  const rawBody = await response.text();
  let data = {};
  try {
    data = rawBody ? JSON.parse(rawBody) : {};
  } catch {
    data = { message: rawBody || 'Unexpected server response.' };
  }

  if (!response.ok) {
    const error = new Error(
      data.message || `Request failed (HTTP ${response.status}).`
    );
    error.status = response.status;
    throw error;
  }

  return data;
}
