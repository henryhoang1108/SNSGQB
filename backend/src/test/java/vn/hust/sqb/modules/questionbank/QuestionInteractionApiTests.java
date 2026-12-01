package vn.hust.sqb.modules.questionbank;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import vn.hust.sqb.common.security.JwtService;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:practice;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE",
        "spring.flyway.enabled=false", "spring.jpa.hibernate.ddl-auto=none",
        "spring.sql.init.schema-locations=classpath:pre-notifications-h2.sql,classpath:db/migration/V3__notifications_and_activity_feed.sql,classpath:pre-submission-questions-h2.sql,classpath:db/migration/V4__subject_topics.sql,classpath:db/migration/V5__course_classes.sql,classpath:db/migration/V6__submission_sessions.sql,classpath:db/migration/V7__question_review.sql,classpath:db/migration/V8__question_interactions.sql"
})
@AutoConfigureMockMvc
class QuestionInteractionApiTests {
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    @Autowired JwtService jwt;
    @Autowired ObjectMapper json;
    private long session;
    private long question;
    private String collection;
    private String item;
    private final Map<String, Object> selected = Map.of("selected_options", List.of("C", "A"));

    @BeforeEach
    void setup() throws Exception {
        for (String table : List.of("notifications", "submission_sessions", "course_class_students", "course_classes",
                "active_semester", "semesters", "subjects", "users")) db.update("DELETE FROM " + table);
        db.update("""
                INSERT INTO users(id,role,full_name,email) VALUES (1,'LECTURER','Tutor','t@s'),(2,'STUDENT','Author','a@s'),
                (3,'STUDENT','Lan','l@s'),(4,'STUDENT','Minh','m@s'),(5,'STUDENT','An','x@s')
                """);
        db.update("INSERT INTO subjects(id,code,name) VALUES (10,'OS','Systems')");
        db.update("INSERT INTO semesters(id,name) VALUES (20,'20261')");
        db.update("INSERT INTO active_semester(semester_id) VALUES (20)");
        db.update("INSERT INTO course_classes(id,class_code,subject_id,semester_id,lecturer_id) VALUES (30,'OS-A',10,20,1)");
        db.update("INSERT INTO course_class_students(course_class_id,student_id) VALUES (30,2)");
        var options = List.of(Map.of("key","A","text","Alpha","is_correct",true),
                Map.of("key","B","text","Beta","is_correct",false), Map.of("key","C","media_id",8,"is_correct",true));
        var questions = List.of("First","Second","Third").stream().map(title -> Map.of("content",title,"options",options,
                "explanation","Original solution","llm_generated",false,"confidence",3)).toList();
        session = ok(2, body(post("/sessions/propose"), Map.of("title","Set","course_class_id",30,"questions",questions))).get("session_id").asLong();
        question = db.queryForObject("SELECT id FROM questions WHERE session_id=? AND position=0", Long.class, session);
        collection = "/sessions/" + session + "/questions";
        item = "/questions/" + question;
    }

    private ResultActions call(int user, MockHttpServletRequestBuilder request) throws Exception {
        return mvc.perform(request.header("Authorization", "Bearer " + jwt.generate("user"+user, (long)user, user == 1 ? "LECTURER" : "STUDENT")));
    }

    private MockHttpServletRequestBuilder body(MockHttpServletRequestBuilder request, Object value) throws Exception {
        return request.contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(value));
    }

    private JsonNode ok(int user, MockHttpServletRequestBuilder request) throws Exception {
        var response = call(user,request).andExpect(status().is2xxSuccessful()).andExpect(jsonPath("$.code").value("1000")).andReturn();
        return json.readTree(response.getResponse().getContentAsByteArray()).required("data");
    }

    private void publish() throws Exception {
        ok(1,body(post("/lecturer/sessions/approve"), Map.of("question_ids",List.of(question))));
        ok(1,post("/lecturer/sessions/" + session + "/complete-review"));
    }

    @Test
    void sessionVisibilityAndLegacyOwnerListFollowTheSameSessionAcrossReview() throws Exception {
        var draft = ok(2,get(collection));
        assertEquals(3, draft.required("total_questions").asInt());
        assertEquals("Systems", draft.required("subject_name").asText());
        var q = draft.at("/questions/0");
        assertEquals(question, q.required("question_id").asLong());
        assertEquals("First", q.required("content").asText());
        assertEquals("HOMO_SAPIENS", q.required("source").asText());
        assertEquals(8, q.at("/options/2/media_id").asInt());
        assertFalse(q.required("my_interaction").required("answered").asBoolean());
        assertFalse(q.has("hidden_fields"));
        assertFalse(q.at("/options/0").has("is_correct"));
        assertFalse(q.has("explanation"));
        assertFalse(q.has("status"));
        assertFalse(draft.has("author_id"));
        for (String route : List.of(collection,item+"/ratings",item+"/statistics")) {
            mvc.perform(get(route)).andExpect(status().isUnauthorized());
            call(3,get(route)).andExpect(status().isForbidden());
        }
        call(3,body(post(item+"/answer"),selected)).andExpect(status().isForbidden());
        for (int user : List.of(2,3)) {
            call(user,body(post(item+"/rate"),Map.of("rating",2))).andExpect(status().isForbidden());
            call(user,body(put(item+"/report"),Map.of("description","Private"))).andExpect(status().isForbidden());
        }
        var mine = ok(2,get("/sessions/my-submissions").param("status","PENDING").param("subject_id","10").param("limit","1"));
        assertEquals(mine, ok(2,get("/users/2/sessions").param("status","PENDING").param("subject_id","10").param("limit","1")));
        assertTrue(ok(2,get("/users/2/sessions").param("after",String.valueOf(session))).required("contents").isEmpty());
        call(3,get("/users/2/sessions")).andExpect(status().isForbidden());
        call(2,get("/users/2/sessions").param("limit","51")).andExpect(status().isBadRequest());
        ok(1,get("/lecturer/sessions/"+session));
        call(1,get(collection)).andExpect(status().isForbidden());
        assertEquals(draft,ok(2,get(collection)));
        publish();
        db.update("INSERT INTO submission_session_reactions VALUES (?,3,'LOVE')",session);
        var published = ok(3,get(collection));
        assertEquals("LOVE",published.required("my_reaction").asText());
        assertEquals(1,published.required("react_count").asInt());
        assertEquals(draft.required("questions"),published.required("questions"));
        assertTrue(ok(2,get(collection)).required("my_reaction").isNull());
        call(3,get("/sessions/999999/questions")).andExpect(status().isNotFound());
        call(3,get("/questions/900/statistics")).andExpect(status().isNotFound());
        call(3,body(post("/questions/999999/answer"),selected)).andExpect(status().isNotFound());
        db.update("UPDATE users SET is_active=FALSE WHERE id=3");
        call(3,get(collection)).andExpect(status().isForbidden());
    }

    @Test
    void exactSetGradingSavesOriginalSelectionsAndExposesResultsOnlyToTheAnswerer() throws Exception {
        var first = ok(2,get(collection)).at("/questions/0");
        var version = OffsetDateTime.parse(first.required("updated_at").asText());
        var answer = ok(2,body(post(item+"/answer"),Map.of("selected_options",List.of("C","A","C"),
                "question_updated_at",version.withOffsetSameInstant(ZoneOffset.ofHours(7)).toString())));
        assertTrue(answer.required("is_correct").asBoolean());
        assertEquals("A,C",answer.required("correct_answer").asText());
        assertEquals("Original solution",answer.required("explanation").asText());
        var changedOptions = List.of(Map.of("key","A","text","Changed A","is_correct",false),
                Map.of("key","B","text","New answer","is_correct",true));
        ok(1,body(put("/lecturer/questions/"+question), Map.of("options",changedOptions,"explanation","Revised solution")));
        publish();
        var own = ok(2,get(collection)).at("/questions/0");
        assertTrue(own.at("/my_interaction/answered").asBoolean());
        assertFalse(own.at("/options/0/is_correct").booleanValue());
        assertTrue(own.at("/options/1/is_correct").booleanValue());
        var hidden = own.required("hidden_fields");
        assertTrue(hidden.required("was_correct").booleanValue());
        assertTrue(hidden.required("question_updated_since_answer").booleanValue());
        assertEquals("B",hidden.required("correct_answer").asText());
        assertEquals("Revised solution",hidden.required("explanation").asText());
        assertEquals("C",hidden.at("/selected_options/0/key").asText());
        assertTrue(hidden.at("/selected_options/0/text").isNull());
        assertEquals("Alpha",hidden.at("/selected_options/1/text").asText());
        call(2,body(post(item+"/answer"),selected)).andExpect(status().isConflict());
        var other = ok(3,get(collection)).at("/questions/0");
        assertFalse(other.has("hidden_fields"));
        call(3,body(post(item+"/answer"),Map.of("selected_options",List.of("B"),"question_updated_at",version.toString())))
                .andExpect(status().isPreconditionFailed());
        for (var invalid : List.of(Map.of(), Map.of("selected_options",List.of()), Map.of("selected_options",List.of("A","X")),
                Map.of("selected_options",List.of(" ")), Map.of("selected_options",List.of("B"),"question_updated_at",123),
                Map.of("selected_options",List.of("B"),"question_updated_at","bad"))) {
            call(3,body(post(item+"/answer"),invalid)).andExpect(status().isBadRequest());
        }
        assertFalse(ok(3,body(post(item+"/answer"),Map.of("selected_options",List.of("A")))).required("is_correct").booleanValue());
        assertFalse(ok(3,get(collection)).at("/questions/0/hidden_fields/question_updated_since_answer").booleanValue());
        var stats = ok(4,get(item+"/statistics"));
        assertEquals(2,stats.required("total_answer").asInt());
        assertEquals(0.5,stats.required("correct_rate").doubleValue());
        assertEquals(Map.of("A",2,"B",0,"C",1),json.convertValue(stats.required("option_distribution"),Map.class));
        assertTrue(stats.at("/rating_summary/avg_rating").isNull());
        assertEquals(0,stats.at("/rating_summary/total_ratings").intValue());
    }

    @Test
    void feedbackUpdatesIndependentlyAndCursorPagesContainOnlyPublicPeerRatings() throws Exception {
        publish();
        String rate = item+"/rate", report = item+"/report", list = item+"/ratings";
        for (Object value : List.of(-1,5,1.5,"2")) call(3,body(post(rate),Map.of("rating",value))).andExpect(status().isBadRequest());
        call(3,body(post(rate),Map.of("rating",2,"comment",7))).andExpect(status().isBadRequest());
        call(3,body(put(report),Map.of("description",false))).andExpect(status().isBadRequest());
        call(3,body(post(rate),Map.of("rating",2,"comment","x".repeat(501)))).andExpect(status().isBadRequest());
        for (String value : List.of(" ", "x".repeat(501))) call(3,body(put(report),Map.of("description",value))).andExpect(status().isBadRequest());
        ok(3,body(put(report),Map.of("description","first private report")));
        assertTrue(ok(2,get(list)).required("items").isEmpty());
        assertTrue(ok(3,body(put(report),Map.of("description","revised private report"))).isNull());
        var first = ok(3,body(post(rate),Map.of("rating",0,"comment","Initial")));
        assertEquals(0.0,first.required("new_avg_rating").doubleValue());
        assertEquals(1,first.required("new_rating_count").intValue());
        ok(4,body(post(rate),Map.of("rating",1,"comment","From Minh")));
        var updated = ok(3,body(post(rate),Map.of("rating",4,"comment","Revised")));
        assertEquals(2.5,updated.required("new_avg_rating").doubleValue());
        assertEquals(2,updated.required("new_rating_count").intValue());
        ok(5,body(put(report),Map.of("description","report only")));
        String stored = db.queryForObject("SELECT report_description FROM question_feedback WHERE question_id=? AND user_id=3",String.class,question);
        assertEquals("revised private report",stored);
        var own = ok(3,get(collection)).at("/questions/0");
        assertEquals(2,own.required("rating_count").asInt());
        assertTrue(own.at("/my_interaction/reported").asBoolean());
        assertTrue(own.at("/my_interaction/rated").asBoolean());
        assertEquals(4,own.at("/my_interaction/my_rating").intValue());
        assertEquals("Revised",own.at("/my_interaction/rating_comment").asText());
        assertFalse(own.at("/my_interaction/answered").asBoolean());
        assertFalse(own.toString().contains("private report"));
        var page = ok(2,get(list).param("limit","1"));
        assertEquals("Minh",page.at("/items/0/reviewer_name").asText());
        assertEquals(4,page.at("/pagination/after").intValue());
        var next = ok(2,get(list).param("after",page.at("/pagination/after").asText()).param("limit","1"));
        assertEquals(3,next.at("/items/0/user_id").asInt());
        assertEquals("Revised",next.at("/items/0/comment").asText());
        assertTrue(next.at("/pagination/has_prev").asBoolean());
        assertFalse(next.at("/pagination/has_next").asBoolean());
        assertEquals(1,ok(3,get(list)).required("items").size());
        call(2,get(list).param("after","0")).andExpect(status().isBadRequest());
        call(2,get(list).param("limit","51")).andExpect(status().isBadRequest());
        var stats = ok(3,get(item+"/statistics"));
        assertEquals(0,stats.required("total_answer").intValue());
        assertEquals(2.5,stats.at("/rating_summary/avg_rating").doubleValue());
        assertEquals(Map.of("0",0,"1",1,"2",0,"3",0,"4",1),json.convertValue(stats.at("/rating_summary/distribution"),Map.class));
    }

    @Test
    void existingQuestionsWithAnswerKeysOnlyCanBeGradedAndAuthorEditsAdvanceTheVersion() throws Exception {
        db.update("UPDATE questions SET options=? FORMAT JSON,correct_answer='A,C' WHERE id=?",
                "[{\"key\":\"A\",\"text\":\"Alpha\"},{\"key\":\"B\",\"text\":\"Beta\"},{\"key\":\"C\",\"text\":\"Gamma\"}]", question);
        var draft = ok(2,get(collection)).required("questions");
        String oldVersion = draft.get(0).required("updated_at").asText();
        var changes = List.of(Map.of("question_id",question,"content","Author edit"),
                Map.of("question_id",draft.get(1).get("question_id").asLong()),Map.of("question_id",draft.get(2).get("question_id").asLong()));
        ok(2,body(put("/sessions/my-submissions/"+session),Map.of("questions",changes)));
        var edited = ok(2,get(collection)).required("questions");
        assertNotEquals(oldVersion,edited.get(0).required("updated_at").asText());
        assertEquals(draft.get(1).required("updated_at"),edited.get(1).required("updated_at"));
        call(2,body(post(item+"/answer"),Map.of("selected_options",List.of("A"),"question_updated_at",oldVersion)))
                .andExpect(status().isPreconditionFailed());
        assertTrue(ok(2,body(post(item+"/answer"),selected)).required("is_correct").booleanValue());
        publish();
        assertFalse(ok(3,body(post(item+"/answer"),Map.of("selected_options",List.of("A")))).required("is_correct").booleanValue());
        var outcome = ok(2,get(collection)).at("/questions/0");
        assertFalse(outcome.at("/hidden_fields/question_updated_since_answer").booleanValue());
        assertTrue(outcome.at("/options/2/is_correct").booleanValue());
    }

    @Test
    void racingSubmissionsAreGradedOnceAndParallelFeedbackPreservesBothWrites() throws Exception {
        publish();
        Callable<Integer> submit = () -> call(3,body(post(item+"/answer"),selected)).andReturn().getResponse().getStatus();
        assertEquals(List.of(200,409), race(submit, submit));
        var stats = ok(4,get(item+"/statistics"));
        assertEquals(1,stats.required("total_answer").intValue());
        assertEquals(1,stats.at("/option_distribution/A").intValue());
        assertEquals(List.of(200,200), race(
                () -> call(3,body(post(item+"/rate"),Map.of("rating",0))).andReturn().getResponse().getStatus(),
                () -> call(3,body(put(item+"/report"),Map.of("description","Issue"))).andReturn().getResponse().getStatus()));
        var interaction = ok(3,get(collection)).at("/questions/0/my_interaction");
        assertTrue(interaction.required("rated").booleanValue());
        assertTrue(interaction.required("reported").booleanValue());
        assertEquals(0,interaction.required("my_rating").intValue());
        assertEquals(1,ok(4,get(item+"/statistics")).at("/rating_summary/total_ratings").asInt());
    }

    private List<Integer> race(Callable<Integer> first, Callable<Integer> second) throws Exception {
        var ready = new CountDownLatch(2);
        var start = new CountDownLatch(1);
        try (var pool = Executors.newFixedThreadPool(2)) {
            var results = List.of(first, second).stream().map(op -> pool.submit(() -> {
                ready.countDown();
                if (!start.await(5,TimeUnit.SECONDS)) throw new IllegalStateException("Timed out waiting to start");
                return op.call();
            })).toList();
            assertTrue(ready.await(5,TimeUnit.SECONDS));
            start.countDown();
            return List.of(results.getFirst().get(15,TimeUnit.SECONDS),results.getLast().get(15,TimeUnit.SECONDS))
                    .stream().sorted().toList();
        }
    }
}
