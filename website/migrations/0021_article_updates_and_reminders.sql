-- A private message for a driver when an editor does something with their article. Its subject is the step in
-- "article_steps", as there can be more than one about the same article.
ALTER TABLE notifications ADD COLUMN progress INTEGER NOT NULL DEFAULT 0;

-- The same table as before, with one more kind.
CREATE TABLE messages_new (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kind TEXT NOT NULL CHECK (kind IN ('article', 'progress', 'results', 'investigation', 'report')),
    subject_id INTEGER NOT NULL,
    user_id INTEGER REFERENCES users (id) ON DELETE CASCADE,
    origin TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    tries INTEGER NOT NULL DEFAULT 0,
    claimed_at INTEGER,
    sent_at INTEGER,
    failed_at INTEGER
);
INSERT INTO messages_new (id, kind, subject_id, user_id, origin, created_at, tries, claimed_at, sent_at, failed_at)
    SELECT id, kind, subject_id, user_id, origin, created_at, tries, claimed_at, sent_at, failed_at FROM messages;
DROP TABLE messages;
ALTER TABLE messages_new RENAME TO messages;
CREATE UNIQUE INDEX ix_messages_once ON messages (kind, subject_id, COALESCE(user_id, 0));
CREATE INDEX ix_messages_user ON messages (user_id);
CREATE INDEX ix_messages_waiting ON messages (created_at) WHERE sent_at IS NULL AND failed_at IS NULL;

-- When editors and admins want to hear about what is waiting for them.
CREATE TABLE reminders (
    user_id INTEGER PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    -- JSON, 0 is Sunday.
    days TEXT NOT NULL,
    -- "18:30", in the time zone below.
    time TEXT NOT NULL,
    time_zone TEXT NOT NULL,
    -- JSON, see shared/todo.ts.
    kinds TEXT NOT NULL,
    -- Null when it is turned off.
    next_at INTEGER,
    -- The address of the API, for the picture in it.
    origin TEXT NOT NULL,
    -- Like in "notifications".
    is_blocked INTEGER NOT NULL DEFAULT 0,
    tested_at INTEGER
);
CREATE INDEX ix_reminders_next ON reminders (next_at) WHERE next_at IS NOT NULL;
