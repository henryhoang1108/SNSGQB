package vn.hust.sqb.modules.questionbank;

import java.util.List;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import vn.hust.sqb.common.response.GlobalResponse;

@RestController
@RequiredArgsConstructor
public class EnrolledCourseClassController {
    private final CourseClassService classes;

    @GetMapping("/sessions/my-enrolled-course-classes")
    @Operation(operationId = "getMyEnrolledCourseClasses")
    @Tag(name = "17. Phiên Đề xuất Câu hỏi (Sessions)")
    public GlobalResponse<List<CourseClassService.EnrolledClass>> enrolled(@AuthenticationPrincipal Long viewer) {
        return GlobalResponse.successV1(classes.enrolledClasses(viewer));
    }
}
