-- The order of a race according to the stewards, for races where that is not the order on track. Results are deleted and added
-- again when they are saved, so this belongs to the race and not to a result.
-- "track_position" and "track_status" are how it was on track back then. When that is different now, the order has to be checked.
CREATE TABLE final_order (
    race_id INTEGER NOT NULL REFERENCES races (id) ON DELETE CASCADE,
    driver_id INTEGER NOT NULL REFERENCES drivers (id) ON DELETE CASCADE,
    place INTEGER NOT NULL,
    -- Behind everyone else, and without points.
    is_disqualified INTEGER NOT NULL DEFAULT 0,
    track_position INTEGER NOT NULL,
    track_status TEXT NOT NULL,
    PRIMARY KEY (race_id, driver_id)
) WITHOUT ROWID;
CREATE INDEX ix_final_order_driver ON final_order (driver_id);
