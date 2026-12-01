package vn.hust.sqb.modules.questionbank;

import java.time.OffsetDateTime;
import java.time.temporal.ChronoUnit;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.function.UnaryOperator;
import java.util.stream.Collectors;
import jakarta.persistence.*;
import lombok.Getter;
import org.hibernate.annotations.Formula;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import vn.hust.sqb.common.exception.BusinessException;
import vn.hust.sqb.common.response.ApiCode;
import vn.hust.sqb.modules.questionbank.SubmissionModels.*;

@Entity
@Table(name = "questions")
class SubmissionQuestion {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Getter private Long id;
    private Long sessionId;
    private Long proposedBy;
    private Long subjectId;
    @Getter private Long topicId;
    @Formula("(select t.name from subject_topics t where t.id = topic_id)")
    private String topicName;
    private int position;
    @Column(columnDefinition = "text") private String content;
    @JdbcTypeCode(SqlTypes.JSON) @Column(columnDefinition = "jsonb") private List<String> imageUrls;
    @JdbcTypeCode(SqlTypes.JSON) @Column(columnDefinition = "jsonb") private List<Option> options;
    @Column(columnDefinition = "text") private String correctAnswer;
    @Getter @Column(columnDefinition = "text") private String explanation;
    @Enumerated(EnumType.STRING) private Difficulty difficulty = Difficulty.UNCLASSIFIED;
    private String source;
    private Double confidenceScore;
    private String status = "PENDING";
    private String rejectionCode;
    @Column(columnDefinition = "text") private String rejectionReason;
    private int commentCount;
    private int reactCount;
    private int ratingCount;
    @Getter @Column(insertable = false, updatable = false) private OffsetDateTime createdAt;
    @Getter private OffsetDateTime updatedAt = OffsetDateTime.now().truncatedTo(ChronoUnit.MICROS);
    @Transient private PracticeContent lastContent;

    private record PracticeContent(String content, List<String> images, List<Option> options, String correctAnswer,
                                   String explanation, String source) {}

    private PracticeContent practiceContent() {
        return new PracticeContent(content, imageUrls, options, correctAnswer, explanation, source);
    }

    @PostLoad @PostPersist @PostUpdate
    private void rememberContent() { lastContent = practiceContent(); }

    @PreUpdate
    private void updateContentVersion() {
        if (!practiceContent().equals(lastContent)) {
            var now = OffsetDateTime.now().truncatedTo(ChronoUnit.MICROS);
            updatedAt = now.isAfter(updatedAt) ? now : updatedAt.plus(1, ChronoUnit.MICROS);
        }
    }

    List<Option> practiceOptions() {
        return ReviewModels.withAnswerKeys(options == null ? List.of() : options, correctAnswer);
    }

    String practiceAnswerKey() {
        return practiceOptions().stream().filter(o -> Boolean.TRUE.equals(o.isCorrect()))
                .map(Option::key).collect(Collectors.joining(","));
    }

    protected SubmissionQuestion() {}

    SubmissionQuestion(long sessionId, long author) {
        this.sessionId = sessionId;
        this.proposedBy = author;
    }

    void assignSubject(long subject) {
        if (!Objects.equals(subject, subjectId)) topicId = null;
        subjectId = subject;
    }

    void apply(QuestionUpdate changes, int index) {
        position = index;
        if (changes.topicId() != null) topicId = changes.topicId();
        else if (Boolean.TRUE.equals(changes.clearTopic())) topicId = null;
        if (changes.content() != null) content = changes.content().strip();
        if (changes.mediaUrls() != null) imageUrls = changes.mediaUrls();
        if (changes.explanation() != null) explanation = changes.explanation();
        if (changes.difficulty() != null) difficulty = changes.difficulty();
        if (changes.source() != null) source = changes.source() == Source.LLM ? "LLM" : "HUMAN";
        if (changes.confidence() != null) confidenceScore = changes.confidence();
        if (changes.options() != null) changeOptions(changes.options());
        if (content == null || content.isBlank() || source == null || confidenceScore == null
                || correctAnswer == null || correctAnswer.isEmpty()) {
            throw new BusinessException(ApiCode.INVALID_QUESTION_FORMAT, "Câu hỏi cần nội dung, đáp án đúng, nguồn và độ tự tin.");
        }
    }

    private void changeOptions(List<Option> values) {
        var keys = new HashSet<String>();
        for (Option option : values) {
            if (!keys.add(option.key().strip()) || ((option.text() == null || option.text().isBlank())
                    && (option.mediaUrl() == null || option.mediaUrl().isBlank()) && option.mediaId() == null)) {
                throw new BusinessException(ApiCode.INVALID_QUESTION_FORMAT, "Kiểm tra ký hiệu và nội dung phương án.");
            }
        }
        correctAnswer = values.stream().filter(o -> Boolean.TRUE.equals(o.isCorrect())).map(Option::key).collect(Collectors.joining(","));
        if (correctAnswer.isEmpty()) throw new BusinessException(ApiCode.INVALID_QUESTION_FORMAT, "Cần ít nhất một đáp án đúng.");
        options = values;
    }

    record ReviewState(Long topicId, String content, List<Option> options, String explanation, Difficulty difficulty,
                       String status, String rejectionCode, String rejectionReason) {}

    ReviewState reviewState() { return new ReviewState(topicId, content, options, explanation, difficulty, status, rejectionCode, rejectionReason); }

    void edit(ReviewModels.Edit edit) {
        if (edit.topicId() != null) topicId = edit.topicId();
        else if (Boolean.TRUE.equals(edit.clearTopic())) topicId = null;
        if (edit.content() != null) {
            if (edit.content().isBlank()) throw new BusinessException(ApiCode.INVALID_QUESTION_FORMAT);
            content = edit.content().strip();
        }
        if (edit.options() != null) changeOptions(edit.options());
        if (edit.explanation() != null) explanation = edit.explanation();
        if (edit.difficulty() != null) difficulty = edit.difficulty();
        if (edit.autoApprove() != null) {
            status = edit.autoApprove() ? "APPROVED" : "PENDING";
            rejectionCode = null;
            rejectionReason = null;
        }
    }

    Question detail() {
        return new Question(id, topicId, topicName, content, imageUrls, options, explanation, difficulty,
                "LLM".equals(source) ? Source.LLM : Source.HOMO_SAPIENS, confidenceScore,
                status, rejectionCode, rejectionReason, commentCount, reactCount, ratingCount);
    }

    void attachImages(UnaryOperator<String> attach) {
        if (imageUrls != null) imageUrls = imageUrls.stream().map(attach).toList();
        options = options.stream().map(o -> o.mediaUrl() == null || o.mediaUrl().isBlank() ? o
                : new Option(o.key(), o.text(), o.isCorrect(), attach.apply(o.mediaUrl()), o.mediaId())).toList();
    }
}
