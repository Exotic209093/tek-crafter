"""Offline checks for RunStats, un-skipping and the station phone alert.
Never touches the game. Run: python test_stats.py"""
import json
import time
from types import SimpleNamespace

import ark_chem as eng
import bot_server as srv

bad = 0


def check(name, ok):
    global bad
    bad += not ok
    print(f"{'ok  ' if ok else 'FAIL'} {name}")


# ---- RunStats
s = eng.RunStats("loop")
s.record("CB1B", "CB1B #1", True)
s.record("CB1B", "CB1B #2", False, eng.StepFailed("CB1B #2: inventory never opened"))
s.record("CB1B", "CB1B #2", False, "CB1B #2: inventory never opened")
s.skipped["CB1B|CB1B #2"] = time.time() + 600
s.skipped["CB1B|old"] = time.time() - 1          # expired: not reported
s.end_cycle()
snap = s.snapshot()
t2 = next(t for t in snap["targets"] if t["name"] == "CB1B #2")
check("counts", (snap["crafted"], snap["missed"], snap["cycles"]) == (1, 2, 1))
check("reason stripped", t2["reasons"] == {"inventory never opened": 2})
check("expired skip hidden", list(snap["skipped"]) == ["CB1B|CB1B #2"])
check("cycle log", snap["cycle_log"][0]["crafted"] == 1 and snap["cycle_log"][0]["missed"] == 2)
check("last error", snap["last_error"][1] == "CB1B #2: inventory never opened")
check("snapshot is JSON", bool(json.dumps(snap)))
t2["reasons"]["x"] = 1
check("snapshot copies reasons", "x" not in s.targets["CB1B|CB1B #2"]["reasons"])
s.record("CB1B", "CB1B #2", True)
check("success clears skip", "CB1B|CB1B #2" not in s.skipped)

# ---- un-skip requests from the app
ctl = SimpleNamespace(unskip={"CB1B|CB1B #3"}, stats=eng.RunStats("loop"))
ctl.stats.skipped = {"CB1B|CB1B #3": time.time() + 600, "CB2C|CB2C #1": time.time() + 600}
bot = SimpleNamespace(ctl=ctl, skip_until={("CB1B", "CB1B #3"): 1e12, ("CB2C", "CB2C #1"): 1e12},
                      fail_streak={("CB1B", "CB1B #3"): 2})
eng.Bot._apply_unskips(bot)
check("unskip one", list(bot.skip_until) == [("CB2C", "CB2C #1")] and not bot.fail_streak
      and list(ctl.stats.skipped) == ["CB2C|CB2C #1"])
ctl.unskip.add("*")
eng.Bot._apply_unskips(bot)
check("unskip all", not bot.skip_until and not ctl.stats.skipped and not ctl.unskip)

# ---- station alert threshold
sent = []
srv.notify = lambda cfg, key, title, msg, **kw: sent.append((key, title, msg))
fake = SimpleNamespace(cfg={"app": {"alert_missed": 3}})
r = {"station": "CB1", "bed": "CB1B", "total": 17, "crafted": 15, "missed": 2, "skipped": 0,
     "reasons": {"inventory never opened": 2}}
srv.Server.station_alert(fake, r)
check("below threshold: no alert", not sent)
srv.Server.station_alert(fake, dict(r, missed=4, skipped=1,
                                    reasons={"no recipe could be crafted": 3, "nothing to open there": 1}))
check("alert sent", len(sent) == 1 and sent[0][0] == "station-CB1")
check("alert text", "no recipe could be crafted x3, nothing to open there x1" in sent[0][2]
      and "1 skipped" in sent[0][2] and "recipes are ticked" in sent[0][2])
fake.cfg["app"]["alert_missed"] = 0
srv.Server.station_alert(fake, dict(r, missed=17))
check("0 turns alerts off", len(sent) == 1)

print("FAILURES:", bad)
raise SystemExit(1 if bad else 0)
