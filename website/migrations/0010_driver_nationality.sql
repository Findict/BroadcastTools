-- A flag that a driver chose on the site is not undone by the app, which may still have the old one.
ALTER TABLE drivers ADD COLUMN has_own_flag INTEGER NOT NULL DEFAULT 0;
