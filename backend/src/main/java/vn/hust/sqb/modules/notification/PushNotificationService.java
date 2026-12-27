package vn.hust.sqb.modules.notification;

import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.time.format.DateTimeParseException;
import java.util.LinkedHashSet;
import java.util.Objects;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class PushNotificationService {
    private static final Logger log = LoggerFactory.getLogger(PushNotificationService.class);

    private final JdbcClient db;
    private final ObjectMapper json;
    private final PushTransport transport;

    public void notifyUser(NotificationPushEvent event) {
        if (event == null || !transport.available()) return;
        record Recipient(String settings, String timezone) {}
        var recipient = db.sql("""
                SELECT push_settings, timezone FROM users WHERE id = :id AND is_active = TRUE
                """).param("id", event.recipientId())
                .query((rs, index) -> new Recipient(rs.getString("push_settings"), rs.getString("timezone")))
                .optional().orElse(null);
        if (recipient == null) return;
        PushSettings settings = parse(recipient.settings());
        if (!allows(settings, event.category(), recipient.timezone(),
                LocalTime.now(zone(recipient.timezone())))) return;
        var tokens = db.sql("""
                SELECT fcm_token FROM device_tokens
                WHERE user_id = :id AND is_active = TRUE AND fcm_token IS NOT NULL AND fcm_token <> ''
                """).param("id", event.recipientId()).query(String.class).list();
        if (tokens.isEmpty()) return;
        var message = new PushMessage(event.title(), event.body(), event.data());
        for (String token : new LinkedHashSet<>(tokens)) {
            PushTransport.Delivery delivery = transport.send(token, message);
            if (delivery == PushTransport.Delivery.INVALID_TOKEN) {
                db.sql("UPDATE device_tokens SET fcm_token = NULL WHERE fcm_token = :token")
                        .param("token", token).update();
            }
        }
    }

    PushSettings parse(String raw) {
        if (raw == null || raw.isBlank()) return PushSettings.DEFAULTS;
        try {
            return Objects.requireNonNullElse(json.readValue(raw, PushSettings.class), PushSettings.DEFAULTS);
        } catch (Exception ex) {
            log.warn("Ignoring invalid push_settings JSON for a user.");
            return PushSettings.DEFAULTS;
        }
    }

    static boolean allows(PushSettings settings, PushSettings.Category category, String timezone, LocalTime now) {
        if (settings == null) return true;
        if (Boolean.FALSE.equals(settings.pushEnabled())) return false;
        if (category != null && settings.categories() != null) {
            var setting = settings.categories().get(category);
            if (setting != null && Boolean.FALSE.equals(setting.enabled())) return false;
        }
        var quiet = settings.quietHours();
        if (quiet != null && Boolean.TRUE.equals(quiet.enabled())
                && quiet.startTime() != null && quiet.endTime() != null) {
            try {
                LocalTime start = LocalTime.parse(quiet.startTime());
                LocalTime end = LocalTime.parse(quiet.endTime());
                if (inQuietHours(now, start, end)) return false;
            } catch (DateTimeParseException ex) {
                log.debug("Ignoring malformed push quiet hours.");
            }
        }
        return true;
    }

    private static boolean inQuietHours(LocalTime now, LocalTime start, LocalTime end) {
        if (start.equals(end)) return false;
        return start.isBefore(end)
                ? !now.isBefore(start) && now.isBefore(end)
                : !now.isBefore(start) || now.isBefore(end);
    }

    private static ZoneId zone(String timezone) {
        if (timezone == null || timezone.isBlank()) return ZoneOffset.UTC;
        try {
            return ZoneId.of(timezone);
        } catch (Exception ex) {
            return ZoneOffset.UTC;
        }
    }
}
