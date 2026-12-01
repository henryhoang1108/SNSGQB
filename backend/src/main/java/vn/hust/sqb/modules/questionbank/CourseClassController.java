package vn.hust.sqb.modules.questionbank;

import java.io.IOException;
import java.util.List;
import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.core.JsonToken;
import com.fasterxml.jackson.databind.DeserializationContext;
import com.fasterxml.jackson.databind.JsonDeserializer;
import com.fasterxml.jackson.databind.annotation.JsonDeserialize;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;
import vn.hust.sqb.common.response.GlobalResponse;
import vn.hust.sqb.modules.questionbank.CourseClassService.*;

@RestController
@Validated
@RequestMapping("/lecturer/course-classes")
@Tag(name = "16a. Quản lý Lớp học phần (Course Classes)")
@RequiredArgsConstructor
public class CourseClassController {
    public record CreateClass(
            @NotBlank @Size(max = 50) String classCode,
            @NotNull @Positive @JsonDeserialize(using = IntegerId.class) Long subjectId,
            @Positive @JsonDeserialize(using = IntegerId.class) Long semesterId,
            @Positive @JsonDeserialize(using = IntegerId.class) Long lecturerId) {}
    public record AssignStudents(List<@NotBlank String> studentCodes,
            @JsonDeserialize(contentUsing = IntegerId.class) List<@NotNull @Positive Long> studentUserIds) {}

    // Jackson normally truncates a fractional JSON number when binding a Long. IDs must identify the exact account or resource.
    public static final class IntegerId extends JsonDeserializer<Long> {
        @Override
        public Long deserialize(JsonParser parser, DeserializationContext context) throws IOException {
            if (!parser.hasToken(JsonToken.VALUE_NUMBER_INT)) return context.reportInputMismatch(Long.class, "ID phải là số nguyên.");
            return parser.getLongValue();
        }
    }
    private final CourseClassService classes;

    @GetMapping
    public GlobalResponse<List<ClassInfo>> list(@AuthenticationPrincipal Long viewer,
            @RequestParam(name = "semester_id", required = false) @Positive Long semesterId) {
        return GlobalResponse.successV1(classes.list(viewer, semesterId));
    }

    @GetMapping("/my-classes")
    public GlobalResponse<List<ClassInfo>> mine(@AuthenticationPrincipal Long viewer,
            @RequestParam(name = "semester_id", required = false) @Positive Long semesterId,
            @RequestParam(name = "include_history", defaultValue = "false") boolean history) {
        return GlobalResponse.successV1(classes.mine(viewer, semesterId, history));
    }

    @GetMapping("/lecturers")
    public GlobalResponse<List<Lecturer>> lecturers(@AuthenticationPrincipal Long viewer) {
        return GlobalResponse.successV1(classes.lecturers(viewer));
    }

    @PostMapping
    public GlobalResponse<ClassInfo> create(@AuthenticationPrincipal Long viewer, @Valid @RequestBody CreateClass input) {
        return GlobalResponse.successV1(classes.create(viewer, input.classCode(), input.subjectId(), input.semesterId(), input.lecturerId()));
    }

    @GetMapping("/{courseClassId}")
    public GlobalResponse<ClassInfo> detail(@AuthenticationPrincipal Long viewer, @PathVariable @Positive long courseClassId) {
        return GlobalResponse.successV1(classes.detail(viewer, courseClassId));
    }

    @GetMapping("/{courseClassId}/students")
    public GlobalResponse<List<Student>> students(@AuthenticationPrincipal Long viewer, @PathVariable @Positive long courseClassId) {
        return GlobalResponse.successV1(classes.students(viewer, courseClassId));
    }

    @PostMapping("/{courseClassId}/students")
    public GlobalResponse<EnrollmentResult> enroll(@AuthenticationPrincipal Long viewer, @PathVariable @Positive long courseClassId,
            @Valid @RequestBody AssignStudents input) {
        return GlobalResponse.successV1(classes.enroll(viewer, courseClassId, input.studentCodes(), input.studentUserIds()));
    }
}
