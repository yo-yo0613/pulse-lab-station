import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import { useVoiceTuner, type MidiNavCommand } from '../../src/hooks/useVoiceTuner';
import { VoiceTunerPanel } from '../../src/components/VoiceTunerPanel';

function TunerHarness() {
  const [navLog, setNavLog] = useState<MidiNavCommand[]>([]);
  const [micGain, setMicGain] = useState<number>(2.8);
  const tuner = useVoiceTuner({
    onMicGainChange: setMicGain,
    onNavCommand: (cmd) => setNavLog((prev) => [...prev, cmd]),
  });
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
      <output data-testid="nav-log">{navLog.join(',')}</output>
      <output data-testid="mic-gain">{micGain}</output>
    </div>
  );
}

describe('Integration: VoiceTunerPanel <-> useVoiceTuner', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    Reflect.deleteProperty(navigator, 'requestMIDIAccess');
  });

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

  it('drives VoiceTunerPanel sliders, R-button resets, and transport commands (Play/Record/Rewind/FF) from incoming MIDI events', async () => {
    let fakeNow = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => fakeNow);

    const input = {
      name: 'KORG nanoKONTROL2 Integration',
      onmidimessage: null as ((event: MIDIMessageEvent) => void) | null,
    };
    Object.defineProperty(navigator, 'requestMIDIAccess', {
      configurable: true,
      value: vi.fn().mockResolvedValue({
        inputs: new Map([['in-1', input]]),
        onstatechange: null,
      }),
    });

    const emitCc = (cc: number, value: number) => {
      input.onmidimessage?.({
        data: new Uint8Array([0xb0, cc, value]),
      } as unknown as MIDIMessageEvent);
    };

    render(<TunerHarness />);
    await act(async () => {
      await Promise.resolve();
    });

    act(() => {
      emitCc(4, 127); // Fader 5 -> pitch +8
      emitCc(7, 127); // Fader 8 -> mic gain 12
      emitCc(41, 127); // Play -> CALIBRATE
      fakeNow = 1600;
      emitCc(45, 127); // Record -> RECORD
      fakeNow = 2200;
      emitCc(43, 127); // Rewind -> PREV
      fakeNow = 2800;
      emitCc(44, 127); // FF -> NEXT
    });

    expect(screen.getByTestId('tune-json').textContent).toContain('"pitchSemitones":8');
    expect(screen.getByTestId('mic-gain').textContent).toBe('12');
    expect(screen.getByTestId('nav-log').textContent).toBe('CALIBRATE,RECORD,PREV,NEXT');

    // R5 resets pitch back to 0 without affecting nav log
    act(() => {
      emitCc(68, 127);
      emitCc(68, 0);
    });
    expect(screen.getByTestId('tune-json').textContent).toContain('"pitchSemitones":0');
  });
});
