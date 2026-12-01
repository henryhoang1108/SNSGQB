package vn.hust.sqb.modules.questionbank;

import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.DataClassRowMapper;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import vn.hust.sqb.common.exception.BusinessException;
import vn.hust.sqb.common.response.ApiCode;
import vn.hust.sqb.modules.questionbank.PracticeModels.*;
import vn.hust.sqb.modules.questionbank.SubmissionModels.Status;
import vn.hust.sqb.modules.user.UserRepository;

@Service
@RequiredArgsConstructor
class PracticeSessionQueries {
    private final JdbcClient db;
    private final UserRepository users;
    private final SubmissionQuestionRepository questions;
    private static final DataClassRowMapper<PracticeSessionInfo> SESSION = DataClassRowMapper.newInstance(PracticeSessionInfo.class);
    private record Header(PracticeSessionInfo info, SessionAccess access) {}
    private record Interaction(long questionId, OffsetDateTime answeredVersion, Boolean wasCorrect, Integer rating,
                               String ratingComment, boolean reported, String reaction) {}

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    SessionQuestions session(long viewer, long id) {
        UserRepository.requireActive(users.findById(viewer));
        var header = db.sql("""
                SELECT s.id AS session_id,s.session_code,s.title,s.content,s.created_at,s.author_id,s.status,
                    sub.id AS subject_id,sub.name AS subject_name,sub.code AS subject_code,
                    (SELECT COUNT(*) FROM submission_session_reactions r WHERE r.session_id=s.id) AS react_count,
                    (SELECT r.reaction FROM submission_session_reactions r WHERE r.session_id=s.id AND r.user_id=?) AS my_reaction
                FROM submission_sessions s JOIN course_classes c ON c.id=s.course_class_id
                JOIN subjects sub ON sub.id=c.subject_id WHERE s.id=?
                """).param(viewer).param(id).query((r,i) -> new Header(SESSION.mapRow(r,i),
                        new SessionAccess(r.getLong("author_id"), Status.valueOf(r.getString("status")))))
                .optional().orElseThrow(() -> new BusinessException(ApiCode.SESSION_NOT_FOUND));
        header.access().requireReadable(viewer);

        var interactions = new HashMap<Long, Interaction>();
        db.sql("""
                SELECT q.id AS question_id,a.question_updated_at AS answered_version,a.was_correct,f.rating,
                       f.rating_comment,(f.report_description IS NOT NULL) AS reported,f.reaction
                FROM questions q LEFT JOIN question_answers a ON a.question_id=q.id AND a.user_id=:viewer
                LEFT JOIN question_feedback f ON f.question_id=q.id AND f.user_id=:viewer WHERE q.session_id=:id
                """).param("viewer", viewer).param("id", id).query(Interaction.class).list()
                .forEach(row -> interactions.put(row.questionId(), row));
        Map<Long, List<SubmittedOption>> submitted = new HashMap<>();
        db.sql("""
                SELECT o.question_id,o.option_key,o.option_text FROM question_answer_options o
                JOIN questions q ON q.id=o.question_id WHERE o.user_id=? AND q.session_id=? ORDER BY o.question_id,o.position
                """).param(viewer).param(id).query((r,i) -> Map.entry(r.getLong("question_id"),
                        new SubmittedOption(r.getString("option_key"), r.getString("option_text")))).list()
                .forEach(row -> submitted.computeIfAbsent(row.getKey(), k -> new ArrayList<>()).add(row.getValue()));
        var items = questions.findBySessionIdOrderByPositionAscIdAsc(id).stream()
                .map(q -> question(header.info().sessionCode(), q, interactions.get(q.getId()), submitted.get(q.getId()))).toList();
        return new SessionQuestions(header.info(), items.size(), items);
    }

    private PracticeQuestion question(String sessionCode, SubmissionQuestion entity, Interaction own, List<SubmittedOption> submitted) {
        var q = entity.detail();
        boolean answered = own.answeredVersion() != null;
        var interaction = new MyInteraction(answered, own.rating() != null, own.reported(), own.rating(), own.ratingComment(), own.reaction());
        var options = entity.practiceOptions().stream().map(o -> new PracticeOption(o.key(), o.text(),
                answered ? o.isCorrect() : null, o.mediaUrl(), o.mediaId())).toList();
        var hidden = answered ? new HiddenFields(entity.practiceAnswerKey(), q.explanation(), submitted == null ? List.of() : submitted,
                own.wasCorrect(), !entity.getUpdatedAt().isEqual(own.answeredVersion())) : null;
        return new PracticeQuestion(q.questionId(), sessionCode + "_" + q.questionId(), q.content(), q.imageUrls(), options, q.source(),
                entity.getCreatedAt(), entity.getUpdatedAt(), interaction, hidden, q.reactCount(), q.commentCount(), q.ratingCount());
    }
}
