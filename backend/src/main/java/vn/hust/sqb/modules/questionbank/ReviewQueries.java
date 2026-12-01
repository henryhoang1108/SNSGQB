package vn.hust.sqb.modules.questionbank;

import java.nio.charset.StandardCharsets;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import vn.hust.sqb.common.exception.BusinessException;
import vn.hust.sqb.common.pagination.CursorPage;
import vn.hust.sqb.common.response.ApiCode;
import vn.hust.sqb.modules.questionbank.ReviewModels.*;
import vn.hust.sqb.modules.questionbank.SubmissionModels.Difficulty;
import vn.hust.sqb.modules.questionbank.SubmissionModels.Option;
import vn.hust.sqb.modules.questionbank.SubmissionModels.Status;
import vn.hust.sqb.modules.user.Role;

@Service
@RequiredArgsConstructor
class ReviewQueries {
    private final JdbcClient db;
    private final ReviewAccess access;
    private final ObjectMapper json;

    private static final String TABLES = """
            FROM submission_sessions s JOIN course_classes c ON c.id=s.course_class_id
            JOIN subjects sub ON sub.id=c.subject_id JOIN semesters term ON term.id=c.semester_id
            """;
    private static final String VISIBLE_MATCHES = """
            FROM question_duplicate_matches m JOIN questions q ON q.id=m.question_id
            JOIN questions other ON other.id=m.similar_question_id
            WHERE q.session_id=:session AND (other.session_id=q.session_id OR EXISTS
                (SELECT 1 FROM approved_question_bank b WHERE b.id=other.id AND b.subject_id=q.subject_id))
            """;

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    CursorPage<Summary> list(long viewer, Long after, Long before, int limit, Long course, String sort, String search) {
        boolean admin = access.staff(viewer).getRole() == Role.ADMIN;
        CursorPage.validate(after, limit);
        if (before != null && (before < 1 || after != null)) throw new BusinessException(ApiCode.INVALID_PARAMETER_VALUE);
        String field = switch (sort) {
            case "created_at", "id", "title" -> sort;
            default -> throw new BusinessException(ApiCode.INVALID_PARAMETER_VALUE, "Tiêu chí sắp xếp không hợp lệ.");
        };
        boolean ascending = field.equals("title");
        String from = TABLES + " WHERE s.status IN ('PENDING','REVIEWING')" + (admin ? "" : " AND c.lecturer_id=:viewer")
                + (course == null ? "" : " AND c.id=:course");
        if (search != null && !search.isBlank()) from += """
                 AND (POSITION(LOWER(:search) IN LOWER(CONCAT_WS(' ',s.title,s.session_code,sub.name,sub.code,c.class_code,term.name)))>0
                     OR CAST(s.id AS VARCHAR)=:search)
                """;
        var params = new MapSqlParameterSource("viewer", viewer).addValue("course", course)
                .addValue("search", search == null ? null : search.strip()).addValue("limit", limit + 1);
        Long cursor = before == null ? after : before;
        String next = boundary(field, ascending, admin), prev = boundary(field, !ascending, admin);
        String direction = ascending == (before == null) ? " ASC" : " DESC";
        String order = " ORDER BY s." + field + direction + (field.equals("id") ? "" : ", s.id" + direction);
        String select = """
                SELECT s.*, c.subject_id, c.class_code,c.semester_id,term.name AS semester_name,sub.name AS topic,sub.code AS subject_code
                """;
        var rows = new ArrayList<>(db.sql(select + from + (cursor == null ? "" : before == null ? next : prev) + order + " LIMIT :limit")
                .paramSource(params.addValue("cursor", cursor)).query(this::summary).list());
        if (rows.isEmpty()) return CursorPage.empty();
        boolean more = rows.size() > limit;
        if (more) rows.removeLast();
        if (before != null) Collections.reverse(rows);
        long first = rows.getFirst().sessionId(), last = rows.getLast().sessionId();
        boolean hasPrev = before != null ? more : after != null && db.sql("SELECT EXISTS(SELECT 1 " + from + prev + ")")
                .paramSource(params.addValue("cursor", first)).query(Boolean.class).single();
        boolean hasNext = before == null ? more : db.sql("SELECT EXISTS(SELECT 1 " + from + next + ")")
                .paramSource(params.addValue("cursor", last)).query(Boolean.class).single();
        return CursorPage.of(rows, hasPrev ? first : null, hasNext ? last : null, hasPrev, hasNext);
    }

    private String boundary(String field, boolean greater, boolean admin) {
        boolean simple = field.equals("id");
        String left = simple ? "s.id" : "(s." + field + ",s.id)";
        String right = simple ? "a.id" : "a." + field + ",a.id";
        return " AND " + left + (greater ? " > " : " < ") + "(SELECT " + right
                + " FROM submission_sessions a JOIN course_classes ac ON ac.id=a.course_class_id WHERE a.id=:cursor"
                + (admin ? ")" : " AND ac.lecturer_id=:viewer)");
    }

    private Summary summary(ResultSet r, int index) throws SQLException {
        String alias = UUID.nameUUIDFromBytes(r.getString("session_code").getBytes(StandardCharsets.UTF_8))
                .toString().substring(0, 6).toUpperCase(Locale.ROOT);
        return new Summary(r.getLong("id"), r.getString("topic"), r.getLong("subject_id"), r.getString("subject_code"),
                r.getLong("course_class_id"), r.getString("class_code"), r.getLong("semester_id"), r.getString("semester_name"),
                r.getString("title"), r.getString("content"), new Author(r.getLong("author_id"), alias),
                Status.valueOf(r.getString("status")), r.getObject("created_at", OffsetDateTime.class));
    }

    @Transactional
    ReviewModels.Detail detail(long viewer, long id) {
        var session = access.session(access.staff(viewer), id, true);
        boolean closed = session.status() == Status.RESOLVED;
        if (!closed) access.start(session);
        var items = db.sql("""
                SELECT q.*, t.name AS topic_name, l.id AS edit_log_id, l.actor_type, u.full_name AS actor_name,
                    l.status AS log_status,l.before_state,l.after_state,l.hallucination_audit,l.created_at AS log_time
                FROM questions q LEFT JOIN subject_topics t ON t.id=q.topic_id
                LEFT JOIN question_edit_logs l ON l.id=(SELECT MAX(history.id) FROM question_edit_logs history WHERE history.question_id=q.id)
                LEFT JOIN users u ON u.id=l.actor_id WHERE q.session_id=? ORDER BY q.position,q.id
                """).param(id).query((r, i) -> item(r, closed)).list();
        var warnings = db.sql("""
                SELECT q.id AS question_id,q.position AS question_index,m.similar_question_id,m.scope,m.kind,m.similarity_score,
                    m.hamming_distance,m.tier,m.matched_snippet,m.media_url
                """ + VISIBLE_MATCHES + " ORDER BY q.position,m.similar_question_id").param("session", id).query(Warning.class).list();
        return new ReviewModels.Detail(session.subjectId(), ReviewQuality.session(items), closed ? Status.RESOLVED : Status.REVIEWING, items, warnings);
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    List<Match> matches(long viewer, long session, long question) {
        access.session(access.staff(viewer), session, false);
        access.requireQuestion(session, question);
        return db.sql("SELECT other.id,other.content,other.image_urls,other.options,other.correct_answer,other.explanation " + VISIBLE_MATCHES
                + " AND q.id=:id ORDER BY other.id").param("session", session).param("id", question)
                .query((r, i) -> new Match(r.getLong("id"), r.getString("content"), list(r, "image_urls", String.class),
                        options(r), r.getString("explanation"))).list();
    }

    private List<Option> options(ResultSet row) throws SQLException {
        return ReviewModels.withAnswerKeys(list(row, "options", Option.class), row.getString("correct_answer"));
    }

    private Item item(ResultSet r, boolean closed) throws SQLException {
        var options = options(r);
        var logId = r.getObject("edit_log_id", Long.class);
        var log = logId == null ? null : new EditLog(logId, r.getString("actor_type"), r.getString("actor_name"), r.getString("log_status"),
                tree(r.getString("before_state")), tree(r.getString("after_state")), tree(r.getString("hallucination_audit")),
                r.getObject("log_time", OffsetDateTime.class));
        String status = r.getString("status"), check = r.getString("duplicate_check_status");
        boolean retry = !closed && status.equals("PENDING") && r.getInt("duplicate_failures") > 0
                && (check.equals("RETRY") || check.equals("NEEDS_REVIEW"));
        return new Item(r.getLong("id"), r.getObject("topic_id", Long.class),r.getString("topic_name"),check,retry,
                ReviewQuality.question(options),r.getString("content"),list(r,"image_urls",String.class),options,r.getString("correct_answer"),
                r.getString("explanation"),Difficulty.valueOf(r.getString("difficulty")),status,r.getString("rejection_code"),r.getString("rejection_reason"),log);
    }

    private JsonNode tree(String value) throws SQLException {
        try { return value == null ? null : json.readTree(value); }
        catch (JsonProcessingException e) { throw new SQLException("Invalid review history", e); }
    }

    private <T> List<T> list(ResultSet row, String field, Class<T> type) throws SQLException {
        String value = row.getString(field);
        try { return value == null ? List.of() : json.readValue(value,json.getTypeFactory().constructCollectionType(List.class,type)); }
        catch (JsonProcessingException e) { throw new SQLException("Invalid question " + field, e); }
    }
}
