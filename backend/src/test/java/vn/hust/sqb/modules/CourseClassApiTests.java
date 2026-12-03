package vn.hust.sqb.modules;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import vn.hust.sqb.common.security.JwtService;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:courseClasses;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE",
        "spring.flyway.enabled=false", "spring.jpa.hibernate.ddl-auto=none",
        "spring.sql.init.schema-locations=classpath:pre-notifications-h2.sql,classpath:db/migration/V3__notifications_and_activity_feed.sql,classpath:pre-subjects-h2.sql,classpath:db/migration/V4__subject_topics.sql,classpath:db/migration/V5__course_classes.sql"
})
@AutoConfigureMockMvc
class CourseClassApiTests {
    private static final String ROOT = "/lecturer/course-classes";
    private static final String ENROLLED = "/sessions/my-enrolled-course-classes";
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate db;
    @Autowired JwtService jwt;

    @BeforeEach
    void setup() {
        for (String table : List.of("course_class_students", "course_classes", "active_semester", "semesters", "subjects", "users")) {
            db.update("DELETE FROM " + table);
        }
        db.update("INSERT INTO subjects(id, code, name) VALUES (10, 'OS', 'Systems')");
        db.update("INSERT INTO semesters(id, name) VALUES (20, '2025'), (21, '2026')");
        db.update("INSERT INTO active_semester(semester_id) VALUES (21)");
        db.update("""
                INSERT INTO users(id, role, full_name, code, email) VALUES
                (1,'LECTURER','An','GV1','an@example.org'), (2,'LECTURER','Binh','GV2','binh@example.org'),
                (3,'ADMIN','Admin',NULL,'admin@example.org'), (4,'STUDENT','Lan','001','lan@example.org'),
                (5,'STUDENT','Minh','002','minh@example.org'), (6,'LECTURER','Former','GV3','former@example.org')
                """);
        db.update("UPDATE users SET is_active = FALSE WHERE id = 6");
        db.update("UPDATE users SET faculty = 'IT', major = 'CS', class_name = 'K70', date_of_birth = DATE '2005-10-15' WHERE id = 4");
    }

    private MockHttpServletRequestBuilder as(int user, MockHttpServletRequestBuilder request) {
        String role = switch (user) { case 3 -> "ADMIN"; case 4, 5 -> "STUDENT"; default -> "LECTURER"; };
        return request.header("Authorization", "Bearer " + jwt.generate(user + "@example.org", (long) user, role));
    }

    private MockHttpServletRequestBuilder postJson(String path, Object body) throws Exception {
        return post(path).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(body));
    }

    private JsonNode ok(int user, MockHttpServletRequestBuilder request) throws Exception {
        var response = mvc.perform(as(user, request)).andExpect(status().isOk()).andExpect(jsonPath("$.code").value("1000"))
                .andReturn().getResponse();
        return json.readTree(response.getContentAsByteArray()).required("data");
    }

    private JsonNode create(int viewer, String classCode) throws Exception {
        return ok(viewer, postJson(ROOT, Map.of("class_code", classCode, "subject_id", 10)));
    }

    @Test
    void routesRequireStaffAndOnlyActiveLecturersAppearInDirectory() throws Exception {
        for (var req : List.of(get(ROOT), get(ROOT + "/my-classes"), get(ROOT + "/lecturers"), get(ROOT + "/42"),
                get(ROOT + "/42/students"), post(ROOT), post(ROOT + "/42/students"))) {
            mvc.perform(req).andExpect(status().isUnauthorized());
            mvc.perform(as(4, req)).andExpect(status().isForbidden());
        }
        var directory = ok(1, get(ROOT + "/lecturers"));
        assertEquals(2, directory.size());
        assertEquals("GV1", directory.get(0).required("student_lecturer_code").textValue());
        mvc.perform(as(6, get(ROOT))).andExpect(status().isForbidden());
        mvc.perform(as(2, get(ROOT + "/999"))).andExpect(status().isNotFound());
        mvc.perform(as(1, get(ROOT + "/999/students"))).andExpect(status().isNotFound());
        mvc.perform(as(1, postJson(ROOT + "/999/students", Map.of("student_user_ids", List.of(4))))).andExpect(status().isNotFound());
    }

    @Test
    void semesterFiltersCreationAndTeachingRightsUseTheSameAssignments() throws Exception {
        var active = create(1, " 001 ");
        assertEquals("001", active.required("class_code").textValue());
        assertEquals(1, active.required("lecturer_id").intValue());
        assertEquals(21, active.required("semester_id").intValue());
        assertEquals(0, active.required("total_students").intValue());
        assertEquals(active, ok(2, get(ROOT + "/" + active.get("course_class_id"))));
        assertTrue(ok(1, get("/lecturer/subjects/10/topics")).isEmpty());

        var history = Map.of("class_code", "001", "subject_id", 10, "semester_id", 20, "lecturer_id", 2);
        mvc.perform(as(1, postJson(ROOT, history))).andExpect(status().isForbidden());
        var old = ok(3, postJson(ROOT, history));
        assertFalse(old.required("active_semester").booleanValue());
        mvc.perform(as(2, get("/lecturer/subjects/10/topics"))).andExpect(status().isForbidden());
        mvc.perform(as(1, get(ROOT).param("semester_id", "20"))).andExpect(status().isForbidden());
        assertEquals(old, ok(3, get(ROOT).param("semester_id", "20")).get(0));
        assertEquals(active, ok(2, get(ROOT)).get(0));
        assertTrue(ok(2, get(ROOT + "/my-classes")).isEmpty());
        assertEquals(old, ok(2, get(ROOT + "/my-classes").param("include_history", "true")).get(0));
        assertTrue(ok(2, get(ROOT + "/my-classes").param("semester_id", "21").param("include_history", "true")).isEmpty());
        assertEquals(old, ok(2, get(ROOT + "/my-classes").param("semester_id", "20")).get(0));
        mvc.perform(as(2, postJson(ROOT, Map.of("class_code", "001", "subject_id", 10)))).andExpect(status().isConflict());
        mvc.perform(as(3, postJson(ROOT, Map.of("class_code", "002", "subject_id", 10, "lecturer_id", 4)))).andExpect(status().isNotFound());
        db.update("DELETE FROM active_semester");
        assertTrue(ok(1, get(ROOT)).isEmpty());
        mvc.perform(as(1, postJson(ROOT, Map.of("class_code", "002", "subject_id", 10)))).andExpect(status().isBadRequest());
        assertEquals(20, ok(1, postJson(ROOT, Map.of("class_code", "002", "subject_id", 10, "semester_id", 20))).required("semester_id").intValue());
    }

    @Test
    void enrollmentResolvesBothIdentifiersAndKeepsRetriesAndStudentViewsConsistent() throws Exception {
        long classId = create(1, "L01").required("course_class_id").longValue();
        String roster = ROOT + "/" + classId + "/students";
        var input = Map.of("student_codes", List.of(" 001 ", "001", "missing"), "student_user_ids", List.of(4, 5, 5, 999, 2));
        mvc.perform(as(2, postJson(roster, input))).andExpect(status().isForbidden());
        mvc.perform(as(1, postJson(roster, Map.of()))).andExpect(status().isBadRequest());
        var result = ok(1, postJson(roster, input));
        assertEquals(2, result.required("total_enrolled").intValue());
        assertEquals(0, result.required("already_enrolled_count").intValue());
        assertEquals(3, result.required("not_found_count").intValue());
        assertEquals(List.of("missing"), json.convertValue(result.required("not_found_codes"), List.class));
        assertEquals(List.of(999, 2), json.convertValue(result.required("not_found_user_ids"), List.class));
        var before = ok(1, get(roster));
        assertEquals(2, before.size());
        assertEquals("001", before.get(0).required("student_code").textValue());
        assertEquals("2005-10-15", before.get(0).required("date_of_birth").textValue());
        assertEquals("IT", before.get(0).required("school_faculty").textValue());
        assertTrue(before.get(0).required("enrolled_at").isTextual());
        var retry = ok(3, postJson(roster, input));
        assertEquals(0, retry.required("total_enrolled").intValue());
        assertEquals(2, retry.required("already_enrolled_count").intValue());
        assertEquals(before, ok(3, get(roster)));
        assertEquals(2, ok(1, get(ROOT + "/" + classId)).required("total_students").intValue());
        assertTrue(ok(4, get(ENROLLED)).get(0).required("can_propose").booleanValue());
        assertTrue(ok(2, get(ENROLLED)).isEmpty());
        db.update("DELETE FROM active_semester");
        assertFalse(ok(4, get(ENROLLED)).get(0).required("can_propose").booleanValue());
    }

    @Test
    void simultaneousEnrollmentsCountEachStudentOnlyOnce() throws Exception {
        String roster = ROOT + "/" + create(1, "L01").required("course_class_id") + "/students";
        var barrier = new CyclicBarrier(2);
        Callable<JsonNode> enroll = () -> {
            barrier.await(5, TimeUnit.SECONDS);
            return ok(1, postJson(roster, Map.of("student_user_ids", List.of(4, 5))));
        };
        try (var pool = Executors.newFixedThreadPool(2)) {
            var first = pool.submit(enroll);
            var second = pool.submit(enroll);
            var a = first.get(10, TimeUnit.SECONDS);
            var b = second.get(10, TimeUnit.SECONDS);
            assertEquals(2, a.get("total_enrolled").intValue() + b.get("total_enrolled").intValue());
            assertEquals(2, a.get("already_enrolled_count").intValue() + b.get("already_enrolled_count").intValue());
        }
        assertEquals(2, ok(1, get(roster)).size());
    }

    @Test
    void invalidIdInBatchFailsBeforeWritingAnyEnrollment() throws Exception {
        String roster = ROOT + "/" + create(1, "L01").required("course_class_id") + "/students";
        mvc.perform(as(1, postJson(roster, Map.of("student_user_ids", List.of(4, 5.7))))).andExpect(status().isBadRequest());
        mvc.perform(as(1, postJson(roster, Map.of("student_user_ids", List.of(4, -5))))).andExpect(status().isBadRequest());
        assertTrue(ok(1, get(roster)).isEmpty());
        mvc.perform(as(1, postJson(ROOT, Map.of("class_code", "L02", "subject_id", 10.3)))).andExpect(status().isBadRequest());
        mvc.perform(as(1, postJson(ROOT, Map.of("class_code", "L02", "subject_id", 99)))).andExpect(status().isNotFound());
        mvc.perform(as(1, postJson(ROOT, Map.of("class_code", "L02", "subject_id", 10, "semester_id", 99)))).andExpect(status().isNotFound());
        assertEquals(1, ok(1, get(ROOT)).size());
    }
}
