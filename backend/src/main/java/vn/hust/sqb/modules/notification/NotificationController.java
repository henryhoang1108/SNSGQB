package vn.hust.sqb.modules.notification;

import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import vn.hust.sqb.common.response.GlobalResponse;

@RestController
@RequiredArgsConstructor
@Tag(name = "12. Thông báo (Notifications)")
public class NotificationController {
    private final NotificationService notifications;

    @GetMapping("/notifications")
    public GlobalResponse<NotificationItem.Page> getNotifications(@AuthenticationPrincipal Long viewer,
            @RequestParam(required = false) Long after, @RequestParam(defaultValue = "20") int limit) {
        return GlobalResponse.successV1(notifications.list(viewer, after, limit));
    }

    @PostMapping("/notifications/{id}/read")
    public GlobalResponse<NotificationItem.ReadResult> markAsRead(@AuthenticationPrincipal Long viewer, @PathVariable long id) {
        return GlobalResponse.successV1(notifications.markRead(viewer, id));
    }

    @PostMapping("/notifications/read-all")
    public GlobalResponse<Void> markAllAsRead(@AuthenticationPrincipal Long viewer) {
        notifications.markAllRead(viewer);
        return GlobalResponse.successV1(null);
    }

    @GetMapping("/settings/push")
    public GlobalResponse<PushSettings> getPushSettings(@AuthenticationPrincipal Long viewer) {
        return GlobalResponse.successV1(notifications.settings(viewer));
    }

    @PutMapping("/settings/push")
    public GlobalResponse<PushSettings> updatePushSettings(@AuthenticationPrincipal Long viewer,
            @Valid @RequestBody PushSettings settings) {
        return GlobalResponse.successV1(notifications.updateSettings(viewer, settings));
    }
}
