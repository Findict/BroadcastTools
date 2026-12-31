-- Everything the website knows. Migrations run once each, in order, so data survives every deployment.
-- Never change a file that has been deployed: add a new one instead.

CREATE TABLE scoring_tables (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    fastest_lap_points INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE scoring_points (
    scoring_table_id INTEGER NOT NULL REFERENCES scoring_tables (id) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    points INTEGER NOT NULL,
    PRIMARY KEY (scoring_table_id, position)
) WITHOUT ROWID;

CREATE TABLE seasons (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    short_name TEXT,
    dropped_races INTEGER NOT NULL DEFAULT 0
);

-- start_time is local time in the time zone of the league, such as '2027-01-31 19:00:00'.
CREATE TABLE races (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    season_id INTEGER NOT NULL REFERENCES seasons (id),
    title TEXT NOT NULL,
    round_number INTEGER,
    flag_code TEXT,
    laps INTEGER,
    start_time TEXT,
    scoring_table_id INTEGER REFERENCES scoring_tables (id)
);
CREATE INDEX ix_races_season ON races (season_id);
CREATE INDEX ix_races_scoring_table ON races (scoring_table_id);

-- The version changes with the image, so browsers can keep a logo forever.
CREATE TABLE logos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT,
    version TEXT NOT NULL UNIQUE,
    content_type TEXT NOT NULL,
    image BLOB NOT NULL
);

-- A team belongs to one season, as its colour and logo change over the years.
CREATE TABLE teams (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    season_id INTEGER NOT NULL REFERENCES seasons (id),
    name TEXT NOT NULL,
    color TEXT,
    flag_code TEXT,
    logo_id INTEGER REFERENCES logos (id) ON DELETE SET NULL
);
CREATE INDEX ix_teams_season ON teams (season_id);
CREATE INDEX ix_teams_logo ON teams (logo_id);

CREATE TABLE drivers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL COLLATE NOCASE UNIQUE,
    nickname TEXT,
    flag_code TEXT
);

-- Who takes part in a season. No team means a reserve driver.
CREATE TABLE entries (
    season_id INTEGER NOT NULL REFERENCES seasons (id),
    driver_id INTEGER NOT NULL REFERENCES drivers (id),
    driver_number INTEGER,
    team_id INTEGER REFERENCES teams (id),
    PRIMARY KEY (season_id, driver_id)
) WITHOUT ROWID;
CREATE INDEX ix_entries_driver ON entries (driver_id);
CREATE INDEX ix_entries_team ON entries (team_id);

CREATE TABLE results (
    race_id INTEGER NOT NULL REFERENCES races (id) ON DELETE CASCADE,
    driver_id INTEGER NOT NULL REFERENCES drivers (id),
    position INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'finished' CHECK (status IN ('finished', 'dnf')),
    fastest_lap INTEGER NOT NULL DEFAULT 0,
    team_id INTEGER REFERENCES teams (id),
    PRIMARY KEY (race_id, driver_id),
    UNIQUE (race_id, position)
) WITHOUT ROWID;
CREATE INDEX ix_results_driver ON results (driver_id);
CREATE INDEX ix_results_team ON results (team_id);

-- Goes up with every change of the data above, so browsers only download it again when they have to.
CREATE TABLE data_version (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    version INTEGER NOT NULL
);
INSERT INTO data_version (id, version) VALUES (1, 1);

-- Everyone who ever signed in with Discord. Only what is needed to recognise them.
CREATE TABLE users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    discord_id TEXT NOT NULL UNIQUE,
    username TEXT NOT NULL,
    display_name TEXT,
    avatar TEXT,
    role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'editor', 'admin')),
    created_at INTEGER NOT NULL,
    last_login_at INTEGER NOT NULL
);

-- Only a hash of each token is kept, so the database alone is not enough to sign in as someone.
CREATE TABLE sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
) WITHOUT ROWID;
CREATE INDEX ix_sessions_user ON sessions (user_id);

-- Someone who is signing in right now.
CREATE TABLE logins (
    state_hash TEXT PRIMARY KEY,
    challenge TEXT NOT NULL,
    code_hash TEXT UNIQUE,
    user_id INTEGER REFERENCES users (id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
) WITHOUT ROWID;

-- The driver profile of a user. Both sides are unique: one profile per user, one user per profile.
CREATE TABLE claims (
    user_id INTEGER PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    driver_id INTEGER NOT NULL UNIQUE REFERENCES drivers (id),
    status TEXT NOT NULL CHECK (status IN ('provisional', 'confirmed')),
    created_at INTEGER NOT NULL
);
