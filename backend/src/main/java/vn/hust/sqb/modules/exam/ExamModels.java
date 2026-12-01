package vn.hust.sqb.modules.exam;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonUnwrapped;
import com.fasterxml.jackson.databind.annotation.JsonDeserialize;
import jakarta.validation.constraints.*;
import vn.hust.sqb.modules.questionbank.CourseClassController.IntegerId;
import vn.hust.sqb.modules.questionbank.SubmissionModels.Difficulty;

public final class ExamModels {
    private ExamModels() {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Distribution(Double easy, Double medium, Double hard, Double unclassified) {
        double weight(Difficulty level) {
            Double value = switch (level) {
                case EASY -> easy; case MEDIUM -> medium; case HARD -> hard; case UNCLASSIFIED -> unclassified;
            };
            return value == null ? 0 : value;
        }
    }
    public record Generate(@NotNull @Positive @JsonDeserialize(using = IntegerId.class) Long subjectId, String title,
                           @Positive @Max(Integer.MAX_VALUE) @JsonDeserialize(using = IntegerId.class) Long questionCount,
                           Distribution difficultyDistribution, Map<String, Double> topicWeights, Boolean shuffleOptions,
                           Boolean includeAnswerKey, @NotEmpty @JsonDeserialize(contentUsing = IntegerId.class) List<@NotNull @Positive Long> classIds) {}
    public record Statistic(int easyCount, int mediumCount, int hardCount, int unclassifiedCount) {
        static Statistic from(Map<Difficulty, Integer> counts) {
            return new Statistic(counts.getOrDefault(Difficulty.EASY,0), counts.getOrDefault(Difficulty.MEDIUM,0),
                    counts.getOrDefault(Difficulty.HARD,0), counts.getOrDefault(Difficulty.UNCLASSIFIED,0));
        }
        int total() { return easyCount + mediumCount + hardCount + unclassifiedCount; }
    }
    public record BankTopic(Long topicId, String topicName, int totalQuestions, Statistic statistic) {}
    public record ExamBankSummary(long subjectId, int totalQuestions, Statistic statistic, List<BankTopic> topics) {}
    public record ExamOption(String key, String text, String mediaUrl, @JsonInclude(JsonInclude.Include.NON_NULL) Boolean isCorrect) {}
    public record ExamQuestion(int order, long questionId, String content, List<String> imageUrls, List<ExamOption> options,
                               Difficulty difficulty, String topic) {
        ExamQuestion hideAnswers() {
            return new ExamQuestion(order,questionId,content,imageUrls,options.stream()
                    .map(o -> new ExamOption(o.key(),o.text(),o.mediaUrl(),null)).toList(),difficulty,topic);
        }
    }
    public record DifficultyMatrix(Distribution requested, Statistic actual) {}
    public record TopicRow(Long topicId, String topicName, Double requestedWeight, Integer requestedCount,
                           int actualCount, Statistic actualByDifficulty) {}
    public record TopicMatrix(List<TopicRow> rows) {}
    public record ExamHeader(long examId, String title, String subjectName, int questionCount, OffsetDateTime createdAt, Statistic statistic) {}
    public record ExamItem(@JsonUnwrapped ExamHeader header, String downloadUrl) {}
    public record ExamDetail(@JsonUnwrapped ExamHeader header, List<ExamQuestion> questions, DifficultyMatrix difficultyMatrix, TopicMatrix topicMatrix) {}
    record Snapshot(boolean includeAnswerKey, List<ExamQuestion> questions, DifficultyMatrix difficultyMatrix, TopicMatrix topicMatrix) {}
    record Candidate(long id, Difficulty difficulty, Long topicId) {
        String topicKey() { return topicId == null ? "untagged" : topicId.toString(); }
    }
    record DocumentQuestion(ExamQuestion question, String explanation, String storedAnswer) {
        String answerKey() {
            if (question.options().isEmpty() && storedAnswer != null) return storedAnswer;
            return question.options().stream().filter(o -> Boolean.TRUE.equals(o.isCorrect()))
                    .map(ExamOption::key).collect(Collectors.joining(", "));
        }
    }
    record DocumentData(String title, List<DocumentQuestion> questions) {}
    public record ExportResult(String downloadUrl, double fileSizeMb, int questionsCount, OffsetDateTime expiresAt) {}
}
