package vn.hust.sqb.modules.questionbank;

import java.time.OffsetDateTime;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.condition.ConditionalOnExpression;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Slf4j
public class SubmissionMediaCleanup {
    @Configuration(proxyBeanMethods = false)
    @EnableScheduling
    @ConditionalOnExpression("'${app.r2.endpoint:}' != ''")
    @RequiredArgsConstructor
    static class Scheduling {
        private final SubmissionMediaCleanup cleanup;

        @Scheduled(fixedDelay = 30000, initialDelay = 30000)
        public void run() { cleanup.removeDetached(); }
    }

    private final JdbcClient db;
    private final QuestionImageStore store;

    // Commit the cleanup record before writing an object, including if the business transaction later rolls back.
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void reserve(String key) {
        db.sql("INSERT INTO submission_media_objects (object_key, cleanup_after) VALUES (?, ?)")
                .param(key).param(OffsetDateTime.now().plusMinutes(5)).update();
    }

    @Transactional
    public void removeDetached() {
        var keys = db.sql("""
                SELECT object_key FROM submission_media_objects WHERE session_id IS NULL AND cleanup_after <= CURRENT_TIMESTAMP
                ORDER BY cleanup_after LIMIT 20 FOR UPDATE SKIP LOCKED
                """).query(String.class).list();
        for (String key : keys) {
            try {
                store.delete(key);
            } catch (Exception ex) {
                log.warn("Could not remove submission image {}", key, ex);
                db.sql("UPDATE submission_media_objects SET cleanup_after = ? WHERE object_key = ?")
                        .param(OffsetDateTime.now().plusMinutes(1)).param(key).update();
                continue;
            }
            db.sql("DELETE FROM submission_media_objects WHERE object_key = ?").param(key).update();
        }
    }
}
