# Tek Crafter

Crafting automation for ARK: Survival Evolved (1920x1080, first person). It
fast-travels between bed "stations", opens every chem bench / fabricator,
pulls resources and queues crafts, then waits and repeats. It can also craft
from your own inventory.

## Run

Desktop app (Electron UI + Python backend):

```
cd desktop
npm install
npx electron .
```

Hotkeys (rebindable in Settings): **F9** start / pause, **F10** stop.

Command line (no UI):

```
python ark_chem.py --now run                 # stations loop from config
python ark_chem.py --now run --stations CB1  # one station
python ark_chem.py --now test-bed CB1B        # craft one bed once
```

Needs Python 3.12+ with `numpy` and `Pillow`, and Node 20+.

## Layout

| Path | What |
|---|---|
| `ark_chem.py` | engine: input, screen checks, camera, benches, beds, loops |
| `bot_server.py` | JSON-lines backend the desktop app talks to |
| `desktop/` | Electron app (`main.js`, `renderer/`, `assets/`) |
| `calibrate_bed.py`, `aimfind.py` | sweep a room from a bed and save its bench aims |
| `slotpick.py` | tells recipe / stored stack / empty item slots apart |
| `ocr.ps1` | Windows built-in OCR; spots kick / disconnect screens and menu buttons |
| `templates/` | screen-check templates and room reference strips |
| `ark_chem_config.json` | stations, recipes, per-bed calibrated aims, hotkeys |
| `ark_chem_app.pyw` | old tkinter app (superseded by `desktop/`) |
| `test_checks.py`, `test_stats.py`, `test_rejoin.py` | offline checks (templates; run stats and alerts; kick detection and rejoin) |
| other `*_test.py`, `calib_*.py` | calibration / diagnosis helpers |

## Requirements in game

- ARK `Input.ini`, under `[/Script/Engine.InputSettings]`:
  `bEnableMouseSmoothing=False` and `bViewAccelerationEnabled=False`.
  With smoothing on, camera turns are not repeatable and aims drift.
- Keep the in-game mouse sensitivity unchanged after calibrating.
- Every bed the bot uses has a unique name (CB1A, CB1B, CB2A, ...).

## Kicked or disconnected

While waiting between cycles (every `timing.kick_check_s`, default 60 s) and
after any failed step, the bot reads the screen with Windows' built-in OCR. On
a kick or disconnect message ("Kicked: You were idle for too long!",
"Lost/timedout connection to host.", ...) or the main menu, it clicks the
message's button, then JOIN LAST PLAYED SESSION (via JOIN ARK if needed),
waits until it's back in the world, and respawns at the station. It retries
every `rejoin_retry_s` (30 s) and pauses with a phone alert after
`rejoin_give_up_min` (20 min). Set `kick_check_s` to 0 to turn this off.
