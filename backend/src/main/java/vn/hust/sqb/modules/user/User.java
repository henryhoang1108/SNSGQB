package vn.hust.sqb.modules.user;

import java.time.Instant;
import java.time.LocalDate;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import vn.hust.sqb.modules.notification.PushSettings;

/**
 * Người dùng — khớp bảng {@code users} và {@code ProfileResponse}/{@code AuthResponse}.
 */
@Entity
@Table(name = "users")
@Getter
@Setter
@NoArgsConstructor
public class User {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true)
    private String email;

    @Column(name = "password_hash", nullable = false)
    private String passwordHash;

    @Column(name = "full_name")
    private String fullName;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Role role;

    @Column(name = "avatar_url", columnDefinition = "text")
    private String avatarUrl;

    @Column(name = "cover_url", columnDefinition = "text")
    private String coverUrl;

    @Column(name = "frame_url", columnDefinition = "text")
    private String frameUrl;

    @Column(columnDefinition = "text")
    private String bio;
    private String faculty;
    private String major;
    @Column(length = 50)
    private String code;
    private String className;

    @Enumerated(EnumType.STRING)
    @Column(length = 20)
    private Gender gender;
    private LocalDate dateOfBirth;
    @Column(columnDefinition = "text")
    private String timezone;

    @Column(name = "is_active", nullable = false)
    private boolean active = true;
    private boolean profileCompleted;
    private boolean hiddenChatPinConfigured;
    private double gamificationPoints;
    private int badgesCount;
    private Instant deletionScheduledFor;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "push_settings", columnDefinition = "jsonb")
    private PushSettings pushSettings;

    @Column(name = "is_verified", nullable = false)
    private boolean verified;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();
}
