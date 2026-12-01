package vn.hust.sqb.modules.feed;

import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import vn.hust.sqb.common.pagination.CursorPage;
import vn.hust.sqb.common.response.GlobalResponse;

@RestController
@RequestMapping("/activity-feeds")
@RequiredArgsConstructor
@Tag(name = "13. Dòng hoạt động (Activity Feed)")
public class ActivityFeedController {
    private final ActivityFeedService feed;

    @GetMapping
    public GlobalResponse<CursorPage<ActivityFeedService.Item>> getActivityFeeds(@AuthenticationPrincipal Long viewer,
            @RequestParam(required = false) Long after, @RequestParam(defaultValue = "20") int limit) {
        return GlobalResponse.successV1(feed.list(viewer, after, limit));
    }

    @GetMapping("/new-count")
    public GlobalResponse<ActivityFeedService.NewCount> getNewFeedCount(@AuthenticationPrincipal Long viewer,
            @RequestParam(required = false) String since) {
        return GlobalResponse.successV1(feed.count(viewer, since));
    }
}
