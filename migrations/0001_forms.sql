CREATE TABLE IF NOT EXISTS newsletter (
  email TEXT PRIMARY KEY,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS ideas (
  id INTEGER PRIMARY KEY,
  idea TEXT NOT NULL,
  category TEXT,
  name TEXT,
  email TEXT,
  created_at TEXT NOT NULL
);
