package vn.hust.sqb.modules.exam;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Positive;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;
import vn.hust.sqb.common.pagination.CursorPage;
import vn.hust.sqb.common.response.GlobalResponse;
import vn.hust.sqb.modules.exam.ExamModels.*;

@RestController
@Validated
@RequiredArgsConstructor
@RequestMapping("/lecturer")
@Tag(name = "20. Đề thi & Xuất Đề (Exams)")
public class ExamController {
    private final ExamService exams;
    private final ExamBank bank;
    private final ExamExports exports;

    @Operation(operationId = "getBankSummary")
    @GetMapping("/exams/question-bank/{subjectId}/summary")
    public GlobalResponse<ExamBankSummary> summary(@AuthenticationPrincipal Long viewer, @PathVariable @Positive long subjectId) {
        return GlobalResponse.successV1(bank.summary(viewer,subjectId));
    }
    @Operation(operationId = "generateExam")
    @PostMapping("/exams/generate")
    public GlobalResponse<ExamDetail> generate(@AuthenticationPrincipal Long viewer, @Valid @RequestBody Generate request) {
        return GlobalResponse.successV1(exams.generate(viewer,request));
    }
    @Operation(operationId = "getMyExams")
    @GetMapping("/exams/my-exams")
    public GlobalResponse<CursorPage<ExamItem>> mine(@AuthenticationPrincipal Long viewer,
            @RequestParam(name = "subject_id",required = false) @Positive Long subject,
            @RequestParam(required = false) Long after, @RequestParam(required = false) Long before,
            @RequestParam(defaultValue = "10") int limit) {
        return GlobalResponse.successV1(exams.mine(viewer,subject,after,before,limit));
    }
    @Operation(operationId = "getExamDetail")
    @GetMapping("/exams/{examId}")
    public GlobalResponse<ExamDetail> detail(@AuthenticationPrincipal Long viewer, @PathVariable @Positive long examId) {
        return GlobalResponse.successV1(exams.detail(viewer,examId));
    }
    @Operation(operationId = "exportExam")
    @GetMapping("/exams/{examId}/export")
    public GlobalResponse<ExportResult> exportExam(@AuthenticationPrincipal Long viewer, @PathVariable @Positive long examId,
            @RequestParam(defaultValue = "pdf") String format, @RequestParam(name = "include_answer_key",defaultValue = "false") boolean answers) {
        return GlobalResponse.successV1(exports.export(exams.examDocument(viewer,examId),"de-thi-"+examId,format,answers));
    }
    @Operation(operationId = "exportQuestions")
    @GetMapping("/questions/export")
    public GlobalResponse<ExportResult> exportQuestions(@AuthenticationPrincipal Long viewer, @RequestParam(name = "subject_id") @Positive long subject,
            @RequestParam(defaultValue = "pdf") String format, @RequestParam(name = "include_answer",defaultValue = "true") boolean answers) {
        return GlobalResponse.successV1(exports.export(bank.subjectDocument(viewer,subject),"on-tap-"+subject,format,answers));
    }
}
