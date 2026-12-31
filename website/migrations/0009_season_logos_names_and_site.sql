-- The logo of a season. All seasons up to now had the one of the community.
ALTER TABLE seasons ADD COLUMN logo_id INTEGER REFERENCES logos (id) ON DELETE SET NULL;
CREATE INDEX ix_seasons_logo ON seasons (logo_id);
UPDATE seasons SET logo_id = (SELECT MIN(id) FROM logos WHERE name = 'SemiSlickRacing') WHERE title GLOB 'Grand Prix Classics Season [1-9]';

-- What admins can change about the site itself. Without a logo it uses the one that comes with the site.
CREATE TABLE site_settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    discord_url TEXT NOT NULL,
    logo_id INTEGER REFERENCES logos (id) ON DELETE SET NULL
);
INSERT INTO site_settings (id, discord_url) VALUES (1, 'https://discord.gg/cA9UVc282U');

-- The names that a driver wants for their own profile, until an admin approves them. Goes away together with the claim.
CREATE TABLE name_requests (
    user_id INTEGER PRIMARY KEY REFERENCES claims (user_id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    nickname TEXT,
    created_at INTEGER NOT NULL
);

-- Names that an admin approved here are not undone by the app, which may still have the old ones.
ALTER TABLE drivers ADD COLUMN has_approved_names INTEGER NOT NULL DEFAULT 0;

UPDATE data_version SET version = version + 1;
