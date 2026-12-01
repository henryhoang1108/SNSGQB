package vn.hust.sqb.modules.questionbank;

import java.time.OffsetDateTime;
import java.util.Arrays;
import java.util.List;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.annotation.JsonDeserialize;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import vn.hust.sqb.modules.questionbank.CourseClassController.IntegerId;
import vn.hust.sqb.modules.questionbank.SubmissionModels.Difficulty;
import vn.hust.sqb.modules.questionbank.SubmissionModels.Option;
import vn.hust.sqb.modules.questionbank.SubmissionModels.Status;

public final class ReviewModels {
    private ReviewModels() {}

    // Older bank entries may store the answer keys only in questions.correct_answer.
    public static List<Option> withAnswerKeys(List<Option> options, String correctAnswer) {
        if (correctAnswer == null || correctAnswer.isBlank() || options.stream().allMatch(o -> o.isCorrect() != null)) return options;
        var correct = Arrays.stream(correctAnswer.split(",")).map(String::strip).toList();
        return options.stream().map(o -> o.isCorrect() != null ? o
                : new Option(o.key(), o.text(), correct.contains(o.key()), o.mediaUrl(), o.mediaId())).toList();
    }

    public enum Rejection { DUPLICATE, INCORRECT_ANSWER, AMBIGUOUS_OR_INCOMPLETE, OUT_OF_SCOPE, LOW_QUALITY, OTHER,
        UNSPECIFIED, AUTO_REJECTED_ON_COMPLETION }
    public record Approve(@NotEmpty @JsonDeserialize(contentUsing = IntegerId.class) List<@NotNull @Positive Long> questionIds) {}
    public record Reject(@NotEmpty @JsonDeserialize(contentUsing = IntegerId.class) List<@NotNull @Positive Long> questionIds,
                         Rejection rejectionCode, @Size(max = 1000) String reason) {}
    public record Edit(@Positive @JsonDeserialize(using = IntegerId.class) Long topicId, Boolean clearTopic,
                       String content, @Size(min = 1) List<@NotNull @Valid Option> options, String explanation,
                       Difficulty difficulty, Boolean autoApprove) {}
    public record Edited(long questionId, String status, long reviewedBy, OffsetDateTime reviewedAt) {}
    public record Approval(double pointsEarned) {}
    public record Author(long userId, String fullName) {}
    public record Summary(long sessionId, String topic, long subjectId, String subjectCode, long courseClassId, String classCode,
                          long semesterId, String semesterName, String title, String content, Author author, Status status, OffsetDateTime createdAt) {}
    public record EditLog(long editLogId, String actorType, String actorName, String status, JsonNode beforeState, JsonNode afterState,
                          JsonNode hallucinationAudit, OffsetDateTime createdAt) {}
    public record Item(long questionId, Long topicId, String topicName, String duplicateCheckStatus, boolean canRetryDuplicateCheck,
                       String qualityWarning, String content, List<String> imageUrls, List<Option> options, String correctAnswer,
                       String explanation, Difficulty difficulty, String status, String rejectionCode, String rejectionReason, EditLog editLog) {}
    public record Warning(long questionId, int questionIndex, long similarQuestionId, String scope, String kind,
                          Double similarityScore, Integer hammingDistance, String tier, String matchedSnippet, String mediaUrl) {}
    public record Match(long questionId, String content, List<String> imageUrls, List<Option> options, String explanation) {}
    public record Detail(long subjectId, String qualityWarning, Status sessionStatus, List<Item> items, List<Warning> duplicateWarnings) {}
    record Session(long id, long authorId, long lecturerId, long subjectId, String subjectName, Status status) {}
}
