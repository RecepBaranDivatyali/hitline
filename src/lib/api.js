import { DEFAULT_PRODUCTION_SERVER_URL, isNativePlatform } from './native.js';

export function getServerUrl() {
  try {
    const custom = localStorage.getItem('hitline_server_url');
    if (custom) return custom.replace(/\/+$/, '');
  } catch {
    // ignore
  }
  if (typeof window !== 'undefined' && window.HITLINE_SERVER_URL) {
    return String(window.HITLINE_SERVER_URL).replace(/\/+$/, '');
  }
  if (import.meta.env?.VITE_SERVER_URL) {
    return String(import.meta.env.VITE_SERVER_URL).replace(/\/+$/, '');
  }
  if (isNativePlatform()) {
    return DEFAULT_PRODUCTION_SERVER_URL;
  }
  if (typeof window !== 'undefined' && /^https?:/.test(window.location.protocol)) {
    return window.location.origin;
  }
  return 'http://localhost:3000';
}

async function apiFetch(path, options = {}) {
  const base = getServerUrl();
  const res = await fetch(`${base}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || `HTTP ${res.status}`);
    err.code = data.error || 'HTTP_ERROR';
    throw err;
  }
  return data;
}

export function pingServer() {
  return apiFetch('/api/ping');
}

export function createRoom({ name, avatar, color }) {
  return apiFetch('/api/rooms', {
    method: 'POST',
    body: JSON.stringify({ name, avatar, color }),
  });
}

export function joinRoom({ code, name, avatar, color, playerId, token }) {
  return apiFetch(`/api/rooms/${encodeURIComponent(code)}/join`, {
    method: 'POST',
    body: JSON.stringify({ name, avatar, color, playerId, token }),
  });
}

export function updateRoomSettings({ code, playerId, token, settings }) {
  return apiFetch(`/api/rooms/${encodeURIComponent(code)}/settings`, {
    method: 'POST',
    body: JSON.stringify({ playerId, token, settings }),
  });
}

export function startRoomMatch({ code, playerId, token, recentSongIds = [] }) {
  return apiFetch(`/api/rooms/${encodeURIComponent(code)}/start`, {
    method: 'POST',
    body: JSON.stringify({ playerId, token, recentSongIds }),
  });
}

export function sendRoomAction({ code, playerId, token, type, ...rest }) {
  return apiFetch(`/api/rooms/${encodeURIComponent(code)}/action`, {
    method: 'POST',
    body: JSON.stringify({ playerId, token, type, ...rest }),
  });
}

export function subscribeRoomEvents({ code, playerId, token, onState, onError }) {
  const base = getServerUrl();
  const url = `${base}/api/rooms/${encodeURIComponent(code)}/events?playerId=${encodeURIComponent(
    playerId
  )}&token=${encodeURIComponent(token)}`;
  const es = new EventSource(url);

  es.addEventListener('state', (evt) => {
    try {
      onState(JSON.parse(evt.data));
    } catch {
      // ignore malformed
    }
  });

  es.onerror = (err) => {
    if (onError) onError(err);
  };

  return () => es.close();
}

export async function lookupItunesPreview(itunesId) {
  if (!itunesId) return null;
  try {
    const res = await fetch(`${getServerUrl()}/api/itunes-lookup?id=${encodeURIComponent(itunesId)}`);
    if (res.ok) return await res.json();
  } catch {
    // fallback directly to Apple iTunes API
  }
  const direct = await fetch(`https://itunes.apple.com/lookup?id=${encodeURIComponent(itunesId)}&entity=song`);
  if (!direct.ok) return null;
  const json = await direct.json();
  const item = Array.isArray(json.results) ? json.results.find((r) => r.previewUrl) : null;
  return item ? { previewUrl: item.previewUrl } : null;
}
