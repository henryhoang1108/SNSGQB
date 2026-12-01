package vn.hust.sqb.modules.questionbank;

import java.time.OffsetDateTime;
import java.util.function.ToLongFunction;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.DataClassRowMapper;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import vn.hust.sqb.common.exception.BusinessException;
import vn.hust.sqb.common.pagination.CursorPage;
import vn.hust.sqb.common.response.ApiCode;
import vn.hust.sqb.modules.questionbank.SubmissionModels.*;
import vn.hust.sqb.modules.user.UserRepository;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
class SubmissionQueries {
    private final JdbcClient db;
    private final UserRepository users;
    private final SubmissionQuestionRepository questions;

    private static final String TABLES = """
            FROM submission_sessions s JOIN course_classes c ON c.id = s.course_class_id
            JOIN subjects sub ON sub.id = c.subject_id JOIN semesters term ON term.id = c.semester_id
            """;
    private static final String PUBLIC_FIELDS = """
            s.id AS session_id, s.session_code, s.title, s.content, sub.name AS subject_name,
            sub.code AS subject_code, s.created_at, s.comment_count,
            (SELECT COUNT(*) FROM submission_session_reactions r WHERE r.session_id = s.id) AS react_count
            """;
    private static final String OWNER_FIELDS = PUBLIC_FIELDS + """
            , c.subject_id, s.course_class_id, c.class_code, c.semester_id, term.name AS semester_name, s.status
            """;
    private static final String LIST_FIELDS = """
            , (SELECT COUNT(*) FROM questions q WHERE q.session_id = s.id) AS question_counts,
              (SELECT r.reaction FROM submission_session_reactions r WHERE r.session_id = s.id AND r.user_id = :viewer) AS my_reaction
            """;
    private static final RowMapper<SessionInfo> SESSION = DataClassRowMapper.newInstance(SessionInfo.class);
    private static final RowMapper<PracticeSet> PRACTICE = DataClassRowMapper.newInstance(PracticeSet.class);
    private record Filters(long viewer, Long subject, Status status, String search, boolean ownerOnly) {}

    Page<Summary> mine(long viewer, Long after, int limit, Long subject, Status status, String search) {
        String fields = OWNER_FIELDS + LIST_FIELDS + """
                , CASE WHEN s.status = 'RESOLVED' THEN (SELECT COUNT(*) FROM questions q
                    WHERE q.session_id = s.id AND q.status = 'APPROVED') END AS approved_question_count
                """;
        RowMapper<Summary> mapper = (row, index) -> new Summary(SESSION.mapRow(row, index), row.getInt("question_counts"),
                row.getObject("approved_question_count", Long.class), row.getString("my_reaction"));
        return list(new Filters(viewer, subject, status, search, true), after, limit, fields, mapper, summary -> summary.session().sessionId());
    }

    Page<PracticeSet> catalog(long viewer, Long after, int limit, Long subject, String search) {
        return list(new Filters(viewer, subject, Status.RESOLVED, search, false), after, limit, PUBLIC_FIELDS + LIST_FIELDS,
                PRACTICE, PracticeSet::sessionId);
    }

    private <T> Page<T> list(Filters filters, Long after, int limit, String fields, RowMapper<T> mapper, ToLongFunction<T> id) {
        UserRepository.requireActive(users.findById(filters.viewer()));
        CursorPage.validate(after, limit);
        StringBuilder from = new StringBuilder(TABLES).append(" WHERE 1=1");
        var params = new MapSqlParameterSource("viewer", filters.viewer()).addValue("after", after).addValue("window", limit + 1);
        if (filters.ownerOnly()) from.append(" AND s.author_id = :viewer");
        if (filters.status() != null) {
            from.append(" AND s.status = :status");
            params.addValue("status", filters.status().name());
        }
        if (filters.subject() != null) {
            from.append(" AND c.subject_id = :subject");
            params.addValue("subject", filters.subject());
        }
        if (filters.search() != null && !filters.search().isBlank()) {
            String searchable = filters.ownerOnly() ? "s.session_code, s.title, s.content, sub.name, sub.code" : "s.session_code, s.title";
            from.append(" AND POSITION(LOWER(:search) IN LOWER(CONCAT_WS(' ', ").append(searchable).append("))) > 0");
            params.addValue("search", filters.search().strip());
        }
        String cursor = after == null ? "" : " AND s.id < :after";
        var rows = db.sql("SELECT " + fields + from + cursor + " ORDER BY s.id DESC LIMIT :window").paramSource(params).query(mapper).list();
        boolean hasPrev = after != null && !rows.isEmpty() && db.sql("SELECT EXISTS (SELECT 1 " + from + " AND s.id >= :after)")
                .paramSource(params).query(Boolean.class).single();
        var window = CursorPage.fromWindow(rows, limit, hasPrev, id);
        return new Page<>(window.items(), window.pagination());
    }

    Detail detail(long viewer, long id) {
        UserRepository.requireActive(users.findById(viewer));
        record Header(long author, SessionInfo info, String reviewer, OffsetDateTime reviewedAt) {}
        var header = db.sql("SELECT " + OWNER_FIELDS + """
                , s.author_id, COALESCE(u.full_name, u.email) AS reviewer, s.reviewed_at
                """ + TABLES + " LEFT JOIN users u ON u.id = s.reviewed_by WHERE s.id = ?")
                .param(id).query((row, i) -> new Header(row.getLong("author_id"), SESSION.mapRow(row, i), row.getString("reviewer"),
                        row.getObject("reviewed_at", OffsetDateTime.class))).optional()
                .orElseThrow(() -> new BusinessException(ApiCode.SESSION_NOT_FOUND));
        if (header.author() != viewer) throw new BusinessException(ApiCode.ACCESS_DENIED);
        var items = questions.findBySessionIdOrderByPositionAscIdAsc(id).stream().map(SubmissionQuestion::detail).toList();
        return new Detail(header.info(), header.reviewer(), header.reviewedAt(), items);
    }
}
