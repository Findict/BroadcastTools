-- The YouTube video of a race.
ALTER TABLE races ADD COLUMN video_id TEXT;

-- Lets the broadcasting app send its results, in the name of the user who made the key. Only a hash is kept.
CREATE TABLE app_keys (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    created_at INTEGER NOT NULL,
    last_used_at INTEGER
);
CREATE INDEX ix_app_keys_user ON app_keys (user_id);

-- Which row here belongs to which row in the broadcasting app, so both can still find each other after a new name.
CREATE TABLE app_links (
    kind TEXT NOT NULL CHECK (kind IN ('season', 'scoringTable', 'logo', 'team', 'driver', 'race')),
    app_id INTEGER NOT NULL,
    id INTEGER NOT NULL,
    PRIMARY KEY (kind, app_id)
) WITHOUT ROWID;

-- What was copied from the app still has the same ids. Nothing else can be here yet, as the site wasn't online before this.
INSERT INTO app_links (kind, app_id, id) SELECT 'season', id, id FROM seasons;
INSERT INTO app_links (kind, app_id, id) SELECT 'scoringTable', id, id FROM scoring_tables;
INSERT INTO app_links (kind, app_id, id) SELECT 'logo', id, id FROM logos;
INSERT INTO app_links (kind, app_id, id) SELECT 'team', id, id FROM teams;
INSERT INTO app_links (kind, app_id, id) SELECT 'driver', id, id FROM drivers;
INSERT INTO app_links (kind, app_id, id) SELECT 'race', id, id FROM races;
