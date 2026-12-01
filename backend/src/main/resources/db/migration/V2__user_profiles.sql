ALTER TABLE users
    ADD COLUMN gender VARCHAR(20) CHECK (gender IN ('MALE', 'FEMALE', 'OTHER', 'PREFER_NOT_TO_SAY')),
    ADD COLUMN date_of_birth DATE,
    ADD COLUMN timezone TEXT,
    ADD COLUMN class_name VARCHAR(255),
    ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN profile_completed BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN hidden_chat_pin_configured BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN gamification_points DOUBLE PRECISION NOT NULL DEFAULT 0,
    ADD COLUMN badges_count INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN deletion_scheduled_for TIMESTAMPTZ;

ALTER TABLE questions ADD COLUMN proposed_by BIGINT REFERENCES users (id);
CREATE INDEX idx_questions_proposed_by ON questions (proposed_by);

CREATE TABLE friendships (
    requester_id BIGINT NOT NULL REFERENCES users (id),
    addressee_id BIGINT NOT NULL REFERENCES users (id),
    status VARCHAR(10) NOT NULL CHECK (status IN ('PENDING', 'ACCEPTED', 'DECLINED')),
    PRIMARY KEY (requester_id, addressee_id),
    CHECK (requester_id <> addressee_id)
);
CREATE UNIQUE INDEX idx_friendships_pair ON friendships
    (LEAST(requester_id, addressee_id), GREATEST(requester_id, addressee_id));
CREATE INDEX idx_friendships_addressee ON friendships (addressee_id);

CREATE TABLE follows (
    follower_id BIGINT NOT NULL REFERENCES users (id),
    followed_id BIGINT NOT NULL REFERENCES users (id),
    PRIMARY KEY (follower_id, followed_id),
    CHECK (follower_id <> followed_id)
);
CREATE INDEX idx_follows_followed ON follows (followed_id);

CREATE TABLE blocks (
    blocker_id BIGINT NOT NULL REFERENCES users (id),
    blocked_id BIGINT NOT NULL REFERENCES users (id),
    PRIMARY KEY (blocker_id, blocked_id),
    CHECK (blocker_id <> blocked_id)
);
