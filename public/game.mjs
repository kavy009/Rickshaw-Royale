import {
  cities,
  routes,
  modes,
  paints,
  initial,
  limit,
  length,
  fares,
  tick,
  bot,
  clamp,
} from "./sim.mjs";
import { render, preview } from "./draw.mjs";
const $ = (id) => document.getElementById(id),
  root = $("game");
const paths = {
  crown: "M1 5l6 5 5-8 5 8 6-5-3 14H4zm3 16h16v2H4z",
  play: "M5 2L22 12 5 22Z",
  group:
    "M9 11a4.5 4.5 0 1 0-.01 0M1 21v-3q0-5 8-5t8 5v3zm14-18a4 4 0 0 1 0 8 7 7 0 0 0 0-8m2 10q6 0 6 5v3h-4v-3q0-3-2-5",
  cup: "M5 2h14v2h4v4q0 6-7 6l-2 2v3h4v3H6v-3h4v-3l-2-2q-7 0-7-6V4h4zm0 4H3q0 5 4 6zm14 0-2 6q4-1 4-6z",
  garage: "M1 8l11-6 11 6v14h-3V10H4v12H1zm5 4h12v2H6zm0 4h12v2H6zm0 4h12v2H6z",
  pin: "M12 23Q3 14 3 10a9 9 0 1 1 18 0q0 4-9 13M12 6a4 4 0 1 0 .01 0",
  sound:
    "M2 8h4l6-5v18l-6-5H2zm13-1q6 5 0 10v-3q2-2 0-4zm3-4q10 9 0 18l-1-2q8-7 0-14z",
  mute: "M2 8h4l6-5v18l-6-5H2zm13 0 3 3 3-3 2 2-3 3 3 3-2 2-3-3-3 3-2-2 3-3-3-3z",
  settings: "M2 5h4V3h4v2h12v3H10v2H6V8H2zm0 10h12v-2h4v2h4v3h-4v2h-4v-2H2z",
  pause: "M5 3h5v18H5zm9 0h5v18h-5z",
  close: "M5 3l7 7 7-7 2 2-7 7 7 7-2 2-7-7-7 7-2-2 7-7-7-7z",
  arrow: "M7 3l10 9-10 9-2-2 8-7-8-7z",
};
const icon = (k) =>
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="' +
  paths[k] +
  '"/></svg>';
const button = (a, t, css = "", extra = "") =>
  '<button data-act="' +
  a +
  '" class="' +
  css +
  '" ' +
  extra +
  ">" +
  t +
  "</button>";
const ico = (a, k, name) =>
  button(a, icon(k), "icon", 'aria-label="' + name + '" title="' + name + '"');
const clean = (s) =>
  String(s)
    .replace(/[^a-zA-Z0-9 _-]/g, "")
    .trim()
    .slice(0, 14) || "Driver";
let pref = {
  name: "Driver " + Math.floor(100 + Math.random() * 900),
  paint: 0,
  map: 0,
  mode: 0,
  sound: true,
  music: false,
  low: false,
  xp: 0,
  wins: 0,
  runs: 0,
  best: {},
  level: 1,
};
try {
  Object.assign(pref, JSON.parse(localStorage.royale2 || "{}"));
} catch {}
const save = () => {
  try {
    localStorage.royale2 = JSON.stringify(pref);
  } catch {}
};
let map = pref.map,
  mode = pref.mode,
  race = null,
  view,
  token = 0,
  noticeTimer,
  audio,
  engine,
  gain,
  beat = 0,
  held = 0,
  touches = new Map(),
  roomInput =
    new URLSearchParams(location.search)
      .get("room")
      ?.toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .slice(0, 5) || "";
const clock = (t) =>
  Math.floor(t / 1800) +
  ":" +
  ((Math.floor(t / 30) % 60) + "").padStart(2, "0") +
  "." +
  ("0" + Math.floor(((t % 30) * 100) / 30)).slice(-2);
const score = (x, m = mode) => (fares(m) ? "₹" + x : clock(-x));
const level = () => 1 + Math.floor(pref.xp / 250);
function sound() {
  if (!window.AudioContext) return;
  if (!audio) {
    audio = new AudioContext();
    engine = audio.createOscillator();
    gain = audio.createGain();
    gain.gain.value = 0;
    engine.type = "triangle";
    engine.connect(gain).connect(audio.destination);
    engine.start();
  }
  if (audio.state === "suspended") audio.resume().catch(() => {});
}
function blip(hz = 520, len = 0.08, vol = 0.055) {
  if (!audio || !pref.sound) return;
  let o = audio.createOscillator(),
    g = audio.createGain();
  o.type = "triangle";
  o.frequency.value = hz;
  o.connect(g).connect(audio.destination);
  g.gain.value = vol;
  g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + len);
  o.start();
  o.stop(audio.currentTime + len);
}
setInterval(() => {
  if (pref.music && pref.sound && race?.playing && !race.paused && !race.p.done)
    blip(
      [
        165, 330, 247, 330, 196, 392, 247, 294, 146, 294, 220, 294, 165, 247,
        330, 440,
      ][beat++ % 16],
      0.17,
      0.065,
    );
}, 160);
function notice(s) {
  $("notice")?.remove();
  let el = document.createElement("div");
  el.id = "notice";
  el.textContent = s;
  el.role = "status";
  root.append(el);
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => el.remove(), 2700);
}
function home() {
  token++;
  view = "home";
  race = null;
  held = 0;
  touches.clear();
  if (gain) gain.gain.value = 0;
  root.innerHTML =
    '<div class="home"><nav>' +
    button(
      "garage",
      "<em>" +
        pref.name[0].toUpperCase() +
        "</em><div>" +
        pref.name +
        "<small>LV " +
        level() +
        " • " +
        pref.xp +
        " XP</small></div>",
      "profile",
    ) +
    button("help", "?", "icon", 'aria-label="How to play"') +
    ico("sound", pref.sound ? "sound" : "mute", "Toggle sound") +
    ico("settings", "settings", "Settings") +
    '</nav><section class="hero"><h1 class="logo">' +
    icon("crown") +
    'Rickshaw<span>Royale</span></h1><div class="tag">Meter down. Chaos on.</div>' +
    button("setup", icon("play") + "Play solo", "play primary") +
    button("multi", icon("group") + "Multiplayer", "play") +
    '</section><div class="bottom">' +
    button("garage", icon("garage") + "Garage") +
    button("board", icon("cup") + "Leaderboard") +
    button(
      "map",
      icon("pin") +
        "<div><small>Location</small>" +
        cities[map] +
        "</div>" +
        icon("arrow"),
      "loc",
    ) +
    "</div></div>";
}
function panel(key, title, body, back = "home") {
  view = key;
  $("veil")?.remove();
  root.insertAdjacentHTML(
    "beforeend",
    '<div class="veil" id="veil"><section class="panel" role="dialog" aria-label="' +
      title +
      '"><div class="head"><h2>' +
      title +
      "</h2>" +
      (back ? ico(back, "close", "Close") : "") +
      "</div>" +
      body +
      "</section></div>",
  );
}
const select = (k, label, title) =>
  '<div class="choice">' +
  button(k + "-", "‹", "", 'aria-label="Previous ' + k + '"') +
  "<div><small>" +
  label +
  "</small><h3>" +
  title +
  "</h3></div>" +
  button(k + "+", "›", "", 'aria-label="Next ' + k + '"') +
  "</div>";
const day = Math.floor((Date.now() + 19800000) / 86400000);
const dailyGoal = () =>
  fares(day % 3) ? "Earn ₹700" : "Finish in " + (85 + (day % 5) * 6) + "s";
const choices = () =>
  select(
    "city",
    routes[map] + " • " + (length(map) / 1000).toFixed(2) + " km",
    cities[map],
  ) + select("mode", "Game mode", modes[mode]);
const desc = () =>
  [
    "Beat seven drivers to the finish in under two minutes.",
    "Hit green IN to pick up a passenger, then pink OUT to collect your fare. Earn the most in 90 seconds.",
    "Pass the distance target every 15 seconds or get knocked out. First to finish wins.",
    "Race in two crews of four. Pick up at IN, deliver at OUT. Highest combined fares in 90 seconds wins.",
  ][mode];
const hint =
  "<p>Auto throttle • Steer with A/D or ←/→. Hold Space for boost. Brake with S or ↓ while turning to drift.</p>";
function setup() {
  panel(
    "setup",
    "Solo race",
    choices() +
      select("level", "AI drivers", ["Easy", "Normal", "Hard"][pref.level]) +
      "<p>" +
      desc() +
      "</p>" +
      hint +
      button("solo", icon("play") + "Start race", "primary") +
      button(
        "daily",
        "Daily • " +
          cities[day % 5] +
          " • " +
          (pref.day === day ? "Completed" : dailyGoal()),
      ),
  );
}
function multi() {
  panel(
    "multi",
    "Multiplayer",
    button("quick", "Quick match", "primary") +
      "<p>Join the next public race. Bots fill open seats after 12 seconds.</p>" +
      choices() +
      button("host", "Create private room") +
      '<p>Have a room code?</p><div class="row"><input id="code" aria-label="Room code" maxlength="5" placeholder="ABCDE" value="' +
      roomInput +
      '">' +
      button("join", "Join", "primary") +
      "</div>",
  );
}
function garage() {
  panel(
    "garage",
    "Garage",
    '<small>Public driver name</small><input id="name" maxlength="14" aria-label="Driver name" value="' +
      pref.name +
      '"><canvas title="Drag to rotate" width="280" height="280" id="sample"></canvas><div class="paint">' +
      paints
        .map((v, j) =>
          button(
            "paint" + j,
            j >= 6 && level() < j - 4 ? "★" : "",
            j === pref.paint ? "on" : "",
            'style="background:' + v + '" aria-label="Paint ' + (j + 1) + '"',
          ),
        )
        .join("") +
      "</div><small>Level " +
      level() +
      " • " +
      pref.wins +
      " wins • " +
      pref.runs +
      (pref.runs === 1 ? " race" : " races") +
      "</small><p>" +
      (level() < 3
        ? "Unlock turquoise at level 2 and gold at level 3."
        : "All paint colours unlocked.") +
      "</p>" +
      button("save", "Save driver", "primary"),
  );
  let car = $("sample"),
    angle = -0.52;
  preview(car, pref.paint, angle);
  car.onpointerdown = (e) => {
    car.setPointerCapture(e.pointerId);
    car.dataset.x = e.clientX;
  };
  car.onpointermove = (e) => {
    if (car.hasPointerCapture(e.pointerId)) {
      angle = clamp(
        angle + (e.clientX - Number(car.dataset.x)) * 0.015,
        -1.24,
        1.24,
      );
      car.dataset.x = e.clientX;
      preview(car, pref.paint, angle);
    }
  };
}
function settings() {
  panel(
    "settings",
    "Settings",
    [
      ["sound", "Sound"],
      ["music", "Race music"],
      ["low", "Low graphics"],
    ]
      .map(([a, t]) => button(a, t + " • " + (pref[a] ? "On" : "Off")))
      .join("") +
      button("full", "Toggle fullscreen") +
      button("help", "How to play"),
  );
}
function help() {
  panel(
    "help",
    "How to play",
    hint +
      "<p>On touchscreens, hold the arrow buttons and tap or hold boost. The auto accelerates by itself.</p><h3>Drive smart</h3><p>Avoid cones, slicks and road edges. Other autos are non-contact. Drifting and blue CHAI pickups refill boost. Green » gives a 2.5-second sprint. A green + gives instant speed and a full tank.</p><h3>Earn fares</h3><p>Drive through IN and then OUT. VIP doubles your next fare. Keep a clean streak for bonuses. In Last Auto, beat each distance target before the clock hits zero.</p>" +
      button("setup", "Choose race", "primary"),
  );
}
async function api(body) {
  const res = await fetch("/api/race", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(6500),
  });
  const v = await res.json();
  if (v.error) throw Error(v.error);
  return v;
}
async function board() {
  let t = ++token;
  panel(
    "board",
    "Leaderboard",
    choices() +
      "<small>Personal best • " +
      (pref.best[map + "-" + mode] != null
        ? score(pref.best[map + "-" + mode])
        : "—") +
      '</small><p>Top 10 • Individual results</p><div id="rows">Loading…</div>',
  );
  try {
    let { rows } = await api({ op: "board", map, mode });
    if (t === token && $("rows"))
      $("rows").innerHTML =
        rows
          .map(
            (r, j) =>
              '<div class="line">' +
              (j + 1) +
              "<b>" +
              clean(r.name) +
              '</b><span class="yellow">' +
              score(r.score) +
              "</span></div>",
          )
          .join("") || "Set the first record!";
  } catch {
    if (t === token && $("rows"))
      $("rows").textContent = "Leaderboard unavailable. Try again later.";
  }
}
function quit() {
  if (race?.id && !race.finished)
    api({ op: "leave", id: race.id, code: race.code }).catch(() => {});
  home();
}
function action(a) {
  sound();
  blip();
  if (a === "home") return home();
  if (a === "quit") return quit();
  if (a === "setup") return setup();
  if (a === "multi") return multi();
  if (a === "map")
    return panel(
      "map",
      "Choose city",
      cities
        .map((x, i) =>
          button("pick" + i, x + " • " + routes[i], i === map ? "primary" : ""),
        )
        .join(""),
    );
  if (a.startsWith("pick")) {
    map = pref.map = +a.slice(-1);
    save();
    return home();
  }
  if (a === "garage") return garage();
  if (a === "daily") {
    map = day % 5;
    mode = day % 3;
    return enter("solo");
  }
  if (a.startsWith("paint")) {
    let j = +a.slice(-1);
    if (j >= 6 && level() < j - 4) return notice("Unlocks at level " + (j - 4));
    let n = $("name").value;
    pref.paint = j;
    save();
    garage();
    $("name").value = n;
    return;
  }
  if (a === "save") {
    pref.name = clean($("name").value);
    save();
    return home();
  }
  if (a === "settings") return settings();
  if (a === "full") {
    if (!document.fullscreenEnabled)
      return notice("Use your browser’s fullscreen option");
    return (
      document.fullscreenElement
        ? document.exitFullscreen()
        : document.documentElement.requestFullscreen()
    ).catch(() => notice("Fullscreen unavailable"));
  }
  if (["sound", "music", "low"].includes(a)) {
    pref[a] = !pref[a];
    save();
    return view === "settings" ? settings() : home();
  }
  if (a === "help") return help();
  if (a === "board") return board();
  if (/^(mode|city|level)[+-]$/.test(a)) {
    let d = a.endsWith("+") ? 1 : -1;
    if (a.startsWith("city")) map = pref.map = (map + d + 5) % 5;
    if (a.startsWith("mode")) mode = pref.mode = (mode + d + 4) % 4;
    if (a.startsWith("level")) pref.level = (pref.level + d + 3) % 3;
    save();
    return { setup, multi, board }[view]();
  }
  if (["solo", "host", "quick", "join", "rematch"].includes(a)) return enter(a);
  if (a === "start") return sync(race, true);
  if (a === "copy" && !navigator.clipboard)
    return notice("Share code " + race.code);
  if (a === "copy")
    return navigator.clipboard
      .writeText(location.origin + "/?room=" + race.code)
      .then(() => notice("Invite link copied"))
      .catch(() => notice("Share code " + race.code));
  if (a === "pause") return pause();
  if (a === "resume") return resume();
  if (a === "again") return enter(race.solo ? "solo" : "quick");
}
root.onclick = (e) => {
  let a = e.target.closest("[data-act]")?.dataset.act;
  if (a) action(a);
};
home();
if (roomInput) {
  multi();
  history.replaceState(null, "", "/");
}
const names = [
  "Chintu",
  "Meera",
  "Bunty",
  "Zoya",
  "Kiran",
  "Monty",
  "Rani",
  "Arjun",
];
const line = (a, n, value) =>
  '<div class="line" style="' +
  (a.self ? "color:var(--y)" : "") +
  '">' +
  n +
  '<i class="dot" style="background:' +
  paints[a.paint] +
  '"></i><b>' +
  clean(a.name) +
  (a.self ? " (you)" : a.ai ? " • AI" : "") +
  "</b>" +
  value +
  "</div>";
async function enter(op) {
  let old = race,
    solo = op === "solo",
    code = op === "join" ? $("code").value.trim().toUpperCase() : undefined;
  if (op === "join" && !/^[A-Z0-9]{5}$/.test(code))
    return notice("Enter a five-character room code");
  let r = (race = {
    solo,
    op,
    p: initial(),
    keys: "",
    ack: 0,
    offset: 0,
    players: [],
    start: 0,
    playing: false,
    fail: 0,
  });
  held = 0;
  touches.clear();
  panel(
    "wait",
    solo ? "Starting engines" : "Connecting",
    "<p>Getting the grid ready…</p>",
    "quit",
  );
  const ts = Date.now();
  try {
    let res = await api(
      op === "rematch"
        ? { op, code: old.code, id: old.id }
        : { op, code, map, mode, name: pref.name, paint: pref.paint },
    );
    if (race !== r) return;
    Object.assign(r, {
      id: res.id,
      code: res.code,
      start: res.start,
      offset: res.now - (ts + Date.now()) / 2,
    });
    map = res.map;
    mode = res.mode;
  } catch (e) {
    if (race !== r) return;
    if (!solo) {
      home();
      multi();
      return notice(e.message);
    }
    r.offline = true;
  }
  if (solo) {
    r.players = [
      { name: pref.name, paint: pref.paint, p: r.p, self: 1, slot: 0 },
    ];
    r.start = Date.now() + r.offset + 3000;
    begin(r);
  } else sync(r);
}
async function sync(r, start = false) {
  if (r !== race || r.finished) return;
  if (r.busy) {
    if (start) r.launch = true;
    return;
  }
  clearTimeout(r.timer);
  r.busy = true;
  const ts = Date.now();
  try {
    let res = await api({
      op: start ? "start" : "sync",
      id: r.id,
      code: r.code,
      keys: r.keys.slice(r.ack),
      from: r.ack,
    });
    if (r !== race || r.finished) return;
    r.fail = 0;
    r.last = Date.now();
    if (!r.playing) {
      r.offset = res.now - (ts + Date.now()) / 2;
      r.start = res.start;
      r.players = res.players;
      if (r.start && r.start - res.now <= 3100) begin(r);
      else lobby(r);
    }
    if (r.playing) {
      for (const a of res.players) {
        let d = r.players.find((x) => x.slot === a.slot && !x.ai);
        if (a.self) {
          r.ack = a.p.t;
          if (a.p.done) r.verified = true;
        } else if (d) Object.assign(d, a);
      }
    }
  } catch (e) {
    if (r !== race) return;
    r.fail++;
    if (!r.playing && (r.fail > 3 || e.message === "Room expired")) {
      home();
      notice(e.message);
      return;
    }
    if (!r.playing) notice("Reconnecting…");
  } finally {
    r.busy = false;
    if (race === r && !r.finished) {
      let force = r.launch;
      r.launch = false;
      r.timer = setTimeout(
        () => sync(r, force),
        force ? 0 : r.playing ? 290 : 700,
      );
    }
  }
}
function lobby(r) {
  let owner = r.players[0].self;
  if (view !== "lobby")
    panel(
      "lobby",
      r.op === "quick" ? "Quick match" : "Private room",
      "<small>" +
        cities[map] +
        " • " +
        modes[mode] +
        "</small><p>" +
        desc() +
        '</p><div class="row"><h2 class="yellow">' +
        r.code +
        "</h2>" +
        button("copy", "Copy invite") +
        '</div><div id="roster"></div><div id="launch"></div>',
      "quit",
    );
  $("roster").innerHTML = r.players
    .map((a, j) => line(a, j + 1, j === 0 && !r.start ? "Host" : ""))
    .join("");
  const content = r.start
    ? "<p>Starting in " +
      Math.ceil((r.start - Date.now() - r.offset) / 1000) +
      "s • Bots fill empty seats</p>"
    : owner
      ? button(
          "start",
          "Start race • " + r.players.length + "/8",
          "primary wide",
        )
      : "<p>Waiting for host…</p>";
  if ($("launch").innerHTML !== content) $("launch").innerHTML = content;
}
function begin(r) {
  view = "race";
  r.playing = true;
  let me = r.players.find((a) => a.self);
  me.p = r.p;
  for (let j = r.players.length; j < 8; j++)
    r.players.push({
      name: names[j - 1],
      paint: (j + 2) % 8,
      p: initial(),
      ai: true,
      j,
    });
  r.players.forEach((a, j) => (a.team = j % 2));
  root.innerHTML =
    '<canvas id="road"></canvas><div id="hud"><div class="top"><div class="stat" id="pos"></div><div id="progress"></div><div class="stat" id="timer"></div>' +
    ico("pause", "pause", "Race menu") +
    '</div><div id="count"></div><div id="flash"></div><div class="gauge"><div class="stat" id="speed"></div><div class="stat" id="boost"></div></div><div class="touch">' +
    [1, 2, 4, 8]
      .map(
        (x, j) =>
          '<button data-key="' +
          x +
          '">' +
          ["◀︎", "▶︎", "Brake", "Boost"][j] +
          "</button>",
      )
      .join("") +
    "</div></div>";
  requestAnimationFrame((t) => frame(r, t));
}
const keymap = {
  ArrowLeft: 1,
  KeyA: 1,
  ArrowRight: 2,
  KeyD: 2,
  ArrowDown: 4,
  KeyS: 4,
  Space: 8,
  ShiftLeft: 8,
};
function pause() {
  if (!race?.playing || race.p.done || race.paused) return;
  held = 0;
  touches.clear();
  race.paused = Date.now();
  if (gain) gain.gain.value = 0;
  panel(
    "paused",
    race.solo ? "Paused" : "Race menu",
    (race.solo
      ? ""
      : "<p>The online race continues while this menu is open.</p>") +
      button("resume", "Resume", "primary") +
      (race.solo ? button("again", "Restart") : "") +
      button("quit", "Leave race"),
    "resume",
  );
}
function resume() {
  if (!race?.paused) return;
  if (race.solo) race.start += Date.now() - race.paused;
  race.paused = 0;
  $("veil")?.remove();
  view = "race";
}
window.addEventListener("keydown", (e) => {
  if (e.code === "Escape" && !e.repeat) {
    if (view === "paused") resume();
    else if (view === "race") pause();
    else if (view !== "home") quit();
    return;
  }
  if (!race?.playing || race.paused || race.p.done) return;
  if (keymap[e.code]) {
    e.preventDefault();
    held |= keymap[e.code];
  }
});
window.addEventListener("keyup", (e) => (held &= ~keymap[e.code]));
root.onpointerdown = (e) => {
  let el = e.target.closest("[data-key]");
  if (el) {
    sound();
    touches.set(e.pointerId, +el.dataset.key);
    el.setPointerCapture(e.pointerId);
    el.classList.add("active");
    e.preventDefault();
  }
};
root.onpointerup =
  root.onpointercancel =
  root.onlostpointercapture =
    (e) => {
      touches.delete(e.pointerId);
      e.target.classList.remove("active");
    };
window.addEventListener("blur", () => {
  held = 0;
  touches.clear();
  if (race?.solo) pause();
});
const rank = (a, b) =>
  fares(mode)
    ? b.p.cash - a.p.cash || b.p.z - a.p.z
    : !!a.p.out - !!b.p.out ||
      (a.p.z >= length(map) && b.p.z >= length(map)
        ? a.p.t - b.p.t
        : b.p.z - a.p.z);
const bar = (v) =>
  '<div class="track"><i style="width:' + clamp(v, 0, 100) + '%"></i></div>';
const teams = (r) =>
  [0, 1].map((t) =>
    r.players.reduce((n, a) => n + (a.team === t ? a.p.cash : 0), 0),
  );
function frame(r, tm) {
  if (r !== race || r.finished) return;
  if (r.paused && r.solo) return requestAnimationFrame((t) => frame(r, t));
  let p = r.p,
    now = Date.now(),
    elapsed = now + r.offset - r.start,
    target = clamp(Math.floor(elapsed * 0.03), 0, limit(mode)),
    key = held;
  for (let k of touches.values()) key |= k;
  if (r.paused) key = 0;
  let count =
    elapsed < 0 ? Math.ceil(-elapsed / 1000) : elapsed < 680 ? "GO!" : "";
  if (count !== r.count) {
    r.count = count;
    $("count").textContent = count;
    if (count) blip(count === "GO!" ? 950 : 460, 0.28, 0.11);
  }
  let aiLevel = r.solo ? pref.level : 1;
  while ((r.sim || 0) < target) {
    r.sim = (r.sim || 0) + 1;
    if (!p.done) {
      r.keys += key.toString(16);
      let event = tick(p, key, map, mode);
      if (event) {
        r.flash = event;
        r.until = now + 1050;
        blip(event.endsWith("!") ? 100 : 810, 0.23, 0.15);
      }
    }
    for (let a of r.players)
      if (a.ai && !a.p.done) {
        let j = a.j + (1 - aiLevel) * 2;
        let k = bot(a.p, map, mode, j);
        if ((r.sim + a.j * 17) % 110 < [31, 15, 0][aiLevel] + a.j) k = 4;
        if (
          fares(mode) &&
          (Math.floor(a.p.z / 46) * 19 + a.j * 3) % 13 < [6, 3, 0][aiLevel]
        )
          k = 0;
        tick(a.p, k, map, mode);
      }
  }
  for (let a of r.players)
    if (!a.ai && !a.self) {
      let dest = a.p.z + a.p.v * clamp((target - a.p.t) / 30, 0, 0.65);
      a.display = (a.display ?? dest) * 0.76 + dest * 0.24;
      a.side = (a.side ?? a.p.x) * 0.86 + a.p.x * 0.14;
    }
  let smooth = 1 - Math.exp(-Math.min(100, tm - (r.prev || tm)) / 110);
  r.prev = tm;
  p.lean =
    (p.lean || 0) * (1 - smooth) +
    smooth * ((key & 2 ? 1 : 0) - (key & 1 ? 1 : 0));
  if (gain) {
    gain.gain.value = pref.sound && !r.paused && !p.done && p.v ? 0.038 : 0;
    engine.frequency.value = 44 + p.v * 2.9;
  }
  if (!r.lastDraw || tm - r.lastDraw > (pref.low ? 31 : 13)) {
    r.lastDraw = tm;
    render($("road"), p, r.players, map, mode, pref.low, tm);
  }
  if (!r.hud || tm - r.hud > 80) {
    r.hud = tm;
    let place =
      r.players
        .slice()
        .sort(rank)
        .findIndex((a) => a.self) + 1;
    let next = Math.ceil((target + 1) / 450) * 450,
      dist = Math.ceil((next / 30) * (21 + next / 600));
    $("pos").innerHTML =
      mode === 3
        ? teams(r)
            .map(
              (v, i) =>
                (r.players.find((x) => x.self).team === i ? "★" : "") + "₹" + v,
            )
            .join(" / ") + "<small>Team fares</small>"
        : place + " / 8<small>Position</small>";
    $("timer").innerHTML =
      (fares(mode) ? "₹" + p.cash : clock(target)) +
      "<small>" +
      (fares(mode)
        ? Math.ceil((limit(mode) - target) / 30) + "s left"
        : "Time") +
      "</small>";
    $("progress").innerHTML =
      (r.fail
        ? "Reconnecting…"
        : mode === 2 && dist < length(map)
          ? Math.max(0, Math.ceil(dist - p.z)) +
            " m in " +
            Math.ceil((next - target) / 30) +
            "s"
          : fares(mode)
            ? p.rider
              ? (p.rider === 2 ? "VIP • " : "") + "Find OUT"
              : "Find IN"
            : Math.max(0, Math.ceil(length(map) - p.z)) + " m left") +
      bar(
        fares(mode) ? (target / limit(mode)) * 100 : (p.z / length(map)) * 100,
      );
    $("speed").innerHTML = Math.round(p.v * 3.6) + "<small>km/h</small>";
    $("boost").innerHTML =
      Math.round(p.b) + "%<small>Chai boost</small>" + bar(p.b);
    $("flash").textContent =
      now < r.until
        ? r.flash
        : p.drift
          ? "Drift"
          : p.boost
            ? "Boost!"
            : Math.abs(p.x) > 0.91
              ? "Back to road"
              : elapsed < 3700 && elapsed >= 680
                ? fares(mode)
                  ? "IN → OUT"
                  : "Steer • Auto throttle"
                : "";
  }
  if (p.done) {
    if (!r.ended) {
      r.ended = now;
      if (r.paused) resume();
      if (r.solo && r.id)
        api({ id: r.id, code: r.code, op: "sync", keys: r.keys, from: 0 })
          .then((v) => {
            r.verified = v.players.some((a) => a.self && a.p.done);
            r.replied = true;
          })
          .catch(() => (r.replied = true));
    }
    const wait = r.solo
      ? !r.replied && r.id
      : !r.verified ||
        r.players.some(
          (a) => !a.ai && !a.self && !a.stale && !a.p.done && a.p.t < p.t,
        );
    $("count").textContent = p.out ? "OUT" : wait ? "SYNC" : "FINISH";
    if (now - r.ended > (wait ? 6800 : 1000)) return results(r);
  }
  requestAnimationFrame((t) => frame(r, t));
}
function results(r) {
  r.finished = true;
  clearTimeout(r.timer);
  if (gain) gain.gain.value = 0;
  let rows = r.players.slice().sort(rank),
    place = rows.findIndex((a) => a.self) + 1,
    p = r.p,
    success = fares(mode) || (!p.out && p.z >= length(map)),
    team = rows.find((a) => a.self).team,
    sums = teams(r);
  let win = success && (mode === 3 ? sums[team] > sums[1 - team] : place === 1);
  let xp = win ? 125 : success ? 65 : 25;
  let daily =
    success &&
    map === day % 5 &&
    mode === day % 3 &&
    pref.day !== day &&
    (fares(mode) ? p.cash >= 700 : p.t <= 30 * (85 + map * 6));
  if (daily) {
    pref.day = day;
    xp += 150;
  }
  pref.xp += xp;
  pref.runs++;
  if (win) pref.wins++;
  let k = map + "-" + mode,
    s = fares(mode) ? p.cash : -p.t,
    pb = success && s > (pref.best[k] ?? -Infinity);
  if (pb) pref.best[k] = s;
  save();
  blip(win ? 988 : 410, 0.5, 0.22);
  panel(
    "result",
    p.out
      ? "Knocked out"
      : !success
        ? "Time up"
        : win
          ? "Victory!"
          : mode === 3
            ? sums[0] === sums[1]
              ? "Draw"
              : "Crew defeat"
            : "Finished #" + place,
    "<small>" +
      cities[map] +
      " • +" +
      xp +
      " XP " +
      (pb ? " • New best" : "") +
      (daily ? " • Daily complete" : "") +
      "</small><p>" +
      (mode === 3
        ? "Your crew ₹" + sums[team] + " vs ₹" + sums[1 - team] + " • "
        : "") +
      (r.verified ? "Server verified" : "Local result • Unverified") +
      "</p>" +
      rows
        .map((a, j) =>
          line(
            a,
            j + 1,
            (mode === 3 ? (a.team === team ? "★ " : "") : "") +
              (a.p.out
                ? "Out"
                : fares(mode)
                  ? "₹" + a.p.cash
                  : a.p.z >= length(map)
                    ? clock(a.p.t)
                    : Math.floor(a.p.z) + " m"),
          ),
        )
        .join("") +
      (["host", "join", "rematch"].includes(r.op) && r.verified
        ? button("rematch", "Rematch with friends", "primary")
        : button(
            "again",
            r.solo ? "Race again" : "New quick match",
            "primary",
          )) +
      button("home", "Main menu"),
  );
}
