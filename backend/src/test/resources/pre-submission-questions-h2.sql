-- V1/V2 question columns used by sessions. pgvector is only available on PostgreSQL.
CREATE TABLE questions (
    id BIGSERIAL PRIMARY KEY, session_id BIGINT, subject_id BIGINT, proposed_by BIGINT REFERENCES users (id),
    content TEXT NOT NULL, image_urls JSONB, options JSONB, correct_answer VARCHAR(10), explanation TEXT,
    embedding TEXT, p_hash VARCHAR(64), content_hash VARCHAR(64),
    source VARCHAR(10) CHECK (source IN ('HUMAN','LLM')), confidence_score DOUBLE PRECISION,
    status VARCHAR(20) DEFAULT 'PENDING', reviewed_by BIGINT REFERENCES users (id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO questions (id, session_id, content) VALUES (900, 1, 'Legacy question');
