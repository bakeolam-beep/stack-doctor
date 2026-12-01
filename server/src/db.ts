import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = path.resolve(process.cwd(), 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

const DB_PATH = path.join(DATA_DIR, 'stack-doctor.db');
const db = new Database(DB_PATH);

// --- Pragmas: set once per connection ---
db.pragma('journal_mode = WAL');
db.pragma('synchronous = NORMAL');
db.pragma('foreign_keys = ON');
db.pragma('busy_timeout = 5000');

// --- Schema ---
db.exec(`
  CREATE TABLE IF NOT EXISTS checks (
    id                  TEXT PRIMARY KEY,
    target_url          TEXT NOT NULL,
    created_at          INTEGER NOT NULL,
    verdict             TEXT,
    verdict_confidence  REAL
  );

  CREATE TABLE IF NOT EXISTS check_results (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    check_id    TEXT NOT NULL REFERENCES checks(id),
    module      TEXT NOT NULL,
    status      TEXT NOT NULL,
    latency_ms  INTEGER,
    payload     TEXT,
    created_at  INTEGER NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_results_check_id
    ON check_results(check_id);
`);

// --- Helpers (synchronous by design — better-sqlite3 is sync) ---

export function insertCheck(id: string, url: string): void {
  db.prepare(
    `INSERT INTO checks (id, target_url, created_at) VALUES (?, ?, ?)`
  ).run(id, url, Date.now());
}

export function insertResult(row: {
  checkId: string;
  module: string;
  status: string;
  latencyMs: number;
  payload: Record<string, unknown>;
}): void {
  db.prepare(
    `INSERT INTO check_results
       (check_id, module, status, latency_ms, payload, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(
    row.checkId,
    row.module,
    row.status,
    row.latencyMs,
    JSON.stringify(row.payload),
    Date.now()
  );
}

export function updateVerdict(
  checkId: string,
  verdict: string,
  confidence: number
): void {
  db.prepare(
    `UPDATE checks SET verdict = ?, verdict_confidence = ? WHERE id = ?`
  ).run(verdict, confidence, checkId);
}

export function getResultsByCheckId(checkId: string): Array<{
  module: string;
  status: string;
  latencyMs: number;
  payload: Record<string, unknown>;
  createdAt: number;
}> {
  const rows = db
    .prepare(
      `SELECT module, status, latency_ms, payload, created_at
       FROM check_results WHERE check_id = ? ORDER BY id ASC`
    )
    .all(checkId) as Array<{
      module: string;
      status: string;
      latency_ms: number;
      payload: string;
      created_at: number;
    }>;

  return rows.map((r) => ({
    module: r.module,
    status: r.status,
    latencyMs: r.latency_ms,
    payload: JSON.parse(r.payload) as Record<string, unknown>,
    createdAt: r.created_at,
  }));
}

export default db;