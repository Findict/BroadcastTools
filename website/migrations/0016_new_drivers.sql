-- Someone who signed in and wants to race, but isn't in "drivers" yet. An admin approves it, which adds the driver and links them.
CREATE TABLE driver_requests (
    user_id INTEGER PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    flag_code TEXT NOT NULL,
    created_at INTEGER NOT NULL
);
