import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import AdminBridge from '../../extension/adminBridge.js';
import SubtitleConfig from '../../extension/subtitleConfig.js';

/**
 * Validates Chrome Extension Match Pattern grammar per official spec:
 * https://developer.chrome.com/docs/extensions/develop/concepts/match-patterns
 * Wildcard `*` in host is ONLY allowed as `*` alone or `*.<domain>`, NEVER mid-host like `foo-*.vercel.app`.
 */
function isValidChromeMatchPattern(pattern: string): boolean {
  if (pattern === '<all_urls>') return true;
  const match = /^(https?|ftp|\*):\/\/([^/]+)(\/.*)$/.exec(pattern);
  if (!match) return false;
  const hostWithPort = match[2];
  const hostOnly = hostWithPort.replace(/:\d+$/, '');
  if (hostOnly === '*') return true;
  if (hostOnly.startsWith('*.')) {
    const rest = hostOnly.slice(2);
    return rest.length > 0 && !rest.includes('*') && /^[a-zA-Z0-9.-]+$/.test(rest);
  }
  return !hostOnly.includes('*') && /^[a-zA-Z0-9.-]+$/.test(hostOnly);
}

function createMockWindow(origin = 'https://pulse-lab-station.vercel.app') {
  const posted: Array<{ message: unknown; targetOrigin: string }> = [];
  const listeners = new Map<string, Set<(ev: unknown) => void>>();
  return {
    location: { origin },
    posted,
    postMessage(message: unknown, targetOrigin: string) {
      posted.push({ message, targetOrigin });
    },
    addEventListener(type: string, fn: (ev: unknown) => void) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(fn);
    },
    removeEventListener(type: string, fn: (ev: unknown) => void) {
      listeners.get(type)?.delete(fn);
    },
  };
}

function createMockChrome() {
  const store: Record<string, unknown> = {};
  const changeListeners = new Set<
    (changes: Record<string, { newValue: unknown }>, area: string) => void
  >();
  const setSpy = vi.fn((items: Record<string, unknown>, cb?: () => void) => {
    const changes: Record<string, { newValue: unknown }> = {};
    Object.entries(items).forEach(([k, v]) => {
      store[k] = v;
      changes[k] = { newValue: v };
    });
    cb?.();
    changeListeners.forEach((fn) => fn(changes, 'local'));
  });
  return {
    store,
    setSpy,
    runtime: { getManifest: () => ({ version: '1.3.1' }) },
    storage: {
      local: {
        get: (defaults: Record<string, unknown>, cb: (res: Record<string, unknown>) => void) => {
          const out: Record<string, unknown> = {};
          Object.keys(defaults).forEach((k) => {
            out[k] = k in store ? store[k] : defaults[k];
          });
          cb(out);
        },
        set: setSpy,
      },
      onChanged: {
        addListener: (fn: (changes: Record<string, { newValue: unknown }>, area: string) => void) =>
          changeListeners.add(fn),
        removeListener: (
          fn: (changes: Record<string, { newValue: unknown }>, area: string) => void
        ) => changeListeners.delete(fn),
      },
    },
    triggerExternalStorageUpdate(key: string, value: unknown) {
      store[key] = value;
      changeListeners.forEach((fn) => fn({ [key]: { newValue: value } }, 'local'));
    },
  };
}

describe('extension/adminBridge.js (Option A Live Config Sync)', () => {
  it('enforces valid Chrome MV3 match patterns across extension/manifest.json', () => {
    // Guard against mid-host wildcard regression (invalid in Chrome MV3)
    expect(isValidChromeMatchPattern('https://pulse-lab-station-*.vercel.app/*')).toBe(false);
    expect(isValidChromeMatchPattern('https://pulse-lab-station.vercel.app/*')).toBe(true);
    expect(isValidChromeMatchPattern('https://*.hf.co/*')).toBe(true);

    const manifestPath = resolve(process.cwd(), 'extension/manifest.json');
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as {
      host_permissions?: string[];
      content_scripts?: Array<{ matches?: string[] }>;
      web_accessible_resources?: Array<{ matches?: string[] }>;
    };

    const allPatterns: string[] = [
      ...(manifest.host_permissions || []),
      ...(manifest.content_scripts || []).flatMap((cs) => cs.matches || []),
      ...(manifest.web_accessible_resources || []).flatMap((war) => war.matches || []),
    ];

    expect(allPatterns.length).toBeGreaterThan(0);
    for (const pattern of allPatterns) {
      expect(isValidChromeMatchPattern(pattern), `Invalid Chrome match pattern: ${pattern}`).toBe(
        true
      );
    }
  });

  it('rejects untrusted origins, wrong sources, and invalid payloads', () => {
    const win = createMockWindow('https://pulse-lab-station.vercel.app');
    const chromeApi = createMockChrome();
    const bridge = AdminBridge.createAdminBridge({ win, chromeApi, configMod: SubtitleConfig });

    // Untrusted origin (including spoofed Vercel app)
    expect(
      AdminBridge.isAllowedOrigin('https://pulse-lab-station-git-feat-hold-abc.vercel.app')
    ).toBe(true);
    expect(AdminBridge.isAllowedOrigin('https://evil-pulse-lab-station.vercel.app')).toBe(false);
    bridge.handleWindowMessage({
      source: win,
      origin: 'https://evil.example.com',
      data: { channel: AdminBridge.CHANNEL, type: 'SHYS_ADMIN_SYNC_CONFIG', config: {} },
    });
    // Wrong window source (e.g. iframe)
    bridge.handleWindowMessage({
      source: {},
      origin: 'https://pulse-lab-station.vercel.app',
      data: { channel: AdminBridge.CHANNEL, type: 'SHYS_ADMIN_SYNC_CONFIG', config: {} },
    });
    expect(chromeApi.setSpy).not.toHaveBeenCalled();

    // Invalid config payload returns error ack without writing storage
    bridge.handleWindowMessage({
      source: win,
      origin: 'https://pulse-lab-station.vercel.app',
      data: { channel: AdminBridge.CHANNEL, type: 'SHYS_ADMIN_SYNC_CONFIG', config: 'bad' },
    });
    expect(chromeApi.setSpy).not.toHaveBeenCalled();
    expect(win.posted[win.posted.length - 1].message).toMatchObject({
      type: 'SHYS_EXT_SYNC_ACK',
      ok: false,
    });
  });

  it('sanitizes incoming config, writes to chrome.storage.local, prevents echo loops, and relays Side Panel updates back', () => {
    const win = createMockWindow('https://pulse-lab-station.vercel.app');
    const chromeApi = createMockChrome();
    const bridge = AdminBridge.createAdminBridge({ win, chromeApi, configMod: SubtitleConfig });
    bridge.attach();

    // Attach announces readiness
    expect(win.posted[0].message).toMatchObject({
      channel: AdminBridge.CHANNEL,
      type: 'SHYS_EXT_BRIDGE_READY',
      version: '1.3.1',
    });

    // Sync config with out-of-range values -> must be clamped via Shared Core sanitizeConfig
    const rawCfg = SubtitleConfig.cloneDefaultConfig();
    rawCfg.typography.letterSpacingPx = 999; // max 24
    rawCfg.animation.playbackMode = 'continuous';

    bridge.handleWindowMessage({
      source: win,
      origin: 'https://pulse-lab-station.vercel.app',
      data: { channel: AdminBridge.CHANNEL, type: 'SHYS_ADMIN_SYNC_CONFIG', config: rawCfg },
    });

    expect(chromeApi.setSpy).toHaveBeenCalledTimes(1);
    const saved = chromeApi.store[SubtitleConfig.STORAGE_KEYS.activeConfig] as ReturnType<
      typeof SubtitleConfig.cloneDefaultConfig
    >;
    expect(saved.typography.letterSpacingPx).toBe(24);
    expect(saved.animation.playbackMode).toBe('continuous');

    // Echo loop guard: storage.onChanged from our own write must NOT post SHYS_EXT_CONFIG_UPDATED back
    const updatedEventsBefore = win.posted.filter(
      (p) => (p.message as { type?: string }).type === 'SHYS_EXT_CONFIG_UPDATED'
    );
    expect(updatedEventsBefore).toHaveLength(0);

    // Sending identical config again must skip redundant storage.set
    bridge.handleWindowMessage({
      source: win,
      origin: 'https://pulse-lab-station.vercel.app',
      data: { channel: AdminBridge.CHANNEL, type: 'SHYS_ADMIN_SYNC_CONFIG', config: saved },
    });
    expect(chromeApi.setSpy).toHaveBeenCalledTimes(1);

    // External update (e.g. from Side Panel) MUST relay SHYS_EXT_CONFIG_UPDATED to Web Admin
    const fromSidePanel = SubtitleConfig.cloneDefaultConfig();
    fromSidePanel.stroke.widthScalePct = 55;
    chromeApi.triggerExternalStorageUpdate(SubtitleConfig.STORAGE_KEYS.activeConfig, fromSidePanel);

    const updatedEventsAfter = win.posted.filter(
      (p) => (p.message as { type?: string }).type === 'SHYS_EXT_CONFIG_UPDATED'
    );
    expect(updatedEventsAfter).toHaveLength(1);
    expect(
      (updatedEventsAfter[0].message as { config: { stroke: { widthScalePct: number } } }).config
        .stroke.widthScalePct
    ).toBe(55);
  });
});
