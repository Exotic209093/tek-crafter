# Tek Crafter (ARK crafting bot)

See README.md for layout. Facts that aren't obvious from the code:

- Never drive the game while the user is playing it unasked. Test UI changes with an off-screen
  render: `$env:TEK_CAPTURE='<abs path>.png'; $env:TEK_CAPTURE_IDLE='1'; desktop\node_modules\electron\dist\electron.exe desktop`
  (backend runs with `--no-hotkeys`, writes `<name>_inventory.png` etc.).
- Camera turns are exact only with ARK mouse smoothing off (see README). ~5000 counts per 360.
- Bench/fab detection = cyan "[E] : Turn Off" template; own-inventory open = INVENTORY *or* CRAFTING
  header (the active tab's header is the bright one).
- The app is an in-game overlay: see-through panel toggled by the panel hotkey (default Insert, polled in
  bot_server.py), tray icon to open/quit, click-through HUD bottom-right. Never put overlay pixels where
  the bot reads the screen (top-left inventory headers, amount boxes, item grids).
- Text boxes: always `clear_box()` (click, End, Backspace). A click lands mid-text.
- The live app saves `ark_chem_config.json`; don't hand-edit it while the app is open.
- bot_server writes `logs/bot_YYYYMMDD.log` (every printed line) and `logs/health_YYYYMMDD.log`
  (each minute: RAM/commit, ARK private memory/handles/hung flag, backend memory). Check these first
  when an overnight run dies. ARK install is `C:\Program Files (x86)\Steam\steamapps\common\ARK`;
  Steam `logs\content_log.txt` "346110 state changed" lines give ARK start/exit times.
- Run loops set `Control.unattended`: when ARK loses focus mid-step, `check()` raises `FocusLost` once
  it's back and the loop closes UI and respawns at the station; after `refocus_idle_s` without user
  input it restores ARK itself, and failure pauses auto-resume after `auto_resume_min` idle. Any
  window popping up overnight (scheduled tasks!) used to wreck the run this way.
- Learned aim corrections live in `aim_offsets.json` ({bed: {target: yaw counts}}, applied on top of
  the config's calibrated aims, kept after the same nudge is needed twice; cleared when a bed is
  recalibrated). Targets failing `skip_after_fails` visits in a row are skipped `skip_minutes`.
  Failure screenshots: `shots/fail/` (newest 50).
- Phone alerts go to ntfy.sh (pause, crash, ARK hung 3 min, ARK window gone). The topic is in the
  git-ignored `ark_chem_local.json`, never in `ark_chem_config.json`: the GitHub repo is public and
  anyone with the topic can read the alerts.
- ARK froze mid-run on 1 Dec 2026 while SteelSeries GG's Moments recorder (`SteelSeriesCaptureSvc.exe`,
  hooks the game's rendering) sat at 14.8 GB and kept growing. The backend now closes it at bot start
  and every minute (`app.kill_capture`, default on; logged to the health log). While ARK's window is
  hung, `Control.check()` holds instead of sending input; a hang of 20 s+ raises `FocusLost` on recovery.
- Run stats: `ark_chem.RunStats` on `Control.stats` (per-target ok/fail + reasons, cycles, skips); the
  server streams it as `{"ev": "stats"}` for the Stats tab and saves the finished run to
  `logs/last_run.json`. `Control.unskip` takes retry requests from the app. `app.alert_missed` (default 5)
  sends a phone alert when one station pass misses that many targets. The bot can't tell an empty bench
  from a full one: pressing craft without materials raises no error.
- Kick/disconnect recovery (`Bot.off_server` / `Bot.rejoin`, `Disconnected`) reads the screen with
  `ocr.ps1` (Windows.Media.Ocr via PowerShell, ~1.5 s, no Python deps). Kick texts come from ARK's
  `ShooterGame/Content/Localization/Game/en/ShooterGame.archive`. OCR also reads chat, so
  `ui.chat_area` is ignored for kick phrases. ARK's `ShooterGame.log` is empty: no log to watch.
  Unverified in game: no real kick screenshot yet (`shots/fail/*off_server*` once one happens).
- Inventory crafting is still unverified in game (`shots/inv_debug/` holds per-step screenshots).

## Verify

```
python -m py_compile ark_chem.py bot_server.py calibrate_bed.py aimfind.py slotpick.py
python test_checks.py
python test_stats.py
python test_rejoin.py
node --check desktop/main.js; node --check desktop/renderer/app.js; node --check desktop/renderer/overlay.js
```
