(function (globalScope) {
  'use strict';

  const ALLOWED_ORIGINS = Object.freeze([
    'https://pulse-lab-station.vercel.app',
    'http://localhost:5173',
    'http://localhost:4173',
    'http://127.0.0.1:4173',
  ]);

  const VERCEL_PREVIEW_ORIGIN_RE = /^https:\/\/pulse-lab-station-[a-z0-9-]+\.vercel\.app$/;
  const CHANNEL = 'shys-admin-bridge-v1';

  function isAllowedOrigin(origin) {
    if (typeof origin !== 'string') return false;
    return ALLOWED_ORIGINS.includes(origin) || VERCEL_PREVIEW_ORIGIN_RE.test(origin);
  }

  function createAdminBridge(deps) {
    const win = deps.win;
    const chromeApi = deps.chromeApi;
    const configMod = deps.configMod;
    const configKey = configMod?.STORAGE_KEYS?.activeConfig || 'shysSubtitleConfig';
    const version = chromeApi?.runtime?.getManifest?.()?.version || '1.3.2';

    let lastSyncedJson = '';

    function postToPage(type, payload) {
      if (!win || typeof win.postMessage !== 'function') return;
      const targetOrigin = win.location?.origin;
      if (!isAllowedOrigin(targetOrigin)) return;
      win.postMessage({ channel: CHANNEL, type, ...payload }, targetOrigin);
    }

    function sendBridgeReady() {
      if (!chromeApi?.storage?.local?.get) {
        postToPage('SHYS_EXT_BRIDGE_READY', { version, config: null });
        return;
      }
      chromeApi.storage.local.get({ [configKey]: null }, (res) => {
        const sanitized = configMod ? configMod.sanitizeConfig(res[configKey]) : res[configKey];
        if (sanitized) {
          lastSyncedJson = JSON.stringify(sanitized);
        }
        postToPage('SHYS_EXT_BRIDGE_READY', { version, config: sanitized || null });
      });
    }

    function handleWindowMessage(event) {
      if (!event || event.source !== win) return;
      if (!isAllowedOrigin(event.origin)) return;
      const data = event.data;
      if (!data || typeof data !== 'object' || data.channel !== CHANNEL) return;

      if (data.type === 'SHYS_ADMIN_PING') {
        sendBridgeReady();
        return;
      }

      if (data.type === 'SHYS_ADMIN_SYNC_CONFIG') {
        if (!data.config || typeof data.config !== 'object' || Array.isArray(data.config)) {
          postToPage('SHYS_EXT_SYNC_ACK', { ok: false, error: 'INVALID_CONFIG_PAYLOAD' });
          return;
        }
        const sanitized = configMod ? configMod.sanitizeConfig(data.config) : data.config;
        const serialized = JSON.stringify(sanitized);
        if (serialized === lastSyncedJson) {
          postToPage('SHYS_EXT_SYNC_ACK', { ok: true, skipped: true });
          return;
        }
        lastSyncedJson = serialized;
        if (chromeApi?.storage?.local?.set) {
          chromeApi.storage.local.set({ [configKey]: sanitized }, () => {
            postToPage('SHYS_EXT_SYNC_ACK', { ok: true, version });
          });
        } else {
          postToPage('SHYS_EXT_SYNC_ACK', { ok: false, error: 'STORAGE_UNAVAILABLE' });
        }
      }
    }

    function handleStorageChanged(changes, areaName) {
      if (areaName && areaName !== 'local') return;
      if (!changes || !changes[configKey]) return;
      const sanitized = configMod
        ? configMod.sanitizeConfig(changes[configKey].newValue)
        : changes[configKey].newValue;
      const serialized = JSON.stringify(sanitized);
      if (serialized === lastSyncedJson) return;
      lastSyncedJson = serialized;
      postToPage('SHYS_EXT_CONFIG_UPDATED', { config: sanitized, version });
    }

    function attach() {
      if (!win || !isAllowedOrigin(win.location?.origin)) return false;
      win.addEventListener('message', handleWindowMessage);
      chromeApi?.storage?.onChanged?.addListener(handleStorageChanged);
      sendBridgeReady();
      return true;
    }

    function detach() {
      win?.removeEventListener?.('message', handleWindowMessage);
      chromeApi?.storage?.onChanged?.removeListener?.(handleStorageChanged);
    }

    return {
      attach,
      detach,
      handleWindowMessage,
      handleStorageChanged,
      getLastSyncedJson: () => lastSyncedJson,
    };
  }

  const api = {
    ALLOWED_ORIGINS,
    CHANNEL,
    isAllowedOrigin,
    createAdminBridge,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  globalScope.ShysAdminBridge = api;

  if (typeof window !== 'undefined' && globalScope.chrome?.runtime?.id) {
    const bridge = createAdminBridge({
      win: window,
      chromeApi: globalScope.chrome,
      configMod: globalScope.ShysSubtitleConfig,
    });
    bridge.attach();
  }
})(typeof globalThis !== 'undefined' ? globalThis : self);
