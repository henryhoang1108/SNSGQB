package vn.hust.sqb.modules.user.dto;

import java.time.Instant;
import java.time.LocalDate;

import com.fasterxml.jackson.annotation.JsonInclude;
import vn.hust.sqb.modules.user.Gender;
import vn.hust.sqb.modules.user.Role;
import vn.hust.sqb.modules.user.User;
import vn.hust.sqb.modules.user.UserRepository.ProfileStats;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record ProfileResponse(
        long userId, String email, String fullName, String avatarUrl, String coverUrl, String frameUrl,
        Gender gender, LocalDate dateOfBirth, String bio, String schoolFaculty, String major,
        String className, String studentLecturerCode, Role role, String timezone, boolean profileCompleted,
        boolean verified, Boolean hiddenChatPinConfigured, int totalProposedQuestions, double gamificationPoints,
        int badgesCount, int friendsCount, int followersCount, int followingCount, Instant createdAt,
        Relationship relationships) {

    public record Relationship(boolean isFriend, boolean isFollowing, boolean isFollowed, String friendRequestStatus) {}

    public static ProfileResponse from(User user, ProfileStats stats, boolean privateView) {
        String status = stats.getFriendStatus();
        Relationship relationship = privateView ? null : new Relationship("ACCEPTED".equals(status),
                stats.getTargetFollowsViewer(), stats.getViewerFollowsTarget(), status == null ? "NONE" : status);
        Gender gender = user.getGender();
        return new ProfileResponse(user.getId(), privateView ? user.getEmail() : null, user.getFullName(),
                user.getAvatarUrl(), user.getCoverUrl(), user.getFrameUrl(),
                !privateView && gender == Gender.PREFER_NOT_TO_SAY ? null : gender,
                privateView ? user.getDateOfBirth() : null, user.getBio(), user.getFaculty(), user.getMajor(),
                user.getClassName(), user.getCode(), user.getRole(), user.getTimezone(), user.isProfileCompleted(),
                user.isVerified(), privateView ? user.isHiddenChatPinConfigured() : null,
                stats.getTotalProposedQuestions(), user.getGamificationPoints(), user.getBadgesCount(),
                stats.getFriendsCount(), stats.getFollowersCount(), stats.getFollowingCount(), user.getCreatedAt(),
                relationship);
    }
}
