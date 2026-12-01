package vn.hust.sqb.modules;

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
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import vn.hust.sqb.common.security.JwtService;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:notifications;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE",
        "spring.flyway.enabled=false", "spring.jpa.hibernate.ddl-auto=none",
        "spring.sql.init.schema-locations=classpath:pre-notifications-h2.sql,classpath:db/migration/V3__notifications_and_activity_feed.sql"
})
@AutoConfigureMockMvc
class NotificationFeedApiTests {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate db;
    @Autowired JwtService jwt;

    @BeforeEach
    void seedAccounts() {
        for (String table : new String[]{"activity_feed_events", "notifications", "blocks", "friendships", "follows", "users"}) {
            db.update("DELETE FROM " + table);
        }
        for (int id = 1; id <= 7; id++) {
            db.update("INSERT INTO users(id, full_name, role, email, password_hash) VALUES(?, ?, 'STUDENT', ?, 'unused')",
                    id, "User " + id, id + "@example.org");
        }
    }

    private MockHttpServletRequestBuilder authenticated(MockHttpServletRequestBuilder req, long viewer) {
        return req.header("Authorization", "Bearer " + jwt.generate(viewer + "@example.org", viewer, "STUDENT"));
    }

    private JsonNode data(MockHttpServletRequestBuilder req, long viewer) throws Exception {
        var response = mvc.perform(authenticated(req, viewer)).andExpect(status().isOk()).andExpect(jsonPath("$.code").value("1000"))
                .andReturn().getResponse().getContentAsByteArray();
        return json.readTree(response).get("data");
    }

    @Test
    void allRoutesRequireAuthentication() throws Exception {
        for (var req : new MockHttpServletRequestBuilder[]{get("/notifications"), post("/notifications/3/read"),
                post("/notifications/read-all"), get("/settings/push"), put("/settings/push"),
                get("/activity-feeds"), get("/activity-feeds/new-count")}) {
            mvc.perform(req).andExpect(status().isUnauthorized());
        }
    }

    @Test
    void notificationPagesAndReadReceiptsAreScopedAndRetryable() throws Exception {
        db.update("""
                INSERT INTO notifications(id, recipient_id, type, title)
                VALUES (1,1,'MODERATION_NOTICE','First'), (2,2,'REPORT_REVIEWED','Private'), (3,1,'BADGE_REVOKED','Third')
                """);
        db.update("""
                UPDATE notifications SET actor_id=2, target_type='BADGE', target_id=9,
                    metadata=JSON '{"confirmed_questions":[{"question_id":42,"points":2.5}]}' WHERE id=3
                """);
        var page = data(get("/notifications").param("limit", "1"), 1);
        assertEquals(2, page.get("unread_count").intValue());
        assertEquals(3, page.at("/pagination/after").intValue());
        assertEquals(2, page.at("/items/0/actor/user_id").intValue());
        assertEquals(9, page.at("/items/0/target/target_id").intValue());
        assertEquals(42, page.at("/items/0/metadata/confirmed_questions/0/question_id").intValue());
        var last = data(get("/notifications").param("after", "3").param("limit", "1"), 1);
        assertEquals(1, last.at("/items/0/notification_id").intValue());
        assertTrue(last.at("/pagination/has_prev").booleanValue());
        assertFalse(last.at("/pagination/has_next").booleanValue());
        mvc.perform(authenticated(post("/notifications/2/read"), 1)).andExpect(status().isForbidden());
        mvc.perform(authenticated(post("/notifications/999/read"), 1)).andExpect(status().isNotFound());
        var ack = data(post("/notifications/3/read"), 1);
        assertTrue(ack.get("read").booleanValue());
        assertEquals(1, ack.get("unread_count").intValue());
        assertEquals(ack, data(post("/notifications/3/read"), 1));
        assertTrue(data(post("/notifications/read-all"), 1).isNull());
        assertEquals(0, data(get("/notifications"), 1).get("unread_count").intValue());
        assertEquals(1, data(get("/notifications"), 2).get("unread_count").intValue());
    }

    @Test
    void settingsAreMergedPersistedAndValidatedPerUser() throws Exception {
        var defaults = data(get("/settings/push"), 1);
        assertEquals(4, defaults.get("categories").size());
        var request = put("/settings/push").contentType(MediaType.APPLICATION_JSON).content("""
                {"sound_enabled":false,"categories":{"SOCIAL":{"enabled":false}},"quiet_hours":{"enabled":true,"start_time":"23:30"}}
                """);
        var saved = data(request, 1);
        assertFalse(saved.get("sound_enabled").booleanValue());
        assertFalse(saved.at("/categories/SOCIAL/enabled").booleanValue());
        assertEquals(defaults.at("/categories/SOCIAL/description"), saved.at("/categories/SOCIAL/description"));
        assertEquals("23:30", saved.at("/quiet_hours/start_time").textValue());
        assertEquals(defaults.at("/quiet_hours/end_time"), saved.at("/quiet_hours/end_time"));
        assertEquals(saved, data(get("/settings/push"), 1));
        assertEquals(defaults, data(get("/settings/push"), 2));
        for (String body : new String[]{"{\"quiet_hours\":{\"end_time\":\"25:99\"}}",
                "{\"categories\":{\"UNKNOWN\":{\"enabled\":false}}}", "{\"categories\":{\"SOCIAL\":null}}"}) {
            mvc.perform(authenticated(put("/settings/push").contentType(MediaType.APPLICATION_JSON).content(body), 1))
                    .andExpect(status().isBadRequest());
        }
        assertEquals(saved, data(get("/settings/push"), 1));
    }

    @Test
    void feedPageAndCountApplyTheSameAudienceAndExclusiveTimeBoundary() throws Exception {
        db.update("INSERT INTO friendships VALUES(2,1,'ACCEPTED'),(1,4,'PENDING'),(1,5,'ACCEPTED')");
        db.update("INSERT INTO follows VALUES(1,3),(1,5),(1,6),(7,1)");
        db.update("INSERT INTO blocks VALUES(5,1),(1,6)");
        for (int actor = 1; actor <= 7; actor++) {
            db.update("""
                    INSERT INTO activity_feed_events(id, actor_id, target_type, target_id, action_type, visibility, content, created_at)
                    VALUES (?, ?, 'POST', ?, 'CREATED_POST', ?, JSON '{"title":"Activity"}', '2025-01-01 00:00:01+00')
                    """, actor, actor, actor + 100, actor == 1 ? "ONLY_ME" : actor == 2 ? "FRIENDS" : "PUBLIC");
        }
        db.update("""
                INSERT INTO activity_feed_events(id, actor_id, target_type, target_id, action_type, visibility, content, created_at)
                VALUES(8,3,'POST',20,'CREATED_POST','FRIENDS',JSON '{}','2025-01-01 00:00:01+00'),
                      (9,2,'POST',21,'CREATED_POST','ONLY_ME',JSON '{}','2025-01-01 00:00:01+00')
                """);
        var first = data(get("/activity-feeds").param("limit", "2"), 1);
        assertEquals(3, first.at("/items/0/feed_id").intValue());
        assertEquals(103, first.at("/items/0/target_id").intValue());
        assertEquals(3, first.at("/items/0/actor/user_id").intValue());
        assertEquals("STUDENT", first.at("/items/0/actor/role").textValue());
        assertEquals("Activity", first.at("/items/0/content/title").textValue());
        assertEquals(2, first.at("/pagination/after").intValue());
        var last = data(get("/activity-feeds").param("after", "2"), 1);
        assertEquals(1, last.get("items").size());
        assertTrue(last.at("/pagination/has_prev").booleanValue());
        assertTrue(last.at("/pagination/after").isNull());
        for (String since : new String[]{"1735689600000", "2025-01-01T00:00:00Z"}) {
            assertEquals(3, data(get("/activity-feeds/new-count").param("since", since), 1).get("new_count").intValue());
        }
        assertEquals(0, data(get("/activity-feeds/new-count").param("since", "1735689601000"), 1).get("new_count").intValue());
        db.update("INSERT INTO blocks VALUES(2,1)");
        assertEquals(2, data(get("/activity-feeds/new-count").param("since", "0"), 1).get("new_count").intValue());
        assertEquals(2, data(get("/activity-feeds"), 1).get("items").size());
    }

    @Test
    void invalidParametersAndMissingBaseline() throws Exception {
        assertEquals(0, data(get("/activity-feeds/new-count"), 1).get("new_count").intValue());
        for (var req : new MockHttpServletRequestBuilder[]{get("/activity-feeds/new-count").param("since", "bad"),
                get("/activity-feeds").param("after", "-1"), get("/notifications").param("limit", "51")}) {
            mvc.perform(authenticated(req, 1)).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").isString());
        }
    }
}
