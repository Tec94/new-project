-- One row per UTC day: AI budget already spent.
CREATE TABLE budget (day TEXT PRIMARY KEY, neurons INTEGER NOT NULL);
-- One row per person, action and day: rate limits.
CREATE TABLE hits (day TEXT NOT NULL, who TEXT NOT NULL, kind TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, who, kind));
-- What the test measures. No message text and no video is ever stored.
CREATE TABLE events (at TEXT NOT NULL, visitor TEXT NOT NULL, type TEXT NOT NULL, cast_id TEXT, ep INTEGER);
CREATE INDEX events_type ON events (type, cast_id);
CREATE TABLE links (at TEXT NOT NULL, visitor TEXT NOT NULL, url TEXT NOT NULL, author TEXT, UNIQUE (visitor, url));
