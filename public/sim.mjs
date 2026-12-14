export const cities = ["Ahmedabad", "Mumbai", "Delhi", "Bengaluru", "Goa"],
  routes = [
    "Old City",
    "Monsoon Mile",
    "Capital Circuit",
    "Garden Rush",
    "Sunset Coast",
  ],
  modes = ["Street Race", "Fare Frenzy", "Last Auto", "Team Fares"],
  paints = [
    "#00af6e",
    "#f54633",
    "#318eff",
    "#ff7ab2",
    "#8f64ee",
    "#ff8615",
    "#00c3cd",
    "#f7ca32",
  ];
export const limit = (m) => (m === 1 || m === 3 ? 2700 : 3600);
export const length = (i) => 2000 + 150 * i;
export const fares = (m) => m === 1 || m === 3;
export function initial() {
  return {
    t: 0,
    z: 0,
    x: 0,
    v: 0,
    b: 60,
    cash: 0,
    rider: 0,
    combo: 0,
    done: false,
    boost: false,
    hits: 0,
    drift: false,
  };
}
export const curve = (z, i) =>
  Math.sin(z / (52 - i * 3) + i) * 0.67 + Math.sin(z / 97 + i) * 0.33;
export const clamp = (n, l, h) => Math.max(l, Math.min(h, n));
export function item(n, i, m) {
  let r = (n * 137 + i * 73 + n * n * 19) % 101,
    k = n % 6;
  let type =
    fares(m) && k === 1
      ? "ride"
      : fares(m) && k === 4
        ? "stop"
        : k === 2 || k === 5
          ? "cone"
          : k === 0
            ? "chai"
            : k === 3
              ? "oil"
              : "coin";
  if (n % 11 === 0) type = "shortcut";
  if (n % 13 === 0) type = "vip";
  if (!fares(m) && n % 13 === 0) type = "coin";
  if (n % 17 === 0) type = "repair";
  return { type, x: ((r % 3) - 1) * 0.59, z: n * 46 };
}
export function tick(p, key, i, m) {
  if (p.done) return;
  p.t++;
  let turn = (key & 2 ? 1 : 0) - (key & 1 ? 1 : 0),
    brake = key & 4,
    c = curve(p.z, i);
  p.boost = !!(key & 8) && p.b >= 1.3 && !brake;
  p.drift = !!(brake && turn && p.v > 14);
  p.b = clamp(p.b + (p.boost ? -1.3 : p.drift ? 0.78 : 0.06), 0, 100);
  if (p.turbo > 0) {
    p.turbo--;
    p.boost = !brake;
  }
  let cap =
    Math.abs(p.x) > 0.91 ? 12 : brake ? (p.drift ? 16 : 6) : p.boost ? 43 : 28;
  p.v += clamp(cap - p.v, -0.85, p.boost ? 0.96 : 0.42);
  p.x = clamp(
    p.x +
      (turn * (p.drift ? 1.95 : 1.34) -
        (c * p.v) / 64 +
        (turn ? 0 : p.x * 0.22)) /
        30,
    -1.06,
    1.06,
  );
  const prev = p.z;
  p.z += p.v / 30;
  let n = Math.floor(p.z / 46),
    event = "";
  if (n > Math.floor(prev / 46)) {
    let a = item(n, i, m);
    if (
      Math.abs(a.x - p.x) <
      (a.type === "cone" || a.type === "oil" ? 0.206 : 0.34)
    ) {
      switch (a.type) {
        case "oil":
        case "cone":
          p.hits++;
          p.v *= 0.38;
          p.combo = 0;
          event = a.type === "cone" ? "Cone!" : "Oil slick!";
          break;
        case "shortcut":
          p.v = 46;
          p.b = 100;
          p.turbo = 75;
          event = "Shortcut • 2.5s sprint";
          break;
        case "chai":
          p.b = Math.min(100, p.b + 48);
          event = "Chai boost +48";
          break;
        case "repair":
          p.v = 32;
          p.b = 100;
          event = "Jugaad repair";
          break;
        case "ride":
          if (!p.rider) {
            p.rider = 1;
            event = "Passenger aboard";
          }
          break;
        case "stop":
          if (p.rider) {
            let money = p.rider * (150 + 25 * Math.min(4, p.combo++));
            p.cash += money;
            p.rider = 0;
            event = "+₹" + money + " fare";
          }
          break;
        case "vip":
          if (fares(m)) {
            p.rider = 2;
            event = "VIP • double fare";
            break;
          }
        default:
          p.cash += 50;
          p.b = Math.min(100, p.b + 20);
          event = "+₹50 • +20 boost";
      }
    }
  }
  if (m === 2 && p.t % 450 === 0 && p.z < (p.t / 30) * (21 + p.t / 600)) {
    p.out = true;
    p.done = true;
    return "Eliminated";
  }
  p.done = p.t >= limit(m) || (!fares(m) && p.z >= length(i));
  return event;
}
export function bot(p, i, m, j) {
  let a = item(Math.floor(p.z / 46) + 1, i, m),
    bad = ["cone", "oil"].includes(a.type);
  let target = bad ? (a.x === 0 ? (j % 2 ? 0.57 : -0.57) : 0) : a.x;
  if ((Math.floor(p.z / 46) * 7 + j * 5 + i) % 17 < j + 1)
    target = 0.57 * ((j % 3) - 1);
  let d = target - p.x;
  return (
    (d > 0.05 ? 2 : d < -0.05 ? 1 : 0) |
    (p.b > 35 && j < 5 ? 8 : 0) |
    (j > 2 && p.t % 80 < j ? 4 : 0)
  );
}
