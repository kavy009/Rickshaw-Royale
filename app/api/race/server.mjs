import { grid, advance, fares, limit, length } from "./sim.mjs";
const num = (v, h) => (Number.isInteger(v) && v >= 0 && v <= h ? v : 0);
export async function handle(db, b, now) {
  const q = (sql, ...args) => db.prepare(sql).bind(...args);
  const err = (error) => ({ error });
  const name =
    String(b.name || "")
      .replace(/[^a-zA-Z0-9 _-]/g, "")
      .trim()
      .slice(0, 14) || "Driver";
  let map = num(b.map, 4),
    mode = num(b.mode, 3),
    paint = num(b.paint, 7);
  let { op, id, code } = b;
  if (op === "board")
    return {
      rows: (
        await q(
          "SELECT name,score FROM records WHERE map=? AND mode=? ORDER BY score DESC LIMIT 10",
          map,
          mode + 10,
        ).all()
      ).results,
    };
  const getRoom = () =>
    q(
      "SELECT * FROM rooms WHERE code=? AND created>?",
      code,
      now - 900000,
    ).first();
  if (["solo", "host", "quick", "join"].includes(op)) {
    if (op !== "join") code = undefined;
    let start = op === "solo" ? now + 2800 : op === "quick" ? now + 15500 : 0;
    let quick = op === "quick" ? 1 : op === "solo" ? 2 : 0;
    if (op === "quick")
      code = (
        await q(
          "SELECT code FROM rooms WHERE quick=1 AND start>? AND (SELECT count(*) FROM racers WHERE racers.code=rooms.code)<8 ORDER BY created LIMIT 1",
          now + 3500,
        ).first()
      )?.code;
    if (op === "join" && !/^[A-Z0-9]{5}$/.test(code))
      return err("Enter a five-character code");
    if (op !== "join" && !code) {
      code = Array.from(
        crypto.getRandomValues(new Uint8Array(5)),
        (x) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[x % 32],
      ).join("");
      await db.batch([
        q("DELETE FROM racers WHERE seen<?", now - 900000),
        q("DELETE FROM rooms WHERE created<?", now - 900000),
        q(
          "INSERT INTO rooms VALUES(?,?,?,?,?,?)",
          code,
          map,
          mode,
          start,
          now,
          quick,
        ),
      ]);
    }
    const r = await getRoom();
    if (!r || (r.quick === 2 && op !== "solo"))
      return err("Room not found or expired");
    id = crypto.randomUUID();
    const added = await q(
      "INSERT INTO racers SELECT ?,?,?,?,?,?,0 WHERE (SELECT count(*) FROM racers WHERE code=?)<8 AND EXISTS(SELECT 1 FROM rooms WHERE code=? AND (start=0 OR start>?) )",
      id,
      code,
      name,
      paint,
      now,
      JSON.stringify({ moves: "", level: num(b.level ?? 1, 2) }),
      code,
      code,
      op === "solo" ? now : now + 3500,
    ).run();
    if (!added.meta.changes) return err("Room full or already racing");
    return { id, code, now, ...r };
  }
  if (typeof id !== "string" || typeof code !== "string")
    return err("Invalid room");
  const r = await getRoom(),
    me = await q(
      "SELECT * FROM racers WHERE code=? AND id=?",
      code,
      id,
    ).first();
  if (!r || !me) return err("Room expired");
  map = r.map;
  mode = r.mode;
  if (op === "rematch") {
    if (!r.start || r.quick !== 0 || !me.finish)
      return err("Finish the private race first");
    // The first driver to return creates the next grid. One transaction prevents split rooms.
    const shared = "next:" + code;
    const next = Array.from(
      crypto.getRandomValues(new Uint8Array(5)),
      (x) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[x % 32],
    ).join("");
    await db.batch([
      q(
        "INSERT OR IGNORE INTO rooms VALUES(?,?,?,?,?,?)",
        shared,
        map,
        mode,
        0,
        now,
        3,
      ),
      q(
        "INSERT OR IGNORE INTO racers VALUES(?,?,?,?,?,?,0)",
        shared,
        shared,
        next,
        0,
        now,
        "{}",
      ),
      q(
        "INSERT OR IGNORE INTO rooms SELECT name,?,?,0,?,0 FROM racers WHERE id=?",
        map,
        mode,
        now,
        shared,
      ),
    ]);
    let target = (await q("SELECT name FROM racers WHERE id=?", shared).first())
      .name;
    return handle(
      db,
      { op: "join", code: target, name: me.name, paint: me.paint },
      now,
    );
  }
  if (op === "leave") {
    if (!r.start || r.start > now + 3200)
      await q("DELETE FROM racers WHERE id=?", id).run();
    else await q("UPDATE racers SET seen=? WHERE id=?", now - 15000, id).run();
    return { ok: true };
  }
  if (!r.start) {
    await q("UPDATE racers SET seen=? WHERE id=?", now, id).run();
    await q(
      "DELETE FROM racers WHERE code=? AND seen<?",
      code,
      now - 12000,
    ).run();
    if (
      op === "start" &&
      (
        await q(
          "SELECT id FROM racers WHERE code=? ORDER BY rowid LIMIT 1",
          code,
        ).first()
      )?.id === id
    ) {
      await q(
        "UPDATE rooms SET start=? WHERE code=? AND start=0",
        now + 4500,
        code,
      ).run();
      r.start = (await getRoom()).start;
    }
  }

  // Inputs are append-only. One shared checkpoint covers the whole grid,
  // so both sides of a collision resolve on exactly the same simulation step.
  const state = JSON.parse(me.state);
  if (typeof state.moves !== "string") return err("Please start a new race");
  const frame = r.start
    ? Math.max(0, Math.min(limit(mode), Math.floor((now - r.start) * 0.03) + 4))
    : 0;
  const from = num(b.from, 3600);
  if (
    frame &&
    typeof b.keys === "string" &&
    /^[0-9a-v]{1,3600}$/.test(b.keys) &&
    from <= state.moves.length
  ) {
    state.moves += b.keys.slice(
      state.moves.length - from,
      Math.max(0, frame - from),
    );
  }
  const checkpoint = "match:" + code;
  const commands = [
    q(
      "UPDATE racers SET seen=?,state=? WHERE id=? AND state=?",
      now,
      JSON.stringify(state),
      id,
      me.state,
    ),
    q(
      "SELECT rowid as slot,id=? as self,name,paint,state,seen,finish FROM racers WHERE code=? ORDER BY rowid",
      id,
      code,
    ),
    q("SELECT state FROM racers WHERE id=?", checkpoint),
  ];
  const [, list, prior] = await db.batch(commands);
  const rows = list.results.map((a) => ({ ...a, ...JSON.parse(a.state) }));
  const priorState = prior.results[0]?.state;
  let { cars, t } = priorState
    ? JSON.parse(priorState)
    : { cars: grid(), t: 0 };
  const level = r.quick === 2 ? rows[0].level : 1;
  let upto = frame;
  rows.forEach((a, j) => {
    if (!cars[j].done && now - a.seen < 8500)
      upto = Math.min(upto, a.moves.length);
  });
  const old = t;
  while (t < upto) {
    advance(
      cars,
      rows.map((a) => parseInt(a.moves[t] || "0", 32)),
      map,
      mode,
      level,
    );
    t++;
  }
  if (t > old && r.quick !== 2) {
    const next = JSON.stringify({ cars, t });
    if (priorState)
      await q(
        "UPDATE racers SET state=?,seen=? WHERE id=? AND state=?",
        next,
        now,
        checkpoint,
        priorState,
      ).run();
    else
      await q(
        "INSERT OR IGNORE INTO racers VALUES(?,?,?,?,?,?,0)",
        checkpoint,
        checkpoint,
        "",
        0,
        now,
        next,
      ).run();
  }
  const self = rows.findIndex((a) => a.self);
  if (self < 0) return err("Room expired");
  const p = cars[self];
  if (p.done && !me.finish) {
    let ops = [q("UPDATE racers SET finish=1 WHERE id=?", id)];
    if (fares(mode) || (p.z >= length(map) && !p.out))
      ops.push(
        q(
          "INSERT OR IGNORE INTO records VALUES(?,?,?,?,?)",
          id,
          map,
          mode + 10,
          me.name,
          fares(mode) ? p.cash : -p.t,
        ),
      );
    await db.batch(ops);
  }
  return {
    now,
    start: r.start,
    code,
    map,
    mode,
    cars,
    t,
    ack: rows[self].moves.length,
    players: rows.map(({ slot, name, paint, self, seen, moves }, j) => ({
      slot,
      name,
      paint,
      self,
      p: cars[j],
      stale: now - seen > 8500,
      inputs: moves.slice(t, t + 120),
      last: moves[t - 1] || "0",
    })),
  };
}
