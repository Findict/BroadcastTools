-- News and stories by editors. Without "published_at" it is a draft, which only editors can see.
CREATE TABLE articles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    text TEXT NOT NULL DEFAULT '',
    author_id INTEGER REFERENCES users (id) ON DELETE SET NULL,
    -- What it is about, which is one of these or nothing.
    season_id INTEGER REFERENCES seasons (id) ON DELETE SET NULL,
    race_id INTEGER REFERENCES races (id) ON DELETE SET NULL,
    driver_id INTEGER REFERENCES drivers (id) ON DELETE SET NULL,
    -- Goes up with every change, so two editors can't undo each other's work without knowing.
    revision INTEGER NOT NULL DEFAULT 1,
    created_at INTEGER NOT NULL,
    published_at INTEGER
);
CREATE INDEX ix_articles_season ON articles (season_id);
CREATE INDEX ix_articles_race ON articles (race_id);
CREATE INDEX ix_articles_driver ON articles (driver_id);

-- Apart from the articles, so a list of those doesn't have to read the pictures.
CREATE TABLE article_pictures (
    article_id INTEGER PRIMARY KEY REFERENCES articles (id) ON DELETE CASCADE,
    version TEXT NOT NULL,
    content_type TEXT NOT NULL,
    image BLOB NOT NULL
);
CREATE INDEX ix_article_pictures_version ON article_pictures (version);
