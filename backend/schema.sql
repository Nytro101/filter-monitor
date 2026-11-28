-- Filter monitor database, Cloudflare D1 (SQLite). Master plan 5.4, extended.
-- Access rules live in the Worker (src/index.ts), because D1 has no row-level security:
--   demo households (is_demo = 1) can be read by anyone
--   a real household is read with its access code (only the code's SHA-256 hash is stored)
--   devices write readings with their device key (hash stored, never the key)
--   the model runner and setup tasks use the admin key (a Worker secret)
-- Times are ISO-8601 UTC text. JSON columns are text holding JSON.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS households (
  id                TEXT PRIMARY KEY,
  name              TEXT NOT NULL,
  is_demo           INTEGER NOT NULL DEFAULT 0,
  access_code_hash  TEXT,
  created_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS devices (
  id            TEXT PRIMARY KEY,
  household_id  TEXT NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  label         TEXT NOT NULL,
  firmware      TEXT,
  key_hash      TEXT,
  last_seen     TEXT,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS cartridges (
  id            TEXT PRIMARY KEY,
  device_id     TEXT NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
  model         TEXT NOT NULL,
  rated_l       REAL NOT NULL DEFAULT 380,
  installed_at  TEXT NOT NULL,
  removed_at    TEXT,
  status        TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','stopped','failed','removed')),
  failed_at_l   REAL,
  is_simulated  INTEGER NOT NULL DEFAULT 0,
  notes         TEXT
);

CREATE TABLE IF NOT EXISTS readings (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  cartridge_id  TEXT NOT NULL REFERENCES cartridges(id) ON DELETE CASCADE,
  ts            TEXT NOT NULL,
  side          TEXT NOT NULL CHECK (side IN ('before','after')),
  liters        REAL NOT NULL,
  ir_trans      INTEGER,
  ir_scatter    INTEGER,
  ir_ref        INTEGER,
  scatter_rsd   REAL,
  p1            REAL,
  p2            REAL,
  flow          REAL,
  temp          REAL,
  extra         TEXT NOT NULL DEFAULT '{}',
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (cartridge_id, ts, side)
);

CREATE TABLE IF NOT EXISTS events (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  cartridge_id  TEXT NOT NULL REFERENCES cartridges(id) ON DELETE CASCADE,
  ts            TEXT NOT NULL,
  type          TEXT NOT NULL CHECK (type IN ('alert','caused_failure','note','install','remove')),
  detail        TEXT NOT NULL DEFAULT '{}',
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS predictions (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  cartridge_id     TEXT NOT NULL REFERENCES cartridges(id) ON DELETE CASCADE,
  ts               TEXT NOT NULL,
  model            TEXT NOT NULL,
  model_version    TEXT,
  liters_used      REAL NOT NULL,
  liters_left      REAL,
  band_lo          REAL,
  band_hi          REAL,
  p_fail_next_50l  REAL,
  current_removal  REAL,
  n_train          INTEGER,
  n_train_failed   INTEGER,
  created_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE INDEX IF NOT EXISTS readings_cart_ts    ON readings (cartridge_id, ts);
CREATE INDEX IF NOT EXISTS readings_created    ON readings (created_at);
CREATE INDEX IF NOT EXISTS events_cart_ts      ON events (cartridge_id, ts);
CREATE INDEX IF NOT EXISTS events_created      ON events (created_at);
CREATE INDEX IF NOT EXISTS predictions_cart_ts ON predictions (cartridge_id, ts);
CREATE INDEX IF NOT EXISTS predictions_created ON predictions (created_at);
CREATE INDEX IF NOT EXISTS devices_household   ON devices (household_id);
CREATE INDEX IF NOT EXISTS cartridges_device   ON cartridges (device_id);

-- latest prediction per cartridge
CREATE VIEW IF NOT EXISTS latest_predictions AS
  SELECT p.* FROM predictions p
  JOIN (SELECT cartridge_id, MAX(ts) AS ts FROM predictions GROUP BY cartridge_id) m
    ON m.cartridge_id = p.cartridge_id AND m.ts = p.ts;

-- Model benchmark tables (one row per upload; rows is the CSV as a JSON array). The newest upload of each
-- table is what the Models page shows. Uploaded from the Data Hub or by the model scripts.
CREATE TABLE IF NOT EXISTS model_scores (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  tbl           TEXT NOT NULL CHECK (tbl IN ('liters_left_real','liters_left_sim','detect','diagnose','sensor_importance')),
  run           TEXT NOT NULL,
  note          TEXT,
  rows          TEXT NOT NULL,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS model_scores_tbl ON model_scores (tbl, created_at);
