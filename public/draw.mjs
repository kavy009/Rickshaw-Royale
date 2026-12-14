import { paints, curve, item, length, fares } from "./sim.mjs";
// Right-handed vehicle-local mesh coordinates in metres, y up, +z along track.
// Software rasterization keeps the same 3D models on browsers without WebGL.
const { sin, cos, PI, abs, min, max } = Math,
  TAU = PI * 2;
let ctx, W, H, F, horizon, eye, offset, camX, bend, sky, low;
let X = 0,
  Y = 0,
  Z = 0,
  S = 0,
  C = 1;
const black = "#111524",
  steel = "#b7c2c9",
  gold = "#ffc218",
  white = "#fff6cf";
const colors = new Map();
function tint(color, v) {
  const k = color + v;
  if (colors.has(k)) return colors.get(k);
  let i = parseInt(color.slice(1), 16),
    s =
      "rgb(" +
      [i >> 16, (i >> 8) & 255, i & 255]
        .map((x) => min(255, Math.round(x * v)))
        .join(",") +
      ")";
  if (colors.size < 1000) colors.set(k, s);
  return s;
}
function pose(x, y, z, a = 0) {
  X = x;
  Y = y;
  Z = z;
  S = sin(a);
  C = cos(a);
}
function point(x, y, z) {
  const r = F / max(0.12, Z + z * C - x * S);
  return [W / 2 + (X + x * C + z * S) * r, horizon + (eye - Y - y) * r];
}
function face(color, ...v) {
  ctx.beginPath();
  for (let j = 0; j < v.length; j += 3) {
    let x = v[j],
      y = v[j + 1],
      z = v[j + 2],
      d = Z + z * C - x * S;
    if (d <= 0.08) return;
    let r = F / d;
    ctx.lineTo(W / 2 + (X + x * C + z * S) * r, horizon + (eye - Y - y) * r);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}
function box(x, y, z, w, h, l, color) {
  let a = x - w / 2,
    b = x + w / 2,
    d = z - l / 2,
    e = z + l / 2,
    t = y + h;
  let cx = Z * S - X * C,
    cz = -Z * C - X * S;
  if (cx < a) face(tint(color, 0.68), a, y, d, a, t, d, a, t, e, a, y, e);
  if (cx > b) face(tint(color, 0.88), b, y, d, b, t, d, b, t, e, b, y, e);
  if (cz < d) face(color, a, y, d, a, t, d, b, t, d, b, y, d);
  if (cz > e) face(tint(color, 0.78), a, y, e, a, t, e, b, t, e, b, y, e);
  if (eye > Y + t) face(tint(color, 1.2), a, t, d, b, t, d, b, t, e, a, t, e);
  if (eye < Y + y) face(tint(color, 0.55), a, y, d, b, y, d, b, y, e, a, y, e);
}
function line(x, y, z, a, b, d, w, color) {
  let u = point(x, y, z),
    v = point(a, b, d);
  ctx.beginPath();
  ctx.moveTo(...u);
  ctx.lineTo(...v);
  ctx.lineWidth = max(0.6, (F * w) / Z);
  ctx.strokeStyle = color;
  ctx.stroke();
}
function text(str, x, y, z, size, color, maxW = 5) {
  let u = point(x, y, z),
    r = F / max(0.1, Z + z * C - x * S);
  if (size * r < 5) return;
  ctx.font = size * r + "px Anton, sans-serif";
  ctx.textAlign = "center";
  ctx.fillStyle = color;
  ctx.fillText(str, u[0], u[1], maxW * r);
}
function ring(x, y, z, a, b, n = 16) {
  let v = [];
  for (let j = 0; j < n; j++) {
    let k = (j * TAU) / n;
    v.push(x + a * cos(k), y, z + b * sin(k));
  }
  return v;
}
function tube(x, y, z, r, t, h, color, n = 12) {
  let v = ring(x, y, z, r, r, n),
    u = ring(x, y + h, z, t, t, n);
  for (let j = 0; j < n; j++) {
    let k = (j + 1) % n,
      a = ((j + 0.5) * TAU) / n;
    if (
      (X + x * C + z * S) * cos(a - Math.atan2(S, C)) +
        (Z + z * C - x * S) * sin(a - Math.atan2(S, C)) >
      0
    )
      continue;
    face(
      tint(color, 0.75 + Math.round(5 * cos(a + 1)) / 10),
      ...v.slice(3 * j, 3 * j + 3),
      ...v.slice(3 * k, 3 * k + 3),
      ...u.slice(3 * k, 3 * k + 3),
      ...u.slice(3 * j, 3 * j + 3),
    );
  }
  face(tint(color, 1.12), ...u);
}
function wheel(x, z, r, spin) {
  const side = x < 0 ? -1 : 1;
  for (let j = 0; j < 10; j++) {
    let a = PI * (1 + j / 10),
      b = a + PI / 10,
      y = r + r * cos(a),
      d = z + r * sin(a),
      t = r + r * cos(b),
      e = z + r * sin(b);
    face(
      j % 2 ? "#232631" : "#171920",
      x - 0.107,
      y,
      d,
      x + 0.107,
      y,
      d,
      x + 0.107,
      t,
      e,
      x - 0.107,
      t,
      e,
    );
  }
  for (let [s, color] of [
    [1, "#10111c"],
    [0.64, steel],
    [0.44, black],
    [0.2, gold],
  ]) {
    let v = [];
    for (let j = 0; j < 16; j++) {
      let a = (j * PI) / 8 + spin;
      v.push(x + side * 0.109, r + r * s * cos(a), z + r * s * sin(a));
    }
    face(color, ...v);
  }
}
function auto(col, spin, boost, brake, detail = true) {
  face("#120d2055", ...ring(0.22, 0.01, 0.16, 1.33, 1.91));
  face("#090e1da8", ...ring(0, 0.015, 0, 1, 1.54));
  wheel(0, 1.07, 0.31, spin);
  box(0, 0.25, 0.1, 1.52, 0.25, 2.55, black);
  box(0, 0.45, 0.98, 1.5, 0.82, 0.53, col);
  box(0, 1.22, 1.16, 1.35, 0.68, 0.08, "#6c9fa8");
  box(0, 0.88, 0.26, 1.3, 0.5, 0.24, "#301b21");
  box(0, 1.27, 0.61, 0.42, 0.4, 0.33, "#392323");
  for (let s of [-1, 1]) {
    wheel(s * 0.744, -1.105, 0.35, spin);
    box(s * 0.82, 0.52, 0, 0.095, 0.31, 2.1, col);
    box(s * 0.82, 0.8, 0, 0.1, 0.058, 2.1, gold);
    box(s * 0.798, 0.86, 0.94, 0.067, 1.05, 0.08, black);
    box(s * 0.797, 0.8, -0.33, 0.075, 1.12, 0.08, black);
    box(s * 0.852, 1.43, 0.8, 0.32, 0.04, 0.06, steel);
    box(s * 1.03, 1.42, 0.8, 0.15, 0.22, 0.12, black);
    box(s * 1.03, 1.45, 0.732, 0.12, 0.16, 0.016, "#9ad9e1");
  }
  box(0, 0.38, -0.93, 1.78, 0.63, 0.77, col);
  box(0, 0.99, -0.91, 1.76, 0.87, 0.77, "#222632");
  box(0, 1.83, -0.03, 1.84, 0.12, 2.66, "#181923");
  box(0, 1.95, -0.03, 1.78, 0.095, 2.56, gold);
  face(
    "#ffb71c",
    -0.89,
    2.04,
    -1.31,
    0.89,
    2.04,
    -1.31,
    0.75,
    2.17,
    -1.19,
    -0.75,
    2.17,
    -1.19,
  );
  for (let s of [-1, 1])
    face(
      s === 1 ? "#ffbf13" : "#e38d09",
      s * 0.89,
      2.04,
      -1.31,
      s * 0.89,
      2.04,
      1.25,
      s * 0.75,
      2.17,
      1.13,
      s * 0.75,
      2.17,
      -1.19,
    );
  face(
    "#ffda36",
    -0.75,
    2.17,
    -1.19,
    0.75,
    2.17,
    -1.19,
    0.75,
    2.17,
    1.13,
    -0.75,
    2.17,
    1.13,
  );
  for (let j = -2; j <= 2; j++)
    box(0.26 * j, 2.17, -0.02, 0.027, 0.018, 1.92, "#e5a924");
  box(0, 1.18, -1.31, 1.38, 0.55, 0.051, "#090e19");
  box(0, 1.215, -1.35, 1.29, 0.48, 0.021, "#436076");
  face(
    "#8ca9b1",
    -0.62,
    1.675,
    -1.37,
    0.62,
    1.675,
    -1.37,
    0.62,
    1.55,
    -1.37,
    -0.62,
    1.49,
    -1.37,
  );
  face(
    "#c2dbe44d",
    -0.6,
    1.24,
    -1.37,
    -0.12,
    1.68,
    -1.37,
    0.17,
    1.68,
    -1.37,
    -0.31,
    1.24,
    -1.37,
  );
  box(0, 1.01, -1.33, 1.8, 0.08, 0.065, gold);
  box(0, 0.94, -1.33, 1.79, 0.052, 0.065, white);
  for (let s of [-1, 1]) {
    box(s * 0.738, 0.082, -1.37, 0.247, 0.38, 0.14, "#111421");
    for (let t = -1; t <= 1; t++)
      box(s * 0.738 + t * 0.068, 0.099, -1.448, 0.022, 0.218, 0.011, "#292835");
  }
  box(0, 0.356, -1.4, 1.89, 0.13, 0.15, black);
  box(0, 0.421, -1.48, 1.85, 0.046, 0.03, steel);
  box(0, 0.35, -1.5, 0.62, 0.184, 0.06, gold);
  text("GJ  01  RR  017", 0, 0.382, -1.54, 0.133, black, 0.54);
  if (detail) {
    for (let j = -7; j <= 7; j++) {
      let y = 1.8 - 0.05 * abs(sin(j * 1.07));
      box(j * 0.108, y, -1.371, 0.068, 0.07, 0.035, j % 2 ? "#ff6a18" : gold);
    }
    for (let s of [-1, 1])
      for (let j = 0; j < 4; j++)
        box(s * 0.847, 1.16 + j * 0.165, -1.318, 0.025, 0.039, 0.022, steel);
  }
  box(0, 0.535, -1.342, 1.06, 0.33, 0.046, "#132436");
  text("HORN  OK", 0, 0.594, -1.377, 0.251, white, 0.94);
  for (let s of [-1, 1]) {
    box(s * 0.711, 0.505, -1.366, 0.236, 0.374, 0.08, black);
    box(
      s * 0.711,
      0.55,
      -1.414,
      0.18,
      0.19,
      0.029,
      brake ? "#fff4c5" : "#f72025",
    );
    box(s * 0.711, 0.75, -1.414, 0.18, 0.092, 0.029, "#ff9821");
    if (boost) {
      let z = -2.1 - 0.6 * sin(spin);
      face(
        "#51fafaad",
        s * 0.76,
        0.3,
        -1.5,
        s * 0.49,
        0.3,
        -1.5,
        s * 0.56,
        0.06,
        z,
      );
    }
  }
}
function palm(x, z, n) {
  let h = 6 + (n % 4);
  tube(x, 0, z, 0.23, 0.13, h, "#935739", 6);
  for (let j = 0; j < 10; j++) {
    let a = j * 2.4 + n,
      b = cos(a),
      d = sin(a),
      r = 2.5 + (j % 3) * 0.45,
      t = h + 1.6 - (j % 4) * 0.45;
    face(
      ["#237458", "#235c40", "#478445", "#648240"][j % 4],
      x,
      h,
      z,
      x + b * r * 0.53 + d * 0.5,
      t,
      z + d * r * 0.53 - b * 0.5,
      x + b * r,
      t - 1.58,
      z + d * r,
      x + b * r * 0.65 - d * 0.51,
      t - 0.25,
      z + d * r * 0.65 + b * 0.51,
    );
  }
}
function building(side, n, i) {
  const wall = [
      "#df8262",
      "#f4bc81",
      "#81b5b8",
      "#ce6a49",
      "#f1b68f",
      "#f9da9b",
    ][n % 6],
    h = 7 + (n % 4) * 3;
  const x = side * 10.9,
    u = side * 7.43;
  box(x, 0, 0, 6.8, h, 10.94, wall);
  box(x, h, 0, 7.22, 0.3, 11.1, "#f3b974");
  if (i === 0 || i === 2) {
    box(x, h + 0.26, 0, 6.25, 0.52, 10.7, "#cb7652");
    if (Z < 55)
      for (let k = -4; k <= 4; k += 2)
        box(u + side * 0.52, h + 0.72, k, 0.56, 0.58, 0.72, wall);
  }
  if (Z > 96 || X * side > ((W * Z) / F) * 0.59) return;
  for (let j = 4; j < h - 1; j += 3) {
    box(u, j - 0.28, 0, 0.42, 0.2, 11, "#ba6848");
    for (let k = -4; k <= 4; k += 2) {
      box(u, j, k, 0.15, 1.91, 1.29, "#ffdea4");
      box(
        u - side * 0.1,
        j + 0.08,
        k,
        0.18,
        1.72,
        1.12,
        i === 3 && (k + j) % 3 ? gold : "#394250",
      );
      if (!low && Z < 42) {
        box(u - side * 0.205, j + 0.08, k, 0.06, 1.71, 0.08, wall);
        box(u - side * 0.22, j + 1.78, k, 0.49, 0.12, 1.49, "#87413a");
        box(u - side * 0.15, j - 0.11, k, 0.64, 0.12, 1.59, "#935443");
      }
    }
    box(x, j, -5.5, 4, 1.76, 0.05, "#533c3e");
  }
  box(u, 0.05, 0, 0.24, 2.6, 8.53, "#463948");
  for (let k = -4; k <= 4; k += 2)
    box(u - side * 0.15, 0.05, k, 0.31, 2.6, 0.2, "#ffd49e");
  if (Z < 42 && !low) {
    for (let k = -4; k <= 4; k += 2) {
      box(u - side * 0.21, 0.19, k + 0.94, 0.38, 0.79, 1.62, "#875536");
      for (let j = 0; j < 4; j++)
        box(
          u - side * 0.28,
          0.99,
          k + 0.31 + j * 0.39,
          0.34,
          0.25,
          0.32,
          [gold, "#489869", "#ee5723", "#a72832"][(n + j) % 4],
        );
    }
  }
  box(u - side * 0.29, 2.5, 0, 1, 0.21, 10, "#ff8041");
  for (let k = -4; k <= 4; k += 2)
    box(u - side * 0.3, 2.48, k, 1.02, 0.24, 1, white);
  box(u - side * 0.23, 2.78, 0, 0.55, 1, 9.5, n % 2 ? "#18776e" : "#a43734");
  box(side * 7.32, 3.26, -4.5, 2.15, 1.14, 0.22, n % 2 ? "#05695f" : "#b23228");
  text(
    ["CHAI", "HOTEL", "MASALA", "CAFE", "MOTORS", "DHABA"][n % 6],
    side * 7.32,
    3.52,
    -4.63,
    0.65,
    white,
    1.95,
  );
}
function prop(type, t) {
  face("#070f235a", ...ring(0.13, 0, 0, 0.92, 0.54));
  if (type === "oil") {
    face("#171828", ...ring(0, 0.03, 0, 1.17, 1.32));
    face("#718399", ...ring(0.38, 0.04, 0, 0.46, 0.55));
    return;
  }
  if (type === "cone") {
    box(0, 0, 0, 1.07, 0.13, 1.07, black);
    tube(0, 0.13, 0, 0.5, 0.08, 1.36, "#ff4b0a");
    tube(0, 0.58, 0, 0.376, 0.29, 0.28, white);
    return;
  }
  const color =
    {
      shortcut: "#87ff2a",
      ride: "#41f69b",
      stop: "#ff6199",
      vip: gold,
      chai: "#41e6ff",
      repair: "#96ee5b",
    }[type] || gold;
  Y += 0.45 + 0.14 * sin(t / 240);
  box(0, 0, 0, 1.38, 1.41, 0.29, color);
  box(0, 0.08, -0.16, 1.24, 1.25, 0.04, "#102938");
  text(
    {
      shortcut: "»",
      ride: "IN",
      stop: "OUT",
      vip: "VIP",
      repair: "+",
      coin: "₹",
      chai: "CHAI",
    }[type],
    0,
    0.38,
    -0.21,
    0.8,
    color,
    1.08,
  );
}
function roadX(z) {
  return -camX + bend * z * z * 0.0023;
}
function row(z, y, x) {
  return [roadX(z) + x, y, z + offset];
}
function stripe(x, u, y, z, d, color) {
  face(
    color,
    ...row(z, y, x),
    ...row(z, y, u),
    ...row(d, y, u),
    ...row(d, y, x),
  );
}
export function render(canvas, p, drivers, i, m, lite, tm) {
  ctx = canvas.getContext("2d");
  W = canvas.clientWidth;
  H = canvas.clientHeight;
  low = lite;
  let scale = min(low ? 1 : 1.55, devicePixelRatio, 1920 / W);
  if (
    canvas.width !== Math.round(W * scale) ||
    canvas.height !== Math.round(H * scale)
  ) {
    canvas.width = Math.round(W * scale);
    canvas.height = Math.round(H * scale);
  }
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  offset = 8.45 + (p.boost ? 0.45 : 0);
  eye = 3.58;
  F = min(H * 0.94, W * 1.19);
  horizon = H * (W < H ? 0.397 : 0.326);
  camX = p.x * 5.6 - (p.lean || 0) * 0.56;
  bend = curve(p.z, i);
  let light = ["#ffe1b6", "#ccd6de", "#ffdab4", "#cd8eac", "#ffb167"][i];
  sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(
    0,
    ["#247ec0", "#536788", "#128acc", "#192147", "#be4663"][i],
  );
  sky.addColorStop(1, light);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, horizon + 3);
  let sun = ctx.createRadialGradient(
    W * 0.65,
    H * 0.17,
    H * 0.033,
    W * 0.65,
    H * 0.17,
    H * 0.25,
  );
  sun.addColorStop(0, "#fff6ce");
  sun.addColorStop(0.05, "#ffefbd88");
  sun.addColorStop(1, "#ffd68a00");
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, W, horizon);
  ctx.fillStyle = i === 4 ? "#43a5af" : "#aa886b";
  ctx.fillRect(0, horizon, W, H);
  pose(0, 0, 0);
  // Distant towers and domes
  pose(-camX, 0, 0);
  for (let j = -26; j <= 26; j++) {
    const x = j * 10 - p.z * 0.009,
      h = 8 + abs(sin(j * 23.31)) * 17;
    if (i === 4 && j >= 0) continue;
    box(
      x,
      0,
      188,
      9,
      h,
      7,
      i === 3 ? "#67527a" : i === 1 ? "#8b9faf" : "#d29a82",
    );
    if (!low && i !== 1 && j % 3 === 0)
      tube(x, h, 188, 4, 0.38, 6, "#da9e75", 8);
  }
  const last = Math.floor(p.z / 3);
  for (let n = last + 57; n >= last - 3; n--) {
    let z = max(-offset + 0.15, n * 3 - p.z),
      d = z + 3.04;
    stripe(
      -8,
      8,
      0,
      z,
      d,
      ["#494854", "#384457", "#514f55", "#262536", "#494354"][i],
    );
    for (let s of [-1, 1]) {
      stripe(s * 6, s * 8, 0.11, z, d, "#c4ae99");
      stripe(s * 5.85, s * 6.18, 0.08, z, d, n % 2 ? "#333140" : "#f4d697");
      stripe(s * 5.48, s * 5.59, 0.01, z, d, "#ffce63");
      if (n % 2) stripe(s * 1.76, s * 1.87, 0.01, z, d, white);
      if (!low) stripe(s * 4, s * 4.19, 0, z, d, "#0000000d");
    }
    if (n % 4 === 0) stripe(-6, 2, 0, z, z + 1.05, "#17182933");
  }
  let objects = [];
  function add(x, d, fn, a = 0) {
    if (d > -offset + 0.45 && d < 146) objects.push({ x, d, fn, a });
  }
  for (let n = Math.floor(p.z / 11); n * 11 - p.z < 140; n++) {
    let d = n * 11 - p.z;
    for (let side of [-1, 1]) {
      let j = n + (side === 1 ? 3 : 0);
      if ((i === 4 && side === 1) || j % 6 === 0 || (i === 3 && j % 2 === 0))
        add(0, d, () => palm(side * 7.2, 0, j));
      else add(0, d, () => building(side, j, i));
      if (!low && j % 4 === 0 && d > 0)
        add(0, d - 1, () => {
          let x = side * 6.62;
          tube(x, 0, 0, 0.27, 0.38, 0.65, "#ab593b", 7);
          for (let k = -1; k <= 1; k++)
            tube(
              x + k * 0.18,
              0.57,
              k * 0.15,
              0.3,
              0.08,
              1.2 + 0.2 * k,
              "#398249",
              6,
            );
        });
    }
    if (n % 3 === 0 && d > 0) {
      add(0, d, () => {
        for (let s of [-1, 1]) {
          box(s * 6.21, 0, 0, 0.105, 7, 0.105, "#423a3a");
          line(s * 6.21, 6.97, 0, s * 5, 7.3, 0, 0.09, steel);
          box(s * 5, 7.2, 0, 0.62, 0.15, 0.34, white);
          if (d > 7)
            line(
              s * 6.21,
              6.4,
              0,
              s * 6.21 + roadX(d + 33) - roadX(d),
              6.4,
              33,
              0.035,
              black,
            );
        }
        if (i === 1 || i === 3 || n % 9 !== 0) return;
        for (let j = -10; j < 10; j++) {
          let y = 5.9 + j * j * 0.008;
          face(
            [gold, "#fa5242", "#00b981", white][(10 + j) % 4],
            j * 0.62,
            y,
            0,
            (j + 1) * 0.62,
            y + 0.016 * j,
            0,
            j * 0.62 + 0.31,
            y - 0.78,
            0.14,
          );
        }
      });
    }
  }
  for (let n = Math.floor(p.z / 46) + 1; n * 46 - p.z < 146; n++) {
    let a = item(n, i, m);
    add(a.x * 5.6, a.z - p.z, () => prop(a.type, tm), 0.2 * sin(tm / 330));
  }
  if (!fares(m))
    add(0, length(i) - p.z, () => {
      for (let s of [-1, 1]) box(s * 5.95, 0, 0, 0.4, 6, 0.44, black);
      box(0, 5, 0, 12, 1.7, 0.28, black);
      for (let j = -10; j < 10; j += 2)
        for (let k = 0; k < 2; k++)
          box((j + k) * 0.6 + 0.3, 5 + k * 0.75, -0.17, 0.6, 0.75, 0.08, white);
      box(0, 4.86, -0.28, 5, 1.96, 0.16, gold);
      text("FINISH", 0, 5.3, -0.4, 1.33, black, 4.4);
    });
  let labels = [];
  for (let [j, a] of drivers.entries()) {
    let d = a.self ? 0 : (a.display ?? a.p.z) - p.z;
    if (!a.self && (d < -0.8 || a.stale || a.p.out)) continue;
    let x = (a.side ?? a.p.x) * 5.6;
    if (!a.self && d < 6) {
      let mix = max(0, 1 - p.t / 115);
      x = x * (1 - mix) + ((j % 3) - 1) * 3.23 * mix;
      d += mix * (3 + Math.floor(j / 3) * 4);
    }
    add(
      x,
      d,
      () => {
        if (!a.self && d < 4 && abs(x - p.x * 5.6) < 2) ctx.globalAlpha = 0.22;
        auto(paints[a.paint], a.p.z * 3, a.p.boost, a.p.drift, d < 19);
        if (!a.self && d > 2 && d < 58)
          labels.push([...point(0, 2.27, 0), a.name]);
      },
      a.self ? (p.lean || 0) * (p.drift ? 0.39 : 0.19) : bend * d * 0.0044,
    );
  }
  objects.sort((a, b) => b.d - a.d);
  for (let o of objects) {
    pose(roadX(o.d) + o.x, 0, offset + o.d, o.a);
    ctx.globalAlpha = 1 - max(0, o.d - 45) / 110;
    o.fn();
    ctx.globalAlpha = 1;
  }
  const seen = [];
  for (let [x, y, name] of labels.reverse()) {
    if (seen.some(([u, v]) => abs(x - u) < 95 && abs(y - v) < 24)) continue;
    seen.push([x, y]);
    ctx.fillStyle = "#0b162ad9";
    ctx.fillRect(x - 47, y - 20, 94, 22);
    ctx.textAlign = "center";
    ctx.fillStyle = white;
    ctx.font = "14px Barlow";
    ctx.fillText(name, x, y - 4, 87);
  }
  if (i === 3) {
    let night = ctx.createLinearGradient(0, 0, 0, H);
    night.addColorStop(0, "#35127322");
    night.addColorStop(1, "#12144355");
    ctx.fillStyle = night;
    ctx.fillRect(0, 0, W, H);
  }
  if (i === 1 && !low) {
    ctx.fillStyle = "#c5edff88";
    for (let j = 0; j < 120; j++)
      ctx.fillRect(W * ((j * 0.618) % 1), (tm * 0.7 + j * 57) % H, 1, 19);
  }
  if (p.boost && !low) {
    ctx.strokeStyle = "#fff9";
    ctx.lineWidth = 2;
    for (let n = 0; n < 34; n++) {
      let a = n * 2.4,
        k = 0.39 + ((tm * 0.001 + n * 0.35) % 0.45);
      ctx.beginPath();
      ctx.moveTo(W / 2 + W * k * cos(a), H / 2 + H * k * sin(a));
      ctx.lineTo(
        W / 2 + W * (k + 0.18) * cos(a),
        H / 2 + H * (k + 0.18) * sin(a),
      );
      ctx.stroke();
    }
  }
  let v = ctx.createRadialGradient(
    W / 2,
    H / 2,
    H * 0.29,
    W / 2,
    H / 2,
    Math.hypot(W, H) / 2,
  );
  v.addColorStop(0, "#00000000");
  v.addColorStop(1, "#06112d4d");
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, W, H);
}
export function preview(el, paint, angle = -0.52) {
  ctx = el.getContext("2d");
  W = el.width;
  H = el.height;
  F = 420;
  eye = 2.8;
  horizon = -7;
  ctx.clearRect(0, 0, W, H);
  pose(0, 0, 6.3, angle);
  auto(paints[paint], 0, false, false);
}
