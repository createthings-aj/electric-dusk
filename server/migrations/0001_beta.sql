-- Beta telemetry. Nothing here identifies a person: no IP addresses, player ids or names.
-- events: kind is visit | start | end | error | online-start | online-end; data is a small JSON object.
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY,
  at INTEGER NOT NULL,          -- epoch ms
  kind TEXT NOT NULL,
  version TEXT NOT NULL,
  browser TEXT NOT NULL,        -- browser and system family only, e.g. "Chrome / macOS"
  data TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS events_kind_at ON events (kind, at);
-- feedback: what players type into the in-game form, plus where they were in the game.
CREATE TABLE IF NOT EXISTS feedback (
  id INTEGER PRIMARY KEY,
  at INTEGER NOT NULL,
  version TEXT NOT NULL,
  browser TEXT NOT NULL,
  text TEXT NOT NULL,
  context TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS feedback_at ON feedback (at);
