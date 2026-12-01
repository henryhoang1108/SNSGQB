package vn.hust.sqb.modules;

import java.util.HashSet;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URI;
import java.util.concurrent.ConcurrentHashMap;
import com.sun.net.httpserver.HttpServer;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import vn.hust.sqb.common.security.JwtService;
import vn.hust.sqb.modules.questionbank.SubmissionMediaCleanup;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:submissions;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE",
        "spring.flyway.enabled=false", "spring.jpa.hibernate.ddl-auto=none",
        "spring.sql.init.schema-locations=classpath:pre-notifications-h2.sql,classpath:db/migration/V3__notifications_and_activity_feed.sql,classpath:pre-submission-questions-h2.sql,classpath:db/migration/V4__subject_topics.sql,classpath:db/migration/V5__course_classes.sql,classpath:db/migration/V6__submission_sessions.sql,classpath:db/migration/V7__question_review.sql,classpath:db/migration/V8__question_interactions.sql"
})
@AutoConfigureMockMvc
class SubmissionApiTests {
    private static final String MINE = "/sessions/my-submissions";
    private static final String CREATE = "/sessions/propose";
    private static final String CATALOG = "/sessions/practice-catalog";
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    @Autowired ObjectMapper json;
    @Autowired JwtService jwt;
    @Autowired SubmissionMediaCleanup cleanup;
    private static HttpServer bucket;
    private static String base;
    private static final Map<String, byte[]> objects = new ConcurrentHashMap<>();

    @DynamicPropertySource
    static void mediaProperties(DynamicPropertyRegistry properties) throws IOException {
        bucket = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        bucket.createContext("/sqb/", request -> {
            try (request) {
                String path = request.getRequestURI().getPath();
                if ("PUT".equals(request.getRequestMethod())) {
                    objects.put(path, request.getRequestBody().readAllBytes());
                    request.getResponseHeaders().add("ETag", "\"0123456789abcdef0123456789abcdef\"");
                    request.sendResponseHeaders(200, -1);
                } else if ("DELETE".equals(request.getRequestMethod())) {
                    objects.remove(path);
                    request.sendResponseHeaders(204, -1);
                } else if (objects.containsKey(path)) {
                    byte[] bytes = objects.get(path);
                    request.getResponseHeaders().add("Content-Type", "image/png");
                    request.sendResponseHeaders(200, bytes.length);
                    request.getResponseBody().write(bytes);
                } else request.sendResponseHeaders(404, -1);
            }
        });
        bucket.start();
        base = "http://127.0.0.1:" + bucket.getAddress().getPort();
        properties.add("app.r2.endpoint", () -> base);
        properties.add("app.r2.public-base-url", () -> base + "/sqb");
        properties.add("app.r2.bucket", () -> "sqb");
        properties.add("app.r2.access-key", () -> "test-access");
        properties.add("app.r2.secret-key", () -> "test-secret");
    }

    @AfterAll
    static void stopBucket() { if (bucket != null) bucket.stop(0); }

    @BeforeEach
    void setup() {
        objects.clear();
        for (String table : List.of("submission_media_objects", "submission_sessions", "course_class_students", "course_classes", "active_semester",
                "semesters", "subject_topics", "subjects", "users")) db.update("DELETE FROM " + table);
        db.update("INSERT INTO users(id, role, full_name, email) VALUES (1,'LECTURER','Tutor','t@s'),(2,'STUDENT','Lan','l@s'),(3,'STUDENT','An','a@s')");
        db.update("INSERT INTO subjects(id, code, name) VALUES (10,'OS','Systems'),(11,'DB','Database')");
        db.update("INSERT INTO semesters(id,name) VALUES (20,'20251'),(21,'20261')");
        db.update("INSERT INTO active_semester(semester_id) VALUES (21)");
        db.update("INSERT INTO course_classes(id,class_code,subject_id,semester_id,lecturer_id) VALUES (30,'A',10,21,1),(31,'B',11,21,1),(32,'C',11,20,1)");
        db.update("INSERT INTO course_class_students(course_class_id,student_id) VALUES (30,2),(30,3),(31,2),(32,2)");
        db.update("INSERT INTO subject_topics(id,subject_id,name,name_key) VALUES (40,10,'Topic','topic'),(41,11,'New','new')");
    }

    private MockHttpServletRequestBuilder as(int user, MockHttpServletRequestBuilder req) {
        return req.header("Authorization", "Bearer " + jwt.generate("user" + user, (long) user, user == 1 ? "LECTURER" : "STUDENT"));
    }

    private MockHttpServletRequestBuilder body(MockHttpServletRequestBuilder req, Object input) throws Exception {
        return req.contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(input));
    }

    private JsonNode success(int user, MockHttpServletRequestBuilder req, int status) throws Exception {
        var res = mvc.perform(as(user, req)).andExpect(status().is(status)).andExpect(jsonPath("$.code").value("1000")).andReturn();
        return json.readTree(res.getResponse().getContentAsByteArray()).required("data");
    }

    private Map<String,Object> question(String text) {
        return Map.of("content", text, "llm_generated", false, "confidence", 3.5, "topic_id", 40,
                "media_urls", List.of("https://example.org/q.png"), "options",
                List.of(Map.of("key","A","text","First","is_correct",true,"media_id",9,"media_url","https://example.org/a.png"),
                        Map.of("key","B","text","Second","is_correct",true)));
    }

    private Map<String,Object> proposal(String title, int classId) {
        return Map.of("title", title, "content", "Notes 70%", "source_url", "https://example.org/doc",
                "course_class_id", classId, "questions", List.of(question("One"), question("Two"), question("Three")));
    }

    private long create(int user, String title) throws Exception {
        var created = success(user, body(post(CREATE), proposal(title, 30)), 201);
        assertEquals("PENDING", created.required("status").textValue());
        assertEquals(3, created.required("question_count").intValue());
        return created.required("session_id").longValue();
    }

    @Test
    void ownerCanEditReorderReplaceAndDeleteQuestionsWithoutDamagingLegacyRows() throws Exception {
        long id = create(2, "My set");
        String path = MINE + "/" + id;
        var detail = success(2, get(path), 200);
        var rows = detail.required("questions");
        assertEquals("OS", detail.required("subject_code").textValue());
        assertEquals("UNCLASSIFIED", rows.get(0).required("difficulty").textValue());
        assertEquals("Topic", rows.get(0).required("topic_name").textValue());
        assertEquals("HOMO_SAPIENS", rows.get(0).required("source").textValue());
        assertTrue(rows.get(0).at("/options/1/is_correct").booleanValue());
        long first = rows.get(0).required("question_id").longValue(), second = rows.get(1).required("question_id").longValue();
        db.update("UPDATE subject_topics SET active=FALSE WHERE id=40");
        var fresh = Map.of("content", "Four", "options", List.of(Map.of("key","A","text","New","is_correct",true)),
                "source","HOMO_SAPIENS","confidence",4);
        var edits = List.of(Map.of("question_id", second, "difficulty", "HARD", "confidence", 0, "source", "LLM"),
                Map.of("question_id", first, "clear_topic", true), fresh);
        success(2, body(put(path), Map.of("title", "Updated", "questions", edits)), 200);
        var updated = success(2, get(path), 200).required("questions");
        assertEquals(second, updated.get(0).required("question_id").longValue());
        assertEquals("HARD", updated.get(0).required("difficulty").textValue());
        assertEquals(0, updated.get(0).required("confidence_score").doubleValue());
        assertEquals("LLM", updated.get(0).required("source").textValue());
        assertEquals("Topic", updated.get(0).required("topic_name").textValue());
        assertEquals(rows.get(1).required("options"), updated.get(0).required("options"));
        assertEquals(rows.get(1).required("image_urls"), updated.get(0).required("image_urls"));
        assertTrue(updated.get(1).required("topic_id").isNull());
        assertNotEquals(rows.get(2).required("question_id"), updated.get(2).required("question_id"));
        assertEquals("https://example.org/doc", db.queryForObject("SELECT source_url FROM submission_sessions WHERE id=?", String.class, id));
        success(2, body(put(path), Map.of("course_class_id",31)), 200);
        var moved = success(2, get(path), 200);
        assertEquals(11, moved.required("subject_id").intValue());
        assertTrue(moved.at("/questions/0/topic_id").isNull());
        assertEquals(3, db.queryForObject("SELECT COUNT(*) FROM questions WHERE subject_id=11 AND proposed_by=2", Integer.class));
        success(2, delete(path), 200);
        mvc.perform(as(2, get(path))).andExpect(status().isNotFound());
        assertEquals(0, db.queryForObject("SELECT COUNT(*) FROM questions WHERE session_id=?", Integer.class, id));
        assertEquals(1, db.queryForObject("SELECT legacy_session_id FROM questions WHERE id=900 AND session_id IS NULL", Integer.class));
    }

    @Test
    void deniedAndInvalidMutationsLeaveTheOriginalSubmissionIntact() throws Exception {
        for (var req : List.of(get(MINE), get(CATALOG), get(MINE+"/1"), put(MINE+"/1"), delete(MINE+"/1"), post(CREATE)))
            mvc.perform(req).andExpect(status().isUnauthorized());
        mvc.perform(as(1, body(post(CREATE), proposal("No enrollment", 30)))).andExpect(status().isForbidden());
        mvc.perform(as(2, body(post(CREATE), proposal("Closed term", 32)))).andExpect(status().isBadRequest());
        mvc.perform(as(2, body(post(CREATE), proposal("Wrong subject for topic", 31)))).andExpect(status().isBadRequest());
        mvc.perform(as(2, body(post(CREATE), Map.of("title","Few","course_class_id",30,"questions",List.of(question("One")))))).andExpect(status().isBadRequest());
        long id = create(2, "Original"), other = create(3, "Private");
        String path = MINE + "/" + id;
        var original = success(2, get(path), 200);
        long first = original.at("/questions/0/question_id").longValue();
        long foreign = success(3, get(MINE + "/" + other), 200).at("/questions/0/question_id").longValue();
        for (var req : List.of(get(path), body(put(path), Map.of("title","Denied")), delete(path)))
            mvc.perform(as(3, req)).andExpect(status().isForbidden());
        for (var bad : List.of(Map.of("question_id", foreign), Map.of("question_id", first),
                Map.of("question_id", original.at("/questions/2/question_id").longValue(), "confidence", 4.1))) {
            var changes = List.of(Map.of("question_id", first, "content","Changed"), Map.of("question_id",original.at("/questions/1/question_id").longValue()), bad);
            mvc.perform(as(2, body(put(path), Map.of("title","Changed", "questions",changes)))).andExpect(status().isBadRequest());
            assertEquals(original, success(2, get(path), 200));
        }
        for (String status : List.of("REVIEWING","RESOLVED")) {
            db.update("UPDATE submission_sessions SET status=? WHERE id=?", status, id);
            mvc.perform(as(2, body(put(path), Map.of()))).andExpect(status().isForbidden());
            mvc.perform(as(2, delete(path))).andExpect(status().isForbidden());
        }
        assertEquals(2, db.queryForObject("SELECT COUNT(*) FROM submission_sessions", Integer.class));
    }

    @Test
    void ownerSearchAndPublicCatalogUseIndependentProjectionsAndCursors() throws Exception {
        long first = create(2, "Set one"), second = create(2, "Set two"), pending = create(2, "Draft"), foreign = create(3, "Private history");
        db.update("UPDATE submission_sessions SET status='RESOLVED', reviewed_by=1, reviewed_at=CURRENT_TIMESTAMP WHERE id IN (?,?)", first, second);
        db.update("UPDATE questions SET status='APPROVED' WHERE session_id=?", second);
        db.update("INSERT INTO submission_session_reactions VALUES (?,2,'LOVE')", second);
        var page = success(2, get(MINE).param("q","70%").param("subject_id","10").param("status","RESOLVED").param("limit","1"), 200);
        assertEquals(second, page.at("/contents/0/session_id").longValue());
        assertEquals(3, page.at("/contents/0/approved_question_count").intValue());
        assertEquals(second, page.at("/pagination/after").longValue());
        assertTrue(page.at("/pagination/has_next").booleanValue());
        var next = success(2, get(MINE).param("q","SYSTEMS").param("after",String.valueOf(second)), 200);
        assertEquals(first, next.at("/contents/0/session_id").longValue());
        assertFalse(next.at("/pagination/has_next").booleanValue());
        assertTrue(next.at("/pagination/has_prev").booleanValue());
        var firstPage = success(2, get(MINE).param("q","Set one").param("after",String.valueOf(foreign)), 200);
        assertFalse(firstPage.at("/pagination/has_prev").booleanValue());
        var mine = success(2, get(MINE), 200);
        assertEquals(3, mine.required("contents").size());
        assertEquals(pending, mine.at("/contents/0/session_id").longValue());
        assertTrue(mine.at("/contents/0/approved_question_count").isNull());
        assertEquals(foreign, success(3, get(MINE), 200).at("/contents/0/session_id").longValue());
        var catalog = success(3, get(CATALOG).param("q","sEt").param("subject_id","10").param("limit","1"), 200);
        var set = catalog.at("/contents/0");
        Set<String> fields = new HashSet<>();
        set.fieldNames().forEachRemaining(fields::add);
        assertEquals(Set.of("session_id","session_code","title","content","subject_name","subject_code","question_counts","created_at",
                "react_count","comment_count","my_reaction"), fields);
        assertEquals(1, set.required("react_count").intValue());
        assertTrue(set.required("my_reaction").isNull());
        assertEquals("LOVE", success(2, get(CATALOG).param("q",set.required("session_code").textValue()),200).at("/contents/0/my_reaction").textValue());
        assertEquals(first, success(3, get(CATALOG).param("after",catalog.at("/pagination/after").asText()),200).at("/contents/0/session_id").longValue());
        assertTrue(success(2, get(CATALOG).param("q","70%"),200).required("contents").isEmpty());
        assertTrue(success(3, get(CATALOG).param("subject_id","11"),200).required("contents").isEmpty());
        for (var req : List.of(get(CATALOG).param("q","a".repeat(121)), get(MINE).param("q","a".repeat(201)),
                get(CATALOG).param("limit","51"), get(MINE).param("after","-1"), get(MINE).param("status","APPROVED")))
            mvc.perform(as(2, req)).andExpect(status().isBadRequest());
    }

    @Test
    void managedImagesAreDeduplicatedAndCleanedOnlyAfterTheirSessionReleasesThem() throws Exception {
        String path = "/sqb/staged/q.png";
        objects.put(path, new byte[]{1, 2, 3});
        var withImage = new HashMap<>(question("Image"));
        withImage.put("media_urls", List.of(base + path));
        withImage.put("options", List.of(Map.of("key","A","media_url",base + path,"is_correct",true)));
        var input = new HashMap<>(proposal("Media",30));
        input.put("questions", List.of(withImage,withImage,withImage));
        long id = success(2, body(post(CREATE), input), 201).required("session_id").longValue();
        var detail = success(2, get(MINE + "/" + id), 200);
        String copy = detail.at("/questions/0/image_urls/0").textValue();
        assertEquals(copy, detail.at("/questions/2/options/0/media_url").textValue());
        assertNotEquals(base + path, copy);
        assertArrayEquals(objects.get(path), objects.get(URI.create(copy).getPath()));
        assertEquals(2, objects.size());

        var expired = new HashMap<>(withImage);
        expired.put("media_urls", List.of(base + "/sqb/staged/expired.png"));
        input.put("questions", List.of(withImage,expired,withImage));
        mvc.perform(as(2, body(post(CREATE), input))).andExpect(status().isNotFound());
        assertEquals(1, db.queryForObject("SELECT COUNT(*) FROM submission_sessions", Integer.class));
        db.update("UPDATE submission_media_objects SET cleanup_after=CURRENT_TIMESTAMP WHERE session_id IS NULL");
        cleanup.removeDetached();
        assertEquals(2, objects.size());
        assertEquals(detail, success(2, get(MINE + "/" + id), 200));
        var replacement = Map.of("key", "A", "text", "Plain text", "is_correct", true);
        var questions = detail.required("questions");
        var edits = new java.util.ArrayList<Map<String, Object>>();
        for (var q : questions) edits.add(Map.of("question_id", q.required("question_id").longValue(),
                "media_urls", List.of(), "options", List.of(replacement)));
        edits.set(2, Map.of("question_id", questions.get(2).required("question_id").longValue()));
        success(2, body(put(MINE + "/" + id), Map.of("questions", edits)), 200);
        cleanup.removeDetached();
        assertTrue(objects.containsKey(URI.create(copy).getPath()));
        input.put("questions", List.of(withImage,withImage,withImage));
        long other = success(2, body(post(CREATE), input), 201).required("session_id").longValue();
        String otherCopy = success(2, get(MINE + "/" + other), 200).at("/questions/0/image_urls/0").textValue();
        assertNotEquals(copy, otherCopy);
        edits.set(2, Map.of("question_id", questions.get(2).required("question_id").longValue(),
                "media_urls", List.of(), "options", List.of(replacement)));
        success(2, body(put(MINE + "/" + id), Map.of("questions", edits)), 200);
        cleanup.removeDetached();
        assertEquals(Set.of(path, URI.create(otherCopy).getPath()), objects.keySet());
        success(2, delete(MINE + "/" + id), 200);
        success(2, delete(MINE + "/" + other), 200);
        cleanup.removeDetached();
        assertEquals(Set.of(path), objects.keySet());
        assertEquals(0, db.queryForObject("SELECT COUNT(*) FROM submission_media_objects", Integer.class));
    }
}
