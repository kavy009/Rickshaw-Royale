import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { connect } from "./local-db.mjs";
import { handle } from "../app/api/race/server.mjs";
import {
  initial,
  grid,
  advance,
  contacts,
  tick,
  bot,
  length,
  limit,
  fares,
  item,
} from "../public/sim.mjs";
test("server and driver use identical physics", () =>
  assert.equal(
    readFileSync("public/sim.mjs", "utf8"),
    readFileSync("app/api/race/sim.mjs", "utf8"),
  ));
for (let map = 0; map < 5; map++)
  for (let mode = 0; mode < 4; mode++)
    test("replay, ranking and retry " + map + "/" + mode, async () => {
      let db = connect(),
        time = 1e9,
        room = await handle(db, { op: "solo", map, mode, name: "Kavya" }, time);
      let cars = grid(),
        p = cars[0],
        keys = "";
      while (!p.done) {
        let key = bot(p, map, mode, 0);
        advance(cars, [key], map, mode);
        keys += key.toString(32);
        assert(
          p.t <= limit(mode) &&
            p.b >= 0 &&
            p.b <= 100 &&
            Math.abs(p.x) <= 1.061,
        );
      }
      assert(fares(mode) ? p.cash > 0 : !p.out && p.z >= length(map));
      const b = { op: "sync", id: room.id, code: room.code, keys, from: 0 };
      const early = await handle(db, b, room.start + 100);
      assert(early.players[0].p.t <= 7);
      for (let j = 0; j < 2; j++) {
        let done = await handle(db, b, room.start + 121000);
        assert.deepEqual(done.players[0].p, p);
      }
      assert.deepEqual(
        (await handle(db, { op: "board", map, mode }, time)).rows.map((x) => ({
          ...x,
        })),
        [{ name: "Kavya", score: fares(mode) ? p.cash : -p.t }],
      );
    });
test("eight humans, private code, host permission, room full, expired and bad token", async () => {
  let db = connect(),
    t = 2e8,
    send = (b) => handle(db, b, t);
  let host = await send({ op: "host", name: "Host" }),
    code = host.code;
  let all = [host];
  for (let j = 1; j < 8; j++)
    all.push(await send({ op: "join", code, name: "Player " + j }));
  assert((await send({ op: "join", code })).error);
  assert((await send({ op: "sync", code, id: "fake" })).error);
  let players = await send({ op: "start", code, id: all[3].id });
  assert.equal(players.start, 0);
  assert.equal(players.players.length, 8);
  assert(!JSON.stringify(players).includes(host.id));
  let run = await send({ op: "start", code, id: host.id });
  assert.equal(run.start, t + 4500);
  t = run.start + 1000;
  for (let a of all)
    await send({ op: "sync", id: a.id, code, keys: "g".repeat(30), from: 0 });
  let view = await send({ op: "sync", code, id: host.id });
  assert(view.players.every((a) => a.p.t === 30 && a.p.z > 0));
  t += 901000;
  assert((await send({ op: "sync", code, id: host.id })).error);
});
test("quick match pairs drivers, restricts late join and supports host transfer", async () => {
  let db = connect(),
    t = 1e8,
    send = (b) => handle(db, b, t);
  let a = await send({ op: "quick" }),
    b = await send({ op: "quick" });
  assert.equal(a.code, b.code);
  t += 12900;
  assert.notEqual((await send({ op: "quick" })).code, b.code);
  let h = await send({ op: "host" }),
    j = await send({ op: "join", code: h.code });
  await send({ op: "leave", code: h.code, id: h.id });
  assert((await send({ op: "start", code: h.code, id: j.id })).start > 0);
});
test("VIP fare, streak, repair, shortcuts, drift and elimination", () => {
  let p = initial();
  function hit(n) {
    let a = item(n, 0, 1);
    p.z = a.z - 0.01;
    p.x = a.x;
    p.v = 20;
    tick(p, 0, 0, 1);
  }
  hit(1);
  hit(4);
  assert.equal(p.cash, 150);
  hit(13);
  hit(16);
  assert.equal(p.cash, 500);
  hit(2);
  assert.equal(p.hits, 1);
  assert.equal(p.combo, 0);
  hit(17);
  assert.equal(p.b, 100);
  hit(11);
  assert(p.turbo > 0);
  tick(p, 5, 0, 1);
  assert(p.drift);
  p = initial();
  for (let j = 0; j < 450; j++) tick(p, 4, 0, 2);
  assert(p.done && p.out);
});
test("stress 400 input sequences, malformed names and untrusted scores", async () => {
  let seed = 71;
  for (let i = 0; i < 400; i++) {
    let p = initial();
    while (!p.done) {
      seed = (seed * 16807) % 2147483647;
      tick(p, seed % 32, i % 5, i % 4);
      assert(Number.isFinite(p.z) && p.v >= 0 && p.v <= 46 && p.t <= 3600);
    }
  }
  let db = connect(),
    r = await handle(db, { op: "solo", name: "<b>X</b>" }, 1e8);
  let a = await handle(
    db,
    {
      op: "sync",
      id: r.id,
      code: r.code,
      keys: "bad-input",
      cash: 1e7,
      z: 9000,
    },
    r.start + 100,
  );
  assert.equal(a.players[0].p.cash, 0);
  assert.equal(a.players[0].p.z, initial().z);
  assert(!a.players[0].name.includes("<"));
});
test("private rematch creates exactly one follow-up grid", async () => {
  const db = connect(),
    t = 1e8;
  const a = await handle(db, { op: "host", mode: 1 }, t);
  const b = await handle(db, { op: "join", code: a.code }, t);
  await handle(db, { op: "start", id: a.id, code: a.code }, t);
  const run = async (r) => {
    await handle(
      db,
      { op: "sync", id: r.id, code: r.code, keys: "0".repeat(2700) },
      t + 95000,
    );
    return handle(db, { op: "rematch", id: r.id, code: r.code }, t + 97000);
  };
  let x = await run(a),
    y = await run(b);
  assert(x.code && x.code === y.code && x.code !== a.code);
  assert.equal(
    (await handle(db, { op: "sync", id: y.id, code: y.code }, t + 98000))
      .players.length,
    2,
  );
});

test("No auto throttle, coast, brake, and stationary steering", () => {
  const p = initial();
  for (let j = 0; j < 60; j++) tick(p, 10, 0, 0);
  assert.equal(p.v, 0);
  assert.equal(p.x, 0);
  for (let j = 0; j < 45; j++) tick(p, 16, 0, 0);
  let peak = p.v;
  assert(peak > 10);
  tick(p, 0, 0, 0);
  assert(p.v < peak && p.v > 0);
  for (let j = 0; j < 80; j++) tick(p, 4, 0, 0);
  assert.equal(p.v, 0);
});
test("near misses, side hits, rear impacts and stationary separation", () => {
  let a = initial(),
    b = initial();
  b.z += 3;
  a.v = 26;
  b.v = 6;
  contacts([a, b]);
  assert.equal(a.v, 26);
  b.z -= 0.4;
  contacts([a, b]);
  assert(a.v < 26 && b.v > 6 && b.z - a.z >= 2.8);
  assert(a.bumps && b.bumps);
  a = initial();
  b = initial();
  b.x = 0.31;
  a.vx = 1;
  contacts([a, b]);
  assert(a.x < 0 && b.x > 0.31 && a.vx < 1 && b.vx > 0);
  assert((b.x - a.x) * 5.6 >= 1.82);
});
test("two players get identical post-contact checkpoint under staggered network delivery", async () => {
  const db = connect(),
    t = 1e8;
  const a = await handle(db, { op: "host" }, t),
    b = await handle(db, { op: "join", code: a.code }, t);
  let { start } = await handle(db, { op: "start", id: a.id, code: a.code }, t);
  const sync = (r, k) =>
    handle(
      db,
      { op: "sync", id: r.id, code: r.code, keys: k.repeat(50) },
      start + 1800,
    );
  await sync(a, "g");
  let w = await sync(b, "i"),
    v = await sync(a, "g");
  assert.deepEqual(v.cars, w.cars);
  assert(v.cars[0].bumps > 0 && v.cars[1].bumps > 0);
});
test("no bot pushes the player off the starting line in solo", () => {
  for (let map = 0; map < 5; map++) {
    let c = grid();
    for (let j = 0; j < 300; j++) advance(c, [0], map, 0);
    assert.equal(c[0].z, 0);
  }
});
test("full online fare match with two independently controlled drivers, lagged packets and server verification", async () => {
  let db = connect(),
    t = 1e8;
  const a = await handle(db, { op: "host", mode: 1 }, t),
    b = await handle(db, { op: "join", code: a.code }, t);
  let { start } = await handle(db, { op: "start", id: a.id, code: a.code }, t);
  const cars = grid(),
    keys = ["", ""];
  let latest;
  for (let i = 0; i < 2700; i++) {
    const k = [bot(cars[0], 0, 1, 1), bot(cars[1], 0, 1, 2)];
    advance(cars, k, 0, 1);
    k.forEach((v, j) => (keys[j] += v.toString(32)));
    if ((i + 1) % 30 === 0) {
      for (const j of [1, 0])
        latest = await handle(
          db,
          {
            op: "sync",
            id: [a, b][j].id,
            code: a.code,
            keys: keys[j].slice(-30),
            from: i - 29,
          },
          start + Math.ceil((i + 1) / 0.03),
        );
    }
  }
  assert.deepEqual(latest.cars, cars);
  assert.equal(latest.t, 2700);
  assert(latest.players.every((a) => a.p.done));
});

import { render, showroom, preview } from "../public/draw.mjs";
test("all five city render paths, phone and desktop, garage and effects use finite geometry", () => {
  const noop = (...args) => {
    for (let x of args)
      if (typeof x === "number" && !Number.isFinite(x))
        throw Error("Invalid draw coordinate");
    return { addColorStop() {} };
  };
  const ctx = new Proxy({}, { get: (o, k) => o[k] ?? noop });
  const canvas = { getContext: () => ctx };
  globalThis.devicePixelRatio = 1;
  try {
    for (const [w, h] of [
      [390, 844],
      [1366, 768],
    ]) {
      canvas.width = canvas.clientWidth = w;
      canvas.height = canvas.clientHeight = h;
      showroom(canvas, 1, 350, 0);
      preview(canvas, 1);
      for (let i = 0; i < 5; i++) {
        const drivers = grid().map((p, j) => ({
          p,
          self: !j,
          name: "Driver",
          paint: j,
        }));
        const p = drivers[0].p;
        for (const z of [0, 48, 119, 385, 1350, length(i) - 45]) {
          Object.assign(p, { z, impact: 0.5, boost: true, brake: true, v: 24 });
          render(canvas, p, drivers, i, 0, w === 390, 1000, {
            x: 0,
            v: 23,
            hit: 0.4,
          });
        }
      }
    }
  } finally {
    delete globalThis.devicePixelRatio;
  }
});
