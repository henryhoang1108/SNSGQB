package vn.hust.sqb.modules.questionbank;

import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.hust.sqb.common.exception.BusinessException;
import vn.hust.sqb.common.response.ApiCode;
import vn.hust.sqb.modules.questionbank.SubmissionModels.*;
import vn.hust.sqb.modules.user.UserRepository;

@Service
@RequiredArgsConstructor
@Transactional
class SubmissionService {
    private final JdbcClient db;
    private final UserRepository users;
    private final SubmissionQuestionRepository questions;
    private final SubmissionImages images;

    private record ClassTerm(long subjectId, String subjectCode, String semesterName, boolean active, boolean enrolled) {}
    private record OwnedSession(long authorId, long courseClassId, long subjectId, Status status) {}

    Created create(long viewer, Proposal proposal) {
        UserRepository.requireActive(users.findById(viewer));
        ClassTerm term = eligibleClass(viewer, proposal.courseClassId());
        String code = term.subjectCode() + "_" + UUID.randomUUID();
        var key = new GeneratedKeyHolder();
        db.sql("""
                INSERT INTO submission_sessions (session_code, author_id, course_class_id, title, content, source_url)
                VALUES (?, ?, ?, ?, ?, ?)
                """).param(code).param(viewer).param(proposal.courseClassId()).param(proposal.title().strip())
                .param(proposal.content()).param(proposal.sourceUrl()).update(key, "id");
        long id = key.getKey().longValue();
        var items = proposal.questions().stream().map(q -> new QuestionUpdate(null, q.topicId(), null, q.content(),
                q.mediaUrls(), q.options(), q.explanation(), q.difficulty(), q.llmGenerated() ? Source.LLM : Source.HOMO_SAPIENS,
                q.confidence())).toList();
        replaceQuestions(viewer, id, term.subjectId(), List.of(), items);
        var createdAt = db.sql("SELECT created_at FROM submission_sessions WHERE id = ?").param(id).query(OffsetDateTime.class).single();
        return new Created(id, code, term.subjectId(), proposal.courseClassId(), term.semesterName(), items.size(), Status.PENDING, createdAt);
    }

    void update(long viewer, long id, SubmissionUpdate changes) {
        OwnedSession current = lockPending(viewer, id);
        long subject = current.subjectId();
        if (changes.courseClassId() != null && changes.courseClassId() != current.courseClassId()) {
            subject = eligibleClass(viewer, changes.courseClassId()).subjectId();
        }
        if (changes.title() != null && changes.title().isBlank()) throw new BusinessException(ApiCode.INVALID_PARAMETER_VALUE);
        db.sql("""
                UPDATE submission_sessions SET title = COALESCE(:title, title), content = COALESCE(:content, content),
                    source_url = COALESCE(:url, source_url), course_class_id = COALESCE(:classId, course_class_id)
                WHERE id = :id
                """).param("title", changes.title() == null ? null : changes.title().strip()).param("content", changes.content())
                .param("url", changes.sourceUrl()).param("classId", changes.courseClassId()).param("id", id).update();
        if (changes.questions() != null) {
            replaceQuestions(viewer, id, subject, questions.findBySessionIdOrderByPositionAscIdAsc(id), changes.questions());
        } else if (subject != current.subjectId()) {
            db.sql("UPDATE questions SET subject_id = ?, topic_id = NULL WHERE session_id = ?").param(subject).param(id).update();
        }
    }

    void delete(long viewer, long id) {
        lockPending(viewer, id);
        db.sql("DELETE FROM submission_sessions WHERE id = ?").param(id).update();
    }

    private OwnedSession lockPending(long viewer, long id) {
        UserRepository.requireActive(users.findById(viewer));
        var session = db.sql("""
                SELECT s.author_id, s.course_class_id, c.subject_id, s.status
                FROM submission_sessions s JOIN course_classes c ON c.id = s.course_class_id
                WHERE s.id = ? FOR UPDATE OF s
                """).param(id).query(OwnedSession.class).optional().orElseThrow(() -> new BusinessException(ApiCode.SESSION_NOT_FOUND));
        if (session.authorId() != viewer || session.status() != Status.PENDING) throw new BusinessException(ApiCode.ACCESS_DENIED);
        return session;
    }

    private ClassTerm eligibleClass(long viewer, long classId) {
        var term = db.sql("""
                SELECT c.subject_id, s.code AS subject_code, term.name AS semester_name,
                    EXISTS (SELECT 1 FROM active_semester a WHERE a.semester_id = c.semester_id) AS active,
                    EXISTS (SELECT 1 FROM course_class_students e WHERE e.course_class_id = c.id AND e.student_id = ?) AS enrolled
                FROM course_classes c JOIN subjects s ON s.id = c.subject_id JOIN semesters term ON term.id = c.semester_id
                WHERE c.id = ?
                """).param(viewer).param(classId).query(ClassTerm.class).optional()
                .orElseThrow(() -> new BusinessException(ApiCode.INVALID_PARAMETER_VALUE, "Lớp học phần không tồn tại."));
        if (!term.enrolled()) throw new BusinessException(ApiCode.ACCESS_DENIED);
        if (!term.active()) throw new BusinessException(ApiCode.INVALID_PARAMETER_VALUE, "Lớp học phần thuộc học kỳ đã đóng.");
        return term;
    }

    private void replaceQuestions(long viewer, long sessionId, long subject, List<SubmissionQuestion> existing, List<QuestionUpdate> items) {
        var remaining = new HashMap<Long, SubmissionQuestion>();
        existing.forEach(q -> remaining.put(q.getId(), q));
        var checkedTopics = new HashSet<Long>();
        var attachments = images.forSession(sessionId);
        for (int i = 0; i < items.size(); i++) {
            QuestionUpdate item = items.get(i);
            SubmissionQuestion question = item.questionId() == null ? new SubmissionQuestion(sessionId, viewer) : remaining.remove(item.questionId());
            if (question == null) throw new BusinessException(ApiCode.INVALID_PARAMETER_VALUE, "ID câu hỏi trùng hoặc không thuộc phiên.");
            question.assignSubject(subject);
            Long topic = item.topicId();
            if (topic != null && !topic.equals(question.getTopicId()) && checkedTopics.add(topic)
                    && db.sql("SELECT id FROM subject_topics WHERE id = ? AND subject_id = ? AND active FOR UPDATE")
                    .param(topic).param(subject).query(Long.class).optional().isEmpty()) {
                throw new BusinessException(ApiCode.INVALID_PARAMETER_VALUE, "Chủ đề phải đang sử dụng và thuộc môn của lớp.");
            }
            question.apply(item, i);
            question.attachImages(attachments::attach);
            if (item.questionId() == null) questions.save(question);
        }
        questions.deleteAll(remaining.values());
        attachments.releaseUnused();
    }
}
