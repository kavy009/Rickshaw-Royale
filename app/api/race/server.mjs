import { initial, tick, fares, limit, length } from "./sim.mjs";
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
          mode,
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
      JSON.stringify(initial()),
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
    if (!r.start || r.start > now)
      await q("DELETE FROM racers WHERE id=?", id).run();
    else await q("UPDATE racers SET seen=0 WHERE id=?", id).run();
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
  let p = JSON.parse(me.state);
  if (
    !p.done &&
    r.start &&
    now >= r.start &&
    typeof b.keys === "string" &&
    /^[0-9a-f]{1,3600}$/.test(b.keys)
  ) {
    const until = Math.min(limit(mode), Math.floor((now - r.start) * 0.03) + 4);
    let n = p.t - num(b.from, 3600);
    if (n >= 0 && now - r.start < (r.quick === 2 ? 850000 : 140000)) {
      while (n < b.keys.length && p.t < until && !p.done)
        tick(p, parseInt(b.keys[n++], 16), map, mode);
    }
  }
  const saved = await q(
    "UPDATE racers SET seen=?,state=?,finish=? WHERE id=? AND state=?",
    now,
    JSON.stringify(p),
    p.done ? 1 : 0,
    id,
    me.state,
  ).run();
  if (
    saved.meta.changes &&
    p.done &&
    !me.finish &&
    (fares(mode) || (p.z >= length(map) && !p.out))
  ) {
    await q(
      "INSERT OR IGNORE INTO records VALUES(?,?,?,?,?)",
      id,
      map,
      mode,
      me.name,
      fares(mode) ? p.cash : -p.t,
    ).run();
  }
  const rows = (
    await q(
      "SELECT rowid as slot,id=? as self,name,paint,state,seen FROM racers WHERE code=? ORDER BY rowid",
      id,
      code,
    ).all()
  ).results;
  return {
    now,
    start: r.start,
    code,
    map,
    mode,
    players: rows.map(({ state, seen, ...a }) => ({
      ...a,
      p: JSON.parse(state),
      stale: now - seen > 6500,
    })),
  };
}
