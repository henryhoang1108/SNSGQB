package vn.hust.sqb.modules.questionbank;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Positive;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;
import vn.hust.sqb.common.exception.BusinessException;
import vn.hust.sqb.common.pagination.CursorPage;
import vn.hust.sqb.common.response.ApiCode;
import vn.hust.sqb.common.response.GlobalResponse;
import vn.hust.sqb.modules.questionbank.PracticeModels.*;
import vn.hust.sqb.modules.questionbank.SubmissionModels.Page;
import vn.hust.sqb.modules.questionbank.SubmissionModels.Status;
import vn.hust.sqb.modules.questionbank.SubmissionModels.Summary;

@RestController
@Validated
@RequiredArgsConstructor
@Tag(name = "19. Luyện tập & Đánh giá Câu hỏi (Question Interaction)")
public class QuestionInteractionController {
    private static final String QUESTION = "/questions/{questionId}";
    private final PracticeSessionQueries sessions;
    private final QuestionInteractionService interactions;
    private final SubmissionQueries submissions;

    @Operation(operationId = "getSessionQuestions")
    @GetMapping("/sessions/{sessionId}/questions")
    public GlobalResponse<SessionQuestions> session(@AuthenticationPrincipal Long viewer, @PathVariable @Positive long sessionId) {
        return GlobalResponse.successV1(sessions.session(viewer, sessionId));
    }

    @Operation(operationId = "answerQuestion")
    @PostMapping(QUESTION + "/answer")
    public GlobalResponse<AnswerResult> answer(@AuthenticationPrincipal Long viewer, @PathVariable @Positive long questionId,
                                              @Valid @RequestBody AnswerRequest input) {
        return GlobalResponse.successV1(interactions.answer(viewer, questionId, input));
    }

    @Operation(operationId = "rateQuestion")
    @PostMapping(QUESTION + "/rate")
    public GlobalResponse<RateResult> rate(@AuthenticationPrincipal Long viewer, @PathVariable @Positive long questionId,
                                          @Valid @RequestBody RateRequest input) {
        return GlobalResponse.successV1(interactions.rate(viewer, questionId, input));
    }

    @Operation(operationId = "reportQuestion")
    @PutMapping(QUESTION + "/report")
    public GlobalResponse<Void> report(@AuthenticationPrincipal Long viewer, @PathVariable @Positive long questionId,
                                       @Valid @RequestBody ReportRequest input) {
        interactions.report(viewer, questionId, input);
        return GlobalResponse.successV1(null);
    }

    @Operation(operationId = "getQuestionRatings")
    @GetMapping(QUESTION + "/ratings")
    public GlobalResponse<CursorPage<RatingItem>> ratings(@AuthenticationPrincipal Long viewer, @PathVariable @Positive long questionId,
            @RequestParam(required = false) Long after, @RequestParam(defaultValue = "10") int limit) {
        return GlobalResponse.successV1(interactions.ratings(viewer, questionId, after, limit));
    }

    @Operation(operationId = "getQuestionStatistics")
    @GetMapping(QUESTION + "/statistics")
    public GlobalResponse<Statistics> statistics(@AuthenticationPrincipal Long viewer, @PathVariable @Positive long questionId) {
        return GlobalResponse.successV1(interactions.statistics(viewer, questionId));
    }

    @Operation(operationId = "getUserProposedSessions", deprecated = true)
    @GetMapping("/users/{userId}/sessions")
    public GlobalResponse<Page<Summary>> ownSessions(@AuthenticationPrincipal Long viewer, @PathVariable @Positive long userId,
            @RequestParam(required = false) Long after, @RequestParam(defaultValue = "10") int limit,
            @RequestParam(name = "subject_id", required = false) @Positive Long subject, @RequestParam(required = false) Status status) {
        if (userId != viewer) throw new BusinessException(ApiCode.ACCESS_DENIED);
        return GlobalResponse.successV1(submissions.mine(viewer, after, limit, subject, status, null));
    }
}
