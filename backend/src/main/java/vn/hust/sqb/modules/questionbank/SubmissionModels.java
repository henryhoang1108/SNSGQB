package vn.hust.sqb.modules.questionbank;

import java.time.OffsetDateTime;
import java.util.List;
import com.fasterxml.jackson.annotation.JsonUnwrapped;
import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonDeserialize;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import vn.hust.sqb.common.pagination.CursorPagination;
import vn.hust.sqb.modules.questionbank.CourseClassController.IntegerId;

public final class SubmissionModels {
    private SubmissionModels() {}

    public enum Status { PENDING, REVIEWING, RESOLVED }
    public enum Difficulty { UNCLASSIFIED, EASY, MEDIUM, HARD }
    public enum Source { HOMO_SAPIENS, LLM }

    @JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
    public record Option(@NotBlank String key, String text, @NotNull Boolean isCorrect, String mediaUrl,
                         @Positive @JsonDeserialize(using = IntegerId.class) Long mediaId) {}
    public record ProposedQuestion(@NotBlank String content, @Positive @JsonDeserialize(using = IntegerId.class) Long topicId,
                                   List<@NotBlank String> mediaUrls, @NotEmpty List<@NotNull @Valid Option> options,
                                   String explanation, Difficulty difficulty, @NotNull Boolean llmGenerated,
                                   @NotNull @DecimalMin("0") @DecimalMax("4") Double confidence) {}
    public record Proposal(@NotBlank String title, String content, String sourceUrl,
                           @NotNull @Positive @JsonDeserialize(using = IntegerId.class) Long courseClassId,
                           @NotNull @Size(min = 3) List<@NotNull @Valid ProposedQuestion> questions) {}
    public record QuestionUpdate(@Positive @JsonDeserialize(using = IntegerId.class) Long questionId,
                                 @Positive @JsonDeserialize(using = IntegerId.class) Long topicId, Boolean clearTopic,
                                 String content, List<@NotBlank String> mediaUrls, @Size(min = 1) List<@NotNull @Valid Option> options,
                                 String explanation, Difficulty difficulty, Source source,
                                 @DecimalMin("0") @DecimalMax("4") Double confidence) {}
    public record SubmissionUpdate(String title, String content, String sourceUrl,
                                   @Positive @JsonDeserialize(using = IntegerId.class) Long courseClassId,
                                   @Size(min = 3) List<@NotNull @Valid QuestionUpdate> questions) {}

    public record Created(long sessionId, String sessionCode, long subjectId, long courseClassId, String semesterName,
                          int questionCount, Status status, OffsetDateTime createdAt) {}
    public record SessionInfo(long sessionId, String sessionCode, String title, String content, long subjectId,
                              String subjectName, String subjectCode, long courseClassId, String classCode, long semesterId,
                              String semesterName, Status status, int commentCount, int reactCount, OffsetDateTime createdAt) {}
    public record Summary(@JsonUnwrapped SessionInfo session, int questionCounts, Long approvedQuestionCount, String myReaction) {}
    public record Question(long questionId, Long topicId, String topicName, String content, List<String> imageUrls,
                           List<Option> options, String explanation, Difficulty difficulty, Source source, Double confidenceScore,
                           String status, String rejectionCode, String rejectionReason, int commentCount, int reactCount, int ratingCount) {}
    public record Detail(@JsonUnwrapped SessionInfo session, String reviewedByLecturer, OffsetDateTime reviewedAt,
                         List<Question> questions) {}
    public record PracticeSet(long sessionId, String sessionCode, String title, String content, String subjectName,
                              String subjectCode, int questionCounts, OffsetDateTime createdAt, int reactCount,
                              String myReaction, int commentCount) {}
    public record Page<T>(List<T> contents, CursorPagination pagination) {}
}
