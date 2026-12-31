-- The pictures that Discord and others show for a link to something that was just published, drawn by the browser of whoever published it.
-- The site only gets pictures of its own when it is built. They are JPEG images.
CREATE TABLE article_previews (
    article_id INTEGER PRIMARY KEY REFERENCES articles (id) ON DELETE CASCADE,
    image BLOB NOT NULL
);
CREATE TABLE report_previews (
    report_id INTEGER PRIMARY KEY REFERENCES reports (id) ON DELETE CASCADE,
    image BLOB NOT NULL
);
