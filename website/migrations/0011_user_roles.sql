-- What someone is on this site, which decides what they can do (see shared/league.ts). Someone can be more than one.
-- Whoever has a confirmed driver profile is a driver by itself, so that is not in here.
CREATE TABLE user_roles (
    user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('steward', 'broadcaster', 'editor', 'admin')),
    PRIMARY KEY (user_id, role)
) WITHOUT ROWID;

-- Whoever was editor could change the results and publish from the app, as stewards can now. "Editor" is about articles from now on.
INSERT INTO user_roles (user_id, role) SELECT id, 'steward' FROM users WHERE role = 'editor';
INSERT INTO user_roles (user_id, role) SELECT id, 'admin' FROM users WHERE role = 'admin';

-- "users.role" is not used any more. It is still here because the previous version of the API needs it until this one is online.
-- Remove it later with DROP COLUMN, and never by making the table again: that would delete all claims, sessions and keys with it.
