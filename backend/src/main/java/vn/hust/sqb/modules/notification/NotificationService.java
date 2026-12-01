package vn.hust.sqb.modules.notification;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Objects;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import vn.hust.sqb.common.exception.BusinessException;
import vn.hust.sqb.common.pagination.CursorPage;
import vn.hust.sqb.common.response.ApiCode;
import vn.hust.sqb.modules.user.PublicActor;
import vn.hust.sqb.modules.user.User;
import vn.hust.sqb.modules.user.UserRepository;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class NotificationService {
    private final JdbcClient db;
    private final ObjectMapper json;
    private final UserRepository users;

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public NotificationItem.Page list(long viewer, Long after, int limit) {
        CursorPage.validate(after, limit);
        UserRepository.requireActive(users.findById(viewer));
        var rows = db.sql("""
                SELECT n.*, u.full_name, u.avatar_url, u.frame_url FROM notifications n
                LEFT JOIN users u ON u.id = n.actor_id WHERE n.recipient_id = :viewer
                """ + (after == null ? "" : " AND n.id < :after") + " ORDER BY n.id DESC LIMIT :size")
                .param("viewer", viewer).param("after", after).param("size", limit + 1).query(this::item).list();
        boolean hasPrev = after != null && !rows.isEmpty() && db.sql("""
                SELECT EXISTS (SELECT 1 FROM notifications WHERE recipient_id = :viewer AND id >= :after)
                """).param("viewer", viewer).param("after", after).query(Boolean.class).single();
        var page = CursorPage.fromWindow(rows, limit, hasPrev, NotificationItem::notificationId);
        return new NotificationItem.Page(page.items(), page.pagination(), unreadCount(viewer));
    }

    private NotificationItem item(ResultSet row, int index) throws SQLException {
        String type = row.getString("target_type");
        Long targetId = row.getObject("target_id", Long.class);
        String url = row.getString("target_url");
        var target = type == null && targetId == null && url == null ? null : new NotificationItem.Target(type, targetId, url);
        String metadata = row.getString("metadata");
        var readAt = row.getTimestamp("read_at");
        try {
            return new NotificationItem(row.getLong("id"), row.getString("type"), row.getString("title"),
                    row.getString("body"), row.getString("icon_url"), readAt == null ? null : readAt.toInstant(),
                    row.getTimestamp("created_at").toInstant(), target, PublicActor.fromRow(row),
                    metadata == null ? null : json.readValue(metadata, NotificationItem.Metadata.class));
        } catch (JsonProcessingException ex) {
            throw new SQLException("Invalid notification metadata", ex);
        }
    }

    private int unreadCount(long viewer) {
        return db.sql("SELECT count(*) FROM notifications WHERE recipient_id = :viewer AND read_at IS NULL")
                .param("viewer", viewer).query(Integer.class).single();
    }

    @Transactional
    public NotificationItem.ReadResult markRead(long viewer, long id) {
        UserRepository.requireActive(users.findById(viewer));
        record Receipt(long recipientId, Timestamp readAt) {}
        var receipt = db.sql("SELECT recipient_id, read_at FROM notifications WHERE id = :id FOR UPDATE")
                .param("id", id).query((row, index) -> new Receipt(row.getLong("recipient_id"), row.getTimestamp("read_at")))
                .optional().orElseThrow(() -> new BusinessException(ApiCode.RESOURCE_NOT_FOUND));
        if (receipt.recipientId() != viewer) throw new BusinessException(ApiCode.ACCESS_DENIED);
        Instant readAt;
        if (receipt.readAt() == null) {
            readAt = Instant.now().truncatedTo(ChronoUnit.MICROS);
            db.sql("UPDATE notifications SET read_at = :now WHERE id = :id AND recipient_id = :viewer")
                    .param("now", Timestamp.from(readAt)).param("id", id).param("viewer", viewer).update();
        } else {
            readAt = receipt.readAt().toInstant();
        }
        return new NotificationItem.ReadResult(id, readAt, unreadCount(viewer), true);
    }

    @Transactional
    public void markAllRead(long viewer) {
        UserRepository.requireActive(users.findById(viewer));
        db.sql("UPDATE notifications SET read_at = CURRENT_TIMESTAMP WHERE recipient_id = :viewer AND read_at IS NULL")
                .param("viewer", viewer).update();
    }

    public PushSettings settings(long viewer) {
        User user = UserRepository.requireActive(users.findById(viewer));
        return Objects.requireNonNullElse(user.getPushSettings(), PushSettings.DEFAULTS);
    }

    @Transactional
    public PushSettings updateSettings(long viewer, PushSettings updates) {
        User user = UserRepository.requireActive(users.findLockedById(viewer));
        var settings = Objects.requireNonNullElse(user.getPushSettings(), PushSettings.DEFAULTS).withUpdates(updates);
        user.setPushSettings(settings);
        return settings;
    }
}
