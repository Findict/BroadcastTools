-- An article can have more than one picture while its versions are compared. "picture_version" is the one that it shows.
ALTER TABLE articles ADD COLUMN picture_version TEXT;
UPDATE articles SET picture_version = (SELECT version FROM article_pictures WHERE article_id = articles.id);
CREATE TABLE article_pictures_new (
    article_id INTEGER NOT NULL REFERENCES articles (id) ON DELETE CASCADE,
    version TEXT NOT NULL,
    content_type TEXT NOT NULL,
    image BLOB NOT NULL,
    PRIMARY KEY (article_id, version)
);
INSERT INTO article_pictures_new (article_id, version, content_type, image) SELECT article_id, version, content_type, image FROM article_pictures;
DROP TABLE article_pictures;
ALTER TABLE article_pictures_new RENAME TO article_pictures;
CREATE INDEX ix_article_pictures_version ON article_pictures (version);

-- Only for articles by drivers, which go back and forth until the driver and an editor agree. Who may change it:
-- draft: the driver, and editors don't see it. submitted: nobody, until an editor claims it. claimed: that editor.
-- returned: the driver. published: nobody.
CREATE TABLE article_reviews (
    article_id INTEGER PRIMARY KEY REFERENCES articles (id) ON DELETE CASCADE,
    status TEXT NOT NULL CHECK (status IN ('draft', 'submitted', 'claimed', 'returned', 'published')),
    editor_id INTEGER REFERENCES users (id) ON DELETE SET NULL,
    changed_at INTEGER NOT NULL
);
CREATE INDEX ix_article_reviews_status ON article_reviews (status);

-- Everything that happened to such an article. The content is a version that one side gave to the other, as JSON.
CREATE TABLE article_steps (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    article_id INTEGER NOT NULL REFERENCES articles (id) ON DELETE CASCADE,
    user_id INTEGER REFERENCES users (id) ON DELETE SET NULL,
    action TEXT NOT NULL CHECK (action IN ('submitted', 'returned', 'rejected', 'cancelled', 'published', 'reopened')),
    note TEXT,
    content TEXT,
    created_at INTEGER NOT NULL
);
CREATE INDEX ix_article_steps_article ON article_steps (article_id);

-- Editors who are named on the page of an article, next to its author.
CREATE TABLE article_credits (
    article_id INTEGER NOT NULL REFERENCES articles (id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    PRIMARY KEY (article_id, user_id)
) WITHOUT ROWID;
