ALTER TABLE users ADD COLUMN push_settings JSONB;

CREATE TABLE notifications (
    id BIGSERIAL PRIMARY KEY,
    recipient_id BIGINT NOT NULL REFERENCES users (id),
    actor_id BIGINT REFERENCES users (id),
    type VARCHAR(32) NOT NULL CHECK (type IN ('FRIEND_REQUEST', 'NEW_COMMENT', 'QUESTION_APPROVED',
        'EARNED_BADGE', 'BADGE_REVOKED', 'QUESTION_ERROR_PENALTY', 'GAME5_SEMESTER_RECAP',
        'LEADERBOARD_HONOR', 'REPORT_REVIEWED', 'MODERATION_NOTICE')),
    title TEXT NOT NULL,
    body TEXT,
    icon_url TEXT,
    target_type VARCHAR(20) CHECK (target_type IN ('BADGE', 'SESSION', 'POST', 'QUESTION', 'USER', 'CONVERSATION')),
    target_id BIGINT,
    target_url TEXT,
    metadata JSONB,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    read_at TIMESTAMP WITH TIME ZONE
);
CREATE INDEX idx_notifications_recipient_id ON notifications (recipient_id, id DESC);
CREATE INDEX idx_notifications_recipient_read ON notifications (recipient_id, read_at);

CREATE TABLE activity_feed_events (
    id BIGSERIAL PRIMARY KEY,
    actor_id BIGINT NOT NULL REFERENCES users (id),
    target_type VARCHAR(20) NOT NULL CHECK (target_type IN ('POST', 'QUESTION', 'SESSION', 'BADGE', 'COSMETIC', 'USER', 'SUBJECT')),
    target_id BIGINT NOT NULL,
    action_type VARCHAR(32) NOT NULL CHECK (action_type IN ('CREATED_POST', 'PUBLISHED_LECTURE_VIDEO',
        'SESSION_RESOLVED_APPROVED', 'EARNED_BADGE', 'REACHED_MILESTONE')),
    visibility VARCHAR(10) NOT NULL CHECK (visibility IN ('PUBLIC', 'FRIENDS', 'ONLY_ME')),
    content JSONB NOT NULL DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_feed_actor_id ON activity_feed_events (actor_id, id DESC);
CREATE INDEX idx_feed_created_at ON activity_feed_events (created_at);
