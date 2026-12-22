-- One row per person and step. No text, no address.
CREATE TABLE steps (visitor TEXT NOT NULL, type TEXT NOT NULL, at TEXT NOT NULL, PRIMARY KEY (visitor, type));
