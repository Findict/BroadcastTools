-- News and stories by editors. Without "published_at" it is a draft, which only editors can see.
CREATE TABLE articles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    text TEXT NOT NULL DEFAULT '',
    -- The first words of the text without formatting, so a list doesn't have to work them out every time.
    intro TEXT NOT NULL DEFAULT '',
    author_id INTEGER REFERENCES users (id) ON DELETE SET NULL,
    -- Goes up with every change, so two editors can't undo each other's work without knowing.
    revision INTEGER NOT NULL DEFAULT 1,
    created_at INTEGER NOT NULL,
    published_at INTEGER
);

-- What an article is about, as many things as the editor likes. Each row is about exactly one.
CREATE TABLE article_subjects (
    article_id INTEGER NOT NULL REFERENCES articles (id) ON DELETE CASCADE,
    season_id INTEGER REFERENCES seasons (id) ON DELETE CASCADE,
    race_id INTEGER REFERENCES races (id) ON DELETE CASCADE,
    driver_id INTEGER REFERENCES drivers (id) ON DELETE CASCADE,
    report_id INTEGER REFERENCES reports (id) ON DELETE CASCADE,
    CHECK ((season_id IS NOT NULL) + (race_id IS NOT NULL) + (driver_id IS NOT NULL) + (report_id IS NOT NULL) = 1)
);
CREATE INDEX ix_article_subjects_article ON article_subjects (article_id);
CREATE INDEX ix_article_subjects_season ON article_subjects (season_id);
CREATE INDEX ix_article_subjects_race ON article_subjects (race_id);
CREATE INDEX ix_article_subjects_driver ON article_subjects (driver_id);
CREATE INDEX ix_article_subjects_report ON article_subjects (report_id);

-- Apart from the articles, so a list of those doesn't have to read the pictures.
CREATE TABLE article_pictures (
    article_id INTEGER PRIMARY KEY REFERENCES articles (id) ON DELETE CASCADE,
    version TEXT NOT NULL,
    content_type TEXT NOT NULL,
    image BLOB NOT NULL
);
CREATE INDEX ix_article_pictures_version ON article_pictures (version);
