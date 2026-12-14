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
export function initial(j = 0) {
  return {
    t: 0,
    z: [0, 0, 0, 4.8, 4.8, 9.6, 9.6, 9.6][j],
    x: [0, -0.56, 0.56, -0.28, 0.28, -0.56, 0, 0.56][j],
    vx: 0,
    impact: 0,
    bumps: 0,
    yaw: 0,
    gas: false,
    brake: false,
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
// Use race ticks rather than wall time so a checkpoint replay, the renderer
// and all eight racers see exactly the same traffic. Query just the local cells.
export function traffic(z, t, i, behind = 6, ahead = 146) {
  const list = [],
    time = t / 30,
    side = i % 2 ? -1 : 1;
  const first = 58 + 7.5 * time;
  for (
    let j = Math.max(0, Math.ceil((z - behind - first) / 119));
    first + j * 119 <= z + ahead;
    j++
  ) {
    const n = j + i;
    list.push({
      id: 2 * j,
      kind: n % 3 === 1 ? "car" : "taxi",
      z: first + j * 119,
      x: n % 3 === 2 ? 0 : -side * 0.635,
      v: 7.5,
      width: 0.34,
      depth: 3.43,
      variant: n % 4,
    });
  }
  for (
    let j = Math.max(0, Math.ceil((z - behind - 113) / 181));
    113 + j * 181 <= z + ahead;
    j++
  ) {
    const dog = (j + i) % 2 === 1;
    const phase = time * (dog ? 1.08 : 0.42) + j * 3.7 + i;
    list.push({
      id: 2 * j + 1,
      kind: dog ? "dog" : "cow",
      z: 113 + j * 181,
      x: side * (0.9 - 0.255 * Math.cos(phase)),
      dir: side * Math.sin(phase),
      v: 0,
      width: dog ? 0.26 : 0.354,
      depth: dog ? 2 : 2.35,
      variant: j % 3,
    });
  }
  return list;
}
function avoidStreet(p, i, target) {
  for (const a of traffic(p.z, p.t, i, 2, Math.max(13, p.v * 1.18))) {
    if (
      Math.abs(a.x - target) < a.width + 0.085 ||
      Math.abs(a.x - p.x) < a.width + 0.05
    ) {
      if (Math.abs(a.x) < 0.2) return p.x < 0 ? -0.57 : 0.57;
      return 0;
    }
  }
  return target;
}
function streetContact(p, i, prev) {
  for (const a of traffic(p.z, p.t, i, 4, 4 + p.v * 0.38)) {
    const dz = a.z - p.z,
      dx = p.x - a.x;
    if (
      Math.abs(dx) >= a.width ||
      dz <= -a.depth ||
      dz >= a.depth + (a.v === 0 ? p.v * 0.38 : 0)
    )
      continue;
    const side = dx < 0 ? -1 : 1;
    if (a.v === 0) {
      if (p.v < 0.001) continue;
      // Brake and divert around animals, leaving them unhurt.
      const away = a.x < 0 ? 1 : -1;
      // Limit steering correction per tick. Stop short of an animal if
      // another racer squeezes us toward it before the lane is clear.
      p.x += away * Math.min(0.04, a.width + 0.01 - dx * away);
      p.vx = away * 0.85;
      if (dz > 0 && dz < a.depth && prev <= a.z - a.depth) p.z = a.z - a.depth;
      if (p.yielded !== a.id) {
        p.v *= 0.48;
        p.yielded = a.id;
        p.combo = 0;
        return a.kind === "dog" ? "Braking • dog" : "Braking • cow";
      }
    } else {
      const impact = p.v - a.v;
      if (prev <= a.z - a.depth + 0.02 && dz >= 0) {
        p.z = a.z - a.depth;
        p.v = Math.max(0, a.v - Math.max(0, impact) * 0.23);
      } else {
        const outside = a.x + side * (a.width + 0.005);
        const away = Math.abs(outside) > 0.975 ? -side : side;
        p.x = clamp(a.x + away * (a.width + 0.005), -0.975, 0.975);
        p.vx = away * 0.36;
      }
      if (
        (p.lastCar !== a.id || p.t - p.lastCarTick > 32) &&
        Math.abs(impact) > 2
      ) {
        p.lastCar = a.id;
        p.lastCarTick = p.t;
        p.hits++;
        p.combo = 0;
        p.impact = 0.72;
        p.v *= 0.8;
        return a.kind === "taxi" ? "Taxi!" : "Traffic!";
      }
    }
  }
  return "";
}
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
    brake = key & 4;

  p.gas = !!(key & 16) && !brake;
  p.brake = !!brake;
  p.impact = Math.max(0, p.impact - 0.09);
  p.boost = p.gas && !!(key & 8) && p.b >= 1.3;
  p.drift = !!(brake && turn && p.v > 12);
  p.b = clamp(p.b + (p.boost ? -1.3 : p.drift ? 0.78 : 0.06), 0, 100);
  if (p.turbo > 0) {
    p.turbo--;
    p.boost = p.gas;
  }
  const shoulder = Math.abs(p.x) > 0.89;
  let acc = brake
    ? p.drift
      ? -11
      : -20
    : p.gas
      ? p.boost
        ? 18 * (1 - p.v / 59)
        : 11.8 * (1 - p.v / 39)
      : -1.7 - p.v * 0.085;
  if (shoulder && p.v > 11) acc -= 15;
  if (!p.boost && p.v > 28 && p.gas) acc = -8;
  p.v = clamp(p.v + acc / 30, 0, p.boost ? 43 : 46);
  const speed = Math.min(1, p.v / 8);
  // Neutral steering holds a lane. There is no camera or centring force.
  const target = turn * (p.drift ? 1.65 : 1.16) * speed;
  p.vx += (target - p.vx) * (p.drift ? 0.14 : 0.23);
  p.x = clamp(p.x + p.vx / 30, -0.975, 0.975);
  if (Math.abs(p.x) >= 0.975) p.vx *= -0.18;
  p.yaw +=
    (Math.atan2(p.vx * 5.6, Math.max(10, p.v)) * (p.drift ? 1.25 : 0.8) -
      p.yaw) *
    0.32;
  const prev = p.z;
  p.z += p.v / 30;
  let event = streetContact(p, i, prev);
  let n = Math.floor(p.z / 46);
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
  if (m === 2 && p.t % 450 === 0 && p.z < (p.t / 30) * (13.5 + p.t / 270)) {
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
  let d = avoidStreet(p, i, target) - p.x;
  return (
    16 |
    (d > 0.05 ? 2 : d < -0.05 ? 1 : 0) |
    (p.b > 35 && j < 5 ? 8 : 0) |
    (j > 2 && p.t % 80 < j ? 4 : 0)
  );
}

// 1.82 m x 2.8 m contact boxes in road coordinates. Solve the shallow axis
// first, separating the chassis and transferring velocity to both drivers.
export function contacts(cars) {
  for (let pass = 0; pass < 4; pass++) {
    let changed = false;
    for (let j = 1; j < cars.length; j++)
      for (let k = 0; k < j; k++) {
        let a = cars[k],
          b = cars[j];
        if (a.done || b.done) continue;
        const dz = b.z - a.z,
          dx = (b.x - a.x) * 5.6;
        let width = 1.82 - Math.abs(dx),
          depth = 2.8 - Math.abs(dz);
        if (width <= 0 || depth <= 0) continue;
        changed = true;
        const sx = dx < 0 ? -1 : 1,
          sz = dz < 0 ? -1 : 1;
        let impact;
        if (width < depth) {
          impact = Math.max(0, (a.vx - b.vx) * 5.6 * sx);
          let d = (width + 0.002) / 11.2;
          a.x = clamp(a.x - sx * d, -0.975, 0.975);
          b.x = clamp(a.x + (sx * 1.822) / 5.6, -0.975, 0.975);
          a.x = clamp(b.x - (sx * 1.822) / 5.6, -0.975, 0.975);
          let push = ((impact * 0.72) / 5.6) * sx;
          a.vx -= push;
          b.vx += push;
          if (impact > 1) {
            a.v *= 0.964;
            b.v *= 0.964;
          }
        } else {
          impact = Math.max(0, (a.v - b.v) * sz);
          const front = sz > 0 ? b : a,
            rear = sz > 0 ? a : b;
          rear.z = front.z - 2.805;
          rear.v = Math.max(0, rear.v - impact * 0.72);
          front.v = Math.min(46, front.v + impact * 0.48);
          if (impact > 2) {
            a.vx -= sx * 0.23;
            b.vx += sx * 0.23;
          }
        }
        if (impact > 0.9)
          for (const p of [a, b]) {
            if (p.impact <= 0) p.bumps++;
            p.impact = Math.max(p.impact, Math.min(1, 0.35 + impact / 12));
          }
      }
    if (!changed) break;
  }
}
export const grid = () => Array.from({ length: 8 }, (_, j) => initial(j));
export function advance(cars, keys, map, mode, level = 1) {
  let events = [];
  for (let j = 0; j < cars.length; j++) {
    let p = cars[j],
      key = keys[j];
    if (p.done) continue;
    if (j >= keys.length) {
      key = bot(p, map, mode, j + (1 - level) * 2);
      if ((p.t + 1 + j * 17) % 110 < [19, 9, 0][level] + j) key = 4;
      if (
        fares(mode) &&
        (Math.floor(p.z / 46) * 19 + j * 3) % 13 < [6, 3, 0][level]
      )
        key = 16;
      for (let other of cars) {
        if (
          other.done ||
          other.z <= p.z ||
          other.z - p.z > 6 ||
          Math.abs(other.x - p.x) > 0.35
        )
          continue;
        let side = p.x < -0.45 ? 2 : p.x > 0.45 ? 1 : other.x > p.x ? 1 : 2;
        key = (key & ~3) | side;
        break;
      }
    }
    events[j] = tick(p, key || 0, map, mode);
  }
  contacts(cars);
  return events;
}
