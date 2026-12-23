# SHYS Exhibition & Physical Hardware Checklist

> Automated tests **cannot** verify physical hardware or venue lighting. Complete this checklist on-site before every demo.

- [ ] **Audio Input / Microphone**: Verify OS mic input is unmuted, volume slider works, and `MIC×` header boost responds to live speech.
- [ ] **Quiet Room Check**: Record 2 seconds of silence and confirm result shows `0%` (`靜音潛行者`).
- [ ] **KORG nanoKONTROL2**: Connect via USB, verify header badge shows `connected`, test faders (pitch/speed/echo/mic gain) and transport buttons (`◀`, `▶`, `■`).
- [ ] **MIDI Hot-Unplug / Replug**: Unplug USB MIDI mid-session and replug; verify app does not freeze and reconnects cleanly.
- [ ] **Webcam Gesture Backup**: Test in actual venue lighting; verify left/right swipe only switches cards on selection screen. Confirm MIDI/keyboard works if lighting degrades gesture tracking.
- [ ] **HDMI Big Screen / Projector**: Verify `1920x1080` or `3840x2160` fullscreen has no clipping, readable Chinese subtitles, and unobstructed controls.
- [ ] **YouTube Extension Live Check**: Load unpacked `extension/` in Chrome/Edge, open a YouTube video with CC enabled, verify dynamic subtitles + `Test Explosion` button + ad skip reset.
- [ ] **Extended Demo Run**: Run 30+ minutes of continuous playback/switching and monitor browser memory/fan noise.
