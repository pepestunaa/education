ALTER TABLE mcc_member_sessions ADD COLUMN campus_name TEXT;
--> statement-breakpoint
ALTER TABLE mcc_member_sessions ADD COLUMN campus_photo_url TEXT;
--> statement-breakpoint
CREATE TABLE campus_login_attempts (
  rate_key TEXT NOT NULL,
  window_start INTEGER NOT NULL,
  attempts INTEGER NOT NULL,
  PRIMARY KEY (rate_key, window_start)
);
--> statement-breakpoint
CREATE INDEX campus_login_attempts_window ON campus_login_attempts(window_start);
