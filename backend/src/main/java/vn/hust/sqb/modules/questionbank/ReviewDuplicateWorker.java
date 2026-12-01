package vn.hust.sqb.modules.questionbank;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@EnableScheduling
@ConditionalOnProperty(name = "app.review.duplicate-worker-enabled", matchIfMissing = true)
@RequiredArgsConstructor
@Slf4j
class ReviewDuplicateWorker {
    private final ReviewDuplicateChecks checks;

    @Scheduled(fixedDelay = 3000, initialDelay = 3000)
    public void run() {
        for (long id : checks.pending()) {
            try { checks.process(id); }
            catch (RuntimeException e) {
                log.warn("Duplicate check failed for question {}",id,e);
                checks.recordFailure(id);
            }
        }
    }
}
