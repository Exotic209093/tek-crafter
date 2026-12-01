const o = document.getElementById("o");
const e = (s) => String(s ?? "").replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
const ERROR_SHOWN_S = 600;   // how long the last error stays on the HUD
let keys = { start_key: "F9", stop_key: "F10" };

function dur(s) {
  s = Math.max(0, Math.round(s));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h ? `${h}h${String(m).padStart(2, "0")}m` : `${m}:${String(s % 60).padStart(2, "0")}`;
}

tek.on((ev) => {
  if (ev.ev === "state") keys = ev.keys;
  if (ev.ev !== "status") return;
  if (ev.calibrating && !ev.running) { o.innerHTML = `<div class="y">Calibrating</div><div class="w">(hands off the mouse)</div>`; return; }
  if (!ev.running) { o.innerHTML = ""; return; }
  const now = Date.now() / 1000;
  const p = ev.progress, run = ev.run;
  let state = `<span class="y">${ev.paused ? "Paused" : ev.stopping ? "Stopping" : ev.focused === false ? "Waiting for ARK" : "Crafting"}</span>`;
  if (ev.next_run && !ev.paused) state = `<span class="y">Next run in ${dur(ev.next_run - now)}</span>`;
  else if (p?.current && !ev.paused && !ev.stopping) state += ` <span class="w">${e(p.current)}</span>`;
  let html =
    `<div>${state}</div>` +
    `<div class="c">[${e(keys.start_key)}] : ${ev.paused ? "Resume" : "Pause"} &nbsp; [${e(keys.stop_key)}] : Stop</div>`;
  if (p) {
    html += `<div class="g">${e(p.station)} (${e(p.bed)}) : ${p.done} / ${p.total}` +
            (p.failed ? ` <span class="r">(${p.failed} missed)</span>` : "") + ` &nbsp;<span class="w">Cycle ${p.cycle}</span></div>` +
            `<div class="bar"><div style="width:${p.total ? (100 * p.visited / p.total) : 0}%"></div></div>`;
  }
  if (run) {
    html += `<div class="s">Run ${dur(now - run.started)} · <span class="g">${run.crafted} queued</span>` +
            (run.missed ? ` · <span class="r">${run.missed} missed</span>` : "") +
            (run.skipped ? ` · <span class="y">${run.skipped} skipped</span>` : "") + `</div>`;
    const err = run.last_error;
    if (err && now - err[0] < ERROR_SHOWN_S) {
      html += `<div class="s r">! ${e(err[1])} <span class="w">(${dur(now - err[0])} ago)</span></div>`;
    }
  }
  o.innerHTML = html;
});
