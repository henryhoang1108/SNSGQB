package vn.hust.sqb.modules.notification;

import java.time.LocalTime;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.JdbcTemplate;
import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:push;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE",
        "spring.flyway.enabled=false", "spring.jpa.hibernate.ddl-auto=none",
        "spring.sql.init.schema-locations=classpath:pre-notifications-h2.sql,classpath:pre-device-tokens-h2.sql,classpath:db/migration/V3__notifications_and_activity_feed.sql"
})
class NotificationPushTests {
    @Autowired PushNotificationService push;
    @Autowired JdbcTemplate db;
    @Autowired RecordingTransport transport;

    @BeforeEach
    void setup() {
        transport.sent.clear();
        transport.messages.clear();
        transport.invalidToken = null;
        transport.available = true;
        for (String table : List.of("device_tokens", "notifications", "activity_feed_events", "blocks", "friendships", "follows", "users")) {
            db.update("DELETE FROM " + table);
        }
        for (int id = 1; id <= 4; id++) {
            db.update("INSERT INTO users(id, full_name, role, email, password_hash, timezone) VALUES(?,?,?,?,?,?)",
                    id, "User " + id, "STUDENT", id + "@example.org", "unused", "Asia/Ho_Chi_Minh");
        }
    }

    @Test
    void sendsOnlyToActiveRegisteredTokensAndClearsInvalidTokens() {
        db.update("""
                INSERT INTO device_tokens(user_id, device_id, fcm_token, platform, is_active) VALUES
                (1,'d1','tok-a','ANDROID',TRUE),(1,'d2','tok-b','IOS',TRUE),
                (1,'d3','tok-c','ANDROID',FALSE),(1,'d4',NULL,'ANDROID',TRUE)
                """);
        transport.invalidToken = "tok-b";
        push.notifyUser(new NotificationPushEvent(1, PushSettings.Category.ACADEMIC,
                "Câu hỏi đã được duyệt", "2 câu hỏi", Map.of("type", "QUESTION_APPROVED")));
        assertEquals(List.of("tok-a"), transport.sent);
        assertEquals("QUESTION_APPROVED", transport.messages.get(0).data().get("type"));
        assertEquals("tok-a", db.queryForObject("SELECT fcm_token FROM device_tokens WHERE device_id='d1'", String.class));
        assertNull(db.queryForObject("SELECT fcm_token FROM device_tokens WHERE device_id='d2'", String.class));
        assertEquals("tok-c", db.queryForObject("SELECT fcm_token FROM device_tokens WHERE device_id='d3'", String.class));
    }

    @Test
    void respectsAccountSwitchCategoryAndQuietHours() {
        var disabled = new PushSettings(false, Map.of(), null, true, true);
        assertFalse(PushNotificationService.allows(disabled, PushSettings.Category.ACADEMIC, "UTC", LocalTime.NOON));
        var categoryOff = new PushSettings(true, Map.of(PushSettings.Category.ACADEMIC,
                new PushSettings.CategorySetting(false, null)), null, true, true);
        assertFalse(PushNotificationService.allows(categoryOff, PushSettings.Category.ACADEMIC, "UTC", LocalTime.NOON));
        assertTrue(PushNotificationService.allows(categoryOff, PushSettings.Category.SOCIAL, "UTC", LocalTime.NOON));
        var quiet = new PushSettings(true, Map.of(), new PushSettings.QuietHours(true, "22:00", "07:00"), true, true);
        assertFalse(PushNotificationService.allows(quiet, PushSettings.Category.ACADEMIC, "UTC", LocalTime.of(23, 0)));
        assertFalse(PushNotificationService.allows(quiet, PushSettings.Category.ACADEMIC, "UTC", LocalTime.of(6, 59)));
        assertTrue(PushNotificationService.allows(quiet, PushSettings.Category.ACADEMIC, "UTC", LocalTime.of(7, 0)));
        assertTrue(PushNotificationService.allows(quiet, PushSettings.Category.ACADEMIC, "UTC", LocalTime.of(12, 0)));
    }

    @Test
    void storedSettingsCanDisablePushAndMissingTokensAreSkipped() {
        db.update("UPDATE users SET push_settings=? FORMAT JSON WHERE id=2", "{\"push_enabled\":false}");
        db.update("""
                INSERT INTO device_tokens(user_id, device_id, fcm_token, platform) VALUES
                (2,'d2','tok-2','IOS'),(3,'d3','tok-3','ANDROID')
                """);
        push.notifyUser(new NotificationPushEvent(2, PushSettings.Category.ACADEMIC, "T", "B", Map.of()));
        assertTrue(transport.sent.isEmpty());
        push.notifyUser(new NotificationPushEvent(3, PushSettings.Category.ACADEMIC, "T", "B", Map.of()));
        assertEquals(List.of("tok-3"), transport.sent);
        push.notifyUser(new NotificationPushEvent(4, PushSettings.Category.ACADEMIC, "T", "B", Map.of()));
        assertEquals(1, transport.sent.size());
    }

    @Test
    void skipsWhenTransportIsUnavailable() {
        transport.available = false;
        db.update("INSERT INTO device_tokens(user_id, device_id, fcm_token, platform) VALUES (1,'d1','tok-a','ANDROID')");
        push.notifyUser(new NotificationPushEvent(1, PushSettings.Category.ACADEMIC, "T", "B", Map.of()));
        assertTrue(transport.sent.isEmpty());
    }

    static class RecordingTransport implements PushTransport {
        final List<String> sent = new CopyOnWriteArrayList<>();
        final List<PushMessage> messages = new CopyOnWriteArrayList<>();
        volatile boolean available = true;
        volatile String invalidToken;

        @Override
        public boolean available() {
            return available;
        }

        @Override
        public Delivery send(String token, PushMessage message) {
            if (token.equals(invalidToken)) return Delivery.INVALID_TOKEN;
            sent.add(token);
            messages.add(message);
            return Delivery.SENT;
        }
    }

    @TestConfiguration
    static class Config {
        @Bean
        @Primary
        RecordingTransport recordingTransport() {
            return new RecordingTransport();
        }
    }
}
