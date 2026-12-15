import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PRODUCTION_SERVER_URL,
  exitOrMinimizeApp,
  getNativePlatform,
  isNativePlatform,
  onAppStateChange,
  onNativeBackButton,
} from '../src/lib/native.js';
import { getServerUrl } from '../src/lib/api.js';

function withMockGlobals(overrides, fn) {
  const prevWindow = globalThis.window;
  const prevDocument = globalThis.document;
  const prevLocalStorage = globalThis.localStorage;
  try {
    if ('window' in overrides) globalThis.window = overrides.window;
    if ('document' in overrides) globalThis.document = overrides.document;
    if ('localStorage' in overrides) globalThis.localStorage = overrides.localStorage;
    return fn();
  } finally {
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
    if (prevDocument === undefined) delete globalThis.document;
    else globalThis.document = prevDocument;
    if (prevLocalStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prevLocalStorage;
  }
}

test('getServerUrl uses production Render URL inside Capacitor Android WebView (https://localhost)', () => {
  withMockGlobals(
    {
      window: {
        location: { protocol: 'https:', origin: 'https://localhost' },
        Capacitor: {
          isNativePlatform: () => true,
          getPlatform: () => 'android',
        },
      },
      localStorage: { getItem: () => null },
    },
    () => {
      assert.equal(isNativePlatform(), true);
      assert.equal(getNativePlatform(), 'android');
      assert.equal(getServerUrl(), DEFAULT_PRODUCTION_SERVER_URL);
    }
  );
});

test('getServerUrl uses production Render URL inside Capacitor iOS WebView (capacitor://localhost)', () => {
  withMockGlobals(
    {
      window: {
        location: { protocol: 'capacitor:', origin: 'capacitor://localhost' },
      },
      localStorage: { getItem: () => null },
    },
    () => {
      assert.equal(isNativePlatform(), true);
      assert.equal(getServerUrl(), DEFAULT_PRODUCTION_SERVER_URL);
    }
  );
});

test('getServerUrl uses window.location.origin on standard web browsers', () => {
  withMockGlobals(
    {
      window: {
        location: { protocol: 'https:', origin: 'https://example.com' },
      },
      localStorage: { getItem: () => null },
    },
    () => {
      assert.equal(isNativePlatform(), false);
      assert.equal(getNativePlatform(), 'web');
      assert.equal(getServerUrl(), 'https://example.com');
    }
  );
});

test('onNativeBackButton and exitOrMinimizeApp bridge Capacitor App plugin cleanly', () => {
  let backListener = null;
  let removed = false;
  let minimized = false;

  withMockGlobals(
    {
      window: {
        Capacitor: {
          isNativePlatform: () => true,
          Plugins: {
            App: {
              addListener: (event, cb) => {
                if (event === 'backButton') backListener = cb;
                return { remove: () => { removed = true; } };
              },
              minimizeApp: () => {
                minimized = true;
              },
            },
          },
        },
      },
    },
    () => {
      let called = 0;
      const cleanup = onNativeBackButton(() => {
        called += 1;
      });
      assert.equal(typeof backListener, 'function');
      backListener({ canGoBack: false });
      assert.equal(called, 1);
      cleanup();
      assert.equal(removed, true);

      exitOrMinimizeApp();
      assert.equal(minimized, true);
    }
  );
});

test('onAppStateChange deduplicates foreground/background transitions', () => {
  const docListeners = {};
  const winListeners = {};
  let visibility = 'visible';

  withMockGlobals(
    {
      document: {
        get visibilityState() {
          return visibility;
        },
        addEventListener: (ev, cb) => { docListeners[ev] = cb; },
        removeEventListener: (ev) => { delete docListeners[ev]; },
      },
      window: {
        addEventListener: (ev, cb) => { winListeners[ev] = cb; },
        removeEventListener: (ev) => { delete winListeners[ev]; },
      },
    },
    () => {
      const states = [];
      const cleanup = onAppStateChange(({ isActive }) => states.push(isActive));

      visibility = 'hidden';
      docListeners.visibilitychange();
      winListeners.pagehide(); // duplicate false should be ignored
      visibility = 'visible';
      docListeners.visibilitychange();

      assert.deepEqual(states, [false, true]);
      cleanup();
      assert.equal(docListeners.visibilitychange, undefined);
      assert.equal(winListeners.pagehide, undefined);
    }
  );
});
