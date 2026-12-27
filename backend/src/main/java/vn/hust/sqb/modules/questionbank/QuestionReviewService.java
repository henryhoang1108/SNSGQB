package vn.hust.sqb.modules.questionbank;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.TreeSet;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.hust.sqb.common.exception.BusinessException;
import vn.hust.sqb.common.response.ApiCode;
import vn.hust.sqb.modules.notification.NotificationItem;
import vn.hust.sqb.modules.notification.NotificationPushEvent;
import vn.hust.sqb.modules.notification.PushSettings;
import vn.hust.sqb.modules.questionbank.ReviewModels.*;
import vn.hust.sqb.modules.questionbank.SubmissionModels.Status;

@Service
@Transactional
@RequiredArgsConstructor
class QuestionReviewService {
    private final JdbcClient db;
    private final ReviewAccess access;
    private final SubmissionQuestionRepository questions;
    private final SubmissionImages images;
    private final EntityManager entities;
    private final ObjectMapper json;
    private final ApplicationEventPublisher events;
    @Value("${app.review.points-per-approved-question}") private BigDecimal reward;

    void decide(long viewer, List<Long> requested, boolean approve, Rejection code, String reason) {
        var user = access.staff(viewer);
        var ids = new LinkedHashSet<>(requested);
        var sessions = db.sql("SELECT session_id FROM questions WHERE id IN (:ids) AND session_id IS NOT NULL")
                .param("ids", ids).query(Long.class).list();
        if (sessions.size() != ids.size()) throw new BusinessException(ApiCode.INVALID_PARAMETER_VALUE, "Danh sách câu hỏi không hợp lệ.");
        // Lock parents in a consistent order, including batches spanning more than one assigned class.
        var parents = new TreeSet<>(sessions);
        for (long parent : parents) access.start(access.session(user, parent, true));
        int changed = db.sql("""
                UPDATE questions SET status=:status, rejection_code=:code, rejection_reason=:reason,
                    reviewed_by=:viewer, reviewed_at=CURRENT_TIMESTAMP WHERE id IN (:ids) AND session_id IN (:parents)
                """).param("status", approve ? "APPROVED" : "REJECTED").param("code", approve ? null : Objects.requireNonNullElse(code, Rejection.UNSPECIFIED).name())
                .param("reason", approve ? null : reason).param("viewer", viewer).param("ids", ids).param("parents", parents).update();
        if (changed != ids.size()) throw new BusinessException(ApiCode.INVALID_PARAMETER_VALUE);
    }

    Edited edit(long viewer, long id, Edit changes) {
        var session = access.question(access.staff(viewer), id);
        access.start(session);
        var q = questions.findById(id).orElseThrow(() -> new BusinessException(ApiCode.QUESTION_NOT_FOUND));
        var before = q.reviewState();
        if (changes.topicId() != null && !changes.topicId().equals(before.topicId())
                && db.sql("SELECT id FROM subject_topics WHERE subject_id=? AND id=? AND active FOR UPDATE")
                .param(session.subjectId()).param(changes.topicId()).query(Long.class).optional().isEmpty()) {
            throw new BusinessException(ApiCode.INVALID_PARAMETER_VALUE, "Chủ đề phải đang sử dụng và thuộc môn của phiên.");
        }
        q.edit(changes);
        if (changes.options() != null) {
            var attachments = images.forSession(session.id());
            questions.findBySessionIdOrderByPositionAscIdAsc(session.id()).forEach(item -> item.attachImages(attachments::attach));
            attachments.releaseUnused();
        }
        var after = q.reviewState();
        questions.flush();
        if (!Objects.equals(before.content(),after.content()) || !Objects.equals(before.options(),after.options())) {
            db.sql("UPDATE questions SET embedding=NULL,content_hash=NULL WHERE id=?").param(id).update();
            db.sql("DELETE FROM question_duplicate_matches WHERE question_id IN (SELECT id FROM questions WHERE session_id=?)").param(session.id()).update();
            db.sql("UPDATE questions SET duplicate_check_status='PENDING',duplicate_failures=0,duplicate_retry_at=NULL WHERE session_id=?")
                    .param(session.id()).update();
        }
        var now = OffsetDateTime.now();
        db.sql("UPDATE questions SET reviewed_by=?,reviewed_at=? WHERE id=?").param(viewer).param(now).param(id).update();
        db.sql("""
                INSERT INTO question_edit_logs(question_id,actor_id,actor_type,status,before_state,after_state,created_at)
                VALUES (?,?,'LECTURER','APPLIED',?,?,?)
                """).param(id).param(viewer).param(snapshot(before)).param(snapshot(after)).param(now).update();
        return new Edited(id, after.status(), viewer, now);
    }

    private String snapshot(SubmissionQuestion.ReviewState state) {
        try { return json.writeValueAsString(state); }
        catch (JsonProcessingException e) { throw new IllegalStateException("Cannot record question edit", e); }
    }

    void retry(long viewer, long question) {
        var session = access.question(access.staff(viewer), question);
        access.start(session);
        int reset = db.sql("""
                UPDATE questions SET duplicate_check_status='PENDING',duplicate_failures=0,duplicate_retry_at=NULL
                WHERE id=? AND status='PENDING' AND duplicate_failures>0 AND duplicate_check_status IN ('RETRY','NEEDS_REVIEW')
                """).param(question).update();
        if (reset == 0) throw new BusinessException(ApiCode.ACTION_NOT_ALLOWED, "Câu hỏi chưa có lượt dò lỗi có thể thử lại.");
    }

    void complete(long viewer, long id) {
        var session = access.session(access.staff(viewer), id, true);
        if (session.status() == Status.RESOLVED) return;
        if (!db.sql("SELECT EXISTS (SELECT 1 FROM questions WHERE session_id=?)").param(id).query(Boolean.class).single()) {
            throw new BusinessException(ApiCode.INVALID_PARAMETER_VALUE, "Phiên chưa có câu hỏi.");
        }
        db.sql("""
                UPDATE questions SET status='REJECTED',rejection_code='AUTO_REJECTED_ON_COMPLETION',rejection_reason=NULL,
                    reviewed_by=?,reviewed_at=CURRENT_TIMESTAMP WHERE session_id=? AND status='PENDING'
                """).param(viewer).param(id).update();
        db.sql("UPDATE submission_sessions SET status='RESOLVED',reviewed_by=?,reviewed_at=CURRENT_TIMESTAMP WHERE id=?")
                .param(viewer).param(id).update();
        var approved = db.sql("SELECT id, LEFT(content,240) AS snippet FROM questions WHERE session_id=? AND status='APPROVED' ORDER BY position,id")
                .param(id).query((r,i) -> new NotificationItem.ConfirmedQuestion(r.getLong("id"),session.subjectName(),
                        r.getString("snippet"),reward.doubleValue())).list();
        if (!approved.isEmpty()) {
            db.sql("UPDATE users SET gamification_points=gamification_points+? WHERE id=?")
                    .param(reward.multiply(BigDecimal.valueOf(approved.size()))).param(session.authorId()).update();
            String body = "%d câu hỏi môn %s đã được duyệt.".formatted(approved.size(),session.subjectName());
            entities.persist(new ApprovalNotification(session.authorId(),viewer,id,
                    body, json.valueToTree(new NotificationItem.Metadata(approved))));
            events.publishEvent(new NotificationPushEvent(session.authorId(), PushSettings.Category.ACADEMIC,
                    "Câu hỏi đã được duyệt", body,
                    Map.of("type", "QUESTION_APPROVED", "target_type", "SESSION", "target_id", String.valueOf(id))));
        }
    }
}
