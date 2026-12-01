-- Tables used by V3 from earlier PostgreSQL migrations (V1 also requires pgvector).
CREATE TABLE users (
    id BIGSERIAL PRIMARY KEY, email VARCHAR(255), password_hash VARCHAR(255), role VARCHAR(20),
    full_name VARCHAR(255), avatar_url TEXT, cover_url TEXT, frame_url TEXT, bio TEXT,
    faculty VARCHAR(255), major VARCHAR(255), code VARCHAR(50), class_name VARCHAR(255),
    gender VARCHAR(20), date_of_birth DATE, timezone TEXT, is_active BOOLEAN DEFAULT TRUE,
    is_verified BOOLEAN DEFAULT TRUE, profile_completed BOOLEAN DEFAULT FALSE,
    hidden_chat_pin_configured BOOLEAN DEFAULT FALSE, gamification_points DOUBLE PRECISION DEFAULT 0,
    badges_count INT DEFAULT 0, deletion_scheduled_for TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE friendships (requester_id BIGINT, addressee_id BIGINT, status VARCHAR(10));
CREATE TABLE follows (follower_id BIGINT, followed_id BIGINT);
CREATE TABLE blocks (blocker_id BIGINT, blocked_id BIGINT);
