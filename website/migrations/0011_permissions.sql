-- What members may do. The permissions stand side by side, so someone can have more than one. Only "admin" includes all others.
CREATE TABLE user_permissions (
    user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    permission TEXT NOT NULL CHECK (permission IN ('steward', 'editor', 'publisher', 'admin')),
    PRIMARY KEY (user_id, permission)
) WITHOUT ROWID;

-- Whoever was editor could change the results and publish from the app, and keeps both. "Editor" is about articles from now on.
INSERT INTO user_permissions (user_id, permission) SELECT id, 'steward' FROM users WHERE role = 'editor';
INSERT INTO user_permissions (user_id, permission) SELECT id, 'publisher' FROM users WHERE role = 'editor';
INSERT INTO user_permissions (user_id, permission) SELECT id, 'admin' FROM users WHERE role = 'admin';

-- "users.role" is not used any more. It is still here because the previous version of the API needs it until this one is online.
-- Remove it later with DROP COLUMN, and never by making the table again: that would delete all claims, sessions and keys with it.
