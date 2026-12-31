-- What a driver writes about a race, from their own point of view. One for each driver and race.
-- "waiting" needs the approval of an editor first, and "hidden" was refused or taken away. Only "visible" ones are for everyone.
CREATE TABLE stories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    race_id INTEGER NOT NULL REFERENCES races (id) ON DELETE CASCADE,
    driver_id INTEGER NOT NULL REFERENCES drivers (id),
    -- The account that wrote it. Someone else who is linked to this driver later on can't change it.
    user_id INTEGER REFERENCES users (id) ON DELETE SET NULL,
    text TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('visible', 'waiting', 'hidden')),
    -- Goes up with every change, so nobody approves what they have not read.
    revision INTEGER NOT NULL DEFAULT 1,
    -- An editor thinks that something is wrong with it. It is "waiting" then, and only an admin can decide about it.
    flagged_at INTEGER,
    flagged_by INTEGER REFERENCES users (id) ON DELETE SET NULL,
    flag_reason TEXT,
    created_at INTEGER NOT NULL,
    UNIQUE (race_id, driver_id)
);
CREATE INDEX ix_stories_driver ON stories (driver_id);
CREATE INDEX ix_stories_user ON stories (user_id);

-- Whether this person can post right away, only after approval, or not at all.
ALTER TABLE users ADD COLUMN posting TEXT NOT NULL DEFAULT 'free' CHECK (posting IN ('free', 'approval', 'blocked'));
