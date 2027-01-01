-- Where the Discord bot posts each kind of news. Nowhere when a kind is not in here.
CREATE TABLE discord_channels (
    event TEXT PRIMARY KEY CHECK (event IN ('article', 'results', 'report')),
    channel_id TEXT NOT NULL
) WITHOUT ROWID;
INSERT INTO discord_channels (event, channel_id) SELECT 'article', discord_channel_id FROM site_settings WHERE discord_channel_id IS NOT NULL;
ALTER TABLE site_settings DROP COLUMN discord_channel_id;

-- What was already news once, with or without a message. Changing it or publishing it again is not.
CREATE TABLE announced (
    kind TEXT NOT NULL,
    subject_id INTEGER NOT NULL,
    PRIMARY KEY (kind, subject_id)
) WITHOUT ROWID;
INSERT INTO announced (kind, subject_id) SELECT 'article', id FROM articles WHERE posted_at IS NOT NULL;
INSERT INTO announced (kind, subject_id) SELECT DISTINCT 'results', race_id FROM results;
INSERT INTO announced (kind, subject_id) SELECT 'report', id FROM reports WHERE published_at IS NOT NULL;
ALTER TABLE articles DROP COLUMN posted_at;

-- What a driver wants to hear about in a private message. Nothing, until they ask for it.
CREATE TABLE notifications (
    user_id INTEGER PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    article INTEGER NOT NULL DEFAULT 0,
    results INTEGER NOT NULL DEFAULT 0,
    investigation INTEGER NOT NULL DEFAULT 0,
    report INTEGER NOT NULL DEFAULT 0,
    -- Discord refused the last message, most likely because of their own settings there.
    is_blocked INTEGER NOT NULL DEFAULT 0,
    tested_at INTEGER
);

-- What the bot has to send, and what it did send. Without a user it goes to the channel of its kind.
CREATE TABLE messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kind TEXT NOT NULL CHECK (kind IN ('article', 'results', 'investigation', 'report')),
    subject_id INTEGER NOT NULL,
    user_id INTEGER REFERENCES users (id) ON DELETE CASCADE,
    -- The address of the API, for the pictures in it.
    origin TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    tries INTEGER NOT NULL DEFAULT 0,
    -- So two can't send it at the same time.
    claimed_at INTEGER,
    sent_at INTEGER,
    failed_at INTEGER
);
CREATE UNIQUE INDEX ix_messages_once ON messages (kind, subject_id, COALESCE(user_id, 0));
CREATE INDEX ix_messages_user ON messages (user_id);
CREATE INDEX ix_messages_waiting ON messages (created_at) WHERE sent_at IS NULL AND failed_at IS NULL;

-- Like those of articles and reports.
CREATE TABLE race_previews (
    race_id INTEGER PRIMARY KEY REFERENCES races (id) ON DELETE CASCADE,
    image BLOB NOT NULL
);
