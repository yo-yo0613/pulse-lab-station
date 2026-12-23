import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useVoiceTuner } from '../../src/hooks/useVoiceTuner';
import { VoiceTunerPanel } from '../../src/components/VoiceTunerPanel';

function TunerHarness() {
  const tuner = useVoiceTuner();
  return (
    <div>
      <VoiceTunerPanel
        voiceTune={tuner.voiceTune}
        onChange={tuner.setVoiceTune}
        onReset={tuner.resetVoiceTune}
        onApplyPreset={tuner.applyPreset}
        midiStatus={tuner.midiStatus}
        midiDeviceName={tuner.midiDeviceName}
        lastMidiCc={tuner.lastMidiCc}
        ccMap={tuner.ccMap}
        learningParam={tuner.learningParam}
        onToggleLearn={(param) => tuner.setLearningParam((prev) => (prev === param ? null : param))}
      />
      <output data-testid="tune-json">{JSON.stringify(tuner.voiceTune)}</output>
    </div>
  );
}

describe('Integration: VoiceTunerPanel <-> useVoiceTuner', () => {
  it('updates state when clicking presets and resets back to original', () => {
    render(<TunerHarness />);
    expect(screen.getByTestId('tune-json').textContent).toContain('"pitchSemitones":0');

    fireEvent.click(screen.getByRole('button', { name: /大魔王/ }));
    expect(screen.getByTestId('tune-json').textContent).toContain('"pitchSemitones":-6');

    fireEvent.click(screen.getByRole('button', { name: /原聲/ }));
    expect(screen.getByTestId('tune-json').textContent).toContain('"pitchSemitones":0');
  });

  it('syncs range sliders bidirectionally with hook state', () => {
    render(<TunerHarness />);
    const sliders = screen.getAllByRole('slider');
    expect(sliders.length).toBeGreaterThanOrEqual(3);

    fireEvent.change(sliders[0], { target: { value: '5' } });
    expect(screen.getByTestId('tune-json').textContent).toContain('"pitchSemitones":5');

    fireEvent.change(sliders[1], { target: { value: '1.25' } });
    expect(screen.getByTestId('tune-json').textContent).toContain('"speedRate":1.25');

    fireEvent.change(sliders[2], { target: { value: '0.6' } });
    expect(screen.getByTestId('tune-json').textContent).toContain('"echoAmount":0.6');
  });
});
