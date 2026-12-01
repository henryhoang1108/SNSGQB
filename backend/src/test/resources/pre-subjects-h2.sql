-- Columns from V1 needed to apply the topic foreign key without pgvector in H2.
CREATE TABLE questions (id BIGINT PRIMARY KEY, subject_id BIGINT);
