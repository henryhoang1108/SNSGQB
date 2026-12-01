package vn.hust.sqb.modules.questionbank;

import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import vn.hust.sqb.common.exception.BusinessException;
import vn.hust.sqb.common.pagination.CursorPage;
import vn.hust.sqb.common.response.ApiCode;
import vn.hust.sqb.modules.questionbank.PracticeModels.*;
import vn.hust.sqb.modules.questionbank.SubmissionModels.Option;
import vn.hust.sqb.modules.questionbank.SubmissionModels.Status;
import vn.hust.sqb.modules.user.UserRepository;

@Service
@RequiredArgsConstructor
class QuestionInteractionService {
    private final JdbcClient db;
    private final UserRepository users;
    private final SubmissionQuestionRepository questions;

    private SessionAccess access(long viewer, long id, boolean lock) {
        UserRepository.requireActive(users.findById(viewer));
        var session = db.sql("""
                SELECT s.author_id,s.status FROM questions q JOIN submission_sessions s ON s.id=q.session_id
                WHERE q.id=?
                """ + (lock ? " FOR UPDATE OF q" : "")).param(id).query(SessionAccess.class).optional()
                .orElseThrow(() -> new BusinessException(ApiCode.QUESTION_NOT_FOUND));
        session.requireReadable(viewer);
        return session;
    }

    private void requireFeedbackAccess(long viewer, long id) {
        if (access(viewer, id, true).status() != Status.RESOLVED) throw new BusinessException(ApiCode.ACCESS_DENIED);
    }

    private SubmissionQuestion question(long id) {
        return questions.findById(id).orElseThrow(() -> new BusinessException(ApiCode.QUESTION_NOT_FOUND));
    }

    @Transactional
    AnswerResult answer(long viewer, long id, AnswerRequest input) {
        access(viewer, id, true);
        if (db.sql("SELECT EXISTS (SELECT 1 FROM question_answers WHERE question_id=? AND user_id=?)")
                .param(id).param(viewer).query(Boolean.class).single()) {
            throw new BusinessException(ApiCode.ACTION_ALREADY_PERFORMED, "Bạn đã trả lời câu hỏi này.");
        }
        var q = question(id);
        if (input.questionUpdatedAt() != null && !q.getUpdatedAt().isEqual(input.questionUpdatedAt())) {
            throw new BusinessException(ApiCode.QUESTION_VERSION_MISMATCH);
        }
        var byKey = new LinkedHashMap<String, Option>();
        var correctKeys = new LinkedHashSet<String>();
        for (var option : q.practiceOptions()) {
            if (option.key() == null || option.key().isBlank() || byKey.putIfAbsent(option.key(), option) != null) {
                throw new BusinessException(ApiCode.INVALID_QUESTION_FORMAT);
            }
            if (Boolean.TRUE.equals(option.isCorrect())) correctKeys.add(option.key());
        }
        if (correctKeys.isEmpty()) throw new BusinessException(ApiCode.INVALID_QUESTION_FORMAT);
        var selected = new LinkedHashSet<>(input.selectedOptions());
        if (!byKey.keySet().containsAll(selected)) {
            throw new BusinessException(ApiCode.INVALID_PARAMETER_VALUE, "Phương án đã chọn không thuộc câu hỏi.");
        }
        boolean correct = selected.equals(correctKeys);
        db.sql("INSERT INTO question_answers(question_id,user_id,question_updated_at,was_correct) VALUES (?,?,?,?)")
                .param(id).param(viewer).param(q.getUpdatedAt()).param(correct).update();
        int position = 0;
        for (String key : selected) {
            db.sql("INSERT INTO question_answer_options(question_id,user_id,position,option_key,option_text) VALUES (?,?,?,?,?)")
                    .param(id).param(viewer).param(position++).param(key).param(byKey.get(key).text()).update();
        }
        return new AnswerResult(correct, String.join(",", correctKeys), q.getExplanation());
    }

    @Transactional
    RateResult rate(long viewer, long id, RateRequest input) {
        requireFeedbackAccess(viewer, id);
        int existing = db.sql("""
                UPDATE question_feedback SET rating=?,rating_comment=?,rated_at=COALESCE(rated_at,CURRENT_TIMESTAMP)
                WHERE question_id=? AND user_id=?
                """).param(input.rating()).param(input.comment()).param(id).param(viewer).update();
        if (existing == 0) {
            db.sql("INSERT INTO question_feedback(question_id,user_id,rating,rating_comment,rated_at) VALUES (?,?,?,?,CURRENT_TIMESTAMP)")
                    .param(id).param(viewer).param(input.rating()).param(input.comment()).update();
        }
        var result = db.sql("SELECT AVG(rating) AS new_avg_rating,COUNT(rating) AS new_rating_count FROM question_feedback WHERE question_id=?")
                .param(id).query(RateResult.class).single();
        db.sql("UPDATE questions SET rating_count=? WHERE id=?").param(result.newRatingCount()).param(id).update();
        return result;
    }

    @Transactional
    void report(long viewer, long id, ReportRequest input) {
        requireFeedbackAccess(viewer, id);
        String description = input.description().strip();
        int existing = db.sql("UPDATE question_feedback SET report_description=? WHERE question_id=? AND user_id=?")
                .param(description).param(id).param(viewer).update();
        if (existing == 0) {
            db.sql("INSERT INTO question_feedback(question_id,user_id,report_description) VALUES (?,?,?)")
                    .param(id).param(viewer).param(description).update();
        }
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    CursorPage<RatingItem> ratings(long viewer, long id, Long after, int limit) {
        access(viewer, id, false);
        CursorPage.validate(after, limit);
        String from = """
                FROM question_feedback f JOIN users u ON u.id=f.user_id
                WHERE f.question_id=:id AND f.rating IS NOT NULL AND f.user_id<>:viewer
                """;
        var rows = db.sql("SELECT f.user_id,u.full_name AS reviewer_name,f.rating,f.rating_comment AS comment,f.rated_at AS created_at "
                        + from + (after == null ? "" : " AND f.user_id<:after") + " ORDER BY f.user_id DESC LIMIT :window")
                .param("id", id).param("viewer", viewer).param("after", after).param("window", limit + 1).query(RatingItem.class).list();
        boolean hasPrev = after != null && !rows.isEmpty() && db.sql("SELECT EXISTS (SELECT 1 " + from + " AND f.user_id>=:after)")
                .param("id", id).param("viewer", viewer).param("after", after).query(Boolean.class).single();
        return CursorPage.fromWindow(rows, limit, hasPrev, RatingItem::userId);
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    Statistics statistics(long viewer, long id) {
        access(viewer, id, false);
        record Answers(long total, long correct) {}
        var answers = db.sql("SELECT COUNT(*) AS total,COUNT(CASE WHEN was_correct THEN 1 END) AS correct FROM question_answers WHERE question_id=?")
                .param(id).query(Answers.class).single();
        var choices = new LinkedHashMap<String, Long>();
        question(id).practiceOptions().forEach(o -> choices.put(o.key(), 0L));
        record ChoiceCount(String optionKey, long votes) {}
        db.sql("SELECT option_key,COUNT(*) AS votes FROM question_answer_options WHERE question_id=? GROUP BY option_key ORDER BY option_key")
                .param(id).query(ChoiceCount.class).list().forEach(row -> choices.put(row.optionKey(), row.votes()));

        var scores = new LinkedHashMap<Integer, Long>();
        for (int score = 0; score <= 4; score++) scores.put(score, 0L);
        record ScoreCount(int rating, long votes) {}
        var counts = db.sql("SELECT rating,COUNT(*) AS votes FROM question_feedback WHERE question_id=? AND rating IS NOT NULL GROUP BY rating")
                .param(id).query(ScoreCount.class).list();
        long total = 0, sum = 0;
        for (var row : counts) {
            scores.put(row.rating(), row.votes());
            total += row.votes();
            sum += row.rating() * row.votes();
        }
        var summary = new RatingSummary(total == 0 ? null : (double) sum / total, total, scores);
        double correctRate = answers.total() == 0 ? 0 : (double) answers.correct() / answers.total();
        return new Statistics(answers.total(), correctRate, choices, summary);
    }
}
