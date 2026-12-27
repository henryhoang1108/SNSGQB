package vn.hust.sqb.modules.notification;

import java.util.Map;

public record NotificationPushEvent(long recipientId, PushSettings.Category category,
                                    String title, String body, Map<String, String> data) {
    public NotificationPushEvent {
        data = data == null ? Map.of() : Map.copyOf(data);
    }
}
