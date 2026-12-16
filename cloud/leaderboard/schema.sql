-- D1 schema for the games' online leaderboard (cloud/leaderboard/leaderboard.js). Apply with:
--   npx wrangler d1 execute games-leaderboard --remote --file=cloud/leaderboard/schema.sql
-- Safe to run again: every statement is IF NOT EXISTS.

-- One row per accepted run. player = keyed hash of the device's random id (not reversible without the Worker secret);
-- nick = index into the server's adjective × animal lists. No IP address, user agent or player-typed text is stored.
CREATE TABLE IF NOT EXISTS scores (
  id     INTEGER PRIMARY KEY AUTOINCREMENT,
  game   TEXT    NOT NULL,
  day    TEXT    NOT NULL,            -- UTC 'YYYY-MM-DD'
  score  REAL    NOT NULL,
  t      REAL,                        -- seconds, when the game sends a time
  daily  INTEGER NOT NULL DEFAULT 0,  -- 1 = played on the daily run
  player TEXT    NOT NULL,
  nick   INTEGER NOT NULL,
  at     INTEGER NOT NULL             -- epoch ms
);
CREATE INDEX IF NOT EXISTS scores_board  ON scores (game, day, score);
CREATE INDEX IF NOT EXISTS scores_player ON scores (player);

-- Start-token nonces already used (one INSERT decides; kept a little longer than a token lives).
CREATE TABLE IF NOT EXISTS nonces (n TEXT PRIMARY KEY, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS nonces_at ON nonces (at);

-- Rate-limit counters, keyed by HMAC(daily salt, IP); deleted after a day.
CREATE TABLE IF NOT EXISTS rate (k TEXT PRIMARY KEY, day TEXT NOT NULL, n INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS rate_day ON rate (day);

-- Accepted runs per UTC day (the daily total cap).
CREATE TABLE IF NOT EXISTS writes (day TEXT PRIMARY KEY, n INTEGER NOT NULL);

-- Switches the owner can flip without redeploying, e.g.  INSERT OR REPLACE INTO flags VALUES ('writes', 'off');
CREATE TABLE IF NOT EXISTS flags (k TEXT PRIMARY KEY, v TEXT NOT NULL);

-- Devices whose runs are refused (copy the player value from a cheating row).
CREATE TABLE IF NOT EXISTS banned (player TEXT PRIMARY KEY, at INTEGER NOT NULL);
