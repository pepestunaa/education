CREATE TABLE attendance_meetings (
  id TEXT PRIMARY KEY NOT NULL,
  course TEXT NOT NULL CHECK (course IN ('web', 'ai')),
  study_group TEXT NOT NULL,
  active_week INTEGER NOT NULL CHECK (active_week BETWEEN 1 AND 16),
  meeting_date TEXT NOT NULL,
  topic TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE attendance_participants (
  meeting_id TEXT NOT NULL REFERENCES attendance_meetings(id),
  registration_id TEXT NOT NULL,
  member_id TEXT NOT NULL,
  name TEXT NOT NULL,
  status TEXT CHECK (status IN ('hadir', 'izin', 'alpa')),
  PRIMARY KEY (meeting_id, registration_id)
);
