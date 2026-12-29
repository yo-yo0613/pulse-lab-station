(function (globalScope) {
  'use strict';

  const SCHEMA_VERSION = 1;
  const EXPORT_FORMAT = 'shys-subtitle-config';
  const STORAGE_KEYS = {
    activeConfig: 'shysSubtitleConfig',
    presets: 'shysSubtitlePresets',
  };

  const FONT_FAMILY_OPTIONS = [
    {
      label: '預設黑體（Noto Sans TC）',
      value: '"Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif',
    },
    {
      label: '微軟正黑體（Microsoft JhengHei）',
      value: '"Microsoft JhengHei", "Noto Sans TC", sans-serif',
    },
    {
      label: '蘋方繁體（PingFang TC）',
      value: '"PingFang TC", "Noto Sans TC", sans-serif',
    },
    {
      label: '圓體風格（Yuan / Rounded）',
      value: '"GenJyuuGothic", "PingFang TC", "Microsoft JhengHei", ui-rounded, sans-serif',
    },
    {
      label: '明體 / 襯線（Noto Serif TC）',
      value: '"Noto Serif TC", "PMingLiU", "Songti TC", serif',
    },
    {
      label: '等寬科技感（Monospace）',
      value: '"JetBrains Mono", "Consolas", "Noto Sans TC", monospace',
    },
  ];

  const PRIMARY_EFFECT_VALUES = ['auto', 'spiky', 'ripple', 'bulge'];

  const DEFAULT_SUBTITLE_CONFIG = Object.freeze({
    schemaVersion: SCHEMA_VERSION,
    typography: Object.freeze({
      fontFamily: FONT_FAMILY_OPTIONS[0].value,
      fontScalePct: 100,
      fontWeight: 600,
      color: '#FFFFFF',
      letterSpacingPx: 6,
      lineHeight: 1.25,
      positionBottomPct: 9,
      opacityPct: 100,
    }),
    stroke: Object.freeze({
      enabled: true,
      color: '#000000',
      widthScalePct: 100,
    }),
    shadow: Object.freeze({
      enabled: true,
      color: '#000000',
      intensityPct: 85,
      blurPx: 6,
      offsetXPx: 0,
      offsetYPx: 3,
    }),
    animation: Object.freeze({
      enabled: true,
      primaryEffect: 'auto',
      effects: Object.freeze({
        spiky: true,
        ripple: true,
        bulge: true,
      }),
      speedPct: 100,
      durationMs: 565,
      intensityPct: 100,
      scalePct: 135,
      sensitivity: 1.15,
      triggerThreshold: 1.45,
      audioOffsetMs: -80,
    }),
  });

  // 單一真實來源（Single Source of Truth）：同時驅動 sanitizeConfig 與 Side Panel 滑桿／數字框上下限
  const FIELD_BOUNDS = Object.freeze({
    'typography.fontScalePct': { min: 60, max: 180, step: 5 },
    'typography.fontWeight': { min: 400, max: 900, step: 100 },
    'typography.letterSpacingPx': { min: -4, max: 24, step: 1 },
    'typography.lineHeight': { min: 1.0, max: 2.0, step: 0.05 },
    'typography.positionBottomPct': { min: 4, max: 45, step: 1 },
    'typography.opacityPct': { min: 20, max: 100, step: 5 },
    'stroke.widthScalePct': { min: 0, max: 200, step: 5 },
    'shadow.intensityPct': { min: 0, max: 100, step: 5 },
    'shadow.blurPx': { min: 0, max: 24, step: 1 },
    'shadow.offsetXPx': { min: -16, max: 16, step: 1 },
    'shadow.offsetYPx': { min: -16, max: 16, step: 1 },
    'animation.speedPct': { min: 30, max: 200, step: 5 },
    'animation.durationMs': { min: 150, max: 1200, step: 15 },
    'animation.intensityPct': { min: 20, max: 200, step: 5 },
    'animation.scalePct': { min: 100, max: 200, step: 5 },
    'animation.sensitivity': { min: 0.5, max: 2.2, step: 0.05 },
    'animation.triggerThreshold': { min: 1.05, max: 2.2, step: 0.05 },
    'animation.audioOffsetMs': { min: -500, max: 500, step: 10 },
  });

  function getBoundForPath(path) {
    return FIELD_BOUNDS[path] || null;
  }

  function clampNumber(val, min, max, fallback) {
    const num = typeof val === 'string' && val.trim() !== '' ? Number(val) : val;
    if (typeof num !== 'number' || !Number.isFinite(num)) return fallback;
    return Math.max(min, Math.min(max, num));
  }

  function clampField(val, path, fallback, decimals) {
    const b = FIELD_BOUNDS[path];
    if (!b) return fallback;
    const clamped = clampNumber(val, b.min, b.max, fallback);
    if (decimals === 0) return Math.round(clamped);
    const factor = Math.pow(10, decimals);
    return Math.round(clamped * factor) / factor;
  }

  function sanitizeHexColor(val, fallback) {
    if (typeof val !== 'string') return fallback;
    const trimmed = val.trim();
    if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toUpperCase();
    if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
      return `#${trimmed[1]}${trimmed[1]}${trimmed[2]}${trimmed[2]}${trimmed[3]}${trimmed[3]}`.toUpperCase();
    }
    return fallback;
  }

  function hexToRgb(hex) {
    const safe = sanitizeHexColor(hex, '#FFFFFF');
    return {
      r: parseInt(safe.slice(1, 3), 16),
      g: parseInt(safe.slice(3, 5), 16),
      b: parseInt(safe.slice(5, 7), 16),
    };
  }

  function sanitizeFontFamily(val) {
    if (typeof val !== 'string') return DEFAULT_SUBTITLE_CONFIG.typography.fontFamily;
    const cleaned = val.replace(/[;{}<>]/g, '').trim();
    return cleaned && cleaned.length <= 160 ? cleaned : DEFAULT_SUBTITLE_CONFIG.typography.fontFamily;
  }

  function cloneDefaultConfig() {
    return {
      schemaVersion: SCHEMA_VERSION,
      typography: { ...DEFAULT_SUBTITLE_CONFIG.typography },
      stroke: { ...DEFAULT_SUBTITLE_CONFIG.stroke },
      shadow: { ...DEFAULT_SUBTITLE_CONFIG.shadow },
      animation: {
        ...DEFAULT_SUBTITLE_CONFIG.animation,
        effects: { ...DEFAULT_SUBTITLE_CONFIG.animation.effects },
      },
    };
  }

  function sanitizeConfig(raw) {
    const def = DEFAULT_SUBTITLE_CONFIG;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return cloneDefaultConfig();
    }

    const t = raw.typography && typeof raw.typography === 'object' ? raw.typography : {};
    const s = raw.stroke && typeof raw.stroke === 'object' ? raw.stroke : {};
    const sh = raw.shadow && typeof raw.shadow === 'object' ? raw.shadow : {};
    const a = raw.animation && typeof raw.animation === 'object' ? raw.animation : {};
    const fx = a.effects && typeof a.effects === 'object' ? a.effects : {};

    const snappedWeight = Math.round(clampField(t.fontWeight, 'typography.fontWeight', def.typography.fontWeight, 0) / 100) * 100;

    return {
      schemaVersion: SCHEMA_VERSION,
      typography: {
        fontFamily: sanitizeFontFamily(t.fontFamily),
        fontScalePct: clampField(t.fontScalePct, 'typography.fontScalePct', def.typography.fontScalePct, 0),
        fontWeight: clampNumber(snappedWeight, 400, 900, def.typography.fontWeight),
        color: sanitizeHexColor(t.color, def.typography.color),
        letterSpacingPx: clampField(t.letterSpacingPx, 'typography.letterSpacingPx', def.typography.letterSpacingPx, 1),
        lineHeight: clampField(t.lineHeight, 'typography.lineHeight', def.typography.lineHeight, 2),
        positionBottomPct: clampField(t.positionBottomPct, 'typography.positionBottomPct', def.typography.positionBottomPct, 1),
        opacityPct: clampField(t.opacityPct, 'typography.opacityPct', def.typography.opacityPct, 0),
      },
      stroke: {
        enabled: typeof s.enabled === 'boolean' ? s.enabled : def.stroke.enabled,
        color: sanitizeHexColor(s.color, def.stroke.color),
        widthScalePct: clampField(s.widthScalePct, 'stroke.widthScalePct', def.stroke.widthScalePct, 0),
      },
      shadow: {
        enabled: typeof sh.enabled === 'boolean' ? sh.enabled : def.shadow.enabled,
        color: sanitizeHexColor(sh.color, def.shadow.color),
        intensityPct: clampField(sh.intensityPct, 'shadow.intensityPct', def.shadow.intensityPct, 0),
        blurPx: clampField(sh.blurPx, 'shadow.blurPx', def.shadow.blurPx, 1),
        offsetXPx: clampField(sh.offsetXPx, 'shadow.offsetXPx', def.shadow.offsetXPx, 1),
        offsetYPx: clampField(sh.offsetYPx, 'shadow.offsetYPx', def.shadow.offsetYPx, 1),
      },
      animation: {
        enabled: typeof a.enabled === 'boolean' ? a.enabled : def.animation.enabled,
        primaryEffect: PRIMARY_EFFECT_VALUES.includes(a.primaryEffect) ? a.primaryEffect : def.animation.primaryEffect,
        effects: {
          spiky: typeof fx.spiky === 'boolean' ? fx.spiky : def.animation.effects.spiky,
          ripple: typeof fx.ripple === 'boolean' ? fx.ripple : def.animation.effects.ripple,
          bulge: typeof fx.bulge === 'boolean' ? fx.bulge : def.animation.effects.bulge,
        },
        speedPct: clampField(a.speedPct, 'animation.speedPct', def.animation.speedPct, 0),
        durationMs: clampField(a.durationMs, 'animation.durationMs', def.animation.durationMs, 0),
        intensityPct: clampField(a.intensityPct, 'animation.intensityPct', def.animation.intensityPct, 0),
        scalePct: clampField(a.scalePct, 'animation.scalePct', def.animation.scalePct, 0),
        sensitivity: clampField(a.sensitivity, 'animation.sensitivity', def.animation.sensitivity, 2),
        triggerThreshold: clampField(a.triggerThreshold, 'animation.triggerThreshold', def.animation.triggerThreshold, 2),
        audioOffsetMs: clampField(a.audioOffsetMs, 'animation.audioOffsetMs', def.animation.audioOffsetMs, 0),
      },
    };
  }

  function computeSpikeTiming(durationMs) {
    const total = clampField(durationMs, 'animation.durationMs', DEFAULT_SUBTITLE_CONFIG.animation.durationMs, 0);
    const ratio = total / 565;
    return {
      attackMs: Math.max(15, Math.round(65 * ratio)),
      holdMs: Math.max(30, Math.round(240 * ratio)),
      releaseMs: Math.max(30, Math.round(260 * ratio)),
    };
  }

  function exportConfigJson(config, presetName) {
    return JSON.stringify(
      {
        format: EXPORT_FORMAT,
        schemaVersion: SCHEMA_VERSION,
        name: typeof presetName === 'string' && presetName.trim() ? presetName.trim().slice(0, 48) : '自訂設定',
        exportedAt: new Date().toISOString(),
        config: sanitizeConfig(config),
      },
      null,
      2
    );
  }

  function importConfigJson(jsonText) {
    if (typeof jsonText !== 'string' || !jsonText.trim()) {
      return { ok: false, error: '匯入內容是空的，請貼上或選擇有效的 JSON 設定檔。' };
    }
    let parsed;
    try {
      parsed = JSON.parse(jsonText);
    } catch {
      return { ok: false, error: 'JSON 格式錯誤，請確認檔案未損毀或有漏括號。' };
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: '設定檔結構不正確，必須為 JSON 物件。' };
    }

    const version =
      typeof parsed.schemaVersion === 'number'
        ? parsed.schemaVersion
        : typeof parsed.config?.schemaVersion === 'number'
          ? parsed.config.schemaVersion
          : SCHEMA_VERSION;

    if (!Number.isInteger(version) || version < 1 || version > SCHEMA_VERSION) {
      return { ok: false, error: `不支援的設定檔版本（v${String(version)}），目前外掛支援至 v${SCHEMA_VERSION}。` };
    }
    if (parsed.format && parsed.format !== EXPORT_FORMAT) {
      return { ok: false, error: '這不是 SHYS 字幕設定檔（format 欄位不符）。' };
    }

    const candidate = parsed.config && typeof parsed.config === 'object' ? parsed.config : parsed;
    if (!candidate.typography && !candidate.stroke && !candidate.shadow && !candidate.animation) {
      return { ok: false, error: '找不到任何字幕設定欄位（typography / stroke / shadow / animation）。' };
    }

    return {
      ok: true,
      name: typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.trim().slice(0, 48) : '匯入的設定',
      config: sanitizeConfig(candidate),
    };
  }

  function sanitizePresets(rawList) {
    if (!Array.isArray(rawList)) return [];
    const seen = new Set();
    const result = [];
    for (let i = 0; i < rawList.length && result.length < 30; i++) {
      const item = rawList[i];
      if (!item || typeof item !== 'object') continue;
      const id = typeof item.id === 'string' && item.id.trim() ? item.id.trim().slice(0, 64) : `preset-${i + 1}`;
      if (seen.has(id)) continue;
      seen.add(id);
      result.push({
        id,
        name: typeof item.name === 'string' && item.name.trim() ? item.name.trim().slice(0, 48) : `預設組合 ${i + 1}`,
        updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : new Date().toISOString(),
        config: sanitizeConfig(item.config),
      });
    }
    return result;
  }

  function upsertPreset(list, name, config) {
    const cleanName = typeof name === 'string' ? name.trim().slice(0, 48) : '';
    if (!cleanName) {
      return { ok: false, error: '請輸入預設組合名稱。', presets: sanitizePresets(list) };
    }
    const existing = sanitizePresets(list);
    const safeConfig = sanitizeConfig(config);
    const nowIso = new Date().toISOString();
    const matchIdx = existing.findIndex((p) => p.name === cleanName);

    if (matchIdx >= 0) {
      const updated = existing.slice();
      updated[matchIdx] = { ...updated[matchIdx], updatedAt: nowIso, config: safeConfig };
      return { ok: true, preset: updated[matchIdx], presets: updated };
    }

    const newPreset = {
      id: `preset-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      updatedAt: nowIso,
      config: safeConfig,
    };
    return { ok: true, preset: newPreset, presets: [...existing, newPreset].slice(-30) };
  }

  function deletePreset(list, id) {
    return sanitizePresets(list).filter((p) => p.id !== id);
  }

  function storageGet(storageArea, key, fallback) {
    const area = storageArea || globalScope.chrome?.storage?.local;
    if (!area || typeof area.get !== 'function') return Promise.resolve(fallback);
    return new Promise((resolve) => {
      try {
        area.get({ [key]: fallback }, (res) => resolve(res ? res[key] : fallback));
      } catch {
        resolve(fallback);
      }
    });
  }

  function storageSet(storageArea, key, value) {
    const area = storageArea || globalScope.chrome?.storage?.local;
    if (!area || typeof area.set !== 'function') return Promise.resolve(value);
    return new Promise((resolve) => {
      try {
        area.set({ [key]: value }, () => resolve(value));
      } catch {
        resolve(value);
      }
    });
  }

  function loadActiveConfig(storageArea) {
    return storageGet(storageArea, STORAGE_KEYS.activeConfig, null).then(sanitizeConfig);
  }

  function saveActiveConfig(storageArea, config) {
    return storageSet(storageArea, STORAGE_KEYS.activeConfig, sanitizeConfig(config));
  }

  function loadPresets(storageArea) {
    return storageGet(storageArea, STORAGE_KEYS.presets, []).then(sanitizePresets);
  }

  function savePresets(storageArea, list) {
    return storageSet(storageArea, STORAGE_KEYS.presets, sanitizePresets(list));
  }

  const api = {
    SCHEMA_VERSION,
    EXPORT_FORMAT,
    STORAGE_KEYS,
    FONT_FAMILY_OPTIONS,
    FIELD_BOUNDS,
    DEFAULT_SUBTITLE_CONFIG,
    getBoundForPath,
    cloneDefaultConfig,
    sanitizeHexColor,
    hexToRgb,
    sanitizeConfig,
    computeSpikeTiming,
    exportConfigJson,
    importConfigJson,
    sanitizePresets,
    upsertPreset,
    deletePreset,
    loadActiveConfig,
    saveActiveConfig,
    loadPresets,
    savePresets,
  };

  globalScope.ShysSubtitleConfig = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
