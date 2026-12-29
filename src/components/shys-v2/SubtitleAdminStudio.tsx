import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Download,
  RotateCcw,
  Save,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  cloneDefaultConfig,
  computeSpikeTiming,
  deletePreset,
  exportConfigJson,
  FIELD_BOUNDS,
  FONT_FAMILY_OPTIONS,
  importConfigJson,
  sanitizeConfig,
  sanitizeHexColor,
  sanitizePresets,
  upsertPreset,
  type PrimaryEffectMode,
  type SubtitleConfig,
  type SubtitlePreset,
} from '../../shared/subtitleConfig';
import {
  COORDINATION_REGISTRY,
  findRuleById,
  MAPPING_RULE_REGISTRY,
  type RealtimeSupportLevel,
} from '../../shared/subtitleRules';
import { buildCanvasFilterCss, renderSubtitleFrame, type SubtitleCharState } from '../../shared/subtitleRenderer';
import { EXTENSION_REALTIME_PROFILE, WEB_QUALITY_PROFILE } from '../../shared/glyphFxCore';
import { analyzeTakeExact, computeVisualExact } from '../../core/shysExactEngine';
import { SHYS_SPEC_PRESETS } from './ShysSpecPreviewStage';

const LS_CONFIG_KEY = 'shys_web_admin_active_config_v1';
const LS_PRESETS_KEY = 'shys_web_admin_presets_v1';

type AdminTab = 'typography' | 'animation' | 'mapping' | 'coordination' | 'presets';

const SUPPORT_BADGE: Record<RealtimeSupportLevel, { text: string; cls: string }> = {
  exact: { text: '兩端共用', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
  approx: { text: '外掛即時近似', cls: 'bg-sky-500/15 text-sky-300 border-sky-500/30' },
  step2: { text: '外掛 Step 2', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
  'offline-only': { text: '網頁離線限定', cls: 'bg-zinc-700/60 text-zinc-300 border-zinc-600' },
};

interface SubtitleAdminStudioProps {
  onBackToHome?: () => void;
}

function loadSavedConfig(): SubtitleConfig {
  try {
    const raw = window.localStorage.getItem(LS_CONFIG_KEY);
    return raw ? sanitizeConfig(JSON.parse(raw)) : cloneDefaultConfig();
  } catch {
    return cloneDefaultConfig();
  }
}

function loadSavedPresets(): SubtitlePreset[] {
  try {
    const raw = window.localStorage.getItem(LS_PRESETS_KEY);
    return raw ? sanitizePresets(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
}

function RangeNumberField(props: {
  label: string;
  boundKey: string;
  value: number;
  unit?: string;
  onChange: (next: number) => void;
}) {
  const bound = FIELD_BOUNDS[props.boundKey] || { min: 0, max: 100, step: 1 };
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs select-none">
        <span className="text-zinc-200">{props.label}</span>
        <div className="flex items-center gap-1">
          <input
            type="number"
            min={bound.min}
            max={bound.max}
            step={bound.step}
            value={props.value}
            onChange={(e) => props.onChange(Number(e.target.value))}
            className="w-18 select-text rounded border border-white/15 bg-zinc-900 px-2 py-1 text-right font-mono text-xs text-white"
          />
          {props.unit ? <span className="min-w-5 text-[11px] text-zinc-400">{props.unit}</span> : null}
        </div>
      </div>
      <input
        type="range"
        min={bound.min}
        max={bound.max}
        step={bound.step}
        value={props.value}
        onChange={(e) => props.onChange(Number(e.target.value))}
        className="w-full h-6 accent-white cursor-pointer touch-none"
      />
    </div>
  );
}

export const SubtitleAdminStudio: React.FC<SubtitleAdminStudioProps> = ({ onBackToHome }) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('typography');
  const [config, setConfig] = useState<SubtitleConfig>(loadSavedConfig);
  const [presets, setPresets] = useState<SubtitlePreset[]>(loadSavedPresets);
  const [presetName, setPresetName] = useState('');
  const [selectedPresetId, setSelectedPresetId] = useState('');
  const [previewText, setPreviewText] = useState('我真的不想再說第二遍了！');
  const [lightBg, setLightBg] = useState(false);
  const [profileMode, setProfileMode] = useState<'web' | 'extension'>('web');
  const [toast, setToast] = useState<{ msg: string; isError?: boolean } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fxCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const rightPanelRef = useRef<HTMLElement | null>(null);
  const spikeAtRef = useRef<number | null>(performance.now());
  const previewStatesRef = useRef<SubtitleCharState[]>([]);

  useEffect(() => {
    if (rightPanelRef.current) {
      rightPanelRef.current.scrollTop = 0;
    }
  }, [activeTab]);

  const showToast = (msg: string, isError = false) => {
    setToast({ msg, isError });
  };

  const updateConfig = (mutator: (draft: SubtitleConfig) => void) => {
    setConfig((prev) => {
      const cloned: SubtitleConfig = {
        ...prev,
        typography: { ...prev.typography },
        stroke: { ...prev.stroke },
        shadow: { ...prev.shadow },
        animation: { ...prev.animation, effects: { ...prev.animation.effects } },
        rules: prev.rules.map((r) => ({ ...r })),
        coordination: { ...prev.coordination },
      };
      mutator(cloned);
      const next = sanitizeConfig(cloned);
      try {
        window.localStorage.setItem(LS_CONFIG_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  };

  const triggerPreviewBurst = (textOverride?: string) => {
    const clean = (textOverride ?? previewText).trim().slice(0, 14) || '動態字幕預覽！';
    const chars = Array.from(clean);
    const now = performance.now();
    const scaleFactor = config.animation.scalePct / 135;
    const maxHighlight = Math.max(0, config.coordination.highlight);
    const weightRule = findRuleById(config.rules, 'weight');
    const sxRule = findRuleById(config.rules, 'sx');
    const emphWeight = weightRule.on ? Math.max(500, Math.min(900, weightRule.outMax || 900)) : 900;
    const stretchSx = sxRule.on ? Math.min(2.2, Math.max(1.0, (sxRule.outMax || 220) / 140)) : 1.0;
    const chosenFx =
      config.animation.primaryEffect !== 'auto'
        ? config.animation.effects[config.animation.primaryEffect]
          ? config.animation.primaryEffect
          : 'none'
        : config.animation.effects.spiky
          ? 'spiky'
          : 'none';

    const nextStates: SubtitleCharState[] = chars.map((ch, idx) => ({
      ch,
      idx,
      bornAt: now,
      sizeMul: 1.0,
      sx: 1.0,
      weight: config.typography.fontWeight,
      yOff: 0,
      rot: 0,
      alpha: 0.96,
      blur: 0,
      fx: 'none',
      fxAmt: 0,
    }));

    if (config.animation.enabled && maxHighlight > 0) {
      spikeAtRef.current = now;
      let tagged = 0;
      for (let i = nextStates.length - 1; i >= 0 && tagged < maxHighlight; i--) {
        const st = nextStates[i];
        if (!st.ch.trim() || /[，。！？、,.!?]/.test(st.ch)) continue;
        st.sizeMul = (tagged === 0 ? 1.48 : 1.32) * scaleFactor;
        st.sx = tagged === 0 ? stretchSx : 1.04;
        st.weight = emphWeight;
        st.yOff = -8;
        st.rot = tagged === 0 ? 4 : -5;
        st.fx = chosenFx;
        st.fxAmt = chosenFx === 'ripple' ? 2.4 : chosenFx === 'bulge' ? 0.45 : 0.65;
        st.alpha = 1;
        tagged += 1;
      }
    }
    previewStatesRef.current = nextStates;
  };

  useEffect(() => {
    triggerPreviewBurst(previewText);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    previewText,
    config.typography.fontWeight,
    config.animation.enabled,
    config.animation.primaryEffect,
    config.animation.scalePct,
    config.animation.effects.spiky,
    config.animation.effects.ripple,
    config.animation.effects.bulge,
    config.coordination.highlight,
    config.rules,
  ]);

  useEffect(() => {
    if (!fxCanvasRef.current) {
      fxCanvasRef.current = document.createElement('canvas');
    }
    let rafId = 0;
    const loop = () => {
      const cv = canvasRef.current;
      const ctx = cv ? cv.getContext('2d') : null;
      if (cv && ctx) {
        const rect = cv.getBoundingClientRect();
        const cssW = Math.max(360, Math.round(rect.width || 640));
        const cssH = Math.max(160, Math.round(rect.height || 220));
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        const tw = Math.round(cssW * dpr);
        const th = Math.round(cssH * dpr);
        if (cv.width !== tw || cv.height !== th) {
          cv.width = tw;
          cv.height = th;
        }
        const now = performance.now();
        const timing = computeSpikeTiming(config.animation.durationMs);
        const elapsed = spikeAtRef.current !== null ? now - spikeAtRef.current : 99999;
        const total = timing.attackMs + timing.holdMs + timing.releaseMs;
        const active = elapsed >= 0 && elapsed < total;
        const amplitude = !active
          ? 0
          : elapsed < timing.attackMs
            ? elapsed / timing.attackMs
            : elapsed < timing.attackMs + timing.holdMs
              ? 1
              : Math.max(0, 1 - (elapsed - timing.attackMs - timing.holdMs) / timing.releaseMs);

        renderSubtitleFrame({
          ctx,
          width: cssW,
          height: cssH,
          dpr,
          charStates: previewStatesRef.current,
          now,
          spikeEnv: { active, amplitude },
          dramaMode: 'demo',
          config,
          fxCanvas: fxCanvasRef.current,
          profile: profileMode === 'web' ? WEB_QUALITY_PROFILE : EXTENSION_REALTIME_PROFILE,
        });
      }
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [config, profileMode]);

  // 離線完整 25 項對應規則 + 14 項協調規則即時分析結果（使用共用核心 analyzeTakeExact）
  const offlineSummary = useMemo(() => {
    const sample = SHYS_SPEC_PRESETS[0];
    const analyzed = analyzeTakeExact(sample.chars, config.rules, config.coordination);
    return analyzed.tl.map((node) => ({
      ch: node.c,
      emph: node.emph,
      fx: Array.from(node.fx),
      visual: computeVisualExact(node, config.rules, config.coordination),
    }));
  }, [config.rules, config.coordination]);

  const handleSavePreset = () => {
    const res = upsertPreset(presets, presetName, config);
    if (!res.ok) {
      showToast(res.error, true);
      return;
    }
    setPresets(res.presets);
    setSelectedPresetId(res.preset.id);
    setPresetName('');
    try {
      window.localStorage.setItem(LS_PRESETS_KEY, JSON.stringify(res.presets));
    } catch {
      // ignore
    }
    showToast(`已儲存預設組合「${res.preset.name}」`);
  };

  const handleApplyPreset = () => {
    const found = presets.find((p) => p.id === selectedPresetId);
    if (!found) {
      showToast('請先選擇預設組合', true);
      return;
    }
    updateConfig((draft) => {
      Object.assign(draft, sanitizeConfig(found.config));
    });
    showToast(`已套用「${found.name}」`);
  };

  const handleDeletePreset = () => {
    if (!selectedPresetId) return;
    const next = deletePreset(presets, selectedPresetId);
    setPresets(next);
    setSelectedPresetId('');
    try {
      window.localStorage.setItem(LS_PRESETS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    showToast('已刪除該預設組合');
  };

  const handleExportJson = () => {
    const activePreset = presets.find((p) => p.id === selectedPresetId);
    const json = exportConfigJson(config, activePreset?.name || 'SHYS網頁後台設定');
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `shys-subtitle-config-${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('已匯出 JSON 設定檔（可直接匯入 YouTube 外掛右側面板）');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const result = importConfigJson(text);
      if (!result.ok) {
        showToast(result.error, true);
        return;
      }
      updateConfig((draft) => {
        Object.assign(draft, result.config);
      });
      showToast(`已匯入「${result.name}」並同步至全部規則`);
    } catch {
      showToast('讀取檔案失敗，請確認為有效 JSON。', true);
    } finally {
      e.target.value = '';
    }
  };

  const handleReset = () => {
    const def = cloneDefaultConfig();
    setConfig(def);
    try {
      window.localStorage.setItem(LS_CONFIG_KEY, JSON.stringify(def));
    } catch {
      // ignore
    }
    showToast('已恢復專案原始預設值');
  };

  const canvasFilterCss = useMemo(() => buildCanvasFilterCss(config), [config]);

  return (
    <div className="h-screen overflow-hidden bg-[#0c0c0e] text-zinc-100 flex flex-col">
      {/* Top Bar */}
      <header className="shrink-0 border-b border-white/10 px-5 py-3 flex items-center justify-between gap-4 bg-zinc-950/90 select-none">
        <div className="flex items-center gap-3">
          {onBackToHome ? (
            <button
              type="button"
              onClick={onBackToHome}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 text-xs text-zinc-300 hover:bg-white/10 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              返回展示頁
            </button>
          ) : null}
          <div>
            <span className="text-[10px] tracking-[0.18em] uppercase text-zinc-400">
              SHYS SHARED CORE // WEB ADMIN STUDIO
            </span>
            <h1 className="text-base font-bold text-white">字幕視覺與規則管理後台</h1>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-zinc-950 hover:bg-zinc-200 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            匯出 JSON（相容外掛）
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            匯入 JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={handleImportFile}
          />
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs text-zinc-300 hover:bg-white/10 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            恢復預設
          </button>
        </div>
      </header>

      {toast ? (
        <div
          role="status"
          className={`px-5 py-2 text-xs font-medium border-b ${
            toast.isError
              ? 'bg-red-500/15 border-red-500/30 text-red-200'
              : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-200'
          }`}
        >
          {toast.msg}
        </div>
      ) : null}

      {/* 3-Column Studio Body */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[210px_1fr_380px] min-h-0 overflow-hidden">
        {/* Left Navigation Sidebar */}
        <aside className="border-b lg:border-b-0 lg:border-r border-white/10 p-3 space-y-1.5 bg-zinc-950/60 select-none overflow-y-auto">
          {(
            [
              ['typography', 'Aa 文字與描邊'],
              ['animation', '✦ 動態特效與音訊'],
              ['mapping', `🎛 對應規則 (${MAPPING_RULE_REGISTRY.length})`],
              ['coordination', `📐 協調規則 (${COORDINATION_REGISTRY.length})`],
              ['presets', '★ 預設組合管理'],
            ] as Array<[AdminTab, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`w-full text-left px-3 py-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === id
                  ? 'bg-white text-zinc-950'
                  : 'text-zinc-300 hover:bg-white/10'
              }`}
            >
              {label}
            </button>
          ))}
        </aside>

        {/* Center Live Preview Stage */}
        <section className="p-5 flex flex-col gap-4 border-b lg:border-b-0 lg:border-r border-white/10 overflow-y-auto min-h-0">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-zinc-300" />
              <span className="text-xs font-bold text-white">Shared Core 即時預覽畫布</span>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => setProfileMode((p) => (p === 'web' ? 'extension' : 'web'))}
                className="rounded border border-white/15 bg-zinc-900 px-2.5 py-1 text-[11px] text-zinc-200 hover:bg-zinc-800 cursor-pointer"
              >
                畫質檔：{profileMode === 'web' ? '網頁高畫質 (30刺/24fps)' : '外掛即時 (28刺/20fps)'}
              </button>
              <button
                type="button"
                onClick={() => setLightBg((v) => !v)}
                className="rounded border border-white/15 bg-zinc-900 px-2.5 py-1 text-[11px] text-zinc-200 hover:bg-zinc-800 cursor-pointer"
              >
                {lightBg ? '切深色背景' : '切淺色背景'}
              </button>
            </div>
          </div>

          <div
            className={`relative h-64 rounded-xl border border-white/10 overflow-hidden flex items-end justify-center ${
              lightBg
                ? 'bg-gradient-to-br from-slate-300 to-slate-400'
                : 'bg-[radial-gradient(circle_at_50%_40%,#262730_0%,#0d0e12_100%)]'
            }`}
            style={{ paddingBottom: `${Math.max(0, (config.typography.positionBottomPct - 9) * 1.4)}px` }}
          >
            <canvas
              ref={canvasRef}
              data-testid="admin-preview-canvas"
              className="w-full h-full block"
              style={{ filter: canvasFilterCss }}
            />
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={previewText}
              maxLength={24}
              onChange={(e) => setPreviewText(e.target.value)}
              placeholder="輸入測試字幕…"
              className="flex-1 rounded-lg border border-white/15 bg-zinc-900 px-3 py-2 text-xs text-white"
            />
            <button
              type="button"
              onClick={() => triggerPreviewBurst()}
              className="rounded-lg bg-white px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-zinc-200 cursor-pointer"
            >
              💥 測試爆炸
            </button>
          </div>

          {/* 離線規則逐字輸出即時核對表（驗證 25 項規則 + 14 項協調規則真實連動） */}
          <div className="rounded-xl border border-white/10 bg-zinc-950/70 p-3.5 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-zinc-200">
                離線規則引擎即時核對（例句：激動版）
              </span>
              <span className="text-[11px] text-zinc-400 font-mono">
                highlight={config.coordination.highlight} · budget={config.coordination.budget} ·
                upright={String(config.coordination.upright)}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {offlineSummary.map((item, idx) => (
                <div
                  key={`${item.ch}-${idx}`}
                  className={`rounded-lg border px-2 py-1 text-center ${
                    item.emph
                      ? 'border-white/50 bg-white/10 text-white'
                      : 'border-white/10 bg-zinc-900/80 text-zinc-300'
                  }`}
                >
                  <div className="text-sm font-bold">{item.ch}</div>
                  <div className="text-[10px] font-mono text-zinc-400">
                    {Math.round(item.visual.size)}px
                  </div>
                  <div className="text-[9px] text-sky-300">
                    {item.fx.length > 0 ? item.fx.join('+') : '一般'}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Right Controls Panel */}
        <section
          ref={rightPanelRef}
          data-testid="admin-right-panel"
          className="p-5 h-full min-h-0 overflow-y-auto overscroll-contain space-y-5 bg-zinc-950/40 select-none"
        >
          {activeTab === 'typography' ? (
            <div className="space-y-4">
              <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5" /> 文字、描邊與陰影
              </h2>

              <div className="space-y-1">
                <label className="text-xs text-zinc-300">字體選擇</label>
                <select
                  value={config.typography.fontFamily}
                  onChange={(e) =>
                    updateConfig((c) => {
                      c.typography.fontFamily = e.target.value;
                    })
                  }
                  className="w-full rounded-lg border border-white/15 bg-zinc-900 px-2.5 py-2 text-xs text-white"
                >
                  {FONT_FAMILY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <RangeNumberField
                label="字體大小倍率（100% = 原動態字級）"
                boundKey="typography.fontScalePct"
                value={config.typography.fontScalePct}
                unit="%"
                onChange={(v) => updateConfig((c) => { c.typography.fontScalePct = v; })}
              />
              <RangeNumberField
                label="一般字粗細"
                boundKey="typography.fontWeight"
                value={config.typography.fontWeight}
                onChange={(v) => updateConfig((c) => { c.typography.fontWeight = v; })}
              />

              <div className="flex items-center justify-between text-xs">
                <span>字體顏色</span>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={config.typography.color}
                    onChange={(e) =>
                      updateConfig((c) => {
                        c.typography.color = sanitizeHexColor(e.target.value, '#FFFFFF');
                      })
                    }
                  />
                  <span className="font-mono text-zinc-400">{config.typography.color}</span>
                </div>
              </div>

              <RangeNumberField
                label="字距（與協調規則 space 共用）"
                boundKey="typography.letterSpacingPx"
                value={config.typography.letterSpacingPx}
                unit="px"
                onChange={(v) => updateConfig((c) => { c.typography.letterSpacingPx = v; })}
              />
              <RangeNumberField
                label="行距 / 基線比例"
                boundKey="typography.lineHeight"
                value={config.typography.lineHeight}
                unit="倍"
                onChange={(v) => updateConfig((c) => { c.typography.lineHeight = v; })}
              />
              <RangeNumberField
                label="字幕距底高度"
                boundKey="typography.positionBottomPct"
                value={config.typography.positionBottomPct}
                unit="%"
                onChange={(v) => updateConfig((c) => { c.typography.positionBottomPct = v; })}
              />
              <RangeNumberField
                label="字幕透明度"
                boundKey="typography.opacityPct"
                value={config.typography.opacityPct}
                unit="%"
                onChange={(v) => updateConfig((c) => { c.typography.opacityPct = v; })}
              />

              <hr className="border-white/10" />

              <label className="flex items-center justify-between text-xs cursor-pointer">
                <span>啟用黑框／描邊</span>
                <input
                  type="checkbox"
                  checked={config.stroke.enabled}
                  onChange={(e) => updateConfig((c) => { c.stroke.enabled = e.target.checked; })}
                  className="accent-white"
                />
              </label>
              <RangeNumberField
                label="描邊粗細（100% = 原動態黑框）"
                boundKey="stroke.widthScalePct"
                value={config.stroke.widthScalePct}
                unit="%"
                onChange={(v) => updateConfig((c) => { c.stroke.widthScalePct = v; })}
              />

              <label className="flex items-center justify-between text-xs cursor-pointer">
                <span>啟用陰影</span>
                <input
                  type="checkbox"
                  checked={config.shadow.enabled}
                  onChange={(e) => updateConfig((c) => { c.shadow.enabled = e.target.checked; })}
                  className="accent-white"
                />
              </label>
              <RangeNumberField
                label="陰影強度"
                boundKey="shadow.intensityPct"
                value={config.shadow.intensityPct}
                unit="%"
                onChange={(v) => updateConfig((c) => { c.shadow.intensityPct = v; })}
              />
              <RangeNumberField
                label="陰影模糊"
                boundKey="shadow.blurPx"
                value={config.shadow.blurPx}
                unit="px"
                onChange={(v) => updateConfig((c) => { c.shadow.blurPx = v; })}
              />
            </div>
          ) : null}

          {activeTab === 'animation' ? (
            <div className="space-y-4">
              <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                動態特效與音訊參數
              </h2>
              <label className="flex items-center justify-between text-xs cursor-pointer">
                <span>啟用動態字體特效</span>
                <input
                  type="checkbox"
                  checked={config.animation.enabled}
                  onChange={(e) => updateConfig((c) => { c.animation.enabled = e.target.checked; })}
                  className="accent-white"
                />
              </label>
              <div className="space-y-1">
                <label className="text-xs text-zinc-300">爆發主特效類型</label>
                <select
                  value={config.animation.primaryEffect}
                  onChange={(e) =>
                    updateConfig((c) => {
                      c.animation.primaryEffect = e.target.value as PrimaryEffectMode;
                    })
                  }
                  className="w-full rounded-lg border border-white/15 bg-zinc-900 px-2.5 py-2 text-xs text-white"
                >
                  <option value="auto">自動（依聲音切換）</option>
                  <option value="spiky">鎖定：爆裂尖刺 (Spiky)</option>
                  <option value="ripple">鎖定：高頻波紋 (Ripple)</option>
                  <option value="bulge">鎖定：持續膨脹 (Bulge)</option>
                </select>
              </div>
              <RangeNumberField
                label="動畫速度"
                boundKey="animation.speedPct"
                value={config.animation.speedPct}
                unit="%"
                onChange={(v) => updateConfig((c) => { c.animation.speedPct = v; })}
              />
              <RangeNumberField
                label="爆發持續時間"
                boundKey="animation.durationMs"
                value={config.animation.durationMs}
                unit="ms"
                onChange={(v) => updateConfig((c) => { c.animation.durationMs = v; })}
              />
              <RangeNumberField
                label="特效變形強度"
                boundKey="animation.intensityPct"
                value={config.animation.intensityPct}
                unit="%"
                onChange={(v) => updateConfig((c) => { c.animation.intensityPct = v; })}
              />
              <RangeNumberField
                label="爆發放大倍率"
                boundKey="animation.scalePct"
                value={config.animation.scalePct}
                unit="%"
                onChange={(v) => updateConfig((c) => { c.animation.scalePct = v; })}
              />
              <RangeNumberField
                label="音訊觸發靈敏度"
                boundKey="animation.sensitivity"
                value={config.animation.sensitivity}
                unit="x"
                onChange={(v) => updateConfig((c) => { c.animation.sensitivity = v; })}
              />
              <RangeNumberField
                label="爆發觸發閾值"
                boundKey="animation.triggerThreshold"
                value={config.animation.triggerThreshold}
                unit="x"
                onChange={(v) => updateConfig((c) => { c.animation.triggerThreshold = v; })}
              />
              <RangeNumberField
                label="音訊與動畫時間偏移（共用 coh.off）"
                boundKey="animation.audioOffsetMs"
                value={config.animation.audioOffsetMs}
                unit="ms"
                onChange={(v) => updateConfig((c) => { c.animation.audioOffsetMs = v; })}
              />
            </div>
          ) : null}

          {activeTab === 'mapping' ? (
            <div className="space-y-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                全部 {MAPPING_RULE_REGISTRY.length} 項對應規則（聲音特徵 → 視覺效果）
              </h2>
              {MAPPING_RULE_REGISTRY.map((meta) => {
                const rule = findRuleById(config.rules, meta.id);
                const badge = SUPPORT_BADGE[meta.realtimeSupport];
                return (
                  <div
                    key={meta.id}
                    data-testid={`mapping-rule-${meta.id}`}
                    className="rounded-lg border border-white/10 bg-zinc-900/70 p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={rule.on}
                          onChange={(e) =>
                            updateConfig((c) => {
                              const t = c.rules.find((r) => r.id === meta.id);
                              if (t) t.on = e.target.checked;
                            })
                          }
                          className="accent-white"
                        />
                        <span>{meta.label}</span>
                      </label>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full border ${badge.cls}`}>
                        {badge.text}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-[11px]">
                      {rule.inMin !== undefined ? (
                        <label className="flex items-center justify-between gap-1 text-zinc-400">
                          <span>輸入最小</span>
                          <input
                            type="number"
                            step="0.1"
                            value={rule.inMin}
                            onChange={(e) =>
                              updateConfig((c) => {
                                const t = c.rules.find((r) => r.id === meta.id);
                                if (t) t.inMin = Number(e.target.value);
                              })
                            }
                            className="w-16 rounded border border-white/15 bg-zinc-950 px-1.5 py-0.5 text-right font-mono text-white"
                          />
                        </label>
                      ) : null}
                      {rule.inMax !== undefined ? (
                        <label className="flex items-center justify-between gap-1 text-zinc-400">
                          <span>輸入最大</span>
                          <input
                            type="number"
                            step="0.1"
                            value={rule.inMax}
                            onChange={(e) =>
                              updateConfig((c) => {
                                const t = c.rules.find((r) => r.id === meta.id);
                                if (t) t.inMax = Number(e.target.value);
                              })
                            }
                            className="w-16 rounded border border-white/15 bg-zinc-950 px-1.5 py-0.5 text-right font-mono text-white"
                          />
                        </label>
                      ) : null}
                      {rule.outMin !== undefined ? (
                        <label className="flex items-center justify-between gap-1 text-zinc-400">
                          <span>輸出最小({meta.outUnit || '值'})</span>
                          <input
                            type="number"
                            step="0.1"
                            value={rule.outMin}
                            onChange={(e) =>
                              updateConfig((c) => {
                                const t = c.rules.find((r) => r.id === meta.id);
                                if (t) t.outMin = Number(e.target.value);
                              })
                            }
                            className="w-16 rounded border border-white/15 bg-zinc-950 px-1.5 py-0.5 text-right font-mono text-white"
                          />
                        </label>
                      ) : null}
                      <label className="flex items-center justify-between gap-1 text-zinc-400">
                        <span>輸出最大({meta.outUnit || '值'})</span>
                        <input
                          type="number"
                          step="0.1"
                          value={rule.outMax}
                          onChange={(e) =>
                            updateConfig((c) => {
                              const t = c.rules.find((r) => r.id === meta.id);
                              if (t) t.outMax = Number(e.target.value);
                            })
                          }
                          className="w-16 rounded border border-white/15 bg-zinc-950 px-1.5 py-0.5 text-right font-mono text-white"
                        />
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : null}

          {activeTab === 'coordination' ? (
            <div className="space-y-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                全部 {COORDINATION_REGISTRY.length} 項協調規則（整句排版防亂）
              </h2>
              {COORDINATION_REGISTRY.map((meta) => {
                const badge = SUPPORT_BADGE[meta.realtimeSupport];
                const rawVal = config.coordination[meta.id];
                return (
                  <div
                    key={meta.id}
                    data-testid={`coh-rule-${meta.id}`}
                    className="rounded-lg border border-white/10 bg-zinc-900/70 p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-zinc-100">{meta.label}</span>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full border ${badge.cls}`}>
                        {badge.text}
                      </span>
                    </div>
                    {meta.type === 'boolean' ? (
                      <label className="flex items-center justify-between text-xs text-zinc-400 cursor-pointer">
                        <span>{meta.note}</span>
                        <input
                          type="checkbox"
                          checked={Boolean(rawVal)}
                          onChange={(e) =>
                            updateConfig((c) => {
                              (c.coordination[meta.id] as boolean) = e.target.checked;
                            })
                          }
                          className="accent-white"
                        />
                      </label>
                    ) : (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px] text-zinc-400">
                          <span>{meta.note}</span>
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              min={meta.min}
                              max={meta.max}
                              step={meta.step}
                              value={Number(rawVal)}
                              onChange={(e) => {
                                const num = Number(e.target.value);
                                updateConfig((c) => {
                                  if (meta.id === 'space') {
                                    c.typography.letterSpacingPx = num;
                                  } else if (meta.id === 'off') {
                                    c.animation.audioOffsetMs = Math.round(num * 1000);
                                  } else {
                                    (c.coordination[meta.id] as number) = num;
                                  }
                                });
                              }}
                              className="w-18 select-text rounded border border-white/15 bg-zinc-950 px-1.5 py-0.5 text-right font-mono text-white"
                            />
                            {meta.unit ? <span>{meta.unit}</span> : null}
                          </div>
                        </div>
                        <input
                          type="range"
                          min={meta.min}
                          max={meta.max}
                          step={meta.step}
                          value={Number(rawVal)}
                          onChange={(e) => {
                            const num = Number(e.target.value);
                            updateConfig((c) => {
                              if (meta.id === 'space') {
                                c.typography.letterSpacingPx = num;
                              } else if (meta.id === 'off') {
                                c.animation.audioOffsetMs = Math.round(num * 1000);
                              } else {
                                (c.coordination[meta.id] as number) = num;
                              }
                            });
                          }}
                          className="w-full h-6 accent-white cursor-pointer touch-none"
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : null}

          {activeTab === 'presets' ? (
            <div className="space-y-4">
              <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                預設組合管理（跨網頁／外掛 JSON 互通）
              </h2>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={presetName}
                  maxLength={48}
                  onChange={(e) => setPresetName(e.target.value)}
                  placeholder="命名組合（例：展覽細黑框版）"
                  className="flex-1 rounded-lg border border-white/15 bg-zinc-900 px-3 py-2 text-xs text-white"
                />
                <button
                  type="button"
                  onClick={handleSavePreset}
                  className="inline-flex items-center gap-1 rounded-lg bg-white px-3 py-2 text-xs font-bold text-zinc-950 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" /> 儲存
                </button>
              </div>
              <div className="flex gap-2">
                <select
                  value={selectedPresetId}
                  onChange={(e) => setSelectedPresetId(e.target.value)}
                  className="flex-1 rounded-lg border border-white/15 bg-zinc-900 px-2.5 py-2 text-xs text-white"
                >
                  <option value="">— 選擇已儲存組合 —</option>
                  {presets.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleApplyPreset}
                  className="rounded-lg border border-white/20 px-3 py-2 text-xs text-white hover:bg-white/10 cursor-pointer"
                >
                  套用
                </button>
                <button
                  type="button"
                  onClick={handleDeletePreset}
                  className="rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-2 text-red-300 hover:bg-red-500/20 cursor-pointer"
                  title="刪除組合"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
};
