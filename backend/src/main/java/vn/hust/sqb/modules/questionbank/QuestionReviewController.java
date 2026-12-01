package vn.hust.sqb.modules.questionbank;

import java.util.List;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Positive;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;
import vn.hust.sqb.common.pagination.CursorPage;
import vn.hust.sqb.common.response.GlobalResponse;
import vn.hust.sqb.modules.questionbank.ReviewModels.*;

@RestController
@RequestMapping("/lecturer")
@Tag(name = "18. Giảng viên Duyệt Câu hỏi (Question Review)")
@RequiredArgsConstructor
@Validated
public class QuestionReviewController {
    private final ReviewQueries queries;
    private final QuestionReviewService reviews;

    @GetMapping("/sessions/reviewable")
    public GlobalResponse<CursorPage<Summary>> getReviewableSessions(@AuthenticationPrincipal Long viewer,
            @RequestParam(required = false) Long after, @RequestParam(required = false) Long before,
            @RequestParam(defaultValue = "10") int limit, @RequestParam(name = "course_class_id",required = false) @Positive Long course,
            @RequestParam(name = "sort_by",defaultValue = "created_at") String sort, @RequestParam(name = "q",required = false) String search) {
        return GlobalResponse.successV1(queries.list(viewer,after,before,limit,course,sort,search));
    }

    @GetMapping("/sessions/{sessionId}")
    public GlobalResponse<Detail> getSessionDetailForReview(@AuthenticationPrincipal Long viewer, @PathVariable @Positive long sessionId) {
        return GlobalResponse.successV1(queries.detail(viewer,sessionId));
    }

    @GetMapping("/sessions/{sessionId}/questions/{questionId}/duplicate-matches")
    public GlobalResponse<List<Match>> getDuplicateMatches(@AuthenticationPrincipal Long viewer, @PathVariable @Positive long sessionId,
                                                          @PathVariable @Positive long questionId) {
        return GlobalResponse.successV1(queries.matches(viewer,sessionId,questionId));
    }

    @PutMapping("/questions/{questionId}")
    public GlobalResponse<Edited> editQuestion(@AuthenticationPrincipal Long viewer, @PathVariable @Positive long questionId,
                                               @Valid @RequestBody Edit changes) {
        return GlobalResponse.successV1(reviews.edit(viewer,questionId,changes));
    }

    @PostMapping("/questions/{questionId}/retry-duplicate-check")
    public GlobalResponse<Void> retryDuplicateCheck(@AuthenticationPrincipal Long viewer, @PathVariable @Positive long questionId) {
        reviews.retry(viewer,questionId);
        return GlobalResponse.successV1(null);
    }

    @PostMapping("/sessions/approve")
    public GlobalResponse<Approval> approveQuestions(@AuthenticationPrincipal Long viewer, @Valid @RequestBody Approve input) {
        reviews.decide(viewer,input.questionIds(),true,null,null);
        return GlobalResponse.successV1(new Approval(0));
    }

    @PostMapping("/sessions/reject")
    public GlobalResponse<Void> rejectQuestions(@AuthenticationPrincipal Long viewer, @Valid @RequestBody Reject input) {
        reviews.decide(viewer,input.questionIds(),false,input.rejectionCode(),input.reason());
        return GlobalResponse.successV1(null);
    }

    @PostMapping("/sessions/{sessionId}/complete-review")
    public GlobalResponse<Void> completeSessionReview(@AuthenticationPrincipal Long viewer, @PathVariable @Positive long sessionId) {
        reviews.complete(viewer,sessionId);
        return GlobalResponse.successV1(null);
    }
}
