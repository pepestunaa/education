ALTER TABLE registrations ADD COLUMN availability TEXT NOT NULL DEFAULT '[]';
--> statement-breakpoint
ALTER TABLE registrations ADD COLUMN confirmed_at TEXT;
