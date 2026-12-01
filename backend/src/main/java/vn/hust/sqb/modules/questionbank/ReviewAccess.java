package vn.hust.sqb.modules.questionbank;

import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import vn.hust.sqb.common.exception.BusinessException;
import vn.hust.sqb.common.response.ApiCode;
import vn.hust.sqb.modules.questionbank.ReviewModels.Session;
import vn.hust.sqb.modules.questionbank.SubmissionModels.Status;
import vn.hust.sqb.modules.user.Role;
import vn.hust.sqb.modules.user.User;
import vn.hust.sqb.modules.user.UserRepository;

@Component
@RequiredArgsConstructor
class ReviewAccess {
    private final JdbcClient db;
    private final UserRepository users;

    User staff(long viewer) {
        var user = UserRepository.requireActive(users.findById(viewer));
        if (user.getRole() != Role.ADMIN && user.getRole() != Role.LECTURER) throw new BusinessException(ApiCode.REVIEW_PERMISSION_DENIED);
        return user;
    }

    Session session(User user, long id, boolean lock) {
        var session = db.sql("""
                SELECT s.id, s.author_id, c.lecturer_id, c.subject_id, sub.name AS subject_name, s.status
                FROM submission_sessions s JOIN course_classes c ON c.id = s.course_class_id
                JOIN subjects sub ON sub.id = c.subject_id WHERE s.id = ?
                """ + (lock ? " FOR UPDATE OF s" : "")).param(id).query(Session.class).optional()
                .orElseThrow(() -> new BusinessException(ApiCode.SESSION_NOT_FOUND));
        if (user.getRole() != Role.ADMIN && user.getId() != session.lecturerId()) throw new BusinessException(ApiCode.REVIEW_PERMISSION_DENIED);
        return session;
    }

    void start(Session session) {
        if (session.status() == Status.RESOLVED) throw new BusinessException(ApiCode.SESSION_REVIEW_FINALIZED);
        if (session.status() == Status.PENDING) db.sql("UPDATE submission_sessions SET status='REVIEWING' WHERE id=?").param(session.id()).update();
    }

    Session question(User user, long questionId) {
        long id = db.sql("SELECT session_id FROM questions WHERE id=? AND session_id IS NOT NULL").param(questionId)
                .query(Long.class).optional().orElseThrow(() -> new BusinessException(ApiCode.QUESTION_NOT_FOUND));
        var session = session(user, id, true);
        requireQuestion(id, questionId);
        return session;
    }

    void requireQuestion(long sessionId, long id) {
        if (!db.sql("SELECT EXISTS (SELECT 1 FROM questions WHERE session_id=? AND id=?)").param(sessionId).param(id)
                .query(Boolean.class).single()) throw new BusinessException(ApiCode.QUESTION_NOT_FOUND);
    }
}
