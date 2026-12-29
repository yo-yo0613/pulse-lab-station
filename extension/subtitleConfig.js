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

  const FIELD_BOUNDS = Object.freeze({
    fontScalePct: { min: 60, max: 180, step: 5 },
    fontWeight: { min: 400, max: 900, step: 100 },
    letterSpacingPx: { min: -4, max: 24, step: 1 },
    lineHeight: { min: 1.0, max: 2.0, step: 0.05 },
    positionBottomPct: { min: 4, max: 45, step: 1 },
    opacityPct: { min: 20, max: 100, step: 5 },
    strokeWidthScalePct: { min: 0, max: 200, step: 5 },
    shadowIntensityPct: { min: 0, max: 100, step: 5 },
    shadowBlurPx: { min: 0, max: 24, step: 1 },
    shadowOffsetXPx: { min: -16, max: 16, step: 1 },
    shadowOffsetYPx: { min: -16, max: 16, step: 1 },
    speedPct: { min: 30, max: 200, step: 5 },
    durationMs: { min: 150, max: 1200, step: 15 },
    intensityPct: { min: 20, max: 200, step: 5 },
    scalePct: { min: 100, max: 200, step: 5 },
    sensitivity: { min: 0.5, max: 2.2, step: 0.05 },
    triggerThreshold: { min: 1.05, max: 2.2, step: 0.05 },
    audioOffsetMs: { min: -500, max: 500, step: 10 },
  });

  function clampNumber(val, min, max, fallback) {
    const num = typeof val === 'string' && val.trim() !== '' ? Number(val) : val;
    if (typeof num !== 'number' || !Number.isFinite(num)) return fallback;
    return Math.max(min, Math.min(max, num));
  }

  function roundTo(val, decimals) {
    const factor = Math.pow(10, decimals);
    return Math.round(val * factor) / factor;
  }

  function sanitizeHexColor(val, fallback) {
    if (typeof val !== 'string') return fallback;
    const trimmed = val.trim();
    if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) {
      return trimmed.toUpperCase();
    }
    if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
      const r = trimmed[1];
      const g = trimmed[2];
      const b = trimmed[3];
      return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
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
    if (!cleaned || cleaned.length > 160) return DEFAULT_SUBTITLE_CONFIG.typography.fontFamily;
    return cleaned;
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

    const rawWeight = clampNumber(
      t.fontWeight,
      FIELD_BOUNDS.fontWeight.min,
      FIELD_BOUNDS.fontWeight.max,
      def.typography.fontWeight
    );
    const snappedWeight = Math.round(rawWeight / 100) * 100;

    return {
      schemaVersion: SCHEMA_VERSION,
      typography: {
        fontFamily: sanitizeFontFamily(t.fontFamily),
        fontScalePct: Math.round(
          clampNumber(
            t.fontScalePct,
            FIELD_BOUNDS.fontScalePct.min,
            FIELD_BOUNDS.fontScalePct.max,
            def.typography.fontScalePct
          )
        ),
        fontWeight: clampNumber(snappedWeight, 400, 900, def.typography.fontWeight),
        color: sanitizeHexColor(t.color, def.typography.color),
        letterSpacingPx: roundTo(
          clampNumber(
            t.letterSpacingPx,
            FIELD_BOUNDS.letterSpacingPx.min,
            FIELD_BOUNDS.letterSpacingPx.max,
            def.typography.letterSpacingPx
          ),
          1
        ),
        lineHeight: roundTo(
          clampNumber(
            t.lineHeight,
            FIELD_BOUNDS.lineHeight.min,
            FIELD_BOUNDS.lineHeight.max,
            def.typography.lineHeight
          ),
          2
        ),
        positionBottomPct: roundTo(
          clampNumber(
            t.positionBottomPct,
            FIELD_BOUNDS.positionBottomPct.min,
            FIELD_BOUNDS.positionBottomPct.max,
            def.typography.positionBottomPct
          ),
          1
        ),
        opacityPct: Math.round(
          clampNumber(
            t.opacityPct,
            FIELD_BOUNDS.opacityPct.min,
            FIELD_BOUNDS.opacityPct.max,
            def.typography.opacityPct
          )
        ),
      },
      stroke: {
        enabled: typeof s.enabled === 'boolean' ? s.enabled : def.stroke.enabled,
        color: sanitizeHexColor(s.color, def.stroke.color),
        widthScalePct: Math.round(
          clampNumber(
            s.widthScalePct,
            FIELD_BOUNDS.strokeWidthScalePct.min,
            FIELD_BOUNDS.strokeWidthScalePct.max,
            def.stroke.widthScalePct
          )
        ),
      },
      shadow: {
        enabled: typeof sh.enabled === 'boolean' ? sh.enabled : def.shadow.enabled,
        color: sanitizeHexColor(sh.color, def.shadow.color),
        intensityPct: Math.round(
          clampNumber(
            sh.intensityPct,
            FIELD_BOUNDS.shadowIntensityPct.min,
            FIELD_BOUNDS.shadowIntensityPct.max,
            def.shadow.intensityPct
          )
        ),
        blurPx: roundTo(
          clampNumber(
            sh.blurPx,
            FIELD_BOUNDS.shadowBlurPx.min,
            FIELD_BOUNDS.shadowBlurPx.max,
            def.shadow.blurPx
          ),
          1
        ),
        offsetXPx: roundTo(
          clampNumber(
            sh.offsetXPx,
            FIELD_BOUNDS.shadowOffsetXPx.min,
            FIELD_BOUNDS.shadowOffsetXPx.max,
            def.shadow.offsetXPx
          ),
          1
        ),
        offsetYPx: roundTo(
          clampNumber(
            sh.offsetYPx,
            FIELD_BOUNDS.shadowOffsetYPx.min,
            FIELD_BOUNDS.shadowOffsetYPx.max,
            def.shadow.offsetYPx
          ),
          1
        ),
      },
      animation: {
        enabled: typeof a.enabled === 'boolean' ? a.enabled : def.animation.enabled,
        primaryEffect: PRIMARY_EFFECT_VALUES.includes(a.primaryEffect)
          ? a.primaryEffect
          : def.animation.primaryEffect,
        effects: {
          spiky: typeof fx.spiky === 'boolean' ? fx.spiky : def.animation.effects.spiky,
          ripple: typeof fx.ripple === 'boolean' ? fx.ripple : def.animation.effects.ripple,
          bulge: typeof fx.bulge === 'boolean' ? fx.bulge : def.animation.effects.bulge,
        },
        speedPct: Math.round(
          clampNumber(
            a.speedPct,
            FIELD_BOUNDS.speedPct.min,
            FIELD_BOUNDS.speedPct.max,
            def.animation.speedPct
          )
        ),
        durationMs: Math.round(
          clampNumber(
            a.durationMs,
            FIELD_BOUNDS.durationMs.min,
            FIELD_BOUNDS.durationMs.max,
            def.animation.durationMs
          )
        ),
        intensityPct: Math.round(
          clampNumber(
            a.intensityPct,
            FIELD_BOUNDS.intensityPct.min,
            FIELD_BOUNDS.intensityPct.max,
            def.animation.intensityPct
          )
        ),
        scalePct: Math.round(
          clampNumber(
            a.scalePct,
            FIELD_BOUNDS.scalePct.min,
            FIELD_BOUNDS.scalePct.max,
            def.animation.scalePct
          )
        ),
        sensitivity: roundTo(
          clampNumber(
            a.sensitivity,
            FIELD_BOUNDS.sensitivity.min,
            FIELD_BOUNDS.sensitivity.max,
            def.animation.sensitivity
          ),
          2
        ),
        triggerThreshold: roundTo(
          clampNumber(
            a.triggerThreshold,
            FIELD_BOUNDS.triggerThreshold.min,
            FIELD_BOUNDS.triggerThreshold.max,
            def.animation.triggerThreshold
          ),
          2
        ),
        audioOffsetMs: Math.round(
          clampNumber(
            a.audioOffsetMs,
            FIELD_BOUNDS.audioOffsetMs.min,
            FIELD_BOUNDS.audioOffsetMs.max,
            def.animation.audioOffsetMs
          )
        ),
      },
    };
  }

  function computeSpikeTiming(durationMs) {
    const total = clampNumber(
      durationMs,
      FIELD_BOUNDS.durationMs.min,
      FIELD_BOUNDS.durationMs.max,
      DEFAULT_SUBTITLE_CONFIG.animation.durationMs
    );
    const ratio = total / 565;
    return {
      attackMs: Math.max(15, Math.round(65 * ratio)),
      holdMs: Math.max(30, Math.round(240 * ratio)),
      releaseMs: Math.max(30, Math.round(260 * ratio)),
    };
  }

  function exportConfigJson(config, presetName) {
    const safe = sanitizeConfig(config);
    const payload = {
      format: EXPORT_FORMAT,
      schemaVersion: SCHEMA_VERSION,
      name: typeof presetName === 'string' && presetName.trim() ? presetName.trim().slice(0, 48) : '自訂設定',
      exportedAt: new Date().toISOString(),
      config: safe,
    };
    return JSON.stringify(payload, null, 2);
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
      return {
        ok: false,
        error: `不支援的設定檔版本（v${String(version)}），目前外掛支援至 v${SCHEMA_VERSION}。`,
      };
    }

    if (parsed.format && parsed.format !== EXPORT_FORMAT) {
      return { ok: false, error: '這不是 SHYS 字幕設定檔（format 欄位不符）。' };
    }

    const candidate = parsed.config && typeof parsed.config === 'object' ? parsed.config : parsed;
    const hasKnownSection =
      Boolean(candidate.typography) ||
      Boolean(candidate.stroke) ||
      Boolean(candidate.shadow) ||
      Boolean(candidate.animation);

    if (!hasKnownSection) {
      return { ok: false, error: '找不到任何字幕設定欄位（typography / stroke / shadow / animation）。' };
    }

    const sanitized = sanitizeConfig(candidate);
    const name =
      typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.trim().slice(0, 48) : '匯入的設定';

    return {
      ok: true,
      name,
      config: sanitized,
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
      const name = typeof item.name === 'string' && item.name.trim() ? item.name.trim().slice(0, 48) : `預設組合 ${i + 1}`;
      result.push({
        id,
        name,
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
      updated[matchIdx] = {
        ...updated[matchIdx],
        updatedAt: nowIso,
        config: safeConfig,
      };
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
    const existing = sanitizePresets(list);
    return existing.filter((p) => p.id !== id);
  }

  function loadActiveConfig(storageArea) {
    const area = storageArea || globalScope.chrome?.storage?.local;
    if (!area || typeof area.get !== 'function') {
      return Promise.resolve(cloneDefaultConfig());
    }
    return new Promise((resolve) => {
      try {
        area.get({ [STORAGE_KEYS.activeConfig]: null }, (res) => {
          resolve(sanitizeConfig(res ? res[STORAGE_KEYS.activeConfig] : null));
        });
      } catch {
        resolve(cloneDefaultConfig());
      }
    });
  }

  function saveActiveConfig(storageArea, config) {
    const safe = sanitizeConfig(config);
    const area = storageArea || globalScope.chrome?.storage?.local;
    if (!area || typeof area.set !== 'function') {
      return Promise.resolve(safe);
    }
    return new Promise((resolve) => {
      try {
        area.set({ [STORAGE_KEYS.activeConfig]: safe }, () => resolve(safe));
      } catch {
        resolve(safe);
      }
    });
  }

  function loadPresets(storageArea) {
    const area = storageArea || globalScope.chrome?.storage?.local;
    if (!area || typeof area.get !== 'function') {
      return Promise.resolve([]);
    }
    return new Promise((resolve) => {
      try {
        area.get({ [STORAGE_KEYS.presets]: [] }, (res) => {
          resolve(sanitizePresets(res ? res[STORAGE_KEYS.presets] : []));
        });
      } catch {
        resolve([]);
      }
    });
  }

  function savePresets(storageArea, list) {
    const safe = sanitizePresets(list);
    const area = storageArea || globalScope.chrome?.storage?.local;
    if (!area || typeof area.set !== 'function') {
      return Promise.resolve(safe);
    }
    return new Promise((resolve) => {
      try {
        area.set({ [STORAGE_KEYS.presets]: safe }, () => resolve(safe));
      } catch {
        resolve(safe);
      }
    });
  }

  const api = {
    SCHEMA_VERSION,
    EXPORT_FORMAT,
    STORAGE_KEYS,
    FONT_FAMILY_OPTIONS,
    FIELD_BOUNDS,
    DEFAULT_SUBTITLE_CONFIG,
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
