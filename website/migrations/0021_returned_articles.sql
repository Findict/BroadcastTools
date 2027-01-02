-- A private message for a driver when an editor sends their article back. Its subject is the step in "article_steps",
-- as the same article can come back more than once.
ALTER TABLE notifications ADD COLUMN returned INTEGER NOT NULL DEFAULT 0;

-- The same table as before, with one more kind.
CREATE TABLE messages_new (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kind TEXT NOT NULL CHECK (kind IN ('article', 'returned', 'results', 'investigation', 'report')),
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
