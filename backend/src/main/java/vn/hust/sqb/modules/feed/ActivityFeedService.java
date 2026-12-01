package vn.hust.sqb.modules.feed;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.DateTimeException;
import java.time.Instant;
import java.util.Map;
import com.fasterxml.jackson.annotation.JsonUnwrapped;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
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
import vn.hust.sqb.modules.user.UserRepository;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ActivityFeedService {
    public record Author(@JsonUnwrapped PublicActor account, String role) {}
    public record Item(long feedId, String targetType, long targetId, String actionType, Author actor,
                       Map<String, Object> content, Instant createdAt, int weight) {}
    public record NewCount(int newCount) {}

    // All feed reads, including the badge count, use the viewer's current relationships.
    private static final String VISIBLE = """
             FROM activity_feed_events e JOIN users u ON u.id = e.actor_id
             WHERE u.is_active AND u.is_verified
               AND NOT EXISTS (SELECT 1 FROM blocks b
                   WHERE (b.blocker_id = :viewer AND b.blocked_id = e.actor_id)
                      OR (b.blocker_id = e.actor_id AND b.blocked_id = :viewer))
               AND (e.actor_id = :viewer
                    OR (e.visibility IN ('PUBLIC', 'FRIENDS') AND EXISTS (SELECT 1 FROM friendships f
                        WHERE f.status = 'ACCEPTED' AND ((f.requester_id = :viewer AND f.addressee_id = e.actor_id)
                            OR (f.requester_id = e.actor_id AND f.addressee_id = :viewer))))
                    OR (e.visibility = 'PUBLIC' AND EXISTS (SELECT 1 FROM follows f
                        WHERE f.follower_id = :viewer AND f.followed_id = e.actor_id)))
            """;

    private final UserRepository users;
    private final JdbcClient db;
    private final ObjectMapper json;

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public CursorPage<Item> list(long viewer, Long after, int limit) {
        CursorPage.validate(after, limit);
        UserRepository.requireActive(users.findById(viewer));
        String select = "SELECT e.*, u.full_name, u.avatar_url, u.frame_url, u.role " + VISIBLE
                + (after == null ? "" : " AND e.id < :after") + " ORDER BY e.id DESC LIMIT :size";
        var rows = db.sql(select).param("viewer", viewer).param("size", limit + 1)
                .param("after", after).query(this::item).list();
        boolean hasPrev = after != null && !rows.isEmpty() && db.sql("SELECT EXISTS (SELECT 1 " + VISIBLE + " AND e.id >= :after)")
                .param("viewer", viewer).param("after", after).query(Boolean.class).single();
        return CursorPage.fromWindow(rows, limit, hasPrev, Item::feedId);
    }

    private Item item(ResultSet row, int index) throws SQLException {
        try {
            Map<String, Object> content = json.readValue(row.getString("content"), new TypeReference<>() {});
            return new Item(row.getLong("id"), row.getString("target_type"), row.getLong("target_id"),
                    row.getString("action_type"), new Author(PublicActor.fromRow(row), row.getString("role")), content,
                    row.getTimestamp("created_at").toInstant(), 1);
        } catch (JsonProcessingException ex) {
            throw new SQLException("Invalid activity feed content", ex);
        }
    }

    public NewCount count(long viewer, String since) {
        UserRepository.requireActive(users.findById(viewer));
        if (since == null) return new NewCount(0);
        Instant baseline;
        try {
            baseline = since.matches("-?[0-9]+") ? Instant.ofEpochMilli(Long.parseLong(since)) : Instant.parse(since);
            baseline.toEpochMilli(); // Both wire formats must fit the epoch-millisecond range.
        } catch (NumberFormatException | DateTimeException | ArithmeticException ex) {
            throw new BusinessException(ApiCode.INVALID_PARAMETER_VALUE, "Mốc thời gian since không hợp lệ.");
        }
        int count = db.sql("SELECT count(*) " + VISIBLE + " AND e.created_at > :since")
                .param("viewer", viewer).param("since", Timestamp.from(baseline)).query(Integer.class).single();
        return new NewCount(count);
    }
}
