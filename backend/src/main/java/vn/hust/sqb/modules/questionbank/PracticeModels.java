package vn.hust.sqb.modules.questionbank;

import java.io.IOException;
import java.time.OffsetDateTime;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Map;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonUnwrapped;
import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.core.JsonToken;
import com.fasterxml.jackson.databind.DeserializationContext;
import com.fasterxml.jackson.databind.JsonDeserializer;
import com.fasterxml.jackson.databind.annotation.JsonDeserialize;
import jakarta.validation.constraints.*;
import vn.hust.sqb.common.exception.BusinessException;
import vn.hust.sqb.common.response.ApiCode;
import vn.hust.sqb.modules.questionbank.SubmissionModels.Source;
import vn.hust.sqb.modules.questionbank.SubmissionModels.Status;

public final class PracticeModels {
    private PracticeModels() {}

    public record AnswerRequest(@NotEmpty @JsonDeserialize(contentUsing = TextValue.class) List<@NotBlank String> selectedOptions,
                                @JsonDeserialize(using = QuestionTimestamp.class) OffsetDateTime questionUpdatedAt) {}
    public record AnswerResult(boolean isCorrect, String correctAnswer, String explanation) {}
    public record RateRequest(@NotNull @Min(0) @Max(4) @JsonDeserialize(using = RatingValue.class) Integer rating,
                              @Size(max = 500) @JsonDeserialize(using = TextValue.class) String comment) {}
    public record RateResult(double newAvgRating, int newRatingCount) {}
    public record ReportRequest(@NotBlank @Size(max = 500) @JsonDeserialize(using = TextValue.class) String description) {}

    public static final class TextValue extends JsonDeserializer<String> {
        @Override public String deserialize(JsonParser parser, DeserializationContext context) throws IOException {
            if (!parser.hasToken(JsonToken.VALUE_STRING)) return context.reportInputMismatch(String.class, "Cần giá trị văn bản.");
            return parser.getText();
        }
    }

    public static final class QuestionTimestamp extends JsonDeserializer<OffsetDateTime> {
        @Override public OffsetDateTime deserialize(JsonParser parser, DeserializationContext context) throws IOException {
            if (parser.hasToken(JsonToken.VALUE_STRING)) {
                try { return OffsetDateTime.parse(parser.getText()); }
                catch (DateTimeParseException e) { return context.reportInputMismatch(OffsetDateTime.class, "Thời điểm cập nhật không hợp lệ."); }
            }
            return context.reportInputMismatch(OffsetDateTime.class, "Thời điểm cập nhật cần có định dạng ngày giờ.");
        }
    }

    public static final class RatingValue extends JsonDeserializer<Integer> {
        @Override public Integer deserialize(JsonParser parser, DeserializationContext context) throws IOException {
            if (!parser.hasToken(JsonToken.VALUE_NUMBER_INT)) {
                return context.reportInputMismatch(Integer.class, "Điểm đánh giá phải là số nguyên.");
            }
            return parser.getIntValue();
        }
    }

    record SessionAccess(long authorId, Status status) {
        void requireReadable(long viewer) {
            if (status != Status.RESOLVED && authorId != viewer) throw new BusinessException(ApiCode.ACCESS_DENIED);
        }
    }

    public record PracticeSessionInfo(long sessionId, String sessionCode, String title, String content, long subjectId,
                              String subjectName, String subjectCode, OffsetDateTime createdAt, int reactCount, String myReaction) {}
    public record SessionQuestions(@JsonUnwrapped PracticeSessionInfo session, int totalQuestions, List<PracticeQuestion> questions) {}
    public record PracticeOption(String key, String text, @JsonInclude(JsonInclude.Include.NON_NULL) Boolean isCorrect,
                                 String mediaUrl, Long mediaId) {}
    public record MyInteraction(boolean answered, boolean rated, boolean reported, Integer myRating,
                                String ratingComment, String myReaction) {}
    public record SubmittedOption(String key, String text) {}
    public record HiddenFields(String correctAnswer, String explanation, List<SubmittedOption> selectedOptions,
                               boolean wasCorrect, boolean questionUpdatedSinceAnswer) {}
    public record PracticeQuestion(long questionId, String questionCode, String content, List<String> imageUrls,
                           List<PracticeOption> options, Source source, OffsetDateTime createdAt, OffsetDateTime updatedAt,
                           MyInteraction myInteraction, @JsonInclude(JsonInclude.Include.NON_NULL) HiddenFields hiddenFields,
                           int reactCount, int commentCount, int ratingCount) {}
    public record RatingItem(long userId, String reviewerName, int rating, String comment, OffsetDateTime createdAt) {}
    public record RatingSummary(Double avgRating, long totalRatings, Map<Integer, Long> distribution) {}
    public record Statistics(long totalAnswer, double correctRate, Map<String, Long> optionDistribution, RatingSummary ratingSummary) {}
}
