-- An incident in a race. Without "published_at" it is a draft, of which everyone may only know the race and the drivers.
CREATE TABLE reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    race_id INTEGER NOT NULL REFERENCES races (id) ON DELETE CASCADE,
    video_id TEXT,
    description TEXT,
    verdict TEXT,
    created_at INTEGER NOT NULL,
    published_at INTEGER
);
CREATE INDEX ix_reports_race ON reports (race_id);

-- Who was involved. "dropped" is the number of positions that the driver lost by it. That and "is_disqualified" are only to suggest
-- a new order of the race: what counts is in "final_order".
CREATE TABLE report_drivers (
    report_id INTEGER NOT NULL REFERENCES reports (id) ON DELETE CASCADE,
    driver_id INTEGER NOT NULL REFERENCES drivers (id),
    penalty TEXT,
    dropped INTEGER NOT NULL DEFAULT 0,
    is_disqualified INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (report_id, driver_id)
) WITHOUT ROWID;
CREATE INDEX ix_report_drivers_driver ON report_drivers (driver_id);
