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

// Idempotent migration: add columns required for SSE replay. Each ALTER
// runs only if the column does not already exist, so this is safe to run
// on every startup against both fresh and existing databases.
const checkColumns = db.prepare('PRAGMA table_info(checks)').all() as Array<{
  name: string;
}>;
const checkColNames = new Set(checkColumns.map((c) => c.name));

if (!checkColNames.has('completed_at')) {
  db.exec('ALTER TABLE checks ADD COLUMN completed_at INTEGER');
}
if (!checkColNames.has('verdict_evidence')) {
  db.exec('ALTER TABLE checks ADD COLUMN verdict_evidence TEXT');
}
if (!checkColNames.has('verdict_hypotheses')) {
  db.exec('ALTER TABLE checks ADD COLUMN verdict_hypotheses TEXT');
}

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
  confidence: number,
  evidence: string[] = [],
  hypotheses: string[] = []
): void {
  db.prepare(
    `UPDATE checks
       SET verdict = ?, verdict_confidence = ?, verdict_evidence = ?, verdict_hypotheses = ?
     WHERE id = ?`
  ).run(
    verdict,
    confidence,
    JSON.stringify(evidence),
    JSON.stringify(hypotheses),
    checkId
  );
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

export function markCheckComplete(checkId: string): void {
  db.prepare('UPDATE checks SET completed_at = ? WHERE id = ?').run(
    Date.now(),
    checkId
  );
}

export function getCheckForReplay(checkId: string):
  | {
      id: string;
      target_url: string;
      created_at: number;
      verdict: string | null;
      verdict_confidence: number | null;
      verdict_evidence: string[] | null;
      verdict_hypotheses: string[] | null;
      completed_at: number | null;
    }
  | undefined {
  const row = db
    .prepare(
      `SELECT id, target_url, created_at, verdict, verdict_confidence,
              verdict_evidence, verdict_hypotheses, completed_at
       FROM checks WHERE id = ?`
    )
    .get(checkId) as
    | {
        id: string;
        target_url: string;
        created_at: number;
        verdict: string | null;
        verdict_confidence: number | null;
        verdict_evidence: string | null;
        verdict_hypotheses: string | null;
        completed_at: number | null;
      }
    | undefined;

  if (!row) return undefined;

  return {
    id: row.id,
    target_url: row.target_url,
    created_at: row.created_at,
    verdict: row.verdict,
    verdict_confidence: row.verdict_confidence,
    verdict_evidence: row.verdict_evidence
      ? (JSON.parse(row.verdict_evidence) as string[])
      : null,
    verdict_hypotheses: row.verdict_hypotheses
      ? (JSON.parse(row.verdict_hypotheses) as string[])
      : null,
    completed_at: row.completed_at,
  };
}

export default db;