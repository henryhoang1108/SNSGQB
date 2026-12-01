package vn.hust.sqb.modules.questionbank;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "notifications")
class ApprovalNotification {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    private long recipientId;
    private long actorId;
    private String type = "QUESTION_APPROVED";
    private String targetType = "SESSION";
    private long targetId;
    @Column(columnDefinition = "text") private String title = "Câu hỏi đã được duyệt";
    @Column(columnDefinition = "text") private String body;
    @JdbcTypeCode(SqlTypes.JSON) @Column(columnDefinition = "jsonb") private JsonNode metadata;

    protected ApprovalNotification() {}
    ApprovalNotification(long recipient, long lecturer, long sessionId, String body, JsonNode metadata) {
        this.recipientId = recipient;
        this.actorId = lecturer;
        this.targetId = sessionId;
        this.body = body;
        this.metadata = metadata;
    }
}
