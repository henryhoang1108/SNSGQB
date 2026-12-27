package vn.hust.sqb.modules.notification;

import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

@Component
@RequiredArgsConstructor
public class NotificationPushListener {
    private static final Logger log = LoggerFactory.getLogger(NotificationPushListener.class);

    private final PushNotificationService push;

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onNotification(NotificationPushEvent event) {
        try {
            push.notifyUser(event);
        } catch (RuntimeException ex) {
            log.warn("Push dispatch failed after notification commit: {}", ex.getClass().getSimpleName());
        }
    }
}
