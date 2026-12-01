ALTER TABLE questions ADD COLUMN updated_at TIMESTAMP WITH TIME ZONE;
UPDATE questions q SET updated_at = COALESCE(
    (SELECT MAX(l.created_at) FROM question_edit_logs l WHERE l.question_id = q.id),
    q.reviewed_at, q.created_at);
ALTER TABLE questions ALTER COLUMN updated_at SET DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE questions ALTER COLUMN updated_at SET NOT NULL;

CREATE TABLE question_answers (
    question_id BIGINT NOT NULL REFERENCES questions (id) ON DELETE CASCADE,
    user_id BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    question_updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    was_correct BOOLEAN NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (question_id, user_id)
);

CREATE TABLE question_answer_options (
    question_id BIGINT NOT NULL,
    user_id BIGINT NOT NULL,
    position INTEGER NOT NULL,
    option_key TEXT NOT NULL,
    option_text TEXT,
    PRIMARY KEY (question_id, user_id, position),
    FOREIGN KEY (question_id, user_id) REFERENCES question_answers (question_id, user_id) ON DELETE CASCADE
);

CREATE TABLE question_feedback (
    question_id BIGINT NOT NULL REFERENCES questions (id) ON DELETE CASCADE,
    user_id BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    rating INTEGER CHECK (rating BETWEEN 0 AND 4),
    rating_comment VARCHAR(500),
    rated_at TIMESTAMP WITH TIME ZONE,
    report_description VARCHAR(500),
    reaction VARCHAR(8) CHECK (reaction IN ('LIKE', 'LOVE', 'WOW')),
    PRIMARY KEY (question_id, user_id),
    CHECK ((rating IS NULL AND rated_at IS NULL AND rating_comment IS NULL)
        OR (rating IS NOT NULL AND rated_at IS NOT NULL))
);
