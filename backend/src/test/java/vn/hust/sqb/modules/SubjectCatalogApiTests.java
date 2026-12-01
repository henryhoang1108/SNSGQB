package vn.hust.sqb.modules;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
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
        "spring.datasource.url=jdbc:h2:mem:subjectCatalog;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE",
        "spring.flyway.enabled=false", "spring.jpa.hibernate.ddl-auto=none",
        "spring.sql.init.schema-locations=classpath:pre-notifications-h2.sql,classpath:db/migration/V3__notifications_and_activity_feed.sql,classpath:pre-subjects-h2.sql,classpath:db/migration/V4__subject_topics.sql,classpath:db/migration/V5__course_classes.sql"
})
@AutoConfigureMockMvc
class SubjectCatalogApiTests {
    private static final String PUBLIC = "/subjects/11/topics";
    private static final String MANAGED = "/lecturer" + PUBLIC;
    private static final String OTHER = "/lecturer/subjects/12/topics";
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate db;
    @Autowired JwtService jwt;

    @BeforeEach
    void setup() {
        for (String table : new String[]{"questions", "subject_topics", "subject_lecturers", "subjects", "users"}) {
            db.update("DELETE FROM " + table);
        }
        db.update("INSERT INTO users(id, role) VALUES (1, 'STUDENT'), (2, 'LECTURER'), (3, 'ADMIN')");
        db.update("INSERT INTO subjects(id, code, name) VALUES (11, 'CS1', 'Systems'), (12, 'CS2', 'Algorithms')");
        db.update("INSERT INTO subject_lecturers(subject_id, lecturer_id) VALUES (11, 2)");
    }

    private MockHttpServletRequestBuilder as(int user, MockHttpServletRequestBuilder req) {
        String role = switch (user) {
            case 1 -> "STUDENT";
            case 2 -> "LECTURER";
            case 3 -> "ADMIN";
            default -> throw new IllegalArgumentException();
        };
        return req.header("Authorization", "Bearer " + jwt.generate(user + "@example.org", (long) user, role));
    }

    private MockHttpServletRequestBuilder body(MockHttpServletRequestBuilder req, String content) {
        return req.contentType(MediaType.APPLICATION_JSON).content(content);
    }

    private JsonNode success(int user, MockHttpServletRequestBuilder req) throws Exception {
        var bytes = mvc.perform(as(user, req)).andExpect(status().isOk()).andExpect(jsonPath("$.code").value("1000"))
                .andReturn().getResponse().getContentAsByteArray();
        return json.readTree(bytes).required("data");
    }

    @Test
    void routesEnforceAuthenticationAndTeachingAssignments() throws Exception {
        for (var req : new MockHttpServletRequestBuilder[]{get("/subjects"), get(PUBLIC), get(MANAGED),
                post(MANAGED), put(MANAGED + "/1")}) {
            mvc.perform(req).andExpect(status().isUnauthorized());
        }
        for (int user : new int[]{1, 2}) {
            String path = user == 1 ? MANAGED : OTHER;
            mvc.perform(as(user, get(path))).andExpect(status().isForbidden());
            mvc.perform(as(user, body(post(path), "{\"name\":\"X\"}"))).andExpect(status().isForbidden());
            mvc.perform(as(user, body(put(path + "/1"), "{\"name\":\"X\",\"version\":0}"))).andExpect(status().isForbidden());
        }
        for (int user : new int[]{1, 2, 3}) {
            var subjects = success(user, get("/subjects"));
            assertEquals(12, subjects.get(0).required("subject_id").intValue());
            assertEquals("CS1", subjects.get(1).required("code").textValue());
            assertTrue(success(user, get(PUBLIC)).isEmpty());
        }
        assertTrue(success(2, get(MANAGED)).isEmpty());
        assertTrue(success(3, get(OTHER)).isEmpty());
        mvc.perform(as(1, get("/subjects/999/topics"))).andExpect(status().isNotFound());
    }

    @Test
    void catalogsRespectStatusAndSubjectAndValidateTopicNames() throws Exception {
        var beta = success(2, body(post(MANAGED), "{\"name\":\" Beta \"}"));
        assertTrue(beta.required("active").booleanValue());
        success(3, body(post(MANAGED), "{\"name\":\"alpha\",\"active\":false}"));
        success(3, body(post(OTHER), "{\"name\":\"BETA\"}"));
        var managed = success(2, get(MANAGED));
        assertEquals("alpha", managed.get(0).required("name").textValue());
        assertEquals(2, managed.size());
        var visible = success(1, get(PUBLIC));
        assertEquals(1, visible.size());
        assertEquals("Beta", visible.get(0).required("name").textValue());
        assertFalse(visible.get(0).has("version"));
        mvc.perform(as(2, body(post(MANAGED), "{\"name\":\"ALPHA\"}"))).andExpect(status().isConflict());
        String id = beta.required("id").asText();
        mvc.perform(as(2, body(put(MANAGED + "/" + id), "{\"name\":\"alpha\",\"version\":0}"))).andExpect(status().isConflict());
        mvc.perform(as(3, body(put(OTHER + "/" + id), "{\"name\":\"Other\",\"version\":0}"))).andExpect(status().isNotFound());
        mvc.perform(as(2, body(put(MANAGED + "/" + id), "{\"name\":\"Beta\"}"))).andExpect(status().isBadRequest());
        for (String name : new String[]{" ", "x".repeat(101)}) {
            mvc.perform(as(2, body(post(MANAGED), "{\"name\":\"" + name + "\"}"))).andExpect(status().isBadRequest());
        }
    }

    @Test
    void staleUpdatesReturnCurrentVersionAndRetirementPreservesExistingQuestions() throws Exception {
        var created = success(2, body(post(MANAGED), "{\"name\":\"Memory\"}"));
        long id = created.required("id").longValue();
        long version = created.required("version").longValue();
        db.update("INSERT INTO questions(id, subject_id, topic_id) VALUES (42, 11, ?)", id);
        String item = MANAGED + "/" + id;
        var retired = success(2, body(put(item), "{\"name\":\"Memory\",\"active\":false,\"version\":" + version + "}"));
        assertTrue(success(1, get(PUBLIC)).isEmpty());
        assertEquals(id, db.queryForObject("SELECT topic_id FROM questions WHERE id=42", Long.class));
        mvc.perform(as(3, body(put(item), "{\"name\":\"Stale\",\"version\":" + version + "}")))
                .andExpect(status().isPreconditionFailed()).andExpect(jsonPath("$.data.name").value("Memory"))
                .andExpect(jsonPath("$.data.version").value(retired.required("version").intValue()));
        var renamed = success(3, body(put(item), "{\"name\":\"Paging\",\"version\":" + retired.get("version") + "}"));
        assertFalse(renamed.required("active").booleanValue());
        success(3, body(put(item), "{\"name\":\"Paging\",\"active\":true,\"version\":" + renamed.get("version") + "}"));
        assertEquals("Paging", success(1, get(PUBLIC)).get(0).required("name").textValue());
    }

    @Test
    void simultaneousUpdatesBasedOnOneVersionHaveOneWinner() throws Exception {
        var topic = success(2, body(post(MANAGED), "{\"name\":\"Paging\"}"));
        var path = MANAGED + "/" + topic.required("id");
        var start = new CyclicBarrier(2);
        Callable<Integer> edit = () -> {
            var request = body(put(path), "{\"name\":\"Pages\",\"version\":" + topic.required("version") + "}");
            start.await(5, TimeUnit.SECONDS);
            return mvc.perform(as(2, request)).andReturn().getResponse().getStatus();
        };
        try (var pool = Executors.newFixedThreadPool(2)) {
            var first = pool.submit(edit);
            var second = pool.submit(edit);
            var statuses = List.of(first.get(10, TimeUnit.SECONDS), second.get(10, TimeUnit.SECONDS));
            assertTrue(statuses.contains(200) && statuses.contains(412), statuses.toString());
        }
        assertEquals(topic.get("version").longValue() + 1, success(2, get(MANAGED)).get(0).required("version").longValue());
    }
}
