import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
export function connect(path = ":memory:") {
  const db = new DatabaseSync(path);
  db.exec("PRAGMA journal_mode=WAL");
  if (!db.prepare("SELECT 1 FROM sqlite_master WHERE name='racers'").get())
    db.exec(
      readFileSync(
        new URL("../drizzle/0000_big_genesis.sql", import.meta.url),
        "utf8",
      ),
    );
  return {
    prepare(sql) {
      let s = db.prepare(sql);
      return {
        bind(...args) {
          return {
            first: () => s.get(...args),
            all: () => ({ results: s.all(...args) }),
            run: () =>
              s.columns().length
                ? { results: s.all(...args) }
                : { meta: s.run(...args) },
          };
        },
      };
    },
    batch(stmts) {
      db.exec("BEGIN");
      try {
        let values = stmts.map((s) => s.run());
        db.exec("COMMIT");
        return values;
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
  };
}
