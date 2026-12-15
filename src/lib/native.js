export const DEFAULT_PRODUCTION_SERVER_URL = 'https://hitline-yzkp.onrender.com';

export function isNativePlatform() {
  if (typeof window === 'undefined') return false;
  try {
    if (window.Capacitor?.isNativePlatform?.()) return true;
  } catch {
    // ignore
  }
  const proto = window.location?.protocol || '';
  return proto === 'capacitor:' || proto === 'ionic:';
}

export function getNativePlatform() {
  if (typeof window === 'undefined') return 'web';
  try {
    const platform = window.Capacitor?.getPlatform?.();
    if (platform === 'android' || platform === 'ios') return platform;
  } catch {
    // ignore
  }
  return isNativePlatform() ? 'ios' : 'web';
}

/**
 * Subscribe to foreground/background lifecycle across Capacitor native and mobile browsers.
 * Returns a cleanup function.
 */
export function onAppStateChange(callback) {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }

  let disposed = false;
  let lastActive = document.visibilityState !== 'hidden';
  let capHandle = null;

  const notify = (isActive) => {
    if (disposed || isActive === lastActive) return;
    lastActive = isActive;
    callback({ isActive });
  };

  const handleVisibility = () => {
    notify(document.visibilityState !== 'hidden');
  };
  const handlePageHide = () => notify(false);
  const handlePageShow = () => notify(true);

  document.addEventListener('visibilitychange', handleVisibility);
  window.addEventListener('pagehide', handlePageHide);
  window.addEventListener('pageshow', handlePageShow);

  try {
    const appPlugin = window.Capacitor?.Plugins?.App;
    if (appPlugin && typeof appPlugin.addListener === 'function') {
      const maybePromise = appPlugin.addListener('appStateChange', (state) => {
        notify(Boolean(state?.isActive));
      });
      if (maybePromise && typeof maybePromise.then === 'function') {
        maybePromise
          .then((handle) => {
            if (disposed) {
              handle?.remove?.();
            } else {
              capHandle = handle;
            }
          })
          .catch(() => {});
      } else {
        capHandle = maybePromise;
      }
    }
  } catch {
    // ignore when Capacitor App plugin is not installed
  }

  return () => {
    disposed = true;
    document.removeEventListener('visibilitychange', handleVisibility);
    window.removeEventListener('pagehide', handlePageHide);
    window.removeEventListener('pageshow', handlePageShow);
    try {
      capHandle?.remove?.();
    } catch {
      // ignore
    }
  };
}

/**
 * Subscribe to Android hardware/gesture back button via Capacitor App plugin.
 * Returns a cleanup function.
 */
export function onNativeBackButton(callback) {
  if (typeof window === 'undefined') return () => {};
  let disposed = false;
  let capHandle = null;

  try {
    const appPlugin = window.Capacitor?.Plugins?.App;
    if (appPlugin && typeof appPlugin.addListener === 'function') {
      const maybePromise = appPlugin.addListener('backButton', (event) => {
        if (!disposed) callback(event || {});
      });
      if (maybePromise && typeof maybePromise.then === 'function') {
        maybePromise
          .then((handle) => {
            if (disposed) {
              handle?.remove?.();
            } else {
              capHandle = handle;
            }
          })
          .catch(() => {});
      } else {
        capHandle = maybePromise;
      }
    }
  } catch {
    // ignore
  }

  return () => {
    disposed = true;
    try {
      capHandle?.remove?.();
    } catch {
      // ignore
    }
  };
}

export function exitOrMinimizeApp() {
  if (typeof window === 'undefined') return;
  try {
    const appPlugin = window.Capacitor?.Plugins?.App;
    if (appPlugin && typeof appPlugin.minimizeApp === 'function') {
      appPlugin.minimizeApp();
      return;
    }
    if (appPlugin && typeof appPlugin.exitApp === 'function') {
      appPlugin.exitApp();
    }
  } catch {
    // ignore
  }
}
