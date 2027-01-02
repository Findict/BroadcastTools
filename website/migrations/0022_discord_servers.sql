-- The servers in which the bot posts something, each with its own channels.
CREATE TABLE discord_servers (
    id TEXT PRIMARY KEY,
    -- To recognize it when the bot is no longer in there.
    name TEXT NOT NULL
) WITHOUT ROWID;

-- The channels from before belong to an unknown server, so those have to be chosen again.
DROP TABLE discord_channels;
CREATE TABLE discord_channels (
    server_id TEXT NOT NULL REFERENCES discord_servers (id) ON DELETE CASCADE,
    event TEXT NOT NULL CHECK (event IN ('article', 'results', 'report')),
    channel_id TEXT NOT NULL,
    PRIMARY KEY (server_id, event)
) WITHOUT ROWID;

-- A message without a user goes to the channel of its kind in this server.
DELETE FROM messages WHERE user_id IS NULL AND sent_at IS NULL;
ALTER TABLE messages ADD COLUMN server_id TEXT REFERENCES discord_servers (id) ON DELETE CASCADE;
DROP INDEX ix_messages_once;
CREATE UNIQUE INDEX ix_messages_once ON messages (kind, subject_id, COALESCE(user_id, 0), COALESCE(server_id, ''));
