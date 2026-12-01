package vn.hust.sqb.modules.questionbank;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Objects;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.hust.sqb.modules.questionbank.ReviewSimilarity.Fingerprint;
import vn.hust.sqb.modules.questionbank.SubmissionModels.Option;

@Service
@RequiredArgsConstructor
public class ReviewDuplicateChecks {
    private static final String DUE = """
            q.duplicate_check_status IN ('PENDING','RETRY') AND (q.duplicate_retry_at IS NULL OR q.duplicate_retry_at <= CURRENT_TIMESTAMP)
            """;
    private static final String FIELDS = """
            SELECT q.id,q.session_id,q.subject_id,q.content,q.image_urls,q.options,q.correct_answer,q.p_hash,q.embedding,q.image_embedding FROM questions q
            """;
    private final JdbcClient db;
    private final ObjectMapper json;

    List<Long> pending() {
        return db.sql("SELECT q.id FROM questions q JOIN submission_sessions s ON s.id=q.session_id WHERE s.status='REVIEWING' AND "
                + DUE + " ORDER BY q.id LIMIT 32").query(Long.class).list();
    }

    private boolean lockDue(long question) {
        var session = db.sql("""
                SELECT s.id FROM submission_sessions s JOIN questions q ON q.session_id=s.id
                WHERE q.id=? AND s.status='REVIEWING' FOR UPDATE OF s
                """).param(question).query(Long.class).optional();
        return session.isPresent() && db.sql("SELECT EXISTS(SELECT 1 FROM questions q WHERE q.id=? AND " + DUE + ")")
                .param(question).query(Boolean.class).single();
    }

    @Transactional
    public void process(long question) {
        if (!lockDue(question)) return;
        var source = db.sql(FIELDS + " WHERE q.id=?").param(question).query(this::fingerprint).single();
        db.sql("DELETE FROM question_duplicate_matches WHERE question_id=?").param(question).update();
        try (var rows = db.sql(FIELDS + """
                WHERE q.id<>:id AND (q.session_id=:session OR q.id IN (SELECT b.id FROM approved_question_bank b WHERE b.subject_id=:subject))
                """).param("id",question).param("session",source.sessionId()).param("subject",source.subjectId())
                .query(this::fingerprint).stream()) {
            rows.forEach(candidate -> {
                var hit = ReviewSimilarity.compare(source,candidate);
                if (hit == null) return;
                String snippet = candidate.text().substring(0,candidate.text().offsetByCodePoints(0,
                        Math.min(240,candidate.text().codePointCount(0,candidate.text().length()))));
                db.sql("""
                        INSERT INTO question_duplicate_matches(question_id,similar_question_id,scope,kind,tier,similarity_score,
                            hamming_distance,matched_snippet,media_url) VALUES (?,?,?,?,?,?,?,?,?)
                        """).param(question).param(candidate.id()).param(Objects.equals(source.sessionId(),candidate.sessionId()) ? "SAME_SESSION" : "QUESTION_BANK")
                        .param(hit.kind()).param(hit.tier()).param(hit.score()).param(hit.distance()).param(snippet).param(hit.media()).update();
            });
        }
        db.sql("UPDATE questions SET duplicate_check_status='COMPLETE',duplicate_failures=0,duplicate_retry_at=NULL WHERE id=?").param(question).update();
    }

    @Transactional
    public void recordFailure(long question) {
        if (!lockDue(question)) return;
        db.sql("""
                UPDATE questions SET duplicate_check_status=CASE WHEN duplicate_failures>=2 THEN 'NEEDS_REVIEW' ELSE 'RETRY' END,
                    duplicate_failures=duplicate_failures+1,duplicate_retry_at=? WHERE id=?
                """).param(OffsetDateTime.now().plusMinutes(1)).param(question).update();
    }

    private Fingerprint fingerprint(ResultSet r, int i) throws SQLException {
        try {
            String embedding = r.getString("embedding"), images = r.getString("image_urls"), options = r.getString("options");
            var array = r.getArray("image_embedding");
            double[] imageVector = null;
            if (array != null) {
                try {
                    var values = (Object[]) array.getArray();
                    imageVector = new double[values.length];
                    for (int n = 0; n < values.length; n++) imageVector[n] = ((Number) values[n]).doubleValue();
                } finally { array.free(); }
            }
            return ReviewSimilarity.fingerprint(r.getLong("id"),r.getObject("session_id",Long.class),r.getLong("subject_id"),
                    r.getString("content"), images == null ? List.of() : List.of(json.readValue(images,String[].class)),
                    options == null ? List.of() : List.of(json.readValue(options,Option[].class)), r.getString("correct_answer"),
                    r.getString("p_hash"),embedding == null ? null : json.readValue(embedding,double[].class),imageVector);
        } catch (JsonProcessingException ex) { throw new SQLException("Invalid question comparison data",ex); }
    }
}
