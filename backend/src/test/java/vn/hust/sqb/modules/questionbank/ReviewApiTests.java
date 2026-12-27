package vn.hust.sqb.modules.questionbank;

import java.util.List;
import java.util.Map;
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
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import vn.hust.sqb.common.security.JwtService;
import vn.hust.sqb.modules.notification.PushMessage;
import vn.hust.sqb.modules.notification.PushTransport;
import org.mockito.ArgumentCaptor;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:review;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE",
        "spring.flyway.enabled=false", "spring.jpa.hibernate.ddl-auto=none",
        "spring.sql.init.schema-locations=classpath:pre-notifications-h2.sql,classpath:pre-device-tokens-h2.sql,classpath:db/migration/V3__notifications_and_activity_feed.sql,classpath:pre-submission-questions-h2.sql,classpath:db/migration/V4__subject_topics.sql,classpath:db/migration/V5__course_classes.sql,classpath:db/migration/V6__submission_sessions.sql,classpath:db/migration/V7__question_review.sql,classpath:db/migration/V8__question_interactions.sql"
})
@AutoConfigureMockMvc
class ReviewApiTests {
    private static final String SESSIONS = "/lecturer/sessions";
    private static final String LIST = SESSIONS + "/reviewable";
    private static final String QUESTIONS = "/lecturer/questions/";
    private static final String MINE = "/sessions/my-submissions/";
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    @Autowired JwtService jwt;
    @Autowired ObjectMapper json;
    @Autowired ReviewDuplicateChecks checks;
    @MockBean PushTransport transport;

    @BeforeEach
    void setup() {
        for (String table : List.of("device_tokens","notifications","submission_sessions","course_class_students","course_classes",
                "active_semester","semesters","subject_topics","subjects","users")) db.update("DELETE FROM " + table);
        db.update("""
                INSERT INTO users(id,role,full_name,email) VALUES (1,'LECTURER','Tutor','t@s'),(2,'STUDENT','Student Lan','s@s'),
                (3,'LECTURER','Other tutor','o@s'),(4,'ADMIN','Admin','a@s')
                """);
        db.update("INSERT INTO subjects(id,code,name) VALUES (10,'OS','Systems'),(11,'DB','Database')");
        db.update("INSERT INTO semesters(id,name) VALUES (20,'20261')");
        db.update("INSERT INTO active_semester(semester_id) VALUES (20)");
        db.update("INSERT INTO course_classes(id,class_code,subject_id,semester_id,lecturer_id) VALUES (30,'OS-A',10,20,1),(31,'OS-B',10,20,3)");
        db.update("INSERT INTO course_class_students(course_class_id,student_id) VALUES (30,2),(31,2)");
        db.update("INSERT INTO subject_topics(id,subject_id,name,name_key) VALUES (40,10,'Scheduling','scheduling'),(41,11,'SQL','sql')");
    }

    private ResultActions call(int viewer, MockHttpServletRequestBuilder request) throws Exception {
        String role = switch (viewer) { case 2 -> "STUDENT"; case 4 -> "ADMIN"; default -> "LECTURER"; };
        return mvc.perform(request.header("Authorization","Bearer " + jwt.generate("user"+viewer,(long)viewer,role)));
    }

    private MockHttpServletRequestBuilder body(MockHttpServletRequestBuilder request, Object input) throws Exception {
        return request.contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(input));
    }

    private JsonNode ok(int viewer, MockHttpServletRequestBuilder request) throws Exception {
        var response = call(viewer,request).andExpect(status().is2xxSuccessful()).andExpect(jsonPath("$.code").value("1000")).andReturn();
        return json.readTree(response.getResponse().getContentAsByteArray()).required("data");
    }

    private long submit(String title, int course) throws Exception {
        var options = List.of(Map.of("key","A","text","A much longer correct answer than any other choice","is_correct",true),
                Map.of("key","B","text","Two","is_correct",false,"media_id",9,"media_url","https://example.org/option.png"),
                Map.of("key","C","text","Three","is_correct",false), Map.of("key","D","text","Four","is_correct",false));
        var questions = List.of("Same question","Same question","A different topic").stream().map(text -> Map.of(
                "content",text,"topic_id",40,"options",options,"explanation","Original solution","llm_generated",true,"confidence",3)).toList();
        return ok(2,body(post("/sessions/propose"),Map.of("title",title,"course_class_id",course,"questions",questions))).required("session_id").longValue();
    }

    private long question(long session, int index) {
        return db.queryForObject("SELECT id FROM questions WHERE session_id=? AND position=?",Long.class,session,index);
    }

    private MockHttpServletRequestBuilder approve(long... ids) throws Exception {
        return body(post(SESSIONS+"/approve"),Map.of("question_ids",ids));
    }

    @Test
    void queueFiltersAndBothCursorDirectionsStayWithinAssignedClasses() throws Exception {
        long a = submit("Alpha",30), b = submit("Beta",30), c = submit("Gamma",30), foreign = submit("Hidden",31);
        long closed = submit("Closed",30);
        ok(1,post(SESSIONS+"/"+closed+"/complete-review"));
        db.update("UPDATE submission_sessions SET created_at=TIMESTAMP '2026-01-01 00:00:00'");
        for (String sort : List.of("created_at","title","id")) {
            boolean title = sort.equals("title");
            var first = ok(1,get(LIST).param("limit","1").param("sort_by",sort).param("q","sYsTeMs").param("course_class_id","30"));
            assertEquals(title ? a : c, first.at("/items/0/session_id").asLong());
            assertTrue(first.at("/items/0/author/full_name").asText().matches("[A-F0-9]{6}"));
            assertFalse(first.toString().contains("Student Lan"));
            var mid = ok(1,get(LIST).param("limit","1").param("sort_by",sort).param("q","OS-A").param("after",first.at("/pagination/after").asText()));
            assertEquals(b, mid.at("/items/0/session_id").asLong());
            assertTrue(mid.at("/pagination/has_prev").asBoolean());
            var last = ok(1,get(LIST).param("limit","1").param("sort_by",sort).param("q","20261").param("after",mid.at("/pagination/after").asText()));
            assertEquals(title ? c : a, last.at("/items/0/session_id").asLong());
            assertFalse(last.at("/pagination/has_next").asBoolean());
            var back = ok(1,get(LIST).param("limit","1").param("sort_by",sort).param("before",last.at("/pagination/before").asText()));
            assertEquals(mid.required("items"),back.required("items"));
        }
        assertEquals(foreign,ok(4,get(LIST).param("q",String.valueOf(foreign))).at("/items/0/session_id").asLong());
        assertTrue(ok(1,get(LIST).param("course_class_id","31")).required("items").isEmpty());
        assertEquals(4,ok(4,get(LIST)).required("items").size());
        for (var request : List.of(get(LIST).param("before","1").param("after","2"),get(LIST).param("limit","51"),get(LIST).param("sort_by","unknown")))
            call(1,request).andExpect(status().isBadRequest());
        mvc.perform(get(LIST)).andExpect(status().isUnauthorized());
        call(2,get(LIST)).andExpect(status().isForbidden());
        call(3,get(SESSIONS+"/"+a)).andExpect(status().isForbidden());
        call(1,get(SESSIONS+"/999999")).andExpect(status().isNotFound());
        assertEquals("PENDING",db.queryForObject("SELECT status FROM submission_sessions WHERE id=?",String.class,a));
        assertEquals("REVIEWING",ok(4,get(SESSIONS+"/"+foreign)).required("session_status").asText());
    }

    @Test
    void editsPreserveOmissionsAndRecordOnlyReviewerFieldsAndDecisionsAreAtomic() throws Exception {
        long session = submit("OS",30), foreign = submit("Foreign",31), first = question(session,0), second = question(session,1);
        String path = SESSIONS+"/"+session;
        var detail = ok(1,get(path));
        var initial = detail.at("/items/0");
        assertEquals("REVIEWING",detail.required("session_status").asText());
        assertTrue(detail.required("quality_warning").isTextual());
        assertTrue(initial.required("quality_warning").isTextual());
        assertFalse(initial.has("source"));
        assertFalse(initial.has("confidence_score"));
        call(2,body(put(MINE+session),Map.of("title","Late edit"))).andExpect(status().isForbidden());
        call(1,approve(first,question(foreign,0))).andExpect(status().isForbidden());
        call(1,approve(first,888888)).andExpect(status().isBadRequest());
        call(1,approve()).andExpect(status().isBadRequest());
        assertEquals(initial,ok(1,get(path)).at("/items/0"));
        call(3,body(put(QUESTIONS+first),Map.of("content","Denied"))).andExpect(status().isForbidden());
        call(1,body(put(QUESTIONS+first),Map.of("topic_id",41))).andExpect(status().isBadRequest());
        call(1,body(put(QUESTIONS+first),Map.of("options",List.of(Map.of("key","A","text","Missing answer","is_correct",false))))).andExpect(status().isBadRequest());
        call(1,body(post(SESSIONS+"/reject"),Map.of("question_ids",List.of(first),"reason","x".repeat(1001)))).andExpect(status().isBadRequest());
        var rejection = Map.of("question_ids",List.of(first,second),"rejection_code","OTHER","reason","Further explanation");
        ok(1,body(post(SESSIONS+"/reject"),rejection));
        db.update("UPDATE subject_topics SET active=FALSE WHERE id=40");
        var edit = ok(1, body(put(QUESTIONS+first),Map.of("content","Edited","difficulty","HARD")));
        assertEquals("REJECTED",edit.required("status").asText());
        var q = ok(1,get(path)).at("/items/0");
        assertEquals("Further explanation",q.required("rejection_reason").asText());
        assertEquals(40,q.required("topic_id").asInt());
        assertEquals(initial.required("options"),q.required("options"));
        assertEquals("Tutor",q.at("/edit_log/actor_name").asText());
        assertEquals("Same question",q.at("/edit_log/before_state/content").asText());
        assertEquals("Edited",q.at("/edit_log/after_state/content").asText());
        assertFalse(q.required("edit_log").toString().contains("confidence"));
        assertEquals("APPROVED",ok(1,body(put(QUESTIONS+first),Map.of("clear_topic",true,"auto_approve",true))).required("status").asText());
        var approved = ok(1,get(path)).at("/items/0");
        assertTrue(approved.required("topic_id").isNull());
        assertTrue(approved.required("rejection_code").isNull());
        assertTrue(approved.at("/edit_log/edit_log_id").asLong() > q.at("/edit_log/edit_log_id").asLong());
        var replacement = List.of(Map.of("key","X","is_correct",true,"media_id",9), Map.of("key","Y","text","Another","is_correct",true));
        ok(1,body(put(QUESTIONS+first),Map.of("auto_approve",false,"options",replacement,"explanation","Both answers")));
        var pending = ok(1,get(path)).at("/items/0");
        assertEquals("PENDING",pending.required("status").asText());
        assertEquals("X,Y",pending.required("correct_answer").asText());
        assertEquals("Both answers",pending.required("explanation").asText());
        assertEquals(0,ok(1,approve(first,second)).required("points_earned").asDouble());
    }

    @Test
    void duplicateWorkerPersistsScopedMatchesAndReviewerCanRequeueFailedPendingQuestions() throws Exception {
        long session = submit("Review",30), bank = submit("Bank",31), foreign = submit("Other proposal",31);
        long first = question(session,0), sibling = question(session,1), bankId = question(bank,0), unapproved = question(foreign,0);
        ok(3,approve(bankId,unapproved));
        ok(3,post(SESSIONS+"/"+bank+"/complete-review"));
        ok(1,get(SESSIONS+"/"+session));
        String matches = SESSIONS+"/"+session+"/questions/"+first+"/duplicate-matches";
        String retry = QUESTIONS+first+"/retry-duplicate-check";
        call(1,post(retry)).andExpect(status().isBadRequest());
        checks.recordFailure(first);
        assertTrue(ok(1,get(SESSIONS+"/"+session)).at("/items/0/can_retry_duplicate_check").asBoolean());
        call(3,post(retry)).andExpect(status().isForbidden());
        ok(1,post(retry));
        assertFalse(ok(1,get(SESSIONS+"/"+session)).at("/items/0/can_retry_duplicate_check").asBoolean());
        new ReviewDuplicateWorker(checks).run();
        var detail = ok(1,get(SESSIONS+"/"+session));
        assertEquals("COMPLETE",detail.at("/items/0/duplicate_check_status").asText());
        var exact = detail.required("duplicate_warnings").findValuesAsText("kind");
        assertTrue(exact.contains("EXACT"));
        var matchList = ok(1,get(matches));
        assertEquals(List.of(String.valueOf(sibling),String.valueOf(bankId)),matchList.findValuesAsText("question_id"));
        assertTrue(matchList.at("/1/options/0/is_correct").asBoolean());
        assertEquals("Original solution",matchList.at("/1/explanation").asText());
        assertEquals(matchList,ok(4,get(matches)));
        call(2,get(matches)).andExpect(status().isForbidden());
        call(3,get(matches)).andExpect(status().isForbidden());
        call(1,get(SESSIONS+"/"+session+"/questions/"+bankId+"/duplicate-matches")).andExpect(status().isNotFound());
        db.update("INSERT INTO question_duplicate_matches(question_id,similar_question_id,scope,kind,tier) VALUES (?,?,'QUESTION_BANK','EXACT','RULE_BASED')",first,unapproved);
        assertEquals(matchList,ok(1,get(matches)));
        assertFalse(ok(1,get(SESSIONS+"/"+session)).required("duplicate_warnings").findValuesAsText("similar_question_id").contains(String.valueOf(unapproved)));
        ok(1,body(put(QUESTIONS+sibling),Map.of("content","New content for sibling")));
        assertTrue(ok(1,get(matches)).isEmpty());
        db.update("UPDATE questions SET duplicate_check_status='NEEDS_REVIEW',duplicate_failures=3 WHERE id=?",first);
        ok(1,approve(first));
        call(1,post(retry)).andExpect(status().isBadRequest());
    }

    @Test
    void savedComparisonsUseLegacyAnswerKeysAndAvailableTextAndImageFeatures() throws Exception {
        long session = submit("Comparisons",30), first = question(session,0), other = question(session,1);
        String path = SESSIONS + "/" + session;
        ok(1,get(path));
        var options = json.readTree(db.queryForObject("SELECT options FROM questions WHERE id=?",String.class,other));
        options.forEach(o -> ((com.fasterxml.jackson.databind.node.ObjectNode)o).remove("is_correct"));
        db.update("UPDATE questions SET correct_answer='B',options=? FORMAT JSON WHERE id=?",options.toString(),other);
        checks.process(first);
        assertEquals("ANSWER_CONFLICT",db.queryForObject("SELECT kind FROM question_duplicate_matches WHERE question_id=? AND similar_question_id=?",String.class,first,other));
        var match = ok(1,get(path+"/questions/"+first+"/duplicate-matches")).get(0);
        assertTrue(match.at("/options/1/is_correct").asBoolean());
        assertFalse(match.at("/options/0/is_correct").asBoolean());

        String stem = "Which scheduling algorithm selects the shortest remaining processing time";
        db.update("UPDATE questions SET content=? WHERE id=?",stem,first);
        db.update("UPDATE questions SET content=? WHERE id=?",stem+"?",other);
        assertEquals("TRIGRAM",recheck(first,other).required("tier").asText());

        db.update("UPDATE questions SET image_urls=? FORMAT JSON,p_hash='0000000000000000' WHERE id=?","[\"https://example.org/a.png\"]",first);
        db.update("UPDATE questions SET content='A different diagram',image_urls=? FORMAT JSON,p_hash='0000000000000003' WHERE id=?","[\"https://example.org/b.png\"]",other);
        var image = recheck(first,other);
        assertEquals("P_HASH",image.required("tier").asText());
        assertEquals(2,image.required("hamming_distance").asInt());
        assertEquals("https://example.org/b.png",image.required("media_url").asText());

        db.update("UPDATE questions SET p_hash=NULL,embedding='[1,0]' WHERE id IN (?,?)",first,other);
        assertEquals("TEXT_EMBEDDING",recheck(first,other).required("tier").asText());
        db.update("UPDATE questions SET embedding=NULL,image_embedding=ARRAY[0.0,1.0] WHERE id IN (?,?)",first,other);
        assertEquals("IMAGE_EMBEDDING",recheck(first,other).required("tier").asText());
    }

    private JsonNode recheck(long source, long other) {
        db.update("UPDATE questions SET duplicate_check_status='PENDING' WHERE id=?",source);
        checks.process(source);
        return json.valueToTree(db.queryForMap("SELECT tier,hamming_distance,media_url FROM question_duplicate_matches WHERE question_id=? AND similar_question_id=?",source,other));
    }

    @Test
    void concurrentFinalizationPaysOncePublishesOnlyApprovedAndLocksEveryWrite() throws Exception {
        long session = submit("Reward",30), first = question(session,0), second = question(session,1);
        String path = SESSIONS+"/"+session, complete = path+"/complete-review";
        ok(1,approve(first,second));
        db.update("INSERT INTO device_tokens(user_id,device_id,fcm_token,platform) VALUES (2,'student-device','student-fcm','IOS')");
        when(transport.available()).thenReturn(true);
        when(transport.send(anyString(), any(PushMessage.class))).thenReturn(PushTransport.Delivery.SENT);
        assertEquals(0,db.queryForObject("SELECT COUNT(*) FROM approved_question_bank",Integer.class));
        assertTrue(ok(2,get("/sessions/practice-catalog")).required("contents").isEmpty());
        assertTrue(ok(2,get("/notifications")).required("items").isEmpty());
        try (var pool = Executors.newFixedThreadPool(2)) {
            var start = new CountDownLatch(1);
            var ready = new CountDownLatch(2);
            java.util.concurrent.Callable<JsonNode> finish = () -> {
                ready.countDown();
                assertTrue(start.await(10,TimeUnit.SECONDS));
                return ok(1,post(complete));
            };
            var a = pool.submit(finish);
            var b = pool.submit(finish);
            assertTrue(ready.await(5,TimeUnit.SECONDS));
            start.countDown();
            assertTrue(a.get(10,TimeUnit.SECONDS).isNull());
            assertTrue(b.get(10,TimeUnit.SECONDS).isNull());
        }
        ok(4,post(complete));
        assertEquals(2,db.queryForObject("SELECT gamification_points FROM users WHERE id=2",Double.class));
        var notifications = ok(2,get("/notifications")).required("items");
        assertEquals(1,notifications.size());
        assertEquals("QUESTION_APPROVED",notifications.at("/0/type").asText());
        ArgumentCaptor<PushMessage> pushed = ArgumentCaptor.forClass(PushMessage.class);
        verify(transport,times(1)).send(eq("student-fcm"),pushed.capture());
        assertEquals("QUESTION_APPROVED",pushed.getValue().data().get("type"));
        assertEquals("SESSION",pushed.getValue().data().get("target_type"));
        assertEquals(String.valueOf(session),pushed.getValue().data().get("target_id"));
        assertTrue(pushed.getValue().body().contains("2 câu hỏi"));
        assertEquals(first,notifications.at("/0/metadata/confirmed_questions/0/question_id").asLong());
        assertEquals(2,notifications.at("/0/metadata/confirmed_questions").size());
        assertEquals(2,db.queryForObject("SELECT COUNT(*) FROM approved_question_bank",Integer.class));
        assertEquals(session,ok(2,get("/sessions/practice-catalog")).at("/contents/0/session_id").asLong());
        var author = ok(2,get(MINE+session));
        assertEquals("Tutor",author.required("reviewed_by_lecturer").asText());
        assertEquals("AUTO_REJECTED_ON_COMPLETION",author.at("/questions/2/rejection_code").asText());
        assertEquals("RESOLVED",ok(1,get(path)).required("session_status").asText());
        assertTrue(ok(1,get(LIST)).required("items").isEmpty());
        for (var req : List.of(approve(first),body(post(SESSIONS+"/reject"),Map.of("question_ids",List.of(second))),
                body(put(QUESTIONS+first),Map.of("content","Too late")),post(QUESTIONS+second+"/retry-duplicate-check")))
            call(1,req).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("SESSION_REVIEW_FINALIZED"));
        long empty = submit("Empty",30);
        db.update("DELETE FROM questions WHERE session_id=?",empty);
        call(1,post(SESSIONS+"/"+empty+"/complete-review")).andExpect(status().isBadRequest());
        long rejected = submit("None approved",30);
        ok(1,post(SESSIONS+"/"+rejected+"/complete-review"));
        assertEquals(1,ok(2,get("/notifications")).required("items").size());
    }
}
