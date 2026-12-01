package vn.hust.sqb.modules.questionbank;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;
import vn.hust.sqb.common.response.GlobalResponse;
import vn.hust.sqb.modules.questionbank.SubmissionModels.*;

@RestController
@Validated
@RequestMapping("/sessions")
@Tag(name = "17. Phiên Đề xuất Câu hỏi (Sessions)")
@RequiredArgsConstructor
public class SubmissionController {
    private final SubmissionService submissions;
    private final SubmissionQueries queries;

    @PostMapping("/propose")
    @Operation(operationId = "proposeSession")
    @ResponseStatus(HttpStatus.CREATED)
    public GlobalResponse<Created> propose(@AuthenticationPrincipal Long viewer, @Valid @RequestBody Proposal input) {
        return GlobalResponse.successV1(submissions.create(viewer, input));
    }

    @GetMapping("/my-submissions")
    @Operation(operationId = "getMySubmissions")
    public GlobalResponse<Page<Summary>> mine(@AuthenticationPrincipal Long viewer, @RequestParam(required = false) Long after,
            @RequestParam(defaultValue = "10") int limit, @RequestParam(name = "subject_id", required = false) @Positive Long subject,
            @RequestParam(required = false) Status status, @RequestParam(name = "q", required = false) @Size(max = 200) String search) {
        return GlobalResponse.successV1(queries.mine(viewer, after, limit, subject, status, search));
    }

    @GetMapping("/my-submissions/{sessionId}")
    @Operation(operationId = "getMySubmissionDetail")
    public GlobalResponse<Detail> detail(@AuthenticationPrincipal Long viewer, @PathVariable @Positive long sessionId) {
        return GlobalResponse.successV1(queries.detail(viewer, sessionId));
    }

    @PutMapping("/my-submissions/{sessionId}")
    @Operation(operationId = "updateMySubmissionSession")
    public GlobalResponse<Void> update(@AuthenticationPrincipal Long viewer, @PathVariable @Positive long sessionId,
                                       @Valid @RequestBody SubmissionUpdate changes) {
        submissions.update(viewer, sessionId, changes);
        return GlobalResponse.successV1(null);
    }

    @DeleteMapping("/my-submissions/{sessionId}")
    @Operation(operationId = "deleteMySubmissionSession")
    public GlobalResponse<Void> delete(@AuthenticationPrincipal Long viewer, @PathVariable @Positive long sessionId) {
        submissions.delete(viewer, sessionId);
        return GlobalResponse.successV1(null);
    }

    @GetMapping("/practice-catalog")
    @Operation(operationId = "getPracticeCatalog")
    public GlobalResponse<Page<PracticeSet>> catalog(@AuthenticationPrincipal Long viewer, @RequestParam(required = false) Long after,
            @RequestParam(defaultValue = "10") int limit, @RequestParam(name = "subject_id", required = false) @Positive Long subject,
            @RequestParam(name = "q", required = false) @Size(max = 120) String search) {
        return GlobalResponse.successV1(queries.catalog(viewer, after, limit, subject, search));
    }
}
