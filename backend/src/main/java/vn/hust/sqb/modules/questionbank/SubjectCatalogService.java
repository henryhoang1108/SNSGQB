package vn.hust.sqb.modules.questionbank;

import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.hust.sqb.common.exception.BusinessException;
import vn.hust.sqb.common.response.ApiCode;
import vn.hust.sqb.modules.user.Role;
import vn.hust.sqb.modules.user.UserRepository;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class SubjectCatalogService {
    public record Subject(long subjectId, String code, String name) {}
    public record Topic(long id, String name, boolean active) {}
    public record ManagedTopic(long id, String name, boolean active, long version) {}
    public record UpdateResult(ManagedTopic topic, boolean saved) {}

    private final JdbcClient db;
    private final UserRepository users;

    public List<Subject> subjects(long viewer) {
        UserRepository.requireActive(users.findById(viewer));
        return db.sql("SELECT id AS subject_id, code, name FROM subjects ORDER BY LOWER(name), id")
                .query(Subject.class).list();
    }

    public List<Topic> activeTopics(long viewer, long subjectId) {
        UserRepository.requireActive(users.findById(viewer));
        requireSubject(subjectId);
        return db.sql("SELECT id, name, active FROM subject_topics WHERE subject_id = ? AND active ORDER BY name_key, id")
                .param(subjectId).query(Topic.class).list();
    }

    public List<ManagedTopic> managedTopics(long viewer, long subjectId) {
        requireManager(viewer, subjectId);
        return db.sql("SELECT id, name, active, version FROM subject_topics WHERE subject_id = ? ORDER BY name_key, id")
                .param(subjectId).query(ManagedTopic.class).list();
    }

    @Transactional
    public ManagedTopic create(long viewer, long subjectId, String name, Boolean active) {
        requireManager(viewer, subjectId);
        String trimmed = name.strip();
        boolean enabled = active == null || active;
        var keys = new GeneratedKeyHolder();
        try {
            db.sql("""
                    INSERT INTO subject_topics (subject_id, name, name_key, active)
                    VALUES (:subject, :name, LOWER(:name), :active)
                    """).param("subject", subjectId).param("name", trimmed).param("active", enabled).update(keys, "id");
        } catch (DuplicateKeyException ex) {
            throw duplicateName();
        }
        return new ManagedTopic(keys.getKey().longValue(), trimmed, enabled, 0);
    }

    @Transactional
    public UpdateResult update(long viewer, long subjectId, long topicId, String name, Boolean active, long version) {
        requireManager(viewer, subjectId);
        var current = db.sql("""
                SELECT id, name, active, version FROM subject_topics
                WHERE subject_id = ? AND id = ? FOR UPDATE
                """).param(subjectId).param(topicId).query(ManagedTopic.class).optional()
                .orElseThrow(() -> new BusinessException(ApiCode.RESOURCE_NOT_FOUND, "Không tìm thấy chủ đề trong môn học."));
        if (version != current.version()) return new UpdateResult(current, false);

        String trimmed = name.strip();
        boolean enabled = active == null ? current.active() : active;
        try {
            db.sql("""
                    UPDATE subject_topics SET name = :name, name_key = LOWER(:name), active = :active, version = version + 1
                    WHERE id = :id AND subject_id = :subject
                    """).param("name", trimmed).param("active", enabled).param("id", topicId).param("subject", subjectId).update();
        } catch (DuplicateKeyException ex) {
            throw duplicateName();
        }
        return new UpdateResult(new ManagedTopic(topicId, trimmed, enabled, version + 1), true);
    }

    private BusinessException duplicateName() {
        return new BusinessException(ApiCode.ACTION_ALREADY_PERFORMED, "Tên chủ đề đã tồn tại trong môn học.");
    }

    private void requireSubject(long subjectId) {
        if (!db.sql("SELECT EXISTS (SELECT 1 FROM subjects WHERE id = ?)").param(subjectId).query(Boolean.class).single()) {
            throw new BusinessException(ApiCode.SUBJECT_NOT_FOUND);
        }
    }

    public void requireManager(long viewer, long subjectId) {
        Role role = UserRepository.requireActive(users.findById(viewer)).getRole();
        if (role != Role.LECTURER && role != Role.ADMIN) throw new BusinessException(ApiCode.ACCESS_DENIED);
        requireSubject(subjectId);
        if (role == Role.LECTURER && !db.sql("""
                SELECT EXISTS (SELECT 1 FROM subject_lecturers WHERE subject_id = :subject AND lecturer_id = :viewer
                    UNION ALL SELECT 1 FROM course_classes c JOIN active_semester a ON a.semester_id = c.semester_id
                    WHERE c.subject_id = :subject AND c.lecturer_id = :viewer)
                """).param("subject", subjectId).param("viewer", viewer).query(Boolean.class).single()) {
            throw new BusinessException(ApiCode.ACCESS_DENIED, "Bạn chưa được phân công dạy môn học này.");
        }
    }
}
