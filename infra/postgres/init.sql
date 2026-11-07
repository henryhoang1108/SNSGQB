-- Chạy tự động lần đầu khi container PostgreSQL khởi tạo.
-- Flyway (backend) chịu trách nhiệm tạo bảng; file này chỉ bật extension.

CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS unaccent;
