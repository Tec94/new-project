-- One row per UTC day: AI budget already spent.
CREATE TABLE budget (day TEXT PRIMARY KEY, neurons INTEGER NOT NULL);
-- One row per person, action and day: rate limits.
CREATE TABLE hits (day TEXT NOT NULL, who TEXT NOT NULL, kind TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, who, kind));
-- What the test measures. Pasted chats and sorted lists are never stored.
CREATE TABLE events (at TEXT NOT NULL, visitor TEXT NOT NULL, type TEXT NOT NULL);
CREATE INDEX events_type ON events (type, visitor);
-- A question link: only what the freelancer approved, and what the client answered. Deleted after 30 days.
CREATE TABLE links (id TEXT PRIMARY KEY, key TEXT NOT NULL, at TEXT NOT NULL, body TEXT NOT NULL, image TEXT, answers TEXT, answered_at TEXT);
CREATE INDEX links_at ON links (at);
