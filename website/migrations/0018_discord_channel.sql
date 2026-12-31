-- Where the Discord bot posts new articles. Nowhere when it is empty.
ALTER TABLE site_settings ADD COLUMN discord_channel_id TEXT;

-- Set when an article is published for the first time. Publishing it again or changing it posts nothing.
ALTER TABLE articles ADD COLUMN posted_at INTEGER;
UPDATE articles SET posted_at = published_at;
