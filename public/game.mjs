import {
  cities,
  routes,
  modes,
  paints,
  initial,
  limit,
  length,
  fares,
  grid,
  traffic,
  advance,
  clamp,
} from "./sim.mjs";
import { render, preview, showroom, minimap } from "./draw.mjs";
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
  ambience: true,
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
if (!pref.manual) {
  pref.manual = true;
  pref.music = true;
  pref.legacyBest = pref.best;
  pref.best = {};
}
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
let street, cityBed, weather, passGain, passMotor, passNoise, panner, hornWave;
let bus,
  track,
  grit,
  wind,
  whine,
  rumble,
  nextBeat = 0,
  bgmTimer,
  noiseBuffer;
function sound() {
  if (!window.AudioContext) return;
  if (!audio) {
    audio = new AudioContext();
    const node = (parent) => {
      const g = audio.createGain();
      g.gain.value = 0;
      g.connect(parent);
      return g;
    };
    let limiter = audio.createDynamicsCompressor();
    limiter.threshold.value = -12;
    limiter.ratio.value = 5;
    limiter.knee.value = 9;
    limiter.connect(audio.destination);
    bus = node(limiter);
    const harmonics = new Float32Array([
      0, 0.69, 0.51, 1, 0.56, 0.38, 0.49, 0.16, 0.065, 0.083, 0.047,
    ]);
    hornWave = audio.createPeriodicWave(
      new Float32Array(harmonics.length),
      harmonics,
    );
    bus.gain.value = pref.sound ? 0.69 : 0;
    track = node(bus);
    gain = node(bus);
    const filter = audio.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 580;
    filter.connect(gain);
    const oscillator = (type, output, vol) => {
      const g = node(output);
      g.gain.value = vol;
      const o = audio.createOscillator();
      o.type = type;
      o.connect(g);
      o.start();
      return o;
    };
    engine = oscillator("sawtooth", filter, 0.45);
    whine = oscillator("triangle", filter, 0.38);
    rumble = oscillator("square", filter, 0.17);
    let lfo = oscillator("sine", engine.frequency, 2.6);
    lfo.frequency.value = 19;
    noiseBuffer = audio.createBuffer(1, audio.sampleRate * 4, audio.sampleRate);
    const v = noiseBuffer.getChannelData(0);
    for (let j = 0; j < v.length; j++) v[j] = Math.random() * 2 - 1;
    const hiss = (f, out = bus) => {
      let g = node(out),
        b = audio.createBufferSource(),
        lp = audio.createBiquadFilter();
      lp.type = "bandpass";
      lp.frequency.value = f;
      b.buffer = noiseBuffer;
      b.loop = true;
      b.connect(lp).connect(g);
      b.start();
      return g;
    };
    wind = hiss(610);
    grit = hiss(2050);
    street = node(bus);
    cityBed = hiss(142, street);
    weather = hiss(2450, street);
    panner = audio.createStereoPanner
      ? audio.createStereoPanner()
      : audio.createGain();
    panner.connect(street);
    passGain = node(panner);
    passMotor = oscillator("triangle", passGain, 1);
    passNoise = hiss(860, panner);
    bgmTimer = setInterval(musicLoop, 65);
  }
  if (audio.state === "suspended") audio.resume().catch(() => {});
  mix();
}
function mix() {
  if (!audio) return;
  bus.gain.setTargetAtTime(
    pref.sound && !document.hidden ? 0.69 : 0,
    audio.currentTime,
    0.024,
  );
  track.gain.setTargetAtTime(
    pref.music && !race?.paused ? (race?.playing ? 0.62 : 0.77) : 0,
    audio.currentTime,
    0.035,
  );
}
function note(
  hz,
  len,
  vol,
  type = "sine",
  at = audio?.currentTime,
  parent = bus,
  end = hz,
) {
  if (!audio || !pref.sound) return;
  const g = audio.createGain(),
    o =
      type === "noise" ? audio.createBufferSource() : audio.createOscillator();
  if (type === "noise") {
    o.buffer = noiseBuffer;
  } else {
    o.type = type;
    o.frequency.value = hz;
    o.frequency.exponentialRampToValueAtTime(end, at + len);
  }
  o.connect(g).connect(parent);
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(vol, at + 0.008);
  g.gain.exponentialRampToValueAtTime(0.00005, at + len);
  o.start(at);
  o.stop(at + len + 0.03);
}
function musicLoop() {
  mix();
  if (!pref.sound || !pref.music || document.hidden || race?.paused) return;
  const driving = race?.playing && !race?.p.done,
    step = driving ? [0.124, 0.118, 0.12, 0.115, 0.131][map] : 0.147;
  nextBeat = Math.max(nextBeat, audio.currentTime);
  while (nextBeat < audio.currentTime + 0.18) {
    let j = beat % 16,
      bar = Math.floor(beat / 16) % 4,
      at = nextBeat;
    let root = [110, 82.407, 98, 73.416][bar];
    if (j % 4 === 0) note(152, 0.24, 0.27, "sine", at, track, 39);
    if (j % 8 === 4) {
      note(240, 0.15, 0.1, "triangle", at, track, 117);
      note(0, 0.12, 0.059, "noise", at, track);
    }
    if (j % 4 === 2 || j === 15) note(0, 0.052, 0.043, "noise", at, track);
    if ([0, 3, 6, 10, 12, 14].includes(j))
      note(root * (j === 6 ? 1.5 : 1), 0.29, 0.19, "triangle", at, track);
    // Eight-bar call and response over low drum bends and a soft drone.
    if (j === 0) {
      note(root * 2, step * 18, 0.086, "sine", at, track);
      note(root * 3.004, step * 17, 0.052, "sine", at, track);
    }
    if ([0, 5, 8, 11, 14].includes(j)) {
      note(
        j === 5 ? 385 : 241,
        0.195,
        0.145,
        "sine",
        at,
        track,
        j === 5 ? 268 : 108,
      );
      note(752, 0.091, 0.038, "triangle", at, track, 486);
    }
    const phrase = (Math.floor(beat / 64) + map) % 2;
    const pitch = (
      phrase
        ? [
            7,
            null,
            null,
            10,
            12,
            null,
            15,
            null,
            null,
            12,
            10,
            null,
            7,
            null,
            null,
            5,
          ]
        : [
            0,
            null,
            3,
            null,
            null,
            5,
            7,
            null,
            12,
            null,
            null,
            10,
            7,
            null,
            3,
            null,
          ]
    )[j];
    if (pitch !== null) {
      const f =
        220 * 2 ** ((pitch + (bar === 3 ? -2 : bar === 2 ? 5 : 0)) / 12);
      note(f, 0.49, 0.102, "triangle", at, track, f * 0.994);
      note(f * 2, 0.213, 0.03, "sine", at, track);
      note(f, 0.325, 0.031, "sine", at + step * 3, track);
    }
    beat++;
    nextBeat += step;
  }
}
function quiet() {
  if (!audio) return;
  for (let g of [gain, grit, wind, street])
    g.gain.setTargetAtTime(0, audio.currentTime, 0.026);
}
function driveSound(p, paused) {
  if (!audio) return;
  if (paused || p.done) return quiet();
  const t = audio.currentTime,
    rpm =
      37 +
      Math.min(2, Math.floor(p.v / 10)) * 5 +
      p.v * 1.1 +
      (p.v % 10) * 3.2 +
      (p.gas ? 16 : 0) +
      (p.boost ? 18 : 0);
  streetSound(p, t);
  engine.frequency.setTargetAtTime(rpm, t, 0.075);
  whine.frequency.setTargetAtTime(rpm * 2.015, t, 0.065);
  rumble.frequency.setTargetAtTime(rpm * 0.5, t, 0.052);
  gain.gain.setTargetAtTime(
    0.071 + (p.gas ? 0.135 : 0.015) + p.v * 0.0015,
    t,
    0.07,
  );
  grit.gain.setTargetAtTime(
    p.drift ? 0.17 : p.brake && p.v > 8 ? 0.07 : 0,
    t,
    0.036,
  );
  wind.gain.setTargetAtTime(p.v * 0.0019 + (p.boost ? 0.09 : 0), t, 0.095);
}
function blip(hz = 520, len = 0.08, vol = 0.055) {
  note(hz, len, vol, "triangle");
}
// A pair of diaphragm horns. Pressure builds rapidly, the two fundamentals
// settle at different rates, and the metal bell rings out after release.
let lastToot = -1;
function toot(at, root, vol, duration, output) {
  for (const ratio of [1, 1.238]) {
    const o = audio.createOscillator(),
      g = audio.createGain(),
      f = root * ratio;
    o.setPeriodicWave(hornWave);
    o.frequency.setValueAtTime(f * 0.905, at);
    o.frequency.exponentialRampToValueAtTime(f * 1.009, at + 0.026);
    o.frequency.exponentialRampToValueAtTime(f * 0.992, at + duration);
    o.frequency.exponentialRampToValueAtTime(f * 0.91, at + duration + 0.06);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(vol, at + 0.014);
    g.gain.linearRampToValueAtTime(vol * 0.8, at + duration);
    g.gain.exponentialRampToValueAtTime(0.0001, at + duration + 0.088);
    o.connect(g).connect(output);
    o.start(at);
    o.stop(at + duration + 0.095);
  }
}
function horn() {
  if (!audio || !pref.sound || race?.paused || race?.p.done) return;
  const t = audio.currentTime;
  if (t - lastToot < 0.41) return;
  lastToot = t;
  toot(t, 413, 0.19, 0.127, bus);
  toot(t + 0.203, 407, 0.177, 0.256, bus);
  toot(t + 0.353, 407, 0.02, 0.24, bus);
}
function streetSound(p, t) {
  if (!street) return;
  street.gain.setTargetAtTime(pref.ambience ? 0.85 : 0, t, 0.12);
  if (!pref.ambience || !pref.sound || document.hidden) return;
  cityBed.gain.setTargetAtTime(0.165 + 0.031 * Math.sin(t * 0.56), t, 0.3);
  weather.gain.setTargetAtTime(
    map === 1 ? 0.056 : map === 4 ? 0.041 * (1.1 + Math.sin(t * 0.87)) : 0.008,
    t,
    0.2,
  );
  let dz = Infinity,
    side = 0,
    v = 0;
  const near = traffic(p.z, p.t, map, 23, 42);
  for (const a of near) {
    if (!a.v) continue;
    if (Math.abs(a.z - p.z) < Math.abs(dz)) {
      dz = a.z - p.z;
      side = a.x - p.x;
      v = a.v;
    }
    if (
      a.z > p.z + 8 &&
      a.z < p.z + 21 &&
      a.id !== race.tooted &&
      Math.abs(a.x - p.x) < 0.4 &&
      t > (race.nextBeep || 0)
    ) {
      toot(t, 324 + map * 14, 0.041, 0.21, street);
      race.tooted = a.id;
      race.nextBeep = t + 4;
    }
  }
  for (const a of race.players) {
    if (a.self || a.stale || a.p.done) continue;
    if (Math.abs(a.p.z - p.z) < Math.abs(dz)) {
      dz = a.p.z - p.z;
      side = a.p.x - p.x;
      v = a.p.v;
    }
  }
  if (panner.pan)
    panner.pan.setTargetAtTime(clamp(side * 1.3, -0.95, 0.95), t, 0.075);
  const range = 1 / (1 + (dz / 8) ** 2);
  passNoise.gain.setTargetAtTime(
    range * (0.012 + Math.abs(p.v - v) * 0.006),
    t,
    0.068,
  );
  passMotor.frequency.setTargetAtTime(
    (78 + v * 2.48) * (1 + ((p.v - v) * Math.tanh(dz * 0.37)) / 340),
    t,
    0.046,
  );
  passGain.gain.setTargetAtTime(0.095 * range, t, 0.082);
  if (t > (race.nextStreet ??= t + 1.2)) {
    const k = (race.ambStep = (race.ambStep || 0) + 1);
    if (k % 3 === 1 && (map === 4 || map === 3 || map === 0)) {
      for (let j = 0; j < 3; j++)
        note(1760 - j * 190, 0.107, 0.018, "sine", t + j * 0.145, street, 2420);
    } else if (k % 4 === 2 && (map === 1 || map === 4)) {
      for (const hz of [139, 208])
        note(hz, 1.8, 0.049, "triangle", t, street, hz * 0.96);
    } else {
      toot(t, [285, 359, 310, 445][k % 4], 0.021, 0.15, street);
      if (k % 2) toot(t + 0.231, 359, 0.014, 0.24, street);
    }
    race.nextStreet = t + 4.25 + ((k * 7) % 5);
  }
}
function fx(event) {
  if (!audio) return;
  const t = audio.currentTime;
  if (event.startsWith("Braking")) {
    note(810, 0.3, 0.105, "triangle", t, bus, 308);
    note(0, 0.27, 0.111, "noise", t, bus);
  } else if (event.endsWith("!")) {
    note(155, 0.42, 0.5, "triangle", t, bus, 30);
    note(0, 0.245, 0.22, "noise");
    note(342, 0.11, 0.21, "square", t, bus, 67);
  } else
    [494, 659, 988].forEach((f, j) =>
      note(f, 0.22, 0.11, "sine", t + j * 0.065),
    );
}
document.addEventListener("visibilitychange", mix);
window.addEventListener("pointerdown", sound);
window.addEventListener("keydown", sound);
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
  quiet();
  root.innerHTML =
    '<div class="home"><canvas id="showroom" aria-label="Drag to turn your auto"></canvas><nav>' +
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
    "" +
    'Rickshaw<span>Royale</span></h1><div class="tag">Indian street racing</div>' +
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
  const canvas = $("showroom");
  let turn = 0,
    last = 0;
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    last = e.clientX;
  };
  canvas.onpointermove = (e) => {
    if (canvas.hasPointerCapture(e.pointerId)) {
      turn = clamp(turn + (e.clientX - last) * 0.007, -0.95, 0.25);
      last = e.clientX;
    }
  };
  let prev = -100;
  function show(t) {
    if (!canvas.isConnected) return;
    if (t - prev > (pref.low ? 83 : 40) && !race?.playing) {
      showroom(canvas, pref.paint, t, turn);
      prev = t;
    }
    requestAnimationFrame(show);
  }
  requestAnimationFrame(show);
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
  "<p>Hold W or ↑ to accelerate. Tap the map or press M for gaps. Steer with A/D or ←/→. Hold Space for boost. Brake with S or ↓ while turning to drift.</p>";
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
      ["music", "Music"],
      ["ambience", "City sounds"],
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
      "<p>On touchscreens hold Gas with your right thumb and steer with your left. Release to coast. Boost needs throttle. Press H to honk.</p><h3>Drive smart</h3><p>Your yellow arrow points toward the finish. Numbers match the other drivers. Orange shapes mark traffic and animals. Tap the map or press M for names and distances.</p><p>Steer around taxis, cars, cows and dogs. Avoid cones, slicks and road edges. Side contact knocks you off line. Braking early helps avoid rear-end collisions. Drifting and blue CHAI pickups refill boost. Green » gives a 2.5-second sprint. A green + gives instant speed and a full tank.</p><h3>Earn fares</h3><p>Drive through IN and then OUT. VIP doubles your next fare. Keep a clean streak for bonuses. In Last Auto, beat each distance target before the clock hits zero.</p>" +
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
  if (a === "horn") return horn();
  blip();
  if (a === "radar") return toggleRadar();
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
  if (["sound", "music", "ambience", "low"].includes(a)) {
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
  quiet();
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
        : {
            op,
            code,
            map,
            mode,
            name: pref.name,
            paint: pref.paint,
            level: pref.level,
          },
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
      r.ack = res.ack;
      const me = res.players.find((a) => a.self);
      if (me.p.done) r.verified = true;
      if (res.t >= r.confirmed) {
        const previous = r.p.done;
        r.confirmed = res.t;
        r.sim = res.t;
        r.cars = res.cars;
        for (let j = 0; j < r.players.length; j++) {
          let a = r.players[j],
            remote = res.players[j];
          if (remote) {
            a.inputs = remote.inputs;
            a.last = remote.last;
            a.stale = remote.stale;
          }
          a.p = r.cars[j];
        }
        r.p = r.cars[r.index];
        if (r.p.bumps > (r.lastImpact || 0)) {
          r.lastImpact = r.p.bumps;
          r.flash = "Contact!";
          r.until = Date.now() + 620;

          fx("Contact!");
        }
        if (previous && !r.p.done) {
          r.ended = 0;
          $("count").textContent = "";
        }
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
  // Comparing serialized HTML replaced the Start button every poll because
  // the browser normalizes tag whitespace. Keep the live button in place.
  if (r.launchContent !== content) {
    $("launch").innerHTML = content;
    r.launchContent = content;
  }
}
function toggleRadar() {
  if (!race?.playing || !$("gaps")) return;
  const board = $("gaps");
  board.hidden = !board.hidden;
  $("radar").parentElement.setAttribute("aria-expanded", String(!board.hidden));
}
function updateRadar(r) {
  const p = r.p;
  minimap($("radar"), r.players, p, map, mode);
  if ($("gaps").hidden) return;
  $("gaps").innerHTML =
    '<div class="legend">▶ You &nbsp; • &nbsp; Orange = traffic</div>' +
    r.players
      .slice()
      .sort((a, b) => b.p.z - a.p.z)
      .map((a) => {
        const dz = Math.round(a.p.z - p.z);
        const gap = a.self
          ? "YOU"
          : a.stale
            ? "OFFLINE"
            : a.p.out
              ? "OUT"
              : a.p.done
                ? "FINISH"
                : (dz > 0 ? "+" : "") + dz + " m";
        return (
          '<div class="gap' +
          (a.self ? " me" : "") +
          '"><i style="border-color:' +
          paints[a.paint] +
          '">' +
          (r.players.indexOf(a) + 1) +
          "</i><span>" +
          clean(a.name) +
          "</span><b>" +
          gap +
          "</b></div>"
        );
      })
      .join("");
}
function begin(r) {
  view = "race";
  r.playing = true;
  let me = r.players.find((a) => a.self);
  r.index = r.players.indexOf(me);
  r.humans = r.players.length;
  r.cars = grid();
  r.p = r.cars[r.index];
  r.sim = r.confirmed = 0;

  r.players.forEach((a, j) => (a.p = r.cars[j]));
  for (let j = r.players.length; j < 8; j++)
    r.players.push({
      name: names[j - 1],
      paint: (j + 2) % 8,
      p: r.cars[j],
      ai: true,
      j,
    });
  r.players.forEach((a, j) => (a.team = j % 2));
  root.innerHTML =
    '<canvas id="road"></canvas><div id="hud"><div class="top"><div class="stat" id="pos"></div><div id="navstrip"><div id="progress"></div>' +
    button(
      "radar",
      '<canvas id="radar"></canvas>',
      "radarbtn",
      'aria-label="Minimap and driver gaps" aria-expanded="false" title="Show driver gaps (M)"',
    ) +
    '</div><div class="stat" id="timer"></div>' +
    button("horn", "Horn", "toot") +
    ico("pause", "pause", "Race menu") +
    '</div><div id="gaps" hidden></div><div id="count"></div><div id="flash"></div><div class="gauge"><div class="stat" id="speed"></div><div class="stat" id="boost"></div></div><div class="touch">' +
    [1, 2, 8, 4, 16]
      .map(
        (x, j) =>
          '<button data-key="' +
          x +
          '">' +
          ["◀︎", "▶︎", "Boost", "Brake", "Gas"][j] +
          "</button>",
      )
      .join("") +
    "</div></div>";
  requestAnimationFrame((t) => frame(r, t));
}
const keymap = {
  ArrowUp: 16,
  KeyW: 16,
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
  quiet();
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
  if (e.code === "KeyM" && !e.repeat) toggleRadar();
  if (e.code === "KeyH" && !e.repeat) horn();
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

  while (r.keys.length < target) r.keys += key.toString(32);
  while (r.sim < target) {
    const inputs = r.players.slice(0, r.humans).map((a, j) => {
      if (j === r.index) return parseInt(r.keys[r.sim], 32) || 0;
      let input = a.inputs?.[r.sim - r.confirmed];
      const last = parseInt(a.inputs?.slice(-1) || a.last || "0", 32);
      return a.stale ? 0 : input ? parseInt(input, 32) : last & 24;
    });
    let before = p.bumps;
    let event = advance(r.cars, inputs, map, mode, r.solo ? pref.level : 1)[
      r.index
    ];
    r.sim++;
    if (r.sim > (r.audible || 0)) {
      if (p.bumps > before) {
        event = "Contact!";

        r.lastImpact = p.bumps;
      }
      if (event) {
        r.flash = event;
        r.until = now + 850;
        fx(event);
      }
      r.audible = r.sim;
    }
  }
  if (p.boost && !r.wasBoost && audio)
    note(180, 0.38, 0.083, "triangle", audio.currentTime, bus, 810);
  r.wasBoost = p.boost;
  driveSound(p, r.paused);
  if (!r.lastDraw || tm - r.lastDraw > (pref.low ? 31 : 13)) {
    r.lastDraw = tm;
    // Interpolate the fractional tick for fluid travel on 60/120 Hz screens.
    const dt = p.done ? 0 : clamp(elapsed * 0.001 - target / 30, 0, 1 / 30);
    const drawCars = r.players.map((a) => ({
      ...a,
      display: a.p.z + (a.p.done ? 0 : a.p.v * dt),
      side: clamp(a.p.x + a.p.vx * dt, -0.975, 0.975),
    }));
    render(
      $("road"),
      { ...p, z: p.z + p.v * dt, t: p.t + dt * 30 },
      drawCars,
      map,
      mode,
      pref.low,
      tm,
    );
  }
  if (!r.hud || tm - r.hud > 80) {
    r.hud = tm;
    updateRadar(r);
    let place =
      r.players
        .slice()
        .sort(rank)
        .findIndex((a) => a.self) + 1;
    let next = Math.ceil((target + 1) / 450) * 450,
      dist = Math.ceil((next / 30) * (13.5 + next / 270));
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
    $("speed").innerHTML =
      Math.round(p.v * 3.6) +
      "<small>km/h • " +
      (p.brake ? "Brake" : p.gas ? "Gas" : p.v > 0.1 ? "Coast" : "Idle") +
      "</small>";
    $("boost").innerHTML =
      Math.round(p.b) + "%<small>Chai boost</small>" + bar(p.b);
    const hazard = traffic(p.z, p.t, map, 0, Math.max(23, p.v * 1.85)).find(
      (a) => Math.abs(a.x - p.x) < a.width + 0.08 && a.z > p.z + 3,
    );
    $("flash").textContent =
      !p.gas && p.v < 1 && !p.done && elapsed >= 0
        ? "Hold W / ↑ or Gas"
        : now < r.until
          ? r.flash
          : hazard && p.v > 6
            ? hazard.kind + " ahead"
            : p.drift
              ? "Drift"
              : p.boost
                ? "Boost!"
                : Math.abs(p.x) > 0.91
                  ? "Back to road"
                  : elapsed < 3700 && elapsed >= 680
                    ? fares(mode)
                      ? "IN → OUT"
                      : "Hold W / ↑ or Gas"
                    : "";
  }
  if (!p.done && r.ended) {
    r.ended = 0;
    $("count").textContent = "";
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
  quiet();
  let rows = r.players.slice().sort(rank),
    place = rows.findIndex((a) => a.self) + 1,
    p = r.p,
    success = fares(mode) || (!p.out && p.z >= length(map)),
    team = rows.find((a) => a.self).team,
    sums = teams(r);
  let win = success && (mode === 3 ? sums[team] > sums[1 - team] : place === 1);
  if (audio)
    (win ? [392, 494, 587, 784] : [440, 370, 330]).forEach((hz, j) =>
      note(hz, 0.46, 0.14, "triangle", audio.currentTime + 0.13 * j),
    );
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
