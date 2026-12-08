CREATE TABLE mcc_members (
  member_id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  code_hash TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE mcc_member_sessions (
  token_hash TEXT PRIMARY KEY NOT NULL,
  member_id TEXT NOT NULL REFERENCES mcc_members(member_id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX member_sessions_by_member ON mcc_member_sessions(member_id);
--> statement-breakpoint
CREATE INDEX member_sessions_by_expiry ON mcc_member_sessions(expires_at);
