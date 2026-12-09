function vibrate(pattern) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // ignore unsupported environments
  }
}

export const haptics = {
  tap: () => vibrate(12),
  lock: () => vibrate(24),
  success: () => vibrate([25, 35, 55]),
  steal: () => vibrate([35, 30, 35, 30, 70]),
  miss: () => vibrate([55, 35, 55]),
  token: () => vibrate([15, 25, 25]),
};
