import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
export function ledger(file = ':memory:') {
  const db = new DatabaseSync(file);
  db.exec('PRAGMA busy_timeout=4000;');
  db.exec(
    readFileSync(new URL('./schema.sql', import.meta.url), 'utf8')
      .replaceAll('CREATE TABLE ', 'CREATE TABLE IF NOT EXISTS ')
      .replaceAll('CREATE UNIQUE INDEX ', 'CREATE UNIQUE INDEX IF NOT EXISTS '),
  );
  return {
    db,
    prepare: (sql) => ({
      bind: (...params) => ({
        all: () => ({ results: db.prepare(sql).all(...params) }),
        run: () => db.prepare(sql).run(...params),
      }),
    }),
  };
}
