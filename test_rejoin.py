"""Offline checks for kick detection and rejoin: the screen classifier, a real
OCR pass (ocr.ps1) over a rendered kick dialog, and Bot.rejoin against a
scripted sequence of screens on a fake clock. Sends no input to the game."""
import tempfile
from pathlib import Path
from types import SimpleNamespace

from PIL import Image, ImageDraw, ImageFont

import ark_chem as eng

ok = True


def check(name, cond, extra=""):
    global ok
    ok &= bool(cond)
    print(("PASS " if cond else "FAIL ") + name + (f"  {extra}" if extra and not cond else ""))


def line(t, x, y, w=200, h=20):
    return {"t": t, "x": x, "y": y, "w": w, "h": h}


CHAT = [0, 760, 700, 1080]

# --- classifier
kick = [line("Kicked: You were idle for too long!", 760, 500, 400), line("ACCEPT", 930, 600, 80)]
check("kick message", eng.classify_screen(kick, CHAT) == ("offline", "Kicked: You were idle for too long!"))
check("lost connection", eng.classify_screen([line("Lost/timedout connection to host.", 700, 480)], CHAT)[0] == "offline")
check("menu", eng.classify_screen([line("JOIN LAST PLAYED SESSION", 100, 500)], CHAT)[0] == "menu")
check("chat ignored", eng.classify_screen([line("lol he got kicked", 100, 900)], CHAT) == (None, None))
check("in game", eng.classify_screen([line("(v358.24), Day: 2, Time 00:31", 629, 12)], CHAT) == (None, None))
check("button exact", eng.find_button(kick, eng.DISMISS_BUTTONS)["t"] == "ACCEPT")
check("button not partial", eng.find_button([line("OK then", 900, 600)], eng.DISMISS_BUTTONS) is None)

# --- real OCR on a rendered kick dialog (also proves the PowerShell bridge works)
img = Image.new("RGB", (1920, 1080), (20, 24, 30))
d = ImageDraw.Draw(img)
font = ImageFont.load_default(size=36)
d.text((640, 480), "Kicked: You were idle for too long!", fill=(235, 235, 235), font=font)
d.text((900, 600), "ACCEPT", fill=(235, 235, 235), font=font)
d.text((40, 900), "Bob: someone got kicked", fill=(235, 235, 235), font=font)
path = Path(tempfile.gettempdir()) / "tek_crafter_ocr_test.png"
img.save(path)
lines = eng.ocr_image(path)
kind, text = eng.classify_screen(lines, CHAT)
check("OCR reads the kick dialog", kind == "offline" and "idle" in text.lower(), repr(lines))
btn = eng.find_button(lines, eng.DISMISS_BUTTONS)
check("OCR finds ACCEPT", btn is not None and 880 < btn["x"] + btn["w"] / 2 < 1080, repr(btn))

# --- Bot.rejoin on a fake clock with scripted screens
clock = {"t": 1000.0}
eng.time = SimpleNamespace(time=lambda: clock["t"], sleep=lambda s: clock.__setitem__("t", clock["t"] + s),
                           strftime=__import__("time").strftime, localtime=__import__("time").localtime)


class FakeCtl:
    status = ""
    stats = None

    def check(self):
        pass

    def sleep(self, s):
        clock["t"] += s


def run_rejoin(screens, timing=None):
    """screens: list of OCR results, the last one repeats. Returns (result, clicks)."""
    seq = list(screens)
    clicks = []
    eng.read_screen_text = lambda: (seq.pop(0) if len(seq) > 1 else seq[0])
    eng.click = lambda x, y: clicks.append((x, y))
    eng.move_to = lambda x, y: None
    eng.screen_brightness = lambda: 90.0
    cfg = eng.load_config()
    cfg["timing"].update(timing or {})
    bot = eng.Bot(cfg, FakeCtl())
    return bot.rejoin(), clicks


menu = [line("JOIN LAST PLAYED SESSION", 100, 500, 300, 30)]
world = [line("(v358.24), Day: 2, Time 00:31", 629, 12)]
res, clicks = run_rejoin([kick, menu, [line("Loading...", 900, 900)], world])
check("rejoin: back in game", res is True)
check("rejoin: clicked ACCEPT then JOIN", clicks == [(970, 610), (250, 515)], repr(clicks))

res, clicks = run_rejoin([menu], {"rejoin_give_up_min": 2, "rejoin_retry_s": 30})
check("rejoin: gives up", res is False)
check("rejoin: retries JOIN every 30 s", 3 <= len(clicks) <= 5, repr(clicks))

res, clicks = run_rejoin([world])
check("rejoin: false alarm returns without clicking", res is True and not clicks)

print("ALL PASS" if ok else "SOME FAILED")
raise SystemExit(0 if ok else 1)
