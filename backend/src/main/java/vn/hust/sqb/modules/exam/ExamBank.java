package vn.hust.sqb.modules.exam;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.*;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import vn.hust.sqb.common.exception.BusinessException;
import vn.hust.sqb.common.response.ApiCode;
import vn.hust.sqb.modules.exam.ExamModels.*;
import vn.hust.sqb.modules.questionbank.ReviewModels;
import vn.hust.sqb.modules.questionbank.SubjectCatalogService;
import vn.hust.sqb.modules.questionbank.SubmissionModels.Difficulty;
import vn.hust.sqb.modules.questionbank.SubmissionModels.Option;
import vn.hust.sqb.modules.user.Role;
import vn.hust.sqb.modules.user.UserRepository;

@Component
@RequiredArgsConstructor
class ExamBank {
    private final JdbcClient db;
    private final ObjectMapper json;
    private final SubjectCatalogService subjects;
    private final UserRepository users;
    private static final String BANK = """
            FROM questions q JOIN submission_sessions s ON s.id=q.session_id
            WHERE q.subject_id=:subject AND q.status='APPROVED' AND s.status='RESOLVED'
            """;
    private static final String MATERIAL = """
            SELECT q.id,q.content,q.image_urls,q.options,q.correct_answer,q.explanation,q.difficulty,t.name AS topic
            FROM questions q LEFT JOIN subject_topics t ON t.id=q.topic_id
            """;
    static final String UNTAGGED = "Chưa gắn chủ đề";
    record Topic(long id, String name, boolean active) {}
    record Material(long id, String content, List<String> images, List<Option> options, String explanation, Difficulty difficulty, String topic) {
        ExamQuestion question(int order, boolean shuffle) {
            var choices = new ArrayList<>(options);
            if (shuffle) Collections.shuffle(choices);
            var result = new ArrayList<ExamOption>();
            for (int i=0; i<choices.size(); i++) {
                var o = choices.get(i);
                result.add(new ExamOption(options.get(i).key(), o.text(), o.mediaUrl(), o.isCorrect()));
            }
            return new ExamQuestion(order,id,content,images,result,difficulty,topic);
        }
    }

    Role staff(long viewer) {
        var role = UserRepository.requireActive(users.findById(viewer)).getRole();
        if (role != Role.ADMIN && role != Role.LECTURER) throw new BusinessException(ApiCode.ACCESS_DENIED);
        return role;
    }
    String subject(long id) {
        return db.sql("SELECT name FROM subjects WHERE id=?").param(id).query(String.class).optional()
                .orElseThrow(() -> new BusinessException(ApiCode.SUBJECT_NOT_FOUND));
    }
    List<Topic> topics(long subject) {
        return db.sql("SELECT id,name,active FROM subject_topics WHERE subject_id=? ORDER BY name_key,id")
                .param(subject).query(Topic.class).list();
    }
    List<Candidate> candidates(long subject) {
        return db.sql("SELECT q.id,q.difficulty,q.topic_id " + BANK).param("subject",subject).query(Candidate.class).list();
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    ExamBankSummary summary(long viewer, long subject) {
        subjects.requireManager(viewer,subject);
        record Stock(Long topicId, Difficulty difficulty, int amount) {}
        var stock = db.sql("SELECT q.topic_id,q.difficulty,COUNT(*) AS amount " + BANK + " GROUP BY q.topic_id,q.difficulty")
                .param("subject",subject).query(Stock.class).list();
        var total = new EnumMap<Difficulty,Integer>(Difficulty.class);
        Map<Long,Map<Difficulty,Integer>> grouped = new HashMap<>();
        for (var row : stock) {
            total.merge(row.difficulty(),row.amount(),Integer::sum);
            grouped.computeIfAbsent(row.topicId(), k -> new EnumMap<>(Difficulty.class)).put(row.difficulty(),row.amount());
        }
        var rows = new ArrayList<BankTopic>();
        for (var topic : topics(subject)) {
            if (topic.active()) rows.add(stockRow(topic.id(),topic.name(),grouped));
        }
        rows.add(stockRow(null,UNTAGGED,grouped));
        var stats = Statistic.from(total);
        return new ExamBankSummary(subject,stats.total(),stats,rows);
    }
    private BankTopic stockRow(Long id, String name, Map<Long,Map<Difficulty,Integer>> grouped) {
        var stats = Statistic.from(grouped.getOrDefault(id,Map.of()));
        return new BankTopic(id,name,stats.total(),stats);
    }

    List<ExamQuestion> examQuestions(List<Candidate> selected, boolean shuffle) {
        var ids = selected.stream().map(Candidate::id).toList();
        var materials = new HashMap<Long,Material>();
        for (int i=0; i<ids.size(); i+=500) {
            db.sql(MATERIAL + " WHERE q.id IN (:ids)").param("ids",ids.subList(i,Math.min(i+500,ids.size())))
                    .query(this::material).list().forEach(q -> materials.put(q.id(),q));
        }
        var result = new ArrayList<ExamQuestion>(ids.size());
        for (long id : ids) result.add(materials.get(id).question(result.size()+1,shuffle));
        return result;
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    DocumentData subjectDocument(long viewer, long subject) {
        var role = staff(viewer);
        var name = subject(subject);
        if (role != Role.ADMIN && !db.sql("""
                SELECT EXISTS (SELECT 1 FROM course_classes c JOIN active_semester a ON a.semester_id=c.semester_id
                WHERE c.subject_id=? AND c.lecturer_id=?)
                """).param(subject).param(viewer).query(Boolean.class).single()) throw new BusinessException(ApiCode.ACCESS_DENIED);
        var questions = db.sql(MATERIAL + " WHERE q.subject_id=? ORDER BY q.id").param(subject).query((rs,i) -> {
            var q = material(rs,i);
            return new DocumentQuestion(q.question(i+1,false),q.explanation(),rs.getString("correct_answer"));
        }).list();
        if (questions.isEmpty()) throw new BusinessException(ApiCode.CONSTRAINTS_UNSATISFIED,"Môn học chưa có câu hỏi để xuất.");
        return new DocumentData("Tài liệu ôn tập – " + name, questions);
    }

    private Material material(ResultSet r, int index) throws SQLException {
        try {
            var options = ReviewModels.withAnswerKeys(readList(r.getString("options"),Option.class),r.getString("correct_answer"));
            return new Material(r.getLong("id"),r.getString("content"),readList(r.getString("image_urls"),String.class),
                    options,r.getString("explanation"),Difficulty.valueOf(r.getString("difficulty")),r.getString("topic"));
        } catch (JsonProcessingException e) {
            throw new SQLException("Invalid stored question data",e);
        }
    }
    private <T> List<T> readList(String value, Class<T> type) throws JsonProcessingException {
        if (value == null) return List.of();
        List<T> items = json.readValue(value,json.getTypeFactory().constructCollectionType(List.class,type));
        return items == null ? List.of() : items.stream().filter(Objects::nonNull).toList();
    }
}
