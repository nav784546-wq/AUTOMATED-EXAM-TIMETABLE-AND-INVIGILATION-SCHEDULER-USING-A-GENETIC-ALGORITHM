import { auth } from '../firebase.js';

export function isLocalPreviewAutostart() {
  if (import.meta.env.PROD || typeof window === 'undefined') {
    return false;
  }
  try {
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  } catch {
    return false;
  }
}

export async function getAuthHeaders(extraHeaders = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...extraHeaders,
  };

  if (auth.currentUser) {
    try {
      const token = await auth.currentUser.getIdToken();
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
    } catch {
      // Fall back without bearer token if token refresh fails
    }
  } else if (isLocalPreviewAutostart()) {
    headers['X-Preview-Autostart'] = '1';
  }

  return headers;
}
