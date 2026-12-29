import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  ADMIN_EVENT_SHOWCASE_PRESET,
  ADMIN_PREVIEW_PRESETS,
  buildOfflinePreviewStates,
  SubtitleAdminStudio,
} from '../../src/components/shys-v2/SubtitleAdminStudio';
import { COORDINATION_REGISTRY, MAPPING_RULE_REGISTRY } from '../../src/shared/subtitleRules';
import ExtConfig from '../../extension/subtitleConfig.js';
import { cloneDefaultConfig, exportConfigJson } from '../../src/shared/subtitleConfig';
import { analyzeTakeExact } from '../../src/core/shysExactEngine';

describe('SubtitleAdminStudio (Web Admin powered by Shared Core)', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('renders all 25 mapping rules and all 14 coordination rules from Shared Core registry', () => {
    render(<SubtitleAdminStudio />);

    // Switch to Mapping Rules tab -> verify all 25 rules exist
    fireEvent.click(screen.getByRole('button', { name: /對應規則 \(25\)/ }));
    MAPPING_RULE_REGISTRY.forEach((meta) => {
      expect(screen.getByTestId(`mapping-rule-${meta.id}`)).toBeInTheDocument();
    });

    // Switch to Coordination Rules tab -> verify all 14 coordination fields exist
    fireEvent.click(screen.getByRole('button', { name: /協調規則 \(14\)/ }));
    COORDINATION_REGISTRY.forEach((meta) => {
      expect(screen.getByTestId(`coh-rule-${meta.id}`)).toBeInTheDocument();
    });
  });

  it('persists edits to localStorage, produces Extension-compatible JSON, and resets cleanly', () => {
    render(<SubtitleAdminStudio />);

    // Open Presets tab and save a named preset
    fireEvent.click(screen.getByRole('button', { name: /預設組合管理/ }));
    const nameInput = screen.getByPlaceholderText(/命名組合/);
    fireEvent.change(nameInput, { target: { value: '後台展示版' } });
    fireEvent.click(screen.getByRole('button', { name: /儲存/ }));
    expect(screen.getByRole('status')).toHaveTextContent('後台展示版');

    // Verify stored config round-trips cleanly into Chrome Extension subtitleConfig.js
    const storedRaw = window.localStorage.getItem('shys_web_admin_presets_v1');
    expect(storedRaw).toBeTruthy();
    const parsedPresets = JSON.parse(storedRaw || '[]');
    const jsonForExt = exportConfigJson(parsedPresets[0].config, parsedPresets[0].name);
    const importedByExt = ExtConfig.importConfigJson(jsonForExt);
    expect(importedByExt.ok).toBe(true);
    if (importedByExt.ok) {
      expect(importedByExt.config.rules).toHaveLength(25);
      expect(Object.keys(importedByExt.config.coordination)).toHaveLength(14);
    }

    // Reset button restores defaults
    fireEvent.click(screen.getByRole('button', { name: /恢復預設/ }));
    expect(screen.getByRole('status')).toHaveTextContent('已恢復專案原始預設值');
  });

  it('wires offline engine outputs for acoustic rules (y, gap, blur, warp, vib, shake, tone) and all 14 event rules into preview states', () => {
    const cfg = cloneDefaultConfig();
    cfg.coordination.upright = false; // allow tone rotation to verify tone rule

    // 1. Acoustic rules on "loud" preset
    const loud = ADMIN_PREVIEW_PRESETS[0];
    const analyzedLoud = analyzeTakeExact(loud.chars, cfg.rules, cfg.coordination);
    const statesLoud = buildOfflinePreviewStates(analyzedLoud.tl, cfg, 1000);

    expect(statesLoud.some((s) => Math.abs(s.yOff) > 1)).toBe(true); // y
    expect(statesLoud.some((s) => (s.ml || 0) > 5)).toBe(true); // gap
    expect(statesLoud.some((s) => s.blur > 0.2)).toBe(true); // blur
    expect(statesLoud.some((s) => s.fx === 'liquify')).toBe(true); // warp
    expect(statesLoud.some((s) => s.fx === 'spiky')).toBe(true); // crack
    expect(statesLoud.some((s) => Math.abs(s.rot) > 0)).toBe(true); // tone

    // Enabling shake rule on trembling preset (e4) must propagate shakePx into preview states
    const shakeCfg = cloneDefaultConfig();
    shakeCfg.rules = shakeCfg.rules.map((r) => (r.id === 'shake' ? { ...r, on: true } : r));
    const tremblePreset = ADMIN_PREVIEW_PRESETS.find((p) => p.id === 'e4')!;
    const statesTremble = buildOfflinePreviewStates(
      analyzeTakeExact(tremblePreset.chars, shakeCfg.rules, shakeCfg.coordination).tl,
      shakeCfg,
      1000
    );
    expect(statesTremble.some((s) => (s.shakePx || 0) > 0)).toBe(true); // shake

    // Enabling upright must zero out tone rotation in preview states
    const uprightCfg = cloneDefaultConfig();
    uprightCfg.coordination.upright = true;
    const statesUpright = buildOfflinePreviewStates(
      analyzeTakeExact(loud.chars, uprightCfg.rules, uprightCfg.coordination).tl,
      uprightCfg,
      1000
    );
    expect(statesUpright.every((s) => s.rot === 0)).toBe(true);

    // 2. All 14 event rules on ADMIN_EVENT_SHOWCASE_PRESET
    const evCfg = cloneDefaultConfig();
    evCfg.rules = evCfg.rules.map((r) => ({ ...r, on: true }));
    const analyzedEv = analyzeTakeExact(
      ADMIN_EVENT_SHOWCASE_PRESET.chars,
      evCfg.rules,
      evCfg.coordination
    );
    const statesEv = buildOfflinePreviewStates(analyzedEv.tl, evCfg, 1000);
    expect(statesEv).toHaveLength(14);
    expect(statesEv[2].fx).toBe('bulge'); // fisheye
    expect(statesEv[5].echoPx).toBeGreaterThan(0); // echo
    expect(statesEv[9].alpha).toBeLessThan(0.8); // fadeout
    expect(statesEv[10].fx).toBe('ripple'); // tremble
    expect(statesEv[11].fontOverride).toContain('DFKai-SB'); // kaiti
    expect(statesEv[12].fx).toBe('spiky'); // roar
    expect(statesEv[13].sy).toBeGreaterThan(1); // surprise
  });
});
