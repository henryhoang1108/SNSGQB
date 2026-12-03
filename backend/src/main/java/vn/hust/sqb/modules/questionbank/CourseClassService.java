package vn.hust.sqb.modules.questionbank;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.hust.sqb.common.exception.BusinessException;
import vn.hust.sqb.common.response.ApiCode;
import vn.hust.sqb.modules.user.Role;
import vn.hust.sqb.modules.user.User;
import vn.hust.sqb.modules.user.UserRepository;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class CourseClassService {
    public record ClassInfo(long courseClassId, String classCode, long subjectId, String subjectCode, String subjectName,
                            long semesterId, String semesterName, boolean activeSemester, long lecturerId,
                            String lecturerName, int totalStudents, OffsetDateTime createdAt) {}
    public record Student(long userId, String studentCode, String fullName, String email, String className,
                          String schoolFaculty, String major, LocalDate dateOfBirth, OffsetDateTime enrolledAt) {}
    public record Lecturer(long id, String fullName, String email, String studentLecturerCode, String schoolFaculty) {}
    public record EnrollmentResult(int totalEnrolled, int alreadyEnrolledCount, int notFoundCount,
                                   List<String> notFoundCodes, List<Long> notFoundUserIds) {}
    public record EnrolledClass(long courseClassId, String classCode, long subjectId, String subjectCode, String subjectName,
                                long semesterId, String semesterName, boolean activeSemester, boolean canPropose) {}

    private static final String CLASS_FIELDS = """
            SELECT c.id AS course_class_id, c.class_code, s.id AS subject_id, s.code AS subject_code,
                   s.name AS subject_name, term.id AS semester_id, term.name AS semester_name,
                   (a.semester_id IS NOT NULL) AS active_semester
            """;
    private static final String CLASS_TABLES = """
            FROM course_classes c JOIN subjects s ON s.id = c.subject_id
            JOIN semesters term ON term.id = c.semester_id LEFT JOIN active_semester a ON a.semester_id = term.id
            """;
    private static final String CLASS_INFO = CLASS_FIELDS + """
            , c.lecturer_id, u.full_name AS lecturer_name, c.created_at,
              (SELECT COUNT(*) FROM course_class_students e WHERE e.course_class_id = c.id) AS total_students
            """ + CLASS_TABLES + " JOIN users u ON u.id = c.lecturer_id ";
    private static final String CLASS_ORDER = " ORDER BY term.id DESC, c.class_code, c.id";

    private final JdbcClient db;
    private final UserRepository users;

    private User staff(long viewer) {
        var user = UserRepository.requireActive(users.findById(viewer));
        if (user.getRole() != Role.LECTURER && user.getRole() != Role.ADMIN) throw new BusinessException(ApiCode.ACCESS_DENIED);
        return user;
    }

    public List<ClassInfo> list(long viewer, Long semesterId) {
        var user = staff(viewer);
        if (semesterId != null && user.getRole() != Role.ADMIN) throw new BusinessException(ApiCode.ACCESS_DENIED);
        String term = semesterId == null ? "a.semester_id IS NOT NULL" : "c.semester_id = :semester";
        return db.sql(CLASS_INFO + " WHERE " + term + CLASS_ORDER)
                .param("semester", semesterId).query(ClassInfo.class).list();
    }

    public List<ClassInfo> mine(long viewer, Long semesterId, boolean history) {
        staff(viewer);
        String term = semesterId != null ? " AND c.semester_id = :semester" : history ? "" : " AND a.semester_id IS NOT NULL";
        return db.sql(CLASS_INFO + " WHERE c.lecturer_id = :viewer" + term + CLASS_ORDER)
                .param("viewer", viewer).param("semester", semesterId).query(ClassInfo.class).list();
    }

    public ClassInfo detail(long viewer, long classId) {
        staff(viewer);
        return findClass(classId);
    }

    private ClassInfo findClass(long classId) {
        return db.sql(CLASS_INFO + " WHERE c.id = ?").param(classId).query(ClassInfo.class).optional()
                .orElseThrow(() -> new BusinessException(ApiCode.COURSE_CLASS_NOT_FOUND));
    }

    public List<Lecturer> lecturers(long viewer) {
        staff(viewer);
        return db.sql("""
                SELECT id, full_name, email, code AS student_lecturer_code, faculty AS school_faculty
                FROM users WHERE role = 'LECTURER' AND is_active ORDER BY LOWER(full_name), id
                """).query(Lecturer.class).list();
    }

    @Transactional
    public ClassInfo create(long viewer, String code, long subjectId, Long semesterId, Long lecturerId) {
        var user = staff(viewer);
        if (lecturerId != null && user.getRole() != Role.ADMIN) throw new BusinessException(ApiCode.ACCESS_DENIED);
        if (lecturerId != null && !db.sql("SELECT EXISTS (SELECT 1 FROM users WHERE id = ? AND role = 'LECTURER' AND is_active)")
                .param(lecturerId).query(Boolean.class).single()) throw new BusinessException(ApiCode.USER_NOT_FOUND);
        if (!db.sql("SELECT EXISTS (SELECT 1 FROM subjects WHERE id = ?)").param(subjectId).query(Boolean.class).single()) {
            throw new BusinessException(ApiCode.SUBJECT_NOT_FOUND);
        }
        long term = semesterId == null
                ? db.sql("SELECT semester_id FROM active_semester WHERE slot = 1 FOR UPDATE").query(Long.class).optional()
                    .orElseThrow(() -> new BusinessException(ApiCode.NO_ACTIVE_SEMESTER))
                : db.sql("SELECT id FROM semesters WHERE id = ?").param(semesterId).query(Long.class).optional()
                    .orElseThrow(() -> new BusinessException(ApiCode.RESOURCE_NOT_FOUND, "Không tìm thấy học kỳ."));
        var key = new GeneratedKeyHolder();
        try {
            db.sql("INSERT INTO course_classes (class_code, subject_id, semester_id, lecturer_id) VALUES (?, ?, ?, ?)")
                    .param(code.strip()).param(subjectId).param(term).param(lecturerId == null ? viewer : lecturerId).update(key, "id");
        } catch (DuplicateKeyException ex) {
            throw new BusinessException(ApiCode.COURSE_CLASS_ALREADY_EXISTS);
        }
        return findClass(key.getKey().longValue());
    }

    public List<Student> students(long viewer, long classId) {
        staff(viewer);
        if (!db.sql("SELECT EXISTS (SELECT 1 FROM course_classes WHERE id = ?)").param(classId).query(Boolean.class).single()) {
            throw new BusinessException(ApiCode.COURSE_CLASS_NOT_FOUND);
        }
        return db.sql("""
                SELECT u.id AS user_id, u.code AS student_code, u.full_name, u.email, u.class_name,
                       u.faculty AS school_faculty, u.major, u.date_of_birth, e.enrolled_at
                FROM course_class_students e JOIN users u ON u.id = e.student_id
                WHERE e.course_class_id = ? ORDER BY LOWER(u.full_name), u.id
                """).param(classId).query(Student.class).list();
    }

    @Transactional
    public EnrollmentResult enroll(long viewer, long classId, List<String> codes, List<Long> ids) {
        var user = staff(viewer);
        // Serialize batches for this class so overlapping requests report the actual new and existing counts.
        long lecturer = db.sql("SELECT lecturer_id FROM course_classes WHERE id = ? FOR UPDATE")
                .param(classId).query(Long.class).optional().orElseThrow(() -> new BusinessException(ApiCode.COURSE_CLASS_NOT_FOUND));
        if (user.getRole() != Role.ADMIN && lecturer != viewer) throw new BusinessException(ApiCode.ACCESS_DENIED);
        Set<String> missingCodes = new LinkedHashSet<>();
        if (codes != null) codes.forEach(code -> missingCodes.add(code.strip()));
        Set<Long> requestedIds = ids == null ? Set.of() : new LinkedHashSet<>(ids);
        if (missingCodes.isEmpty() && requestedIds.isEmpty()) {
            throw new BusinessException(ApiCode.INVALID_PARAMETER_VALUE, "Cần ít nhất một MSSV hoặc ID sinh viên.");
        }

        Set<Long> students = new LinkedHashSet<>();
        var missingIds = new LinkedHashSet<>(requestedIds);
        if (!requestedIds.isEmpty()) {
            students.addAll(db.sql("SELECT id FROM users WHERE role = 'STUDENT' AND id IN (:ids)")
                    .param("ids", requestedIds).query(Long.class).list());
            missingIds.removeAll(students);
        }
        if (!missingCodes.isEmpty()) {
            // A legacy code shared by several accounts cannot identify a single student.
            record Match(String code, long id) {}
            var found = db.sql("""
                    SELECT code, MIN(id) AS id FROM users WHERE role = 'STUDENT' AND code IN (:codes)
                    GROUP BY code HAVING COUNT(*) = 1
                    """).param("codes", missingCodes).query(Match.class).list();
            found.forEach(match -> { missingCodes.remove(match.code()); students.add(match.id()); });
        }
        int added = students.isEmpty() ? 0 : db.sql("""
                INSERT INTO course_class_students (course_class_id, student_id)
                SELECT :classId, u.id FROM users u WHERE u.id IN (:students)
                  AND NOT EXISTS (SELECT 1 FROM course_class_students e WHERE e.course_class_id = :classId AND e.student_id = u.id)
                """).param("classId", classId).param("students", students).update();
        return new EnrollmentResult(added, students.size() - added, missingIds.size() + missingCodes.size(),
                List.copyOf(missingCodes), List.copyOf(missingIds));
    }

    public List<EnrolledClass> enrolledClasses(long viewer) {
        UserRepository.requireActive(users.findById(viewer));
        return db.sql(CLASS_FIELDS + ", (a.semester_id IS NOT NULL) AS can_propose " + CLASS_TABLES
                + " JOIN course_class_students e ON e.course_class_id = c.id WHERE e.student_id = ?" + CLASS_ORDER)
                .param(viewer).query(EnrolledClass.class).list();
    }
}
