CREATE TABLE registrations (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL UNIQUE,
  member_id TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  contact TEXT NOT NULL,
  course TEXT NOT NULL CHECK (course IN ('web', 'ai')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE registration_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  is_open INTEGER NOT NULL CHECK (is_open IN (0, 1))
);
--> statement-breakpoint
CREATE VIEW class_seats AS
WITH classes(id, capacity) AS (VALUES ('web', 40), ('ai', 20))
SELECT classes.id, classes.capacity, classes.capacity - COUNT(registrations.id) AS remaining
FROM classes LEFT JOIN registrations ON registrations.course = classes.id
GROUP BY classes.id, classes.capacity;
