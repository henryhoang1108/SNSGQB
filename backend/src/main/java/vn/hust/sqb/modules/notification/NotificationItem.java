package vn.hust.sqb.modules.notification;

import java.time.Instant;
import java.util.List;
import vn.hust.sqb.common.pagination.CursorPagination;
import vn.hust.sqb.modules.user.PublicActor;

public record NotificationItem(long notificationId, String type, String title, String body, String iconUrl,
                               Instant readAt, Instant createdAt, Target target, PublicActor actor, Metadata metadata) {
    public record Target(String type, Long targetId, String url) {}
    public record Metadata(List<ConfirmedQuestion> confirmedQuestions) {}
    public record ConfirmedQuestion(long questionId, String subjectName, String questionSnippet, Double points) {}
    public record Page(List<NotificationItem> items, CursorPagination pagination, int unreadCount) {}
    public record ReadResult(long notificationId, Instant readAt, int unreadCount, boolean read) {}
}
