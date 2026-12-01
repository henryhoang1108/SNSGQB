package vn.hust.sqb.modules.exam;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.*;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import vn.hust.sqb.common.exception.BusinessException;
import vn.hust.sqb.common.pagination.CursorPage;
import vn.hust.sqb.common.response.ApiCode;
import vn.hust.sqb.modules.exam.ExamModels.*;
import vn.hust.sqb.modules.questionbank.SubmissionModels.Difficulty;
import vn.hust.sqb.modules.user.Role;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
class ExamService {
    private final JdbcClient db;
    private final ObjectMapper json;
    private final ExamBank bank;
    private static final String HEADER = "id,title,subject_name,created_at,question_count,easy_count,medium_count,hard_count,unclassified_count";
    private record Saved(ExamHeader header, Snapshot snapshot) {
        ExamDetail detail() {
            List<ExamQuestion> visible = snapshot.includeAnswerKey() ? snapshot.questions()
                    : snapshot.questions().stream().map(ExamQuestion::hideAnswers).toList();
            return new ExamDetail(header, visible, snapshot.difficultyMatrix(), snapshot.topicMatrix());
        }
    }

    @Transactional(isolation = Isolation.REPEATABLE_READ)
    ExamDetail generate(long viewer, Generate request) {
        var role = bank.staff(viewer);
        String subjectName = bank.subject(request.subjectId());
        var classes = new LinkedHashSet<>(request.classIds());
        record Assignment(long id, long subjectId, long lecturerId, boolean currentTerm) {}
        var assigned = db.sql("""
                SELECT c.id,c.subject_id,c.lecturer_id,(a.semester_id IS NOT NULL) AS current_term
                FROM course_classes c LEFT JOIN active_semester a ON a.semester_id=c.semester_id WHERE c.id IN (:classes)
                """).param("classes",classes).query(Assignment.class).list();
        if (assigned.size() != classes.size() || assigned.stream().anyMatch(c -> c.subjectId() != request.subjectId() || !c.currentTerm()))
            throw new BusinessException(ApiCode.INVALID_PARAMETER_VALUE,"Chọn lớp của môn trong học kỳ hiện tại.");
        if (role != Role.ADMIN && assigned.stream().anyMatch(c -> c.lecturerId() != viewer)) throw new BusinessException(ApiCode.ACCESS_DENIED);

        var topics = bank.topics(request.subjectId());
        var active = new HashSet<String>();
        active.add("untagged");
        topics.stream().filter(ExamBank.Topic::active).forEach(t -> active.add(Long.toString(t.id())));
        var draw = ExamSelection.draw(bank.candidates(request.subjectId()),request,active);
        var all = new EnumMap<Difficulty,Integer>(Difficulty.class);
        Map<String,Map<Difficulty,Integer>> byTopic = new HashMap<>();
        for (var q : draw.questions()) {
            all.merge(q.difficulty(),1,Integer::sum);
            byTopic.computeIfAbsent(q.topicKey(),k -> new EnumMap<>(Difficulty.class)).merge(q.difficulty(),1,Integer::sum);
        }
        var rows = new ArrayList<TopicRow>();
        for (var t : topics) addTopic(rows,t.id(),t.name(),request.topicWeights(),draw.topicCounts(),byTopic);
        addTopic(rows,null,ExamBank.UNTAGGED,request.topicWeights(),draw.topicCounts(),byTopic);
        var statistic = Statistic.from(all);
        var snapshot = new Snapshot(Boolean.TRUE.equals(request.includeAnswerKey()),
                bank.examQuestions(draw.questions(),Boolean.TRUE.equals(request.shuffleOptions())),
                new DifficultyMatrix(request.difficultyDistribution(),statistic),new TopicMatrix(rows));
        String title = request.title() == null || request.title().isBlank() ? "Đề thi " + subjectName : request.title().strip();
        var key = new GeneratedKeyHolder();
        db.sql("""
                INSERT INTO exams(creator_id,subject_id,subject_name,title,question_count,easy_count,medium_count,hard_count,unclassified_count,snapshot)
                VALUES (?,?,?,?,?,?,?,?,?,?)
                """).param(viewer).param(request.subjectId()).param(subjectName).param(title).param(statistic.total())
                .param(statistic.easyCount()).param(statistic.mediumCount()).param(statistic.hardCount()).param(statistic.unclassifiedCount())
                .param(encode(snapshot)).update(key,"id");
        long id = key.getKey().longValue();
        for (long c : classes) db.sql("INSERT INTO exam_course_classes(exam_id,course_class_id) VALUES (?,?)").param(id).param(c).update();
        var header = db.sql("SELECT " + HEADER + " FROM exams WHERE id=?").param(id).query(this::header).single();
        return new Saved(header,snapshot).detail();
    }

    private void addTopic(List<TopicRow> rows, Long id, String name, Map<String,Double> weights, Map<String,Integer> counts,
                          Map<String,Map<Difficulty,Integer>> byTopic) {
        String key = id == null ? "untagged" : id.toString();
        if (!byTopic.containsKey(key) && (weights == null || !weights.containsKey(key))) return;
        var actual = Statistic.from(byTopic.getOrDefault(key,Map.of()));
        rows.add(new TopicRow(id,name,weights == null ? null : weights.get(key),counts == null ? null : counts.get(key),actual.total(),actual));
    }
    private String encode(Snapshot snapshot) {
        try { return json.writeValueAsString(snapshot); }
        catch (JsonProcessingException e) { throw new IllegalStateException("Cannot save exam",e); }
    }
    private ExamHeader header(ResultSet r, int index) throws SQLException {
        return new ExamHeader(r.getLong("id"),r.getString("title"),r.getString("subject_name"),r.getInt("question_count"),
                r.getObject("created_at",OffsetDateTime.class),new Statistic(r.getInt("easy_count"),r.getInt("medium_count"),
                r.getInt("hard_count"),r.getInt("unclassified_count")));
    }
    private Saved saved(long viewer, long id) {
        var role = bank.staff(viewer);
        return db.sql("SELECT " + HEADER + ",creator_id,snapshot FROM exams WHERE id=?").param(id).query((r,i) -> {
            if (role != Role.ADMIN && r.getLong("creator_id") != viewer) throw new BusinessException(ApiCode.ACCESS_DENIED);
            try { return new Saved(header(r,i),json.readValue(r.getString("snapshot"),Snapshot.class)); }
            catch (JsonProcessingException e) { throw new SQLException("Invalid exam snapshot",e); }
        }).optional().orElseThrow(() -> new BusinessException(ApiCode.INVALID_PARAMETER_VALUE,"Không tìm thấy đề thi."));
    }
    ExamDetail detail(long viewer, long id) { return saved(viewer,id).detail(); }
    DocumentData examDocument(long viewer, long id) {
        var exam = saved(viewer,id);
        return new DocumentData(exam.header().title(),exam.snapshot().questions().stream().map(q -> new DocumentQuestion(q,null,null)).toList());
    }

    CursorPage<ExamItem> mine(long viewer, Long subject, Long after, Long before, int limit) {
        bank.staff(viewer);
        CursorPage.validate(after,limit);
        if (limit > 20 || before != null && (before <= 0 || after != null)) throw new BusinessException(ApiCode.INVALID_PARAMETER_VALUE);
        var params = new MapSqlParameterSource("viewer",viewer).addValue("subject",subject)
                .addValue("cursor",before == null ? after : before).addValue("limit",limit+1);
        String from = " FROM exams WHERE creator_id=:viewer" + (subject == null ? "" : " AND subject_id=:subject");
        String boundary = before != null ? " AND id>:cursor ORDER BY id ASC" : (after == null ? "" : " AND id<:cursor") + " ORDER BY id DESC";
        var rows = new ArrayList<>(db.sql("SELECT " + HEADER + from + boundary + " LIMIT :limit").paramSource(params)
                .query((r,i) -> new ExamItem(header(r,i),null)).list());
        if (rows.isEmpty()) return CursorPage.empty();
        boolean more = rows.size() > limit;
        if (more) rows.removeLast();
        if (before != null) Collections.reverse(rows);
        long first = rows.getFirst().header().examId(), last = rows.getLast().header().examId();
        boolean prev = before != null ? more : after != null && db.sql("SELECT EXISTS (SELECT 1" + from + " AND id>:edge)")
                .paramSource(params.addValue("edge",first)).query(Boolean.class).single();
        boolean next = before == null ? more : db.sql("SELECT EXISTS (SELECT 1" + from + " AND id<:edge)")
                .paramSource(params.addValue("edge",last)).query(Boolean.class).single();
        return CursorPage.of(rows,prev ? first : null,next ? last : null,prev,next);
    }
}
