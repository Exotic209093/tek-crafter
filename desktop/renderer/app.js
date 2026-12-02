// Tek Crafter renderer: talks to bot_server.py through window.tek
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

let cfg = null;
let keys = { start_key: "F9", stop_key: "F10" };
let status = { running: false };
let calBed = null;
let capturing = null;
let saveTimer = null;

// ---------------------------------------------------------------- tabs / window
$$(".tab").forEach((t) => t.addEventListener("click", () => {
  $$(".tab").forEach((x) => x.classList.toggle("active", x === t));
  $$(".page").forEach((p) => p.classList.toggle("hidden", p.dataset.page !== t.dataset.tab));
  if (t.dataset.tab === "stats") renderStats();
}));
$$(".winbtn").forEach((b) => b.addEventListener("click", () => tek.win(b.dataset.win)));

// ---------------------------------------------------------------- saving
function save() {
  if (!cfg || status.running) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => tek.send({
    cmd: "save",
    config: { stations: cfg.stations, layouts: cfg.layouts, inventory_craft: cfg.inventory_craft,
              cycle_wait_minutes: cfg.cycle_wait_minutes, app: cfg.app },
  }), 350);
}
function bindNum(sel, get, set) {
  const el = $(sel);
  el.value = get();
  el.oninput = () => { const v = parseFloat(el.value); if (!isNaN(v)) { set(v); save(); } };
}
function bindText(sel, get, set) {
  const el = $(sel);
  el.value = get();
  el.oninput = () => { set(el.value.trim()); save(); };
}

// ---------------------------------------------------------------- rendering
const targetsOf = (bed) => (cfg.bed_targets?.[bed]?.targets || []).length;
const layoutLabel = (st) => cfg.layouts[st.layout]?.label || st.layout;

function renderStations() {
  $("#stations").innerHTML = cfg.stations.map((st, i) => `
    <div class="station ${st.enabled === false ? "off" : ""}">
      <label class="check"><input type="checkbox" data-st="${i}" ${st.enabled !== false ? "checked" : ""}></label>
      <div><div class="sname">${esc(st.name)}</div><div class="slabel">${esc(layoutLabel(st))}</div></div>
      <div class="beds">${st.beds.map((b, j) => {
        const n = targetsOf(b);
        return `<span class="chip ${j === 0 ? "main" : ""} ${n ? "" : "none"}" title="${j === 0 ? "main bed" : "spare"}">
          ${esc(b)} <b>${n || "–"}</b></span>`;
      }).join("")}</div>
    </div>`).join("");
  $$("#stations input[data-st]").forEach((c) => c.onchange = () => {
    cfg.stations[+c.dataset.st].enabled = c.checked; renderStations(); renderStart(); save();
  });
}

function renderStart() {
  const first = cfg.stations.find((s) => s.enabled !== false);
  const opts = [`<option value="">Travel to the first station</option>`]
    .concat((first?.beds || []).filter(targetsOf).map((b) => `<option value="${esc(b)}">I just spawned on ${esc(b)}</option>`));
  const sel = $("#f-start");
  const keep = sel.value;
  sel.innerHTML = opts.join("");
  sel.value = [...sel.options].some((o) => o.value === keep) ? keep : "";
}

// ---- station recipes (chem bench / fabricator), crafted in order
const PRESETS = {
  chem: { "Sparkpowder": { slot: [1383, 372] }, "Cementing Paste": { slot: [1475, 372] },
          "Gunpowder": { slot: [1568, 372] } },
  fab: { "Advanced Rifle Bullet": { search: "advanced rifle" }, "Advanced Sniper Bullet": { search: "advanced sniper" },
         "Advanced Simple Bullet": { search: "advanced simple" } },
};
const CUSTOM = "__custom";

function renderStationRecipes(key) {
  const lay = cfg.layouts[key];
  const rs = (lay.recipes = lay.recipes || []);
  const presets = PRESETS[key];
  const box = $(`#rec-${key}`);
  box.innerHTML = rs.map((r, i) => {
    const preset = presets[r.name] && (r.slot ? !!presets[r.name].slot : presets[r.name].search === r.search) ? r.name : CUSTOM;
    const opts = Object.keys(presets).map((n) => `<option ${n === preset ? "selected" : ""}>${esc(n)}</option>`).join("") +
                 `<option value="${CUSTOM}" ${preset === CUSTOM ? "selected" : ""}>Other (search)…</option>`;
    return `<div class="srec ${r.enabled === false ? "off" : ""}">
      <div class="order">${i + 1}</div>
      <div class="slot ${r.enabled !== false ? "on" : ""}" data-i="${i}" title="click to turn on/off">
        <span class="qty">x${r.presses * 100}</span>
        <svg><use href="#${key === "fab" ? "i-bullet" : "i-flask"}"/></svg></div>
      <div class="field"><label>Item</label><select data-i="${i}" data-k="preset">${opts}</select></div>
      <div class="field"><label>Search text</label><input data-i="${i}" data-k="search" value="${esc(r.search || "")}"
        ${r.slot ? 'disabled placeholder="fixed slot"' : ""}></div>
      <div class="field"><label>Pull</label><input data-i="${i}" data-k="pull_amount" value="${esc(r.pull_amount || "")}" placeholder="none"></div>
      <div class="field"><label>A presses</label><input type="number" min="1" max="50" data-i="${i}" data-k="presses" value="${r.presses}"></div>
      <button class="iconbtn mv" data-mv="-1" data-i="${i}" ${i === 0 ? "disabled" : ""} title="earlier"><svg><use href="#i-up"/></svg></button>
      <button class="iconbtn mv" data-mv="1" data-i="${i}" ${i === rs.length - 1 ? "disabled" : ""} title="later"><svg><use href="#i-down"/></svg></button>
      <button class="iconbtn" data-del="${i}" title="remove"><svg><use href="#i-trash"/></svg></button>
    </div>`;
  }).join("");
  const on = rs.filter((r) => r.enabled !== false).map((r) => r.name);
  $(`#sum-${key}`).textContent = on.length ? "→ " + on.join(" → ") : "→ nothing selected";
  const redo = () => { renderStationRecipes(key); save(); };
  box.querySelectorAll(".slot").forEach((s) => s.onclick = () => { const r = rs[+s.dataset.i]; r.enabled = r.enabled === false; redo(); });
  box.querySelectorAll("select").forEach((sel) => sel.onchange = () => {
    const r = rs[+sel.dataset.i];
    delete r.slot; delete r.search;
    if (sel.value === CUSTOM) { r.name = "Custom"; r.search = ""; }
    else { r.name = sel.value; Object.assign(r, JSON.parse(JSON.stringify(presets[sel.value]))); }
    redo();
  });
  box.querySelectorAll("input").forEach((el) => el.oninput = () => {
    const r = rs[+el.dataset.i], k = el.dataset.k;
    if (k === "presses") { const v = parseInt(el.value); if (v > 0) r.presses = v; }
    else if (k === "search") { r.search = el.value; if (!presets[r.name]) r.name = el.value || "Custom"; }
    else r[k] = el.value.trim();
    save();
  });
  box.querySelectorAll("[data-mv]").forEach((b) => b.onclick = () => {
    const i = +b.dataset.i, j = i + +b.dataset.mv;
    [rs[i], rs[j]] = [rs[j], rs[i]]; redo();
  });
  box.querySelectorAll("[data-del]").forEach((b) => b.onclick = () => { rs.splice(+b.dataset.del, 1); redo(); });
}
$$("[data-addrec]").forEach((b) => b.onclick = () => {
  const key = b.dataset.addrec;
  const first = Object.keys(PRESETS[key])[0];
  cfg.layouts[key].recipes.push({ name: first, ...JSON.parse(JSON.stringify(PRESETS[key][first])),
                                  pull_amount: "1000", presses: 10, enabled: true });
  renderStationRecipes(key); save();
});

// Items craftable from your own inventory (full in-game names). The search
// text is the full name, so the first result is the right blueprint.
const INV_ITEMS = [
  "Stone Arrow", "Tranquilizer Arrow", "Bola", "Net Projectile", "Spear", "Wooden Club",
  "Slingshot", "Bow", "Torch", "Stone Pick", "Stone Hatchet", "Sickle", "Pike",
  "Wooden Shield", "Grappling Hook", "Flame Arrow", "Paintbrush", "Simple Bed",
  "Campfire", "Hide Sleeping Bag", "Cloth Shirt", "Cloth Pants", "Cloth Hat",
  "Cloth Gloves", "Cloth Boots", "Hide Shirt", "Hide Pants", "Hide Hat",
  "Hide Gloves", "Hide Boots", "Wooden Raft",
];
const ALIAS = { "net": "Net Projectile", "arrow": "Stone Arrow", "tranq arrow": "Tranquilizer Arrow" };

function recipeIcon(r) {
  const n = (r.name + " " + r.search).toLowerCase();
  return n.includes("arrow") || n.includes("bullet") || n.includes("spear") || n.includes("pike") ? "i-bullet"
       : n.includes("net") || n.includes("bola") ? "i-target" : "i-bag";
}
function normaliseInv(r) {
  // older entries used short names ("Net") - upgrade to the full name
  const full = ALIAS[(r.name || "").toLowerCase()] || INV_ITEMS.find((n) => n.toLowerCase() === (r.name || "").toLowerCase());
  if (full && r.custom !== true) { r.name = full; r.search = full.toLowerCase(); }
}
function renderRecipes() {
  const rs = cfg.inventory_craft.recipes;
  rs.forEach(normaliseInv);
  $("#recipes").innerHTML = rs.map((r, i) => {
    const known = !r.custom && INV_ITEMS.includes(r.name);
    const opts = INV_ITEMS.map((n) => `<option ${known && n === r.name ? "selected" : ""}>${esc(n)}</option>`).join("") +
                 `<option value="${CUSTOM}" ${known ? "" : "selected"}>Other (search)…</option>`;
    return `<div class="srec inv ${r.enabled === false ? "off" : ""}">
      <div class="order">${i + 1}</div>
      <div class="slot ${r.enabled !== false ? "on" : ""}" data-r="${i}" title="click to turn on/off">
        <span class="qty">x${r.presses}</span><svg><use href="#${recipeIcon(r)}"/></svg></div>
      <div class="field"><label>Item</label><select data-r="${i}">${opts}</select></div>
      <div class="field"><label>Search text</label><input data-k="search" data-r="${i}" value="${esc(r.search || "")}"
        ${known ? "disabled" : 'placeholder="type the item name"'}></div>
      <div class="field"><label>Pull</label><input data-k="pull_amount" data-r="${i}" value="${esc(r.pull_amount || "")}" placeholder="none"></div>
      <div class="field"><label>A presses</label><input type="number" min="1" max="50" data-k="presses" data-r="${i}" value="${r.presses}"></div>
      <button class="iconbtn mv" data-mv="-1" data-r="${i}" ${i === 0 ? "disabled" : ""} title="earlier"><svg><use href="#i-up"/></svg></button>
      <button class="iconbtn mv" data-mv="1" data-r="${i}" ${i === rs.length - 1 ? "disabled" : ""} title="later"><svg><use href="#i-down"/></svg></button>
      <button class="iconbtn" data-del="${i}" title="remove"><svg><use href="#i-trash"/></svg></button>
    </div>`;
  }).join("");
  const redo = () => { renderRecipes(); save(); };
  $$("#recipes .slot").forEach((s) => s.onclick = () => { const r = rs[+s.dataset.r]; r.enabled = r.enabled === false; redo(); });
  $$("#recipes select").forEach((sel) => sel.onchange = () => {
    const r = rs[+sel.dataset.r];
    if (sel.value === CUSTOM) { r.custom = true; r.name = r.search || "Custom"; }
    else { delete r.custom; r.name = sel.value; r.search = sel.value.toLowerCase(); }
    redo();
  });
  $$("#recipes input").forEach((el) => el.oninput = () => {
    const r = rs[+el.dataset.r], k = el.dataset.k;
    if (k === "presses") { const v = parseInt(el.value); if (v > 0) r.presses = v; }
    else if (k === "search") { r.search = el.value; r.name = el.value || "Custom"; }
    else r[k] = el.value.trim();
    el.closest(".srec").querySelector(".qty").textContent = "x" + r.presses;
    save();
  });
  $$("#recipes [data-mv]").forEach((b) => b.onclick = () => {
    const i = +b.dataset.r, j = i + +b.dataset.mv; [rs[i], rs[j]] = [rs[j], rs[i]]; redo();
  });
  $$("#recipes [data-del]").forEach((b) => b.onclick = () => { rs.splice(+b.dataset.del, 1); redo(); });
}
$("#btn-add").onclick = () => {
  cfg.inventory_craft.recipes.push({ name: "Stone Arrow", search: "stone arrow", pull_amount: "100", presses: 1, enabled: true });
  renderRecipes(); save();
};

function renderSlots() {
  const beds = cfg.stations.flatMap((st) => st.beds.map((b) => ({ b, st })));
  if (!calBed || !beds.some((x) => x.b === calBed)) calBed = beds[0]?.b;
  $("#slots").innerHTML = beds.map(({ b, st }) => {
    const n = targetsOf(b);
    return `<button class="bedslot ${b === calBed ? "sel" : ""} ${n ? "" : "none"}" data-bed="${esc(b)}">
      <span class="qty">${esc(st.name)}</span>
      <svg><use href="#${st.layout === "fab" ? "i-bullet" : "i-flask"}"/></svg>
      <span class="bname">${esc(b)}</span><span class="cnt">${n ? n + " aims" : "none"}</span></button>`;
  }).join("");
  $$(".bedslot").forEach((s) => s.onclick = () => { calBed = s.dataset.bed; renderSlots(); });
  $("#cal-name").textContent = calBed || "–";
}

function renderAll() {
  renderStations();
  renderStart();
  bindNum("#f-wait", () => cfg.cycle_wait_minutes, (v) => cfg.cycle_wait_minutes = v);
  renderStationRecipes("chem");
  renderStationRecipes("fab");
  renderRecipes();
  bindNum("#f-inv-wait", () => cfg.inventory_craft.wait_minutes, (v) => cfg.inventory_craft.wait_minutes = v);
  renderSlots();
  $("#k-start").textContent = keys.start_key;
  $("#k-stop").textContent = keys.stop_key;
  $("#k-panel").textContent = keys.panel_key || "Insert";
  $$(".keycap").forEach((k) => k.classList.remove("wait"));
  const ov = $("#f-overlay");
  ov.checked = cfg.app.overlay !== false;
  ov.onchange = () => { cfg.app.overlay = ov.checked; save(); };
  bindText("#f-ntfy", () => cfg.app.ntfy_topic || "", (v) => cfg.app.ntfy_topic = v);
  bindNum("#f-alert-missed", () => cfg.app.alert_missed ?? 5, (v) => cfg.app.alert_missed = Math.max(0, Math.round(v)));
  const job = cfg.app.last_job || "loop";
  $$("input[name=job]").forEach((r) => {
    r.checked = r.value === job;
    r.onchange = () => { cfg.app.last_job = r.value; save(); };
  });
  $("#hk-hint").textContent = `${keys.panel_key || "Insert"} panel  ·  ${keys.start_key} start / pause  ·  ${keys.stop_key} stop`;
}

// ---------------------------------------------------------------- controls
$("#btn-go").onclick = () => {
  if (status.running) {
    tek.send({ cmd: "toggle" });
    if (status.paused) tek.win("hide");        // resuming: back to the game
    return;
  }
  const job = $("input[name=job]:checked").value;
  tek.send({ cmd: "start", job, here: job === "loop" ? ($("#f-start").value || null) : null });
  tek.win("hide");                             // the bot needs ARK focused
};
$("#btn-stop").onclick = () => tek.send({ cmd: "stop" });
// save() is debounced: flush a just-typed topic before testing it
$("#btn-ntfy-test").onclick = () => {
  if (cfg && !status.running) { clearTimeout(saveTimer); tek.send({ cmd: "save", config: { app: cfg.app } }); }
  tek.send({ cmd: "test_notify" });
};
$("#btn-cal").onclick = () => calBed && tek.send({ cmd: "calibrate", bed: calBed });
for (const [id, which] of [["#k-panel", "panel_key"], ["#k-start", "start_key"], ["#k-stop", "stop_key"]]) {
  $(id).onclick = () => {
    if (status.running) return;
    capturing = which;
    $(id).textContent = "PRESS A KEY…";
    $(id).classList.add("wait");
    tek.send({ cmd: "capture_key", which });
  };
}

$("#btn-unskip-all").onclick = () => tek.send({ cmd: "unskip", key: "*" });
$$("[data-open]").forEach((b) => b.onclick = () => tek.send({ cmd: "open_folder", which: b.dataset.open }));

function fmtDur(s) {
  s = Math.max(0, Math.round(s));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}m ${String(s % 60).padStart(2, "0")}s`;
}
const pct = (ok, n) => (n ? Math.round((100 * ok) / n) : 0);
const clock = (t) => new Date(t * 1000).toTimeString().slice(0, 5);

// ---------------------------------------------------------------- stats tab
let stats = null;
function renderStats() {
  const s = stats;
  if (!s) return;
  const live = !s.ended;
  const end = s.ended || Date.now() / 1000;
  const tries = s.crafted + s.missed;
  $("#stats-when").textContent = live ? `LIVE · since ${clock(s.started)}` : `LAST · ${clock(s.started)}–${clock(s.ended)}`;
  const tile = (label, val, cls = "") => `<div class="tile ${cls}"><b>${val}</b><span>${label}</span></div>`;
  const rate = pct(s.crafted, tries);
  $("#tiles").innerHTML =
    tile("uptime", fmtDur(end - s.started)) +
    tile(s.job === "inventory" ? "rounds" : "cycles", s.cycles) +
    tile("queued", s.crafted, "g") +
    tile("missed", s.missed, s.missed ? "r" : "") +
    tile("success", tries ? rate + "%" : "–", tries && rate < 80 ? "r" : tries ? "g" : "") +
    tile("skipped now", Object.keys(s.skipped).length, Object.keys(s.skipped).length ? "y" : "") +
    (s.rejoins ? tile("rejoins", s.rejoins, "y") : "");

  // cycle bars: crafted (green) stacked under missed (red), newest right
  const cl = s.cycle_log.slice(-30);
  const max = Math.max(1, ...cl.map((c) => c.crafted + c.missed));
  $("#cycles").innerHTML = cl.length ? cl.map((c) => `
    <div class="cbar" title="cycle ${c.n} · ${clock(c.end)} · ${c.crafted} queued, ${c.missed} missed · ${fmtDur(c.secs)}">
      <div class="m" style="height:${(100 * c.missed) / max}%"></div>
      <div class="k" style="height:${(100 * c.crafted) / max}%"></div>
    </div>`).join("") : `<p class="hint">Bars appear after the first cycle.</p>`;
  const avg = cl.length ? cl.reduce((a, c) => a + c.secs, 0) / cl.length : 0;
  $("#cyc-sum").textContent = cl.length ? `avg ${fmtDur(avg)} per cycle` : "";

  // per bed
  const beds = {};
  for (const t of s.targets) {
    const b = (beds[t.bed] = beds[t.bed] || { ok: 0, fail: 0 });
    b.ok += t.ok; b.fail += t.fail;
  }
  const bedNames = Object.keys(beds).sort();
  $("#bedstats").innerHTML = bedNames.length ? bedNames.map((n) => {
    const b = beds[n], r = pct(b.ok, b.ok + b.fail);
    return `<div class="bedrow"><span class="bn">${esc(n)}</span>
      <div class="rate"><div style="width:${r}%" class="${r < 80 ? "lo" : ""}"></div></div>
      <span class="rn ${r < 80 ? "r" : "g"}">${r}%</span><span class="cnt">${b.ok} / ${b.ok + b.fail}</span></div>`;
  }).join("") : `<p class="hint">Nothing crafted yet.</p>`;

  // problem targets
  const now = Date.now() / 1000;
  const probs = s.targets.filter((t) => t.fail).sort((a, b) => b.fail - a.fail || a.name.localeCompare(b.name));
  $("#prob-sum").textContent = probs.length ? `${probs.length} with misses` : "none";
  $("#prob-sum").classList.toggle("r", probs.length > 0);
  $("#problems").innerHTML = probs.length ? probs.slice(0, 20).map((t) => {
    const key = `${t.bed}|${t.name}`;
    const until = s.skipped[key];
    const reasons = Object.entries(t.reasons).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${esc(k)} ×${v}`).join(" · ");
    return `<div class="prob">
      <span class="pn">${esc(t.name)}</span>
      <span class="pr">${reasons}</span>
      <span class="pc"><b class="r">${t.fail}</b> / ${t.ok + t.fail}</span>
      ${until && until > now
        ? `<button class="arkbtn small" data-unskip="${esc(key)}" ${live ? "" : "disabled"} title="skipped until ${clock(until)}">RETRY <b>${clock(until)}</b></button>`
        : `<span class="pok">${t.ok ? "recovering" : ""}</span>`}
    </div>`;
  }).join("") : `<p class="hint">No misses${tries ? " — every visit queued crafts" : ""}.</p>`;
  $$("[data-unskip]").forEach((b) => b.onclick = () => tek.send({ cmd: "unskip", key: b.dataset.unskip }));
  $("#btn-unskip-all").disabled = !live || !Object.keys(s.skipped).length;
}

function fmtLeft(t) {
  const s = Math.max(0, Math.round(t - Date.now() / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function onStatus(st) {
  status = st;
  const p = st.progress || null;
  const go = $("#btn-go");
  let title = "Idle", sub = "Ready", desc = "Pick a job and press START, or use your hotkey in game.";
  let prompt = `<span class="c">[${esc(keys.start_key)}] : Start</span>`;
  if (st.running) {
    if (st.stopping) { title = "Stopping"; sub = "finishing the current step"; }
    else if (st.paused) { title = "Paused"; sub = `press ${keys.start_key} to resume`; }
    else if (!st.focused) { title = "Waiting for ARK"; sub = "switch to the game window"; }
    else if (st.next_run) { title = "Waiting"; sub = `next run in ${fmtLeft(st.next_run)}`; }
    else { title = "Running"; sub = st.status || ""; }
    desc = st.job === "inventory" ? "Crafting from your own inventory." : "Stations loop: crafting at each bed, then waiting.";
    prompt = `<span class="c">[${esc(keys.start_key)}] : ${st.paused ? "Resume" : "Pause"}</span><br>` +
             `<span class="c">[${esc(keys.stop_key)}] : Stop</span><br>` +
             (p ? `<span class="g">${esc(p.station)} (${esc(p.bed)}) : ${p.done} / ${p.total}</span>` : "");
    go.querySelector("span").textContent = st.paused ? "RESUME" : "PAUSE";
    go.querySelector("use").setAttribute("href", st.paused ? "#i-play" : "#i-pause");
  } else if (st.calibrating) {
    title = "Calibrating"; sub = `${calBed || ""} - hands off the mouse`;
    prompt = `<span class="y">Calibrating…</span>`;
  } else {
    go.querySelector("span").textContent = "START";
    go.querySelector("use").setAttribute("href", "#i-play");
  }
  $("#st-name").textContent = title;
  $("#st-sub").textContent = sub;
  $("#st-desc").textContent = desc;
  $("#prompt").innerHTML = prompt;
  $("#r-station").textContent = p ? `${p.station} · ${p.bed}` : "–";
  $("#r-done").textContent = p ? `${p.done} / ${p.total}${p.failed ? `  (${p.failed} missed)` : ""}` : "–";
  $("#r-current").textContent = p?.current || "–";
  $("#r-cycle").textContent = p ? p.cycle : "–";
  $("#r-next").textContent = st.next_run ? fmtLeft(st.next_run) : "–";
  const run = st.run;
  $("#r-run").textContent = run ? `${run.crafted} queued · ${run.missed} missed · ${fmtDur(Date.now() / 1000 - run.started)}` : "–";
  $("#bar-fill").style.width = p && p.total ? `${(100 * p.visited) / p.total}%` : "0%";
  const busy = st.running || st.calibrating;
  $(".content").classList.toggle("locked", !!busy);
  $("#btn-cal").disabled = !!busy;
  $$("input[name=job]").forEach((r) => (r.disabled = !!busy));
  $("#f-start").disabled = !!busy;
}

// ---------------------------------------------------------------- log
let logFilter = "all", logQuery = "";
const logShown = (div) => (logFilter === "all" || div.dataset.cls === "bad") &&
  (!logQuery || div.textContent.toLowerCase().includes(logQuery));
function applyLogFilter() {
  const box = $("#log");
  for (const d of box.children) d.hidden = !logShown(d);
  box.scrollTop = box.scrollHeight;
}
$$("[data-lf]").forEach((b) => b.onclick = () => {
  logFilter = b.dataset.lf;
  $$("[data-lf]").forEach((x) => x.classList.toggle("active", x === b));
  applyLogFilter();
});
$("#log-q").oninput = () => { logQuery = $("#log-q").value.trim().toLowerCase(); applyLogFilter(); };
$("#log-clear").onclick = () => { $("#log").innerHTML = ""; };

function log(line) {
  const box = $("#log");
  const div = document.createElement("div");
  const cls = /^\s*!|FAILED|CRASH|PAUSED|did not open|never/.test(line) ? "bad"
            : /queued|OK$|saved|crafted/.test(line) ? "ok"
            : /^\[|calibrat|hotkey/.test(line) ? "sys" : "";
  const t = new Date().toTimeString().slice(0, 8);
  div.innerHTML = `<span class="t">${t}</span><span class="${cls}">${esc(line)}</span>`;
  div.dataset.cls = cls;
  div.hidden = !logShown(div);
  const atBottom = box.scrollTop + box.clientHeight >= box.scrollHeight - 30;
  box.appendChild(div);
  while (box.childElementCount > 1500) box.firstChild.remove();
  if (atBottom) box.scrollTop = box.scrollHeight;
}

// ---------------------------------------------------------------- events
tek.on((ev) => {
  if (ev.ev === "state") {
    const editing = cfg && document.activeElement?.matches?.("input, select");
    if (editing) {
      // keep the user's in-progress edits; only take server-owned data
      cfg.bed_targets = ev.config.bed_targets; keys = ev.keys; capturing = null;
      renderStations(); renderSlots();
    } else {
      cfg = ev.config; keys = ev.keys; capturing = null;
      if (!status.running) renderAll(); else { renderStations(); renderSlots(); }
    }
  } else if (ev.ev === "status") {
    onStatus(ev);
  } else if (ev.ev === "log") {
    log(ev.line);
  } else if (ev.ev === "stats") {
    stats = ev;
    if (!$('[data-page="stats"]').classList.contains("hidden")) renderStats();
  } else if (ev.ev === "fake_status") {   // screenshot test mode
    const t0 = Date.now() / 1000 - 4380;
    onStatus({ running: true, focused: true, job: "loop", status: "CB1B #12",
      progress: { station: "CB1", bed: "CB1B", current: "CB1B #12", done: 11, failed: 0, visited: 11, total: 17, cycle: 3 },
      run: { started: t0, crafted: 214, missed: 9, cycles: 2, skipped: 1 } });
    const tg = (bed, name, ok, fail, reasons = {}) => ({ bed, name, ok, fail, reasons });
    stats = { job: "loop", started: t0, ended: null, cycles: 8, crafted: 214, missed: 9,
      targets: [tg("CB1B", "CB1B #3", 6, 2, { "inventory never opened": 2 }), tg("CB1B", "CB1B #1", 8, 0),
                tg("CB2C", "CB2C #14", 0, 5, { "nothing to open there": 3, "inventory never opened": 2 }),
                tg("CB2C", "CB2C #2", 8, 0), tg("F1A", "F1A #7", 6, 2, { "no recipe could be crafted": 2 }), tg("F1A", "F1A #1", 80, 0)],
      skipped: { "CB2C|CB2C #14": Date.now() / 1000 + 2400 },
      cycle_log: Array.from({ length: 8 }, (_, i) => ({ n: i + 1, end: t0 + 540 * (i + 1), crafted: 25 + (i % 3), missed: i % 4 ? 1 : 2, secs: 410 + 20 * (i % 3) })),
      last_error: null };
    for (const l of ["Station CB1: beds CB1B, CB1A", "  travelling to CB1B", "[19:18:21] CB1 on CB1B (17 targets)",
                     "  CB1B #1: queued (5.7s)", "  ! CB2C #14: nothing to open there (attempt 1)", "  CB1B #11: queued (5.8s)"]) log(l);
  }
});
tek.send({ cmd: "state" });

// Esc closes the panel, like closing an inventory in game
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || capturing) return;
  if (document.activeElement?.matches?.("input, select")) { document.activeElement.blur(); return; }
  tek.win("hide");
});
