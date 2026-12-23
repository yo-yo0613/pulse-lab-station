import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { KineticTypography } from '../../src/components/KineticTypography';
import type { AudioMetrics } from '../../src/types/speak';

const makeMetrics = (overrides: Partial<AudioMetrics> = {}): AudioMetrics => ({
  rawVolume: 0,
  smoothVolume: 0,
  pitchHz: 180,
  pitchNormalized: 0.5,
  pitchYOffset: 0,
  sustainedDuration: 0,
  isSustained: false,
  isStaccato: false,
  isVoiceActive: false,
  frequencyData: new Uint8Array(32),
  waveform: new Float32Array(32),
  ...overrides,
});

describe('Integration: AudioMetrics -> KineticTypography', () => {
  it('renders all characters cleanly in resting state', () => {
    render(
      <KineticTypography
        text="你好世界！"
        audioMetrics={makeMetrics()}
        noiseFloor={8}
        variant="hero"
        aestheticMode="monochrome"
      />
    );
    expect(screen.getByText('你')).toBeInTheDocument();
    expect(screen.getByText('世')).toBeInTheDocument();
    expect(screen.getByText('！')).toBeInTheDocument();
  });

  it('renders SVG explosion filter definition and applies active voice metrics without crashing', () => {
    const { container } = render(
      <KineticTypography
        text="爆麥測試！"
        audioMetrics={makeMetrics({
          rawVolume: 96,
          smoothVolume: 92,
          isVoiceActive: true,
          deltaRms: 0.75,
          deltaF0: 0.6,
          jitter: 4.2,
          hnrDb: 8.5,
        })}
        noiseFloor={8}
        variant="hero"
        aestheticMode="monochrome"
        darkSurface
        ktvMode
        activeCharIndex={2}
        voiceTune={{ pitchSemitones: 6, speedRate: 1.15, echoAmount: 0.7 }}
      />
    );
    const filter = container.querySelector('filter[id^="mats-impulse-burst-"]');
    expect(filter).not.toBeNull();
    expect(screen.getByText('爆')).toBeInTheDocument();
  });

  it('renders long 27-character TAG.06 card text without dropping characters', () => {
    const longLine = '等等先別笑！你剛才說的是真的嗎？冷靜一點聽我說完。';
    const { container } = render(
      <KineticTypography
        text={longLine}
        audioMetrics={makeMetrics({ smoothVolume: 75, isVoiceActive: true })}
        noiseFloor={8}
        variant="card"
        aestheticMode="monochrome"
        volumeSlice={new Float32Array(64).fill(72)}
        pitchSlice={new Float32Array(64).fill(0.6)}
      />
    );
    expect(container.textContent).toContain('冷');
    expect(container.textContent).toContain('完');
  });
});
