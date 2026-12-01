package vn.hust.sqb.modules.questionbank;

import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import vn.hust.sqb.common.exception.BusinessException;
import vn.hust.sqb.common.response.ApiCode;

@Component
@RequiredArgsConstructor
class SubmissionImages {
    private final JdbcClient db;
    private final QuestionImageStore store;
    private final SubmissionMediaCleanup cleanup;
    private record StoredImage(String objectKey, String sourceUrl) {}

    class Attachments {
        private final long sessionId;
        private final Map<String, String> keysByUrl = new HashMap<>();
        private final Set<String> unused = new HashSet<>();

        private Attachments(long sessionId) {
            this.sessionId = sessionId;
            var stored = db.sql("SELECT object_key, source_url FROM submission_media_objects WHERE session_id = ?")
                    .param(sessionId).query(StoredImage.class).list();
            for (StoredImage image : stored) {
                remember(image.objectKey(), image.sourceUrl());
                unused.add(image.objectKey());
            }
        }

        String attach(String url) {
            String key = keysByUrl.get(url);
            if (key != null) {
                unused.remove(key);
                return store.publicUrl(key);
            }
            if (!store.managed(url)) return url;
            key = QuestionImageStore.PREFIX + sessionId + "/" + UUID.randomUUID();
            cleanup.reserve(key);
            if (db.sql("""
                    UPDATE submission_media_objects SET session_id = ?, source_url = ?, cleanup_after = CURRENT_TIMESTAMP
                    WHERE object_key = ?
                    """).param(sessionId).param(url).param(key).update() != 1) throw new BusinessException(ApiCode.FILE_UPLOAD_FAILED);
            store.copyPublicImage(url, key);
            remember(key, url);
            return store.publicUrl(key);
        }

        private void remember(String key, String source) {
            keysByUrl.put(source, key);
            keysByUrl.put(store.publicUrl(key), key);
        }

        void releaseUnused() {
            if (!unused.isEmpty()) db.sql("UPDATE submission_media_objects SET session_id = NULL WHERE object_key IN (:keys)")
                    .param("keys", unused).update();
        }
    }

    Attachments forSession(long id) { return new Attachments(id); }
}
