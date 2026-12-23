# SHYS Regression Checklist

- [ ] **REG-01**: Silent all-zero recording returns `0%` (never ~37% fake score).
- [ ] **REG-02**: YouTube explosion ADSR envelope finishes `attack -> hold -> release -> idle` without mid-animation cutoff.
- [ ] **REG-03**: YouTube focal peak scale stays `<= 1.24` to avoid glyph collision on Traditional Chinese captions.
- [ ] **REG-04**: `START.` 2-second calibration timers cancel cleanly on Skip / unmount / double-click.
- [ ] **REG-05**: Learned MIDI CC (`CC 40/41/42`) takes priority over hardware nav commands and persists in `localStorage`.
- [ ] **REG-06**: Webcam swipe gestures are restricted to `PROMPT_VIDEO` (`allowSwipe=false` elsewhere) and stop tracks on unmount.
- [ ] **REG-07**: `useVoiceTuner` disconnects previous audio graph nodes and caps buffer cache at `MAX_BUFFER_CACHE = 6`.
- [ ] **REG-08**: `parseAndValidateTextEffect` rejects malformed JSON / invalid types / negative timings without throwing.
