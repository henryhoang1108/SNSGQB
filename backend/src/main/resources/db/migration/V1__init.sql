-- SQB initial schema (skeleton)
-- Nguồn: description.md mục 5 + các DTO trong openapi.json.
-- TODO: bổ sung dần theo từng module; giữ mỗi migration idempotent và không sửa migration đã phát hành.

CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS unaccent;

-- users: xem ProfileResponse / AuthResponse trong spec
CREATE TABLE IF NOT EXISTS users (
    id              BIGSERIAL PRIMARY KEY,
    email           VARCHAR(255) NOT NULL UNIQUE,
    password_hash   VARCHAR(255) NOT NULL,
    full_name       VARCHAR(255),
    role            VARCHAR(20)  NOT NULL CHECK (role IN ('STUDENT', 'LECTURER', 'ADMIN')),
    avatar_url      TEXT,
    cover_url       TEXT,
    frame_url       TEXT,
    bio             TEXT,
    faculty         VARCHAR(255),
    major           VARCHAR(255),
    code            VARCHAR(50),
    is_verified     BOOLEAN      NOT NULL DEFAULT FALSE,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_email_trgm ON users USING gin (email gin_trgm_ops);

-- device_tokens: /devices, /devices/fid
CREATE TABLE IF NOT EXISTS device_tokens (
    id              BIGSERIAL PRIMARY KEY,
    user_id         BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    device_id       VARCHAR(128) NOT NULL,
    fcm_token       TEXT,
    platform        VARCHAR(20) NOT NULL CHECK (platform IN ('IOS', 'ANDROID', 'DESKTOP', 'WEB')),
    device_name     VARCHAR(255),
    os_version      VARCHAR(100),
    app_version     VARCHAR(50),
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    last_active_at  TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, device_id)
);

-- questions: cần embedding + hash để dedup đa tầng
CREATE TABLE IF NOT EXISTS questions (
    id               BIGSERIAL PRIMARY KEY,
    session_id       BIGINT,
    subject_id       BIGINT,
    content          TEXT NOT NULL,
    image_urls       JSONB,
    options          JSONB,
    correct_answer   VARCHAR(10),
    explanation      TEXT,
    source           VARCHAR(10) CHECK (source IN ('HUMAN', 'LLM')),
    confidence_score DOUBLE PRECISION,
    status           VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    reviewed_by      BIGINT REFERENCES users (id),
    embedding        vector(1536),
    p_hash           VARCHAR(64),
    content_hash     VARCHAR(64),
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_questions_embedding ON questions USING hnsw (embedding vector_cosine_ops);
CREATE INDEX IF NOT EXISTS idx_questions_content_trgm ON questions USING gin (content gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_questions_content_hash ON questions (content_hash);
