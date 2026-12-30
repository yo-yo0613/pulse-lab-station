(() => {
  'use strict';

  const Config = globalThis.ShysSubtitleConfig;
  const Renderer = globalThis.ShysSubtitleRenderer;
  const Core = globalThis.MatsCaptionCore;
  if (!Config || !Renderer || !Core) return;

  let currentConfig = Config.cloneDefaultConfig();
  let presets = [];
  let saveTimer = null;
  let toastTimer = null;
  let lastSyncedJson = '';

  // 預覽區狀態
  const previewStage = document.getElementById('previewStage');
  const previewCanvas = document.getElementById('previewCanvas');
  const previewCtx = previewCanvas ? previewCanvas.getContext('2d') : null;
  const previewTextInput = document.getElementById('previewTextInput');
  const previewBurstBtn = document.getElementById('previewBurstBtn');
  const pushToYtBtn = document.getElementById('pushToYtBtn');
  const bgToggleBtn = document.getElementById('bgToggleBtn');
  const syncPill = document.getElementById('syncPill');
  const statusToast = document.getElementById('statusToast');
  const previewFxCanvas = document.createElement('canvas');

  let previewStates = [];
  let previewSpikeAt = null;

  function showToast(message, isError) {
    if (!statusToast) return;
    statusToast.textContent = message;
    statusToast.className = isError ? 'sp-toast error' : 'sp-toast';
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      if (statusToast) statusToast.textContent = '';
    }, 3500);
  }

  function setPath(obj, path, value) {
    const keys = path.split('.');
    let cursor = obj;
    for (let i = 0; i < keys.length - 1; i++) {
      if (!cursor[keys[i]] || typeof cursor[keys[i]] !== 'object') {
        cursor[keys[i]] = {};
      }
      cursor = cursor[keys[i]];
    }
    cursor[keys[keys.length - 1]] = value;
  }

  function getPath(obj, path) {
    return path.split('.').reduce((acc, k) => (acc && typeof acc === 'object' ? acc[k] : undefined), obj);
  }

  function buildPreviewStates(text, triggerBurst) {
    const clean = (text || '').trim().slice(0, 14) || '動態字幕預覽！';
    const chars = Array.from(clean);
    const now = performance.now();
    const scaleFactor = currentConfig.animation.scalePct / 135;
    const fxMode = currentConfig.animation.primaryEffect;
    const fxAllowed = currentConfig.animation.effects;

    let chosenPeakFx = 'spiky';
    if (fxMode !== 'auto') {
      chosenPeakFx = fxAllowed[fxMode] ? fxMode : 'none';
    } else if (!fxAllowed.spiky) {
      chosenPeakFx = fxAllowed.ripple ? 'ripple' : fxAllowed.bulge ? 'bulge' : 'none';
    }

    previewStates = chars.map((ch, idx) => ({
      ch,
      idx,
      bornAt: now,
      sizeMul: 1.0,
      sx: 1.0,
      weight: currentConfig.typography.fontWeight,
      yOff: 0,
      rot: 0,
      alpha: 0.96,
      blur: 0,
      fx: 'none',
      fxAmt: 0,
    }));

    if (triggerBurst && currentConfig.animation.enabled) {
      previewSpikeAt = now;
      let tagged = 0;
      for (let i = previewStates.length - 1; i >= 0 && tagged < 2; i--) {
        const st = previewStates[i];
        if (!st.ch.trim() || /[，。！？、,.!?]/.test(st.ch)) continue;
        st.sizeMul = (tagged === 0 ? 1.48 : 1.32) * scaleFactor;
        st.sx = tagged === 0 ? 1.18 : 1.04;
        st.weight = 900;
        st.yOff = -8;
        st.rot = tagged === 0 ? 4 : -5;
        st.fx = chosenPeakFx;
        st.fxAmt = chosenPeakFx === 'ripple' ? 2.4 : chosenPeakFx === 'bulge' ? 0.45 : 0.65;
        st.alpha = 1;
        tagged += 1;
      }
    }
  }

  function persistConfigDebounced() {
    if (syncPill) syncPill.textContent = '● 同步中…';
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      lastSyncedJson = JSON.stringify(currentConfig);
      void Config.saveActiveConfig(null, currentConfig).then((saved) => {
        currentConfig = saved;
        lastSyncedJson = JSON.stringify(saved);
        if (syncPill) syncPill.textContent = '● 已同步 YouTube';
      });
    }, 35);
  }

  function applyConfigChange(mutator, triggerBurst) {
    mutator(currentConfig);
    currentConfig = Config.sanitizeConfig(currentConfig);
    applyPreviewCanvasFilter();
    if (triggerBurst) {
      buildPreviewStates(previewTextInput ? previewTextInput.value : '', true);
    } else {
      previewStates.forEach((st) => {
        if (st.fx === 'none') st.weight = currentConfig.typography.fontWeight;
      });
    }
    persistConfigDebounced();
  }

  function applyPreviewCanvasFilter() {
    if (!previewCanvas) return;
    previewCanvas.style.filter = Renderer.buildCanvasFilterCss(currentConfig);
  }

  function syncRangeBoundsFromConfig() {
    document.querySelectorAll('.field-range[data-bind]').forEach((wrap) => {
      const path = wrap.getAttribute('data-bind');
      if (!path) return;
      const bound = Config.getBoundForPath(path);
      if (!bound) return;
      [wrap.querySelector('input[type="range"]'), wrap.querySelector('input[type="number"]')].forEach((el) => {
        if (!el) return;
        el.min = String(bound.min);
        el.max = String(bound.max);
        el.step = String(bound.step);
      });
    });
  }

  function populateFontOptions() {
    const sel = document.getElementById('fontFamily');
    if (!sel) return;
    sel.innerHTML = '';
    Config.FONT_FAMILY_OPTIONS.forEach((opt) => {
      const el = document.createElement('option');
      el.value = opt.value;
      el.textContent = opt.label;
      sel.appendChild(el);
    });
  }

  function syncUiFromConfig() {
    const fontSel = document.getElementById('fontFamily');
    if (fontSel) {
      const hasOpt = Array.from(fontSel.options).some((o) => o.value === currentConfig.typography.fontFamily);
      if (!hasOpt) {
        const customOpt = document.createElement('option');
        customOpt.value = currentConfig.typography.fontFamily;
        customOpt.textContent = `自訂字型 (${currentConfig.typography.fontFamily.slice(0, 18)})`;
        fontSel.appendChild(customOpt);
      }
      fontSel.value = currentConfig.typography.fontFamily;
    }

    document.querySelectorAll('.field-range[data-bind]').forEach((wrap) => {
      const path = wrap.getAttribute('data-bind');
      if (!path) return;
      const val = getPath(currentConfig, path);
      const rangeEl = wrap.querySelector('input[type="range"]');
      const numEl = wrap.querySelector('input[type="number"]');
      if (rangeEl && val !== undefined) rangeEl.value = String(val);
      if (numEl && val !== undefined) numEl.value = String(val);
    });

    const colorPairs = [
      ['textColor', 'textColorHex', currentConfig.typography.color],
      ['strokeColor', 'strokeColorHex', currentConfig.stroke.color],
      ['shadowColor', 'shadowColorHex', currentConfig.shadow.color],
    ];
    colorPairs.forEach(([pickerId, hexId, val]) => {
      const p = document.getElementById(pickerId);
      const h = document.getElementById(hexId);
      if (p) p.value = val;
      if (h) h.value = val;
    });

    const checks = [
      ['strokeEnabled', currentConfig.stroke.enabled],
      ['shadowEnabled', currentConfig.shadow.enabled],
      ['animEnabled', currentConfig.animation.enabled],
      ['fxSpiky', currentConfig.animation.effects.spiky],
      ['fxRipple', currentConfig.animation.effects.ripple],
      ['fxBulge', currentConfig.animation.effects.bulge],
      ['cohUpright', currentConfig.coordination.upright],
      ['cohBase', currentConfig.coordination.base],
      ['cohNoOv', currentConfig.coordination.noOv],
    ];
    checks.forEach(([id, val]) => {
      const el = document.getElementById(id);
      if (el) el.checked = Boolean(val);
    });

    const primarySel = document.getElementById('primaryEffect');
    if (primarySel) primarySel.value = currentConfig.animation.primaryEffect;

    const playbackSel = document.getElementById('playbackMode');
    if (playbackSel) playbackSel.value = currentConfig.animation.playbackMode || 'hold';

    renderMappingRulesUi();
    applyPreviewCanvasFilter();
  }

  function renderMappingRulesUi() {
    const container = document.getElementById('mappingRulesContainer');
    if (!container || !Array.isArray(Config.MAPPING_RULE_REGISTRY)) return;
    container.innerHTML = '';

    const step1Metas = Config.MAPPING_RULE_REGISTRY.filter((m) => m.realtimeSupport === 'approx');
    step1Metas.forEach((meta) => {
      const rule = Config.findRuleById(currentConfig.rules, meta.id);
      const card = document.createElement('div');
      card.className = 'rule-item';

      const head = document.createElement('div');
      head.className = 'rule-head';

      const left = document.createElement('label');
      left.style.display = 'flex';
      left.style.alignItems = 'center';
      left.style.gap = '6px';
      left.style.cursor = 'pointer';
      const chk = document.createElement('input');
      chk.type = 'checkbox';
      chk.className = 'toggle';
      chk.checked = Boolean(rule.on);
      chk.addEventListener('change', () => {
        applyConfigChange((cfg) => {
          const target = cfg.rules.find((r) => r.id === meta.id);
          if (target) target.on = Boolean(chk.checked);
        }, true);
      });
      const titleSpan = document.createElement('span');
      titleSpan.textContent = meta.label;
      left.appendChild(chk);
      left.appendChild(titleSpan);

      const tag = document.createElement('span');
      tag.className = 'rule-tag';
      tag.textContent = '即時近似';
      tag.title = meta.note;

      head.appendChild(left);
      head.appendChild(tag);
      card.appendChild(head);

      const bounds = document.createElement('div');
      bounds.className = 'rule-bounds';

      if (rule.outMin !== undefined) {
        const minBox = document.createElement('label');
        minBox.className = 'rule-bound-box';
        minBox.textContent = `最小(${meta.outUnit || '值'})`;
        const minIn = document.createElement('input');
        minIn.type = 'number';
        minIn.step = meta.id === 'crack' ? '0.1' : meta.id === 'weight' ? '100' : '2';
        minIn.value = String(rule.outMin);
        minIn.addEventListener('change', () => {
          applyConfigChange((cfg) => {
            const target = cfg.rules.find((r) => r.id === meta.id);
            if (target) target.outMin = Number(minIn.value);
          }, true);
        });
        minBox.appendChild(minIn);
        bounds.appendChild(minBox);
      }

      const maxBox = document.createElement('label');
      maxBox.className = 'rule-bound-box';
      maxBox.textContent = `最大(${meta.outUnit || '值'})`;
      const maxIn = document.createElement('input');
      maxIn.type = 'number';
      maxIn.step = meta.id === 'crack' ? '0.1' : meta.id === 'weight' ? '100' : '2';
      maxIn.value = String(rule.outMax);
      maxIn.addEventListener('change', () => {
        applyConfigChange((cfg) => {
          const target = cfg.rules.find((r) => r.id === meta.id);
          if (target) target.outMax = Number(maxIn.value);
        }, true);
      });
      maxBox.appendChild(maxIn);
      bounds.appendChild(maxBox);

      card.appendChild(bounds);
      container.appendChild(card);
    });
  }

  function renderPresetOptions(selectedId) {
    const sel = document.getElementById('presetSelect');
    if (!sel) return;
    sel.innerHTML = '';
    if (presets.length === 0) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = '— 尚未儲存自訂組合 —';
      sel.appendChild(opt);
      return;
    }
    presets.forEach((p) => {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = p.name;
      sel.appendChild(opt);
    });
    if (selectedId) sel.value = selectedId;
  }

  function bindControls() {
    const fontSel = document.getElementById('fontFamily');
    fontSel?.addEventListener('change', () => {
      applyConfigChange((cfg) => {
        cfg.typography.fontFamily = fontSel.value;
      }, false);
    });

    document.querySelectorAll('.field-range[data-bind]').forEach((wrap) => {
      const path = wrap.getAttribute('data-bind');
      if (!path) return;
      const rangeEl = wrap.querySelector('input[type="range"]');
      const numEl = wrap.querySelector('input[type="number"]');
      const isAnimField = path.startsWith('animation.');

      rangeEl?.addEventListener('input', () => {
        const val = Number(rangeEl.value);
        if (numEl) numEl.value = String(val);
        applyConfigChange((cfg) => setPath(cfg, path, val), isAnimField && path === 'animation.scalePct');
      });

      numEl?.addEventListener('change', () => {
        const val = Number(numEl.value);
        applyConfigChange((cfg) => setPath(cfg, path, val), isAnimField);
        const clamped = getPath(currentConfig, path);
        if (numEl) numEl.value = String(clamped);
        if (rangeEl) rangeEl.value = String(clamped);
      });
    });

    const bindColor = (pickerId, hexId, path) => {
      const picker = document.getElementById(pickerId);
      const hex = document.getElementById(hexId);
      picker?.addEventListener('input', () => {
        const safe = Config.sanitizeHexColor(picker.value, '#FFFFFF');
        if (hex) hex.value = safe;
        applyConfigChange((cfg) => setPath(cfg, path, safe), false);
      });
      hex?.addEventListener('change', () => {
        const fallback = getPath(currentConfig, path);
        const safe = Config.sanitizeHexColor(hex.value, fallback);
        hex.value = safe;
        if (picker) picker.value = safe;
        applyConfigChange((cfg) => setPath(cfg, path, safe), false);
      });
    };
    bindColor('textColor', 'textColorHex', 'typography.color');
    bindColor('strokeColor', 'strokeColorHex', 'stroke.color');
    bindColor('shadowColor', 'shadowColorHex', 'shadow.color');

    const bindCheckbox = (id, path, reburst) => {
      const el = document.getElementById(id);
      el?.addEventListener('change', () => {
        applyConfigChange((cfg) => setPath(cfg, path, Boolean(el.checked)), Boolean(reburst));
      });
    };
    bindCheckbox('strokeEnabled', 'stroke.enabled', false);
    bindCheckbox('shadowEnabled', 'shadow.enabled', false);
    bindCheckbox('animEnabled', 'animation.enabled', true);
    bindCheckbox('fxSpiky', 'animation.effects.spiky', true);
    bindCheckbox('fxRipple', 'animation.effects.ripple', true);
    bindCheckbox('fxBulge', 'animation.effects.bulge', true);
    bindCheckbox('cohUpright', 'coordination.upright', true);
    bindCheckbox('cohBase', 'coordination.base', false);
    bindCheckbox('cohNoOv', 'coordination.noOv', false);

    const primarySel = document.getElementById('primaryEffect');
    primarySel?.addEventListener('change', () => {
      applyConfigChange((cfg) => {
        cfg.animation.primaryEffect = primarySel.value;
      }, true);
    });

    const playbackSel = document.getElementById('playbackMode');
    playbackSel?.addEventListener('change', () => {
      applyConfigChange((cfg) => {
        cfg.animation.playbackMode = playbackSel.value;
      }, true);
    });

    previewTextInput?.addEventListener('input', () => {
      buildPreviewStates(previewTextInput.value, true);
    });

    previewBurstBtn?.addEventListener('click', () => {
      buildPreviewStates(previewTextInput ? previewTextInput.value : '', true);
    });

    bgToggleBtn?.addEventListener('click', () => {
      previewStage?.classList.toggle('light-bg');
    });

    pushToYtBtn?.addEventListener('click', async () => {
      const text = (previewTextInput ? previewTextInput.value : '').trim() || '我真的不想再說第二遍了！';
      try {
        const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
        const tab = tabs[0];
        if (!tab || typeof tab.id !== 'number') {
          showToast('找不到目前的 YouTube 分頁。', true);
          return;
        }
        await chrome.tabs.sendMessage(tab.id, { type: 'SHYS_PREVIEW_BURST', text });
        showToast('已送出測試字幕到 YouTube 播放器！', false);
      } catch {
        showToast('請先切換到 YouTube 影片分頁（或按 F5 重整該分頁）。', true);
      }
    });

    // Preset CRUD
    const presetNameInput = document.getElementById('presetNameInput');
    const presetSelect = document.getElementById('presetSelect');

    document.getElementById('savePresetBtn')?.addEventListener('click', async () => {
      const name = presetNameInput ? presetNameInput.value : '';
      const res = Config.upsertPreset(presets, name, currentConfig);
      if (!res.ok) {
        showToast(res.error || '儲存失敗', true);
        return;
      }
      presets = await Config.savePresets(null, res.presets);
      renderPresetOptions(res.preset.id);
      if (presetNameInput) presetNameInput.value = '';
      showToast(`已儲存預設組合「${res.preset.name}」`, false);
    });

    document.getElementById('applyPresetBtn')?.addEventListener('click', async () => {
      const id = presetSelect ? presetSelect.value : '';
      const found = presets.find((p) => p.id === id);
      if (!found) {
        showToast('請先選擇要套用的預設組合。', true);
        return;
      }
      currentConfig = Config.sanitizeConfig(found.config);
      syncUiFromConfig();
      buildPreviewStates(previewTextInput ? previewTextInput.value : '', true);
      await Config.saveActiveConfig(null, currentConfig);
      showToast(`已套用「${found.name}」`, false);
    });

    document.getElementById('deletePresetBtn')?.addEventListener('click', async () => {
      const id = presetSelect ? presetSelect.value : '';
      if (!id) return;
      presets = await Config.savePresets(null, Config.deletePreset(presets, id));
      renderPresetOptions();
      showToast('已刪除該預設組合。', false);
    });

    // Export / Import JSON
    document.getElementById('exportFileBtn')?.addEventListener('click', () => {
      const activePreset = presets.find((p) => p.id === (presetSelect ? presetSelect.value : ''));
      const json = Config.exportConfigJson(currentConfig, activePreset ? activePreset.name : 'SHYS自訂字幕');
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `shys-subtitle-preset-${Date.now()}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast('已下載 JSON 設定檔，可直接傳給組員匯入！', false);
    });

    const importFileInput = document.getElementById('importFileInput');
    document.getElementById('importFileBtn')?.addEventListener('click', () => {
      importFileInput?.click();
    });

    importFileInput?.addEventListener('change', async () => {
      const file = importFileInput.files && importFileInput.files[0];
      if (!file) return;
      try {
        const text = await file.text();
        const result = Config.importConfigJson(text);
        if (!result.ok) {
          showToast(result.error || '匯入失敗', true);
          return;
        }
        currentConfig = result.config;
        syncUiFromConfig();
        buildPreviewStates(previewTextInput ? previewTextInput.value : '', true);
        await Config.saveActiveConfig(null, currentConfig);
        showToast(`已匯入並套用「${result.name}」`, false);
      } catch {
        showToast('讀取檔案失敗，請確認檔案為有效 JSON。', true);
      } finally {
        importFileInput.value = '';
      }
    });

    // Reset Defaults
    document.getElementById('resetDefaultBtn')?.addEventListener('click', async () => {
      currentConfig = Config.cloneDefaultConfig();
      syncUiFromConfig();
      buildPreviewStates(previewTextInput ? previewTextInput.value : '', true);
      await Config.saveActiveConfig(null, currentConfig);
      showToast('已恢復專案原始預設值！', false);
    });
  }

  function startPreviewLoop() {
    if (!previewCanvas || !previewCtx) return;
    const render = () => {
      const rect = previewCanvas.getBoundingClientRect();
      const cssW = Math.max(240, Math.round(rect.width || 320));
      const cssH = Math.max(96, Math.round(rect.height || 106));
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const targetW = Math.round(cssW * dpr);
      const targetH = Math.round(cssH * dpr);
      if (previewCanvas.width !== targetW || previewCanvas.height !== targetH) {
        previewCanvas.width = targetW;
        previewCanvas.height = targetH;
      }

      const now = performance.now();
      const timing = Config.computeSpikeTiming(currentConfig.animation.durationMs);
      const spikeEnv = Core.evaluateSpikeEnvelope(previewSpikeAt, now, timing);
      if (!spikeEnv.active) previewSpikeAt = null;

      Renderer.renderSubtitleFrame({
        ctx: previewCtx,
        width: cssW,
        height: cssH,
        dpr,
        charStates: previewStates,
        now,
        spikeEnv,
        dramaMode: 'demo',
        config: currentConfig,
        fxCanvas: previewFxCanvas,
      });

      requestAnimationFrame(render);
    };
    requestAnimationFrame(render);
  }

  async function init() {
    populateFontOptions();
    syncRangeBoundsFromConfig();
    bindControls();
    currentConfig = await Config.loadActiveConfig(null);
    lastSyncedJson = JSON.stringify(currentConfig);
    presets = await Config.loadPresets(null);
    syncUiFromConfig();
    renderPresetOptions();
    buildPreviewStates(previewTextInput ? previewTextInput.value : '', true);

    // 雙向即時同步：當網頁管理後台更新 chrome.storage.local 時，自動更新 Side Panel UI（不觸發回寫迴圈）
    const activeKey = Config.STORAGE_KEYS?.activeConfig || 'shysSubtitleConfig';
    globalThis.chrome?.storage?.onChanged?.addListener((changes, areaName) => {
      if (areaName && areaName !== 'local') return;
      if (!changes || !changes[activeKey]) return;
      const incoming = Config.sanitizeConfig(changes[activeKey].newValue);
      const serialized = JSON.stringify(incoming);
      if (serialized === lastSyncedJson) return;
      lastSyncedJson = serialized;
      currentConfig = incoming;
      syncUiFromConfig();
      buildPreviewStates(previewTextInput ? previewTextInput.value : '', true);
      if (syncPill) syncPill.textContent = '● 已由後台同步';
    });

    startPreviewLoop();
  }

  void init();
})();
