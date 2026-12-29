import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { SubtitleAdminStudio } from '../../src/components/shys-v2/SubtitleAdminStudio';
import { COORDINATION_REGISTRY, MAPPING_RULE_REGISTRY } from '../../src/shared/subtitleRules';
import ExtConfig from '../../extension/subtitleConfig.js';
import { exportConfigJson } from '../../src/shared/subtitleConfig';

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
});
