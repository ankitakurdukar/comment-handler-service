-- Comment Handler System — PostgreSQL schema
-- Design notes are in README.md. Summary of key decisions inline below.

CREATE TABLE platforms (
    id              SMALLSERIAL PRIMARY KEY,
    slug            VARCHAR(32) UNIQUE NOT NULL,   -- e.g. 'twitter', 'instagram', 'linkedin'
    display_name    VARCHAR(64) NOT NULL
);

-- One row per post that has been published to a given platform.
CREATE TABLE posts (
    id                  BIGSERIAL PRIMARY KEY,
    platform_id         SMALLINT NOT NULL REFERENCES platforms(id),
    platform_post_id    VARCHAR(128) NOT NULL,     -- the ID the platform itself uses
    user_id     BIGINT NOT NULL,            -- owner of the post
    published_at        TIMESTAMPTZ NOT NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT uq_platform_post UNIQUE (platform_id, platform_post_id)
);

CREATE INDEX idx_posts_user ON posts(user_id);

-- Comments are stored locally as a synced cache/mirror of platform comments,
-- plus any replies that have been posted back to the platform.
-- Self-referencing parent_comment_id models one level of reply threading,
-- which is sufficient because every platform we support (Twitter/X, Instagram,
-- LinkedIn, Facebook) only exposes a single level of reply nesting through
-- their public APIs at the time of writing — deeper visual threads on the
-- platform's own UI are usually flattened server-side into "reply to root comment".
CREATE TABLE comments (
    id                      BIGSERIAL PRIMARY KEY,
    post_id                 BIGINT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    platform_id             SMALLINT NOT NULL REFERENCES platforms(id),
    platform_comment_id     VARCHAR(128),           -- NULL until the reply is confirmed synced back from the platform
    parent_comment_id       BIGINT REFERENCES comments(id) ON DELETE CASCADE,

    author_platform_user_id VARCHAR(128) NOT NULL,
    author_display_name     VARCHAR(256) NOT NULL,

    body                    TEXT NOT NULL,

    is_own_reply            BOOLEAN NOT NULL DEFAULT false,  -- true if posted by the user via this system
    status                  VARCHAR(16) NOT NULL DEFAULT 'synced',
        -- 'synced'        -> mirrors a comment that exists on the platform
        -- 'pending_reply' -> our reply exists locally, platform call in flight / retrying
        -- 'failed'        -> platform call failed after retries; needs manual attention

    platform_created_at     TIMESTAMPTZ,             -- comment creation time as reported by the platform
    synced_at                TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT uq_platform_comment UNIQUE (platform_id, platform_comment_id)
);

CREATE INDEX idx_comments_post_id ON comments(post_id);
CREATE INDEX idx_comments_parent_id ON comments(parent_comment_id);
CREATE INDEX idx_comments_status ON comments(status) WHERE status != 'synced';

INSERT INTO platforms (slug, display_name) VALUES
    ('twitter', 'Twitter / X'),
    ('instagram', 'Instagram'),
    ('linkedin', 'LinkedIn'),
    ('facebook', 'Facebook');
