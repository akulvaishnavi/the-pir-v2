import fs from "node:fs";
import path from "node:path";
import type { Pool as PgPool } from "pg";

export type DbBackend = "postgres" | "sqlite";

interface SqliteStatement {
  all: (...params: unknown[]) => unknown[];
  run: (...params: unknown[]) => { changes: number | bigint };
}

interface SqliteDatabase {
  exec: (sql: string) => void;
  prepare: (sql: string) => SqliteStatement;
}

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS companies (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    country TEXT NOT NULL,
    home_currency TEXT NOT NULL,
    role TEXT NOT NULL,
    stripe_customer_id TEXT,
    stripe_account_id TEXT,
    wallet_balance DOUBLE PRECISION NOT NULL DEFAULT 0,
    email TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS buyer_history (
    id TEXT PRIMARY KEY,
    buyer_id TEXT NOT NULL REFERENCES companies(id),
    invoice_ref TEXT NOT NULL,
    amount DOUBLE PRECISION NOT NULL,
    currency TEXT NOT NULL,
    days_late INTEGER NOT NULL,
    paid_day INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS invoices (
    id TEXT PRIMARY KEY,
    invoice_number TEXT NOT NULL,
    supplier_id TEXT NOT NULL REFERENCES companies(id),
    buyer_id TEXT NOT NULL REFERENCES companies(id),
    stripe_invoice_id TEXT,
    hosted_url TEXT,
    amount DOUBLE PRECISION NOT NULL,
    currency TEXT NOT NULL DEFAULT 'USD',
    terms_days INTEGER NOT NULL DEFAULT 60,
    issue_day INTEGER NOT NULL,
    due_day INTEGER NOT NULL,
    fixed_daily_rate DOUBLE PRECISION,
    status TEXT NOT NULL,
    approved_at TEXT,
    paid_at TEXT,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS bids (
    id TEXT PRIMARY KEY,
    invoice_id TEXT NOT NULL REFERENCES invoices(id),
    financier_id TEXT NOT NULL REFERENCES companies(id),
    daily_rate DOUBLE PRECISION NOT NULL,
    advance_pct DOUBLE PRECISION NOT NULL,
    status TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS financings (
    id TEXT PRIMARY KEY,
    invoice_id TEXT NOT NULL REFERENCES invoices(id),
    financier_id TEXT NOT NULL REFERENCES companies(id),
    principal DOUBLE PRECISION NOT NULL,
    daily_rate DOUBLE PRECISION NOT NULL,
    platform_spread DOUBLE PRECISION NOT NULL,
    start_day INTEGER NOT NULL,
    end_day INTEGER,
    last_billed_day INTEGER NOT NULL,
    accrued_interest DOUBLE PRECISION NOT NULL DEFAULT 0,
    accrued_platform_fee DOUBLE PRECISION NOT NULL DEFAULT 0,
    overdue_rate DOUBLE PRECISION,
    repriced_at_day INTEGER,
    late_penalty_accrued DOUBLE PRECISION NOT NULL DEFAULT 0,
    status TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS fx_covers (
    id TEXT PRIMARY KEY,
    invoice_id TEXT NOT NULL REFERENCES invoices(id),
    notional DOUBLE PRECISION NOT NULL,
    pair TEXT NOT NULL DEFAULT 'USD/PLN',
    locked_rate DOUBLE PRECISION NOT NULL,
    daily_premium DOUBLE PRECISION NOT NULL,
    start_day INTEGER NOT NULL,
    end_day INTEGER,
    last_billed_day INTEGER NOT NULL,
    accrued_premium_usd DOUBLE PRECISION NOT NULL DEFAULT 0,
    settled_rate DOUBLE PRECISION,
    fx_result DOUBLE PRECISION,
    rate_source TEXT NOT NULL DEFAULT 'simulated_series',
    status TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS meter_log (
    id TEXT PRIMARY KEY,
    meter TEXT NOT NULL,
    customer_id TEXT NOT NULL,
    invoice_id TEXT,
    sim_day INTEGER NOT NULL,
    value DOUBLE PRECISION NOT NULL,
    estimated_cost_usd DOUBLE PRECISION NOT NULL,
    stripe_event_ref TEXT,
    mode TEXT NOT NULL DEFAULT 'stripe_live',
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS ledger (
    id TEXT PRIMARY KEY,
    invoice_id TEXT NOT NULL REFERENCES invoices(id),
    sim_day INTEGER NOT NULL,
    party TEXT NOT NULL,
    type TEXT NOT NULL,
    amount DOUBLE PRECISION NOT NULL,
    currency TEXT NOT NULL,
    note TEXT,
    stripe_ref TEXT,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS sim_clock (
    id INTEGER PRIMARY KEY,
    current_day INTEGER NOT NULL DEFAULT 0,
    credit_balance_usd DOUBLE PRECISION NOT NULL DEFAULT 500
  )`,
  `CREATE TABLE IF NOT EXISTS fx_series (
    day INTEGER NOT NULL,
    pair TEXT NOT NULL,
    rate DOUBLE PRECISION NOT NULL,
    PRIMARY KEY (day, pair)
  )`,
  `CREATE TABLE IF NOT EXISTS stripe_state (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  )`,
];

let pgPool: PgPool | null = null;
let sqliteDb: SqliteDatabase | null = null;
let initPromise: Promise<void> | null = null;

export function getDatabaseUrl(): string {
  return process.env.DATABASE_URL || process.env.db_test || "";
}

export function getDbBackend(): DbBackend {
  return getDatabaseUrl() ? "postgres" : "sqlite";
}

function getPgPool(): PgPool {
  if (!pgPool) {
    const connStr = getDatabaseUrl();
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Pool } = require("pg") as typeof import("pg");
    pgPool = new Pool({
      connectionString: connStr,
      ssl: connStr.includes("localhost")
        ? false
        : { rejectUnauthorized: false },
    });
  }
  return pgPool;
}

function getSqliteDb(): SqliteDatabase {
  if (!sqliteDb) {
    const baseDir = process.env.VERCEL ? "/tmp" : process.cwd();
    const dataDir = path.join(baseDir, ".data");
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    const dbPath = path.join(dataDir, "tenor.sqlite");
    const sqliteMod = process.getBuiltinModule("node:sqlite") as
      | { DatabaseSync: new (path: string) => SqliteDatabase }
      | undefined;
    if (!sqliteMod) {
      throw new Error("Built-in node:sqlite module is unavailable in this Node runtime.");
    }
    sqliteDb = new sqliteMod.DatabaseSync(dbPath);
    sqliteDb.exec("PRAGMA journal_mode = WAL;");
    sqliteDb.exec("PRAGMA foreign_keys = ON;");
  }
  return sqliteDb;
}

function adaptSqlForSqlite(
  sql: string,
  params: unknown[]
): { sql: string; params: unknown[] } {
  const orderedParams: unknown[] = [];
  const converted = sql.replace(/\$(\d+)/g, (_, idxStr: string) => {
    const idx = Number(idxStr) - 1;
    orderedParams.push(params[idx] ?? null);
    return "?";
  });
  return { sql: converted, params: orderedParams };
}

export async function ensureSchema(): Promise<void> {
  if (!initPromise) {
    initPromise = (async () => {
      if (getDbBackend() === "postgres") {
        const pool = getPgPool();
        for (const stmt of SCHEMA_STATEMENTS) {
          await pool.query(stmt);
        }
        await pool.query(
          `ALTER TABLE invoices ADD COLUMN IF NOT EXISTS fixed_daily_rate DOUBLE PRECISION;`
        );
        await pool.query(
          `ALTER TABLE financings ADD COLUMN IF NOT EXISTS overdue_rate DOUBLE PRECISION;`
        );
        await pool.query(
          `ALTER TABLE financings ADD COLUMN IF NOT EXISTS repriced_at_day INTEGER;`
        );
        await pool.query(
          `ALTER TABLE financings ADD COLUMN IF NOT EXISTS late_penalty_accrued DOUBLE PRECISION NOT NULL DEFAULT 0;`
        );
      } else {
        const db = getSqliteDb();
        for (const stmt of SCHEMA_STATEMENTS) {
          db.exec(stmt);
        }
        const cols = db
          .prepare(`PRAGMA table_info(invoices)`)
          .all() as Array<{ name: string }>;
        if (!cols.some((c) => c.name === "fixed_daily_rate")) {
          db.exec(`ALTER TABLE invoices ADD COLUMN fixed_daily_rate DOUBLE PRECISION;`);
        }
        const finCols = db
          .prepare(`PRAGMA table_info(financings)`)
          .all() as Array<{ name: string }>;
        if (!finCols.some((c) => c.name === "overdue_rate")) {
          db.exec(`ALTER TABLE financings ADD COLUMN overdue_rate DOUBLE PRECISION;`);
        }
        if (!finCols.some((c) => c.name === "repriced_at_day")) {
          db.exec(`ALTER TABLE financings ADD COLUMN repriced_at_day INTEGER;`);
        }
        if (!finCols.some((c) => c.name === "late_penalty_accrued")) {
          db.exec(`ALTER TABLE financings ADD COLUMN late_penalty_accrued DOUBLE PRECISION NOT NULL DEFAULT 0;`);
        }
      }
    })();
  }
  return initPromise;
}

export async function dbAll<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = []
): Promise<T[]> {
  await ensureSchema();
  if (getDbBackend() === "postgres") {
    const res = await getPgPool().query(sql, params);
    return res.rows as T[];
  }
  const adapted = adaptSqlForSqlite(sql, params);
  const stmt = getSqliteDb().prepare(adapted.sql);
  return stmt.all(...adapted.params) as T[];
}

export async function dbGet<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = []
): Promise<T | null> {
  const rows = await dbAll<T>(sql, params);
  return rows[0] ?? null;
}

export async function dbRun(
  sql: string,
  params: unknown[] = []
): Promise<void> {
  await ensureSchema();
  if (getDbBackend() === "postgres") {
    await getPgPool().query(sql, params);
    return;
  }
  const adapted = adaptSqlForSqlite(sql, params);
  const stmt = getSqliteDb().prepare(adapted.sql);
  stmt.run(...adapted.params);
}

export async function getStripeStateValue(key: string): Promise<string | null> {
  const row = await dbGet<{ value: string }>(
    `SELECT value FROM stripe_state WHERE key = $1`,
    [key]
  );
  return row?.value ?? null;
}

export async function setStripeStateValue(
  key: string,
  value: string
): Promise<void> {
  await dbRun(
    `INSERT INTO stripe_state (key, value) VALUES ($1, $2)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
    [key, value]
  );
}
