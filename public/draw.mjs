import { cities, paints, traffic, item, length, fares } from "./sim.mjs";
// Right-handed vehicle-local mesh coordinates in metres, y up, +z along track.
// Software rasterization keeps the same 3D models on browsers without WebGL.
const { sin, cos, PI, abs, min, max } = Math,
  TAU = PI * 2;
let ctx, W, H, F, horizon, eye, offset, sky, low;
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
// Compact city cabs and hatchbacks. Wheels are driven by distance travelled.
function cab(a, i) {
  const taxi = a.kind === "taxi",
    body = taxi
      ? i === 1
        ? "#29293a"
        : "#ffb218"
      : ["#ee514b", "#f5eddb", "#5e96bb", "#8acda4"][a.variant];
  const roof = taxi ? gold : body,
    window = "#284054";
  face("#14132077", ...ring(0.14, 0.01, 0, 1.18, 2.38));
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) wheel(side * 0.835, end * 1.26, 0.337, a.z * 3);
    box(side * 0.93, 0.92, 0.65, 0.24, 0.14, 0.16, body);
  }
  box(0, 0.24, 0, 1.77, 0.26, 3.92, black);
  box(0, 0.42, 0, 1.86, 0.54, 3.82, body);
  box(0, 0.96, -0.23, 1.71, 0.52, 2.49, window);
  box(0, 1.48, -0.25, 1.74, 0.095, 2.59, roof);
  for (const s of [-1, 1]) {
    for (const d of [-1.45, -0.19, 0.96])
      box(s * 0.849, 0.96, d, 0.045, 0.52, 0.09, body);
    box(s * 0.912, 0.79, -0.82, 0.044, 0.044, 0.27, steel);
    box(s * 0.912, 0.79, 0.4, 0.044, 0.044, 0.27, steel);
    box(s * 0.71, 0.69, -1.926, 0.406, 0.19, 0.058, "#fa3738");
    box(s * 0.818, 0.71, -1.965, 0.134, 0.099, 0.02, "#ffd391");
    box(s * 0.72, 0.34, -1.955, 0.21, 0.052, 0.028, "#ed3530");
  }
  box(0, 0.98, -1.5, 1.63, 0.455, 0.028, "#304e66");
  face(
    "#a5d3db69",
    -0.78,
    1.412,
    -1.52,
    -0.56,
    1.412,
    -1.52,
    -0.11,
    1.044,
    -1.52,
    -0.37,
    1.044,
    -1.52,
  );
  box(0, 1.445, -1.53, 0.53, 0.042, 0.023, "#ff5555");
  box(0, 0.556, -1.935, 0.597, 0.17, 0.035, taxi ? gold : white);
  text(
    ["GJ 01", "MH 02", "DL 03", "KA 05", "GA 07"][i],
    0,
    0.583,
    -1.965,
    0.124,
    black,
    0.51,
  );
  if (taxi) {
    box(0, 1.58, -0.32, 0.78, 0.26, 0.34, black);
    text("TAXI", 0, 1.602, -0.504, 0.211, gold, 0.6);
    for (const s of [-1, 1]) box(s * 0.933, 0.56, 0, 0.025, 0.105, 3.72, gold);
  }
}
function animal(a, time) {
  const dog = a.kind === "dog",
    size = dog ? 0.55 : 1,
    h = dog ? 0.88 : 1.05,
    fur = dog ? "#bc7044" : a.variant === 1 ? "#985136" : "#f4dfb9",
    spot = dog ? "#f5d29f" : "#6c4136",
    walk = sin(time * (dog ? 10 : 4) + a.id) * min(1, abs(a.dir) * 2);
  const b = (x, y, z, w, hh, l, col) =>
    box(x * size, y * size, z * size, w * size, hh * size, l * size, col);
  const rod = (x, y, z, u, v, d, w, c) =>
    line(
      x * size,
      y * size,
      z * size,
      u * size,
      v * size,
      d * size,
      w * size,
      c,
    );
  face("#17141e55", ...ring(0, 0.022, 0, 0.48 * size, 1.19 * size));
  for (const s of [-1, 1])
    for (const end of [-1, 1]) {
      let step = walk * s * end * 0.19;
      rod(
        s * 0.21,
        h - 0.2,
        end * 0.5,
        s * 0.21,
        0.09,
        end * 0.5 + step,
        0.134,
        fur,
      );
      b(s * 0.21, 0.04, end * 0.5 + step, 0.155, 0.115, 0.19, black);
    }
  b(0, h - 0.39, 0, 0.618, dog ? 0.46 : 0.68, 1.42, fur);
  b(0, h - 0.28, -0.33, 0.63, 0.41, 0.39, spot);
  b(0, h - 0.14, 0.61, 0.437, 0.541, 0.42, fur);
  b(0, h + 0.177, 0.707, 0.49, 0.42, 0.483, fur);
  b(0, h + 0.15, 0.99, 0.385, 0.236, 0.245, spot);
  b(0, h + 0.235, 1.123, 0.275, 0.09, 0.066, black);
  for (const s of [-1, 1]) {
    b(s * 0.247, h + 0.41, 0.84, 0.049, 0.073, 0.074, black);
    b(s * 0.299, h + 0.476, 0.589, 0.19, dog ? 0.25 : 0.12, 0.145, spot);
    if (!dog)
      rod(s * 0.147, h + 0.53, 0.65, s * 0.225, h + 0.824, 0.61, 0.075, white);
  }
  rod(0, h, -0.69, 0, h + (dog ? 0.37 : -0.47), -0.89, 0.062, fur);
  rod(
    0,
    h + (dog ? 0.37 : -0.47),
    -0.89,
    0,
    h + (dog ? 0.59 : -0.69),
    dog ? -1.21 : -0.91,
    0.084,
    spot,
  );
  if (!dog) {
    b(0, h + 0.15, 0.37, 0.55, 0.221, 0.4, fur);
    b(0, h + 0.019, 0.62, 0.46, 0.077, 0.46, "#c4382d");
    b(0, h - 0.064, 0.89, 0.115, 0.13, 0.07, gold);
  }
}
function pedestrian(n, t) {
  const swing = sin(t * 6 + n * 2) * 0.25;
  Y = 0.115;
  face("#1b193b55", ...ring(0, 0.01, 0, 0.33, 0.44));
  for (const s of [-1, 1]) {
    line(s * 0.09, 0.86, 0, s * 0.12, 0.09, s * swing, 0.147, "#29324a");
    box(s * 0.12, 0.012, s * swing, 0.16, 0.115, 0.245, black);
    line(s * 0.207, 1.328, 0, s * 0.245, 0.83, -s * swing, 0.099, "#ad6944");
  }
  box(
    0,
    0.736,
    0,
    0.393,
    0.673,
    0.312,
    ["#e46640", "#f9bd47", "#059e93", "#f2ebd3"][n % 4],
  );
  box(0, 1.41, 0, 0.284, 0.347, 0.29, "#ac6548");
  box(0, 1.677, -0.035, 0.31, 0.123, 0.32, "#2a2028");
  Y = 0;
}
// The rig travels forward on the road centre only. Steering and impacts
// change vehicle poses, never the vanishing point, lane width or horizon.
function row(z, y, x) {
  return [x, y, z + offset];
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
  offset = 8.72;
  F = min(H * 0.94, W * 0.555);
  horizon = H * (W < H ? 0.39 : 0.31);
  eye = min(7.6, (H * (W < H ? 0.297 : 0.405) * offset) / F);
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
  ctx.fillStyle =
    i === 4 || (i === 1 && Math.floor(p.z / 11) % 52 < 12)
      ? "#43a5af"
      : "#aa886b";
  ctx.fillRect(0, horizon, W, H);
  pose(0, 0, 0);
  // Distant towers and domes

  for (let j = -26; j <= 26; j++) {
    const x = j * 10,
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
    if (n % 37 === 9)
      for (let k = -5; k < 6; k++)
        stripe(k - 0.34, k + 0.31, 0.012, z, z + 2.66, "#fff6cf72");
  }
  let objects = [];
  function add(x, d, fn, a = 0) {
    if (d > -offset + 0.45 && d < 146) objects.push({ x, d, fn, a });
  }
  for (let n = Math.floor(p.z / 11); n * 11 - p.z < 140; n++) {
    let d = n * 11 - p.z;
    for (let side of [-1, 1]) {
      let j = n + (side === 1 ? 3 : 0);
      add(0, d, () => district(side, j, i, n));
      if (!low && j % 4 === 0 && d > 0 && (i === 0 || i === 2 || i === 3))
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
          if (d > 7) line(s * 6.21, 6.4, 0, s * 6.21, 6.4, 33, 0.035, black);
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
  if (i === 0 || i === 2 || i === 1)
    for (let n = 0; n < 10; n++) {
      let d = (i === 1 ? 68 + 572 * n : 92 + 392 * n) - p.z;
      if (d > -3 && d < 145) add(0, d, () => landmark(i));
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
  // Direction boards are fixed to route markers, independent of the camera.
  const stops = [
    ["Manek Chowk", "Sabarmati", "Bhadra"],
    ["Bandra", "Worli", "Marine Drive"],
    ["Rajpath", "Red Fort", "India Gate"],
    ["MG Road", "Cubbon Park", "Whitefield"],
    ["Panjim", "Candolim", "Calangute"],
  ];
  for (let j = Math.floor(p.z / 205); j <= Math.floor(p.z / 205) + 1; j++) {
    let d = j * 205 + 125 - p.z;
    if (d > 0)
      add(0, d, () => {
        box(-6.14, 0, 0, 0.11, 6.1, 0.11, steel);
        box(-4.69, 4.66, 0, 4.28, 1.59, 0.14, white);
        box(-4.69, 4.7, -0.086, 4.19, 1.5, 0.064, "#087260");
        text(cities[i].toUpperCase(), -4.69, 5.69, -0.13, 0.36, white, 3.96);
        text(stops[i][j % 3], -4.69, 4.96, -0.13, 0.59, white, 3.96);
      });
  }
  const time = p.t / 30;
  for (const a of traffic(p.z, p.t, i)) {
    const d = a.z - p.z;
    if (d < -2.3) continue;
    add(
      a.x * 5.6,
      d,
      () => (a.v ? cab(a, i) : animal(a, time)),
      a.v ? 0 : Math.atan2(a.dir * 5, 0.45),
    );
  }
  if (!low) {
    for (
      let k = Math.max(0, Math.floor((p.z - time) / 18));
      k * 18 + time < p.z + 92;
      k++
    ) {
      const side = (k + i) % 2 ? 1 : -1;
      add(side * 7.24, 18 * k + time - p.z, () => pedestrian(k, time));
    }
  }
  let labels = [];
  for (let [j, a] of drivers.entries()) {
    let d = a.self ? 0 : (a.display ?? a.p.z) - p.z;
    if (!a.self && (d < -2.45 || a.stale || a.p.out)) continue;
    let x = (a.side ?? a.p.x) * 5.6;
    add(
      x,
      d,
      () => {
        if (a.self) {
          Y +=
            0.055 * p.impact * abs(sin(tm * 0.022)) +
            0.013 * sin(p.z * 2) +
            0.005 * sin(tm * 0.04);
          if (p.drift || (p.brake && p.v > 8))
            for (let s of [-1, 1])
              face(
                "#100f1c88",
                s * 0.67,
                0,
                -1,
                s * 0.83,
                0,
                -1,
                s * 0.83,
                0,
                -4,
                s * 0.67,
                0,
                -4,
              );
          if (p.impact > 0.18)
            for (let j = 0; j < 9; j++) {
              let x = sin(j * 71) * 1.15;
              line(
                x,
                0.38,
                -1.49,
                x * 1.5,
                0.1 + abs(sin(j * 23 + tm * 0.016)),
                -2.52,
                0.025,
                gold,
              );
            }
        }
        auto(paints[a.paint], a.p.z * 3, a.p.boost, a.p.brake, d < 19);
        if (!a.self && d > 2 && d < 58)
          labels.push([...point(0, 2.27, 0), j + 1 + "  " + a.name]);
      },
      a.p.yaw || 0,
    );
  }
  objects.sort((a, b) => b.d - a.d);
  for (let o of objects) {
    pose(o.x, 0, offset + o.d, o.a);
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

// Showroom front assembly. All fittings use the same rotating chassis frame.
function showAuto(col, t) {
  const dark = "#0e1423",
    chrome = "#afc9da",
    warm = "#ffb109";
  const side = S > 0 ? 1 : -1;
  const circle = (x, y, z, r, f, axis = false) => {
    let v = [];
    for (let j = 0; j < 36; j++) {
      let a = (j * TAU) / 36;
      v.push(
        x + (axis ? 0 : r * cos(a)),
        y + r * sin(a),
        z + (axis ? r * cos(a) : 0),
      );
    }
    face(f, ...v);
  };
  function tyre(x, y, z, r) {
    for (let j = 0; j < 18; j++) {
      let a = PI + (j * PI) / 18,
        b = a + PI / 18;
      face(
        j % 2 ? "#151927" : "#1f2130",
        x - 0.126,
        y + r * cos(a),
        z + r * sin(a),
        x + 0.126,
        y + r * cos(a),
        z + r * sin(a),
        x + 0.126,
        y + r * cos(b),
        z + r * sin(b),
        x - 0.126,
        y + r * cos(b),
        z + r * sin(b),
      );
    }
    for (let [f, c] of [
      [1, "#080b13"],
      [0.84, "#293145"],
      [0.78, dark],
      [0.65, chrome],
      [0.58, "#4b5269"],
      [0.29, chrome],
      [0.16, dark],
    ])
      circle(x + side * 0.127, y, z, r * f, c, true);
  }
  tyre(-side * 0.75, 0.343, 0.86, 0.343);
  box(0, 0.3, 0.14, 1.74, 0.19, 2.2, dark);
  box(0, 0.45, 0.58, 1.76, 0.56, 1.43, col);
  box(0, 1, 0.96, 1.75, 1.01, 0.27, dark);
  box(0, 0.79, 0.52, 1.5, 0.19, 0.56, "#462922");
  box(0, 0.96, 0.79, 1.51, 0.5, 0.15, "#352329");
  box(0, 0.6, -0.15, 1.36, 0.38, 0.43, "#141626");
  box(0, 0.93, 0.07, 1.32, 0.46, 0.135, "#262c39");
  for (let s of [-1, 1]) {
    box(s * 0.823, 0.83, 0.45, 0.084, 1.2, 0.084, chrome);
    box(s * 0.837, 0.85, 0.64, 0.08, 1.2, 0.59, "#181925");
    box(s * 0.835, 0.99, 0.77, 0.1, 0.066, 0.52, gold);
    box(s * 0.836, 1.03, 0.78, 0.1, 0.12, 0.54, col);
    box(s * 0.86, 0.55, 0.1, 0.054, 0.35, 1.15, col);
    box(s * 0.867, 0.85, 0.1, 0.071, 0.045, 1.2, warm);
    box(s * 0.862, 0.43, -0.06, 0.08, 0.08, 1.41, chrome);
    line(s * 0.84, 0.61, 0.27, s * 0.84, 1.06, -0.6, 0.037, chrome);
    box(s * 0.71, 0.31, -0.6, 0.12, 1.7, 0.1, dark);
  }
  tyre(side * 0.78, 0.34, 0.86, 0.34);
  box(side * 0.845, 0.592, 0.86, 0.22, 0.16, 0.84, col);
  box(side * 0.915, 0.71, 0.86, 0.12, 0.035, 0.86, "#3ef2be");
  line(0.06, 1.08, -0.91, 0.06, 1.3, -0.65, 0.06, dark);
  line(-0.42, 1.29, -0.7, 0.41, 1.29, -0.7, 0.057, chrome);
  for (let s of [-1, 1]) {
    face(
      dark,
      s * 0.68,
      1.04,
      -1.28,
      s * 0.78,
      1.08,
      -0.68,
      s * 0.83,
      1.939,
      -0.46,
      s * 0.75,
      1.94,
      -1.08,
    );
    face(
      "#285675",
      s * 0.695,
      1.25,
      -1.26,
      s * 0.79,
      1.25,
      -0.75,
      s * 0.82,
      1.835,
      -0.6,
      s * 0.75,
      1.835,
      -1.08,
    );
    line(s * 0.75, 1.94, -1.06, s * 0.82, 1.94, 1, 0.09, warm);
  }
  box(0, 0.54, -0.94, 1.53, 0.65, 0.786, col);
  box(0, 1.11, -0.93, 1.55, 0.122, 0.83, warm);
  face(
    "#111521",
    -0.777,
    1.208,
    -1.36,
    0.777,
    1.208,
    -1.36,
    0.751,
    1.97,
    -1.115,
    -0.751,
    1.97,
    -1.115,
  );
  let glass = ctx.createLinearGradient(
    ...point(0, 2, -1.14),
    ...point(0, 1.24, -1.31),
  );
  glass.addColorStop(0, "#0a1f38");
  glass.addColorStop(0.6, "#355e7a");
  glass.addColorStop(1, "#102538");
  face(
    glass,
    -0.715,
    1.26,
    -1.365,
    0.715,
    1.26,
    -1.365,
    0.68,
    1.906,
    -1.153,
    -0.68,
    1.906,
    -1.153,
  );
  face(
    "#c0ffff2e",
    -0.702,
    1.43,
    -1.33,
    -0.37,
    1.9,
    -1.16,
    0.04,
    1.9,
    -1.16,
    -0.58,
    1.27,
    -1.38,
    -0.71,
    1.27,
    -1.38,
  );
  face(
    "#99eeff25",
    -0.41,
    1.27,
    -1.38,
    0.2,
    1.9,
    -1.16,
    0.28,
    1.9,
    -1.16,
    -0.32,
    1.27,
    -1.38,
  );
  line(-0.24, 1.27, -1.38, 0.22, 1.52, -1.32, 0.02, dark);
  line(-0.15, 1.29, -1.39, 0.42, 1.6, -1.33, 0.027, dark);
  box(0, 2.138, -0.03, 1.49, 0.045, 2.02, "#ffdf4b");
  box(0, 2.055, -0.03, 1.65, 0.086, 2.23, "#ffcd22");
  box(0, 1.906, -0.03, 1.78, 0.16, 2.36, warm);
  face(
    "#ffcc28",
    -0.89,
    1.91,
    -1.215,
    0.89,
    1.91,
    -1.215,
    0.78,
    2.15,
    -1.106,
    -0.78,
    2.15,
    -1.106,
  );
  for (let j = 0; j < 12; j++)
    box(
      j * 0.13 - 0.714,
      1.865 - 0.046 * abs(sin(j * 0.86)),
      -1.189,
      0.08,
      0.094,
      0.065,
      j % 2 ? "#fb6430" : gold,
    );
  box(0, 1.908, -1.18, 1.68, 0.032, 0.12, dark);
  box(0, 2.15, -0.95, 0.63, 0.215, 0.23, dark);
  box(0, 2.17, -1.079, 0.575, 0.169, 0.025, gold);
  text("T A X I", 0, 2.194, -1.097, 0.126, dark, 0.52);
  box(0, 1.16, -1.35, 1.54, 0.039, 0.03, "#ffdb51");
  box(0, 1.1, -1.35, 1.52, 0.031, 0.03, chrome);
  box(0, 0.56, -1.345, 1.51, 0.072, 0.05, "#172235");
  for (let s of [-1, 1]) {
    line(s * 0.7, 1.33, -1.33, s * 0.978, 1.56, -1.17, 0.032, chrome);
    box(s * 0.97, 1.48, -1.18, 0.194, 0.269, 0.082, dark);
    box(s * 0.97, 1.514, -1.226, 0.174, 0.2, 0.036, "#2f414e");
    box(s * 0.97, 1.64, -1.245, 0.183, 0.038, 0.02, "#759ba7");
    box(s * 0.672, 0.79, -1.364, 0.104, 0.26, 0.051, dark);
    box(s * 0.672, 0.813, -1.406, 0.081, 0.199, 0.035, "#ff7b12");
    box(s * 0.672, 0.92, -1.432, 0.072, 0.075, 0.015, "#ffdd79");
    for (let [r, f] of [
      [0.192, dark],
      [0.166, chrome],
      [0.145, "#faab2d"],
      [0.135, "#fff5ae"],
      [0.113, "#fffffb"],
    ])
      circle(0.407 * s, 0.878, -1.386, r, f);
    let [x, y] = point(0.407 * s, 0.878, -1.386),
      a = (F * 0.516) / Z;
    let glow = ctx.createRadialGradient(x, y, 0, x, y, a);
    glow.addColorStop(0, "#fffccc99");
    glow.addColorStop(1, "#ffb22000");
    ctx.fillStyle = glow;
    ctx.fillRect(x - a, y - a, 2 * a, 2 * a);
  }
  box(0, 1.015, -1.403, 0.534, 0.132, 0.064, dark);
  text("RR  •  017", 0, 1.037, -1.447, 0.096, gold, 0.46);
  tyre(0, 0.367, -1.329, 0.367);
  for (let j = 0; j < 10; j++) {
    let a = -1.22 + j * 0.2,
      b = a + 0.2;
    face(
      tint(col, 1.24 + j * 0.027),
      -0.205,
      0.37 + 0.48 * cos(a),
      -1.33 + 0.48 * sin(a),
      0.205,
      0.37 + 0.48 * cos(a),
      -1.33 + 0.48 * sin(a),
      0.205,
      0.37 + 0.48 * cos(b),
      -1.33 + 0.48 * sin(b),
      -0.205,
      0.37 + 0.48 * cos(b),
      -1.33 + 0.48 * sin(b),
    );
  }
  line(side * 0.166, 0.365, -1.33, side * 0.166, 0.92, -1.29, 0.073, chrome);
}
export function showroom(canvas, paint, tm, angle) {
  ctx = canvas.getContext("2d");
  W = canvas.clientWidth;
  H = canvas.clientHeight;
  if (!W || !H) return;
  const scale = min(1.6, devicePixelRatio, 2090 / W);
  if (
    canvas.width !== Math.round(W * scale) ||
    canvas.height !== Math.round(H * scale)
  ) {
    canvas.width = Math.round(W * scale);
    canvas.height = Math.round(H * scale);
  }
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, W, H);
  const portrait = W / H <= 1,
    s = min(H * (portrait ? 0.124 : 0.208), W * (portrait ? 0.244 : 0.148));
  let cx = W * (portrait ? 0.53 : 0.713),
    cy = H * (portrait ? 0.464 : 0.5),
    base = cy + s * 1.03;
  ctx.save();
  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, s * 3.8);
  glow.addColorStop(0, "#395d83");
  glow.addColorStop(0.44, "#183248");
  glow.addColorStop(1, "#080f1b");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
  let deck = cy + 0.34 * s;
  for (let j = -14; j < 15; j++) {
    const x = cx + j * s * 0.615;
    ctx.fillStyle = "#050c194d";
    ctx.fillRect(x, 0, s * 0.018, deck);
    if (j % 3 === 0) {
      ctx.fillStyle = "#101c2d";
      ctx.fillRect(x, 0, s * 0.17, deck);
      ctx.fillStyle = "#091626";
      ctx.fillRect(x + s * 0.033, 0, s * 0.03, deck);
    }
  }
  function neon(x, y, x2, y2, f, n) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = f;
    ctx.lineWidth = s * n;
    ctx.shadowBlur = s * 0.16;
    ctx.shadowColor = f;
    ctx.stroke();
    ctx.shadowBlur = 0;
  }
  for (let u of [-1, 1]) {
    for (let j = 0; j < 3; j++) {
      const x = cx + u * s * (1.67 + j * 0.31);
      neon(
        x,
        deck,
        x + u * s * 1.1,
        deck - s * 2.4,
        u < 0 ? "#50efe2" : "#feb532",
        0.052,
      );
    }
    neon(
      cx + u * s * 0.4,
      cy - 1.44 * s,
      cx + u * s * 1.57,
      cy - 1.44 * s,
      "#d0ffff",
      0.028,
    );
  }
  const floor = ctx.createLinearGradient(0, deck, 0, H);
  floor.addColorStop(0, "#273748");
  floor.addColorStop(0.5, "#0f1d2a");
  floor.addColorStop(1, "#040b15");
  ctx.fillStyle = floor;
  ctx.fillRect(0, deck, W, H - deck);
  for (let j = -18; j < 18; j++)
    neon(cx + j * s * 0.25, deck, cx + j * s * 2.28, H, "#65809642", 0.006);
  for (let j = 1; j < 9; j++) {
    let y = deck + s * 0.048 * j * j;
    neon(0, y, W, y, "#8298ac44", 0.006);
  }
  function oval(x, y, w, h, color) {
    ctx.beginPath();
    ctx.ellipse(x, y, w, h, 0, 0, TAU);
    ctx.fillStyle = color;
    ctx.fill();
  }
  oval(cx, base + s * 0.07, 2.15 * s, 0.505 * s, "#060d18");
  oval(cx, base, 2.15 * s, 0.5 * s, "#5b7182");
  oval(cx, base, 2.12 * s, 0.486 * s, "#132132");
  oval(cx, base, 1.99 * s, 0.45 * s, "#56efdf");
  oval(cx, base, 1.964 * s, 0.437 * s, "#213345");
  oval(cx, base, 1.72 * s, 0.39 * s, "#19273a");
  oval(cx, base, 1.48 * s, 0.34 * s, "#080e16");
  ctx.translate(cx - W / 2 + s * 0.1, 0);
  horizon = cy - 0.26 * s;
  F = s * 6.85;
  eye = 1.47;
  pose(0, 0.008 * sin(tm / 360), 7.65, 0.601 + 0.118 * sin(tm / 2600) + angle);
  showAuto(paints[paint], tm);
  ctx.restore();
}

function banyan(x, n) {
  tube(x, 0, 0, 0.28, 0.21, 5, "#674635", 6);
  for (let j = 0; j < 5; j++) {
    const dx = x + 1.25 * sin(j * 2 + n),
      dz = 1.2 * cos(j * 2 + n),
      h = 3.7 + 0.5 * j;
    tube(dx, h, dz, 1, 1.68, 1.5, "#176047", 7);
    tube(dx, h + 1.49, dz, 1.68, 0.48, 1.28, j % 2 ? "#439651" : "#368058", 7);
  }
}
function dome(x, h, r, f) {
  tube(x, h, 0, r * 0.88, r, 0.43 * r, f, 12);
  tube(x, h + 0.42 * r, 0, r, r * 0.66, 0.44 * r, f, 12);
  tube(x, h + 0.85 * r, 0, r * 0.66, 0.06 * r, 0.57 * r, f, 12);
  tube(x, h + 1.36 * r, 0, 0.066, 0.039, 0.62 * r, gold, 6);
}
function landmark(i) {
  if (i === 1) {
    for (let s of [-1, 1]) {
      box(6.73 * s, 0, 0, 0.8, 23, 1.1, "#c2d5e3");
      for (let j = 1; j <= 6; j++)
        for (let d of [-1, 1])
          line(
            s * 6.73,
            13 + j * 1.55,
            0,
            s * 6.41,
            0.84,
            j * 4 * d,
            0.068,
            "#e3e7de",
          );
    }
    box(0, 11, 0, 13.5, 0.66, 1.06, "#d2dde3");
    return;
  }
  const red = i === 2 ? "#c98a55" : "#b96746",
    sand = i === 2 ? "#f4c583" : "#f7b576";
  for (let s of [-1, 1]) {
    const x = s * 7.66;
    box(x, 0, 0, 3.27, 9.8, 3.6, red);
    box(x, 0, 0, 3.61, 0.83, 3.94, sand);
    for (let j = 0; j < 4; j++)
      box(s * (6.05 - j * 0.23), 6.81 + j * 0.52, 0, 0.64, 0.57, 3.5, red);
    box(x, 7.64, 0, 3.6, 0.29, 4, sand);
    if (i === 0) {
      box(x, 9.95, 0, 2.57, 0.28, 2.4, red);
      for (let u of [-1, 1]) box(x + 0.83 * u, 10, 0, 0.26, 1.42, 0.26, sand);
      dome(x, 11.33, 1.53, sand);
    }
  }
  box(0, 8.77, 0, 18.8, 1.73, 3.8, red);
  box(0, 10.48, 0, 19.6, 0.38, 4.2, sand);
  if (i === 2) {
    box(0, 10.87, 0, 10.7, 1.66, 3.63, red);
    box(0, 12.51, 0, 11.54, 0.47, 4, sand);
    text("INDIA", 0, 11.21, -1.92, 1.06, "#723e26");
  } else for (let j = -8; j <= 8; j++) box(j, 10.84, 0, 0.46, 0.49, 3, red);
  text(
    i === 2 ? "KARTAVYA PATH" : "TEEN DARWAJA",
    0,
    9.1,
    -1.99,
    0.89,
    white,
    9,
  );
}
function district(side, j, i, n) {
  let x = side * 10.84,
    u = side * 7.52;
  if (i === 0) {
    building(side, j, 0);
    return;
  }
  if (i === 4) {
    if (side === 1) {
      box(6.46, 0.24, 0, 0.16, 0.154, 11.2, "#e8c695");
      if (j % 4 !== 1) palm(7.95, 0, j);
      if (j % 6 === 1) {
        face("#faf1cb", 19, 0, 0, 19, 7.3, 0, 23, 0, 0);
        box(19, 0.02, 0, 9, 0.95, 1.66, "#ef6636");
      }
      return;
    }
    let col = ["#fcbe48", "#f2edda", "#53c0bd", "#d15847"][j % 4];
    box(x, 0, 0, 6.6, 4.57, 8.5, col);
    for (let q of [-1, 1]) {
      face(
        "#a63b2a",
        x - 3.58,
        4.57,
        4.57 * q,
        x + 3.58,
        4.57,
        4.57 * q,
        x + 3.58,
        6.52,
        0,
        x - 3.58,
        6.52,
        0,
      );
      face(col, u, 4.56, 4.35 * q, u, 6.47, 0, u, 4.56, 0);
      box(u, 1, 2.4 * q, 0.3, 2, 1.4, white);
      box(u - side * 0.15, 1.07, 2.4 * q, 0.17, 1.86, 1.26, "#125457");
    }
    box(u, 0, 0, 0.38, 3, 1.43, "#633523");
    if (j % 4 === 1) {
      box(x, 0, 0, 3.4, 9, 3.4, white);
      dome(x, 9, 1.8, "#e6be9e");
      box(x, 11.1, 0, 0.12, 2, 0.12, white);
      box(x, 12.3, 0, 1.27, 0.14, 0.14, white);
    }
    return;
  }
  if (i === 2) {
    if (j % 3 === 0) {
      banyan(side * 7.93, j);
      return;
    }
    let h = 4 + (j % 3) * 1.05;
    box(x, 0, 0, 6.57, h, 10.9, "#b95437");
    box(x, h, 0, 6.8, 0.31, 11, "#efae72");
    for (let k = -4; k <= 4; k += 2) {
      box(u, h, k, 0.62, 0.91, 1.14, "#c76944");
      box(u, 1.26, k, 0.32, 2.11, 0.92, "#7f3828");
      box(u - side * 0.22, 3.25, k, 0.66, 0.23, 1.44, "#ecab77");
    }
    if (j % 5 === 0) {
      tube(x, 0, 0, 3.5, 3, 10, "#b74a36");
      dome(x, 10, 2.6, "#e6ab79");
    }
    return;
  }
  if (i === 1 && n % 52 < 12) {
    if (side === -1 && n % 4 === 0)
      box(-48, 0, 0, 12, 14 + (n % 9), 11, "#667991");
    box(6.18 * side, 0, 0, 0.4, 0.91, 11.04, "#b6bac0");
    box(6.18 * side, 0.79, 0, 0.42, 0.12, 11.05, "#f9d098");
    return;
  }
  if (i === 3 && j % 3 === 0) {
    banyan(side * 7.84, j);
    return;
  }
  const h = 9 + (j % 5) * 3.4,
    col = i === 1 ? "#91a4b4" : "#21324e",
    light = i === 3 ? "#8ff3ff" : "#c4d4dc";
  box(x, 0, 0, 6.44, h, 10.66, col);
  for (let y = 2; y < h - 1; y += 3.4) {
    box(u, y, 0, 0.42, 2.32, 10.3, i === 3 ? "#254b70" : "#526878");
    box(x, y, -5.4, 6.01, 2.32, 0.18, i === 3 ? "#384568" : "#394b59");
    if (!low && Z < 60)
      for (let k = -4; k <= 4; k += 2) {
        box(u - side * 0.22, y, k, 0.13, 2.32, 0.09, col);
        if (i === 3 && Math.floor(j + y + k) % 3 === 0)
          box(u - side * 0.225, y, k + 0.75, 0.07, 1.9, 1.19, "#ffba66");
      }
    box(u, y + 2.25, 0, 0.6, 0.2, 10.6, light);
  }
  box(u, 3.7, -4, 2.19, 1.14, 0.29, i === 1 ? "#194679" : "#853993");
  text(i === 3 ? "TECH" : "LOCAL", u, 3.96, -4.18, 0.59, white, 1.94);
  if (i === 3 && side === -1) {
    box(-6.65, 0, 0, 0.74, 6, 0.89, "#756c83");
    box(-6.46, 5.9, 0, 3.7, 0.83, 11.1, "#9d96ae");
    box(-6.46, 6.52, 0, 3.9, 0.15, 11.1, "#d663ff");
  }
}

// Road-strip map. The centre magnifies close battles, while the ends
// compress long gaps so that even a distant leader stays on the map.
export function markers(drivers, p, w, h) {
  const size = h < 50 ? 6.3 : 7.6;
  const xAt = (dz) =>
    w / 2 + ((w / 2 - 12) * Math.asinh(dz / 6)) / Math.asinh(3000 / 6);
  const yAt = (lane) =>
    max(size + 2, min(h - size - 2, h / 2 + lane * (h / 2 - 6)));
  const ordered = drivers
    .map((a, j) => ({ ...a, num: j + 1 }))
    .filter((a) => !a.stale && !a.p.out)
    .sort(
      (a, b) =>
        Number(!!b.self) - Number(!!a.self) ||
        abs(a.p.z - p.z) - abs(b.p.z - p.z),
    );
  const marks = [];
  for (const a of ordered) {
    const x = xAt(a.p.z - p.z),
      y = yAt(a.p.x);
    let best = null,
      cost = Infinity;
    for (let k = 0; k <= 8; k++) {
      for (const s of k ? [1, -1] : [1]) {
        const u = x + k * s * (size * 2 + 1);
        if (u < size + 1 || u > w - size - 1) continue;
        for (const v of [y, h / 2, size + 2, h - size - 2]) {
          if (
            marks.some(
              (b) => (b.x - u) ** 2 + (b.y - v) ** 2 < (2 * size + 1) ** 2,
            )
          )
            continue;
          let dist = (u - x) ** 2 + (v - y) ** 2;
          if (dist < cost) {
            best = { x: u, y: v };
            cost = dist;
          }
        }
      }
      if (best) break;
    }
    marks.push({ ...a, ...(best || { x, y }) });
  }
  return { marks, xAt, yAt, size };
}
export function minimap(el, drivers, p, i, m) {
  const c = el.getContext("2d"),
    w = el.clientWidth,
    h = el.clientHeight;
  if (!w || !h) return;
  const dpr = min(devicePixelRatio, 2);
  if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
    el.width = Math.round(w * dpr);
    el.height = Math.round(h * dpr);
  }
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.fillStyle = "#0b172a";
  c.fillRect(0, 0, w, h);
  const { marks, xAt, yAt, size } = markers(drivers, p, w, h);
  c.fillStyle = "#263850";
  c.fillRect(0, 3, w, h - 6);
  c.fillStyle = "#8293ac";
  for (let y of [2, h - 3]) c.fillRect(0, y, w, 1);
  c.fillStyle = "#55677e";
  for (let s of [-1, 1])
    for (let x = 4; x < w; x += 14) c.fillRect(x, yAt(s * 0.348), 8, 1);
  const end = fares(m) ? Infinity : length(i) - p.z;
  if (end <= 700) {
    for (let k = 0; k < 2; k++)
      for (let y = 0; y < h; y += 5) {
        c.fillStyle = (y / 5 + k) % 2 ? "#f0efde" : "#060b14";
        c.fillRect(xAt(end) + k * 5 - 4, y, 5, 5);
      }
  }
  for (const a of traffic(p.z, p.t, i, 24, 125)) {
    if (a.z - p.z > end || abs(a.x) > 1.03) continue;
    const u = xAt(a.z - p.z),
      v = yAt(a.x);
    c.fillStyle = "#ff8b52";
    if (marks.some((b) => Math.hypot(b.x - u, b.y - v) < size + 4)) {
      c.fillRect(u - 4, a.x > 0 ? h - 4 : 0, 8, 4);
      continue;
    }
    if (a.v) c.fillRect(u - 5, v - 3, 10, 6);
    else {
      c.beginPath();
      c.moveTo(u, v - 5);
      c.lineTo(u + 5, v + 4);
      c.lineTo(u - 5, v + 4);
      c.closePath();
      c.fill();
    }
  }
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.font = "bold " + (size < 7 ? 10 : 11) + "px Arial";
  for (const a of marks.reverse()) {
    const { x, y } = a;
    c.beginPath();
    c.fillStyle = a.self ? "#ffdf32" : "#fbffff";
    if (a.self) {
      c.moveTo(x + size + 4, y);
      c.lineTo(x - size - 2, y - size - 2);
      c.lineTo(x - size + 1, y);
      c.lineTo(x - size - 2, y + size + 2);
      c.closePath();
    } else c.arc(x, y, size, 0, TAU);
    c.strokeStyle = "#061120";
    c.lineWidth = 3;
    c.stroke();
    c.fill();
    if (!a.self) {
      c.strokeStyle = paints[a.paint];
      c.lineWidth = 1.8;
      c.stroke();
      c.fillStyle = "#061120";
      c.fillText(String(a.num), x, y + 0.4);
    }
  }
}
