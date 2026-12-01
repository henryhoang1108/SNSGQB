package vn.hust.sqb.modules.questionbank;

import java.util.List;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import vn.hust.sqb.common.response.ApiCode;
import vn.hust.sqb.common.response.GlobalResponse;
import vn.hust.sqb.modules.questionbank.SubjectCatalogService.ManagedTopic;
import vn.hust.sqb.modules.questionbank.SubjectCatalogService.Subject;
import vn.hust.sqb.modules.questionbank.SubjectCatalogService.Topic;

@RestController
@RequiredArgsConstructor
public class SubjectCatalogController {
    private static final String CATALOG = "15b. Danh mục Môn học (Subjects Catalog)";
    private static final String MANAGEMENT = "15c. Quản lý chủ đề môn học";
    private static final String MANAGED_TOPICS = "/lecturer/subjects/{subjectId}/topics";
    private final SubjectCatalogService catalog;

    public record CreateTopic(@NotBlank @Size(max = 100) String name, Boolean active) {}
    public record UpdateTopic(@NotBlank @Size(max = 100) String name, Boolean active, @NotNull @PositiveOrZero Long version) {}

    @Tag(name = CATALOG)
    @GetMapping("/subjects")
    public GlobalResponse<List<Subject>> subjects(@AuthenticationPrincipal Long viewer) {
        return GlobalResponse.successV1(catalog.subjects(viewer));
    }

    @Tag(name = CATALOG)
    @GetMapping("/subjects/{subjectId}/topics")
    public GlobalResponse<List<Topic>> activeTopics(@AuthenticationPrincipal Long viewer, @PathVariable long subjectId) {
        return GlobalResponse.successV1(catalog.activeTopics(viewer, subjectId));
    }

    @Tag(name = MANAGEMENT)
    @GetMapping(MANAGED_TOPICS)
    public GlobalResponse<List<ManagedTopic>> managedTopics(@AuthenticationPrincipal Long viewer, @PathVariable long subjectId) {
        return GlobalResponse.successV1(catalog.managedTopics(viewer, subjectId));
    }

    @Tag(name = MANAGEMENT)
    @PostMapping(MANAGED_TOPICS)
    public GlobalResponse<ManagedTopic> createTopic(@AuthenticationPrincipal Long viewer, @PathVariable long subjectId,
            @Valid @RequestBody CreateTopic input) {
        return GlobalResponse.successV1(catalog.create(viewer, subjectId, input.name(), input.active()));
    }

    @Tag(name = MANAGEMENT)
    @PutMapping(MANAGED_TOPICS + "/{topicId}")
    public ResponseEntity<GlobalResponse<ManagedTopic>> updateTopic(@AuthenticationPrincipal Long viewer,
            @PathVariable long subjectId, @PathVariable long topicId, @Valid @RequestBody UpdateTopic input) {
        var result = catalog.update(viewer, subjectId, topicId, input.name(), input.active(), input.version());
        if (!result.saved()) {
            return ResponseEntity.status(HttpStatus.PRECONDITION_FAILED).body(GlobalResponse.of(ApiCode.ACTION_NOT_ALLOWED,
                    "Chủ đề đã thay đổi. Tải lại danh mục trước khi cập nhật.", result.topic()));
        }
        return ResponseEntity.ok(GlobalResponse.successV1(result.topic()));
    }
}
