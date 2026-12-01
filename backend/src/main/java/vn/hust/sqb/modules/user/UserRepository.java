package vn.hust.sqb.modules.user;

import java.util.Optional;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import vn.hust.sqb.common.exception.BusinessException;
import vn.hust.sqb.common.response.ApiCode;

public interface UserRepository extends JpaRepository<User, Long> {

    Optional<User> findByEmail(String email);

    boolean existsByEmail(String email);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<User> findLockedById(Long id);

    static User requireActive(Optional<User> result) {
        User user = result.orElseThrow(() -> new BusinessException(ApiCode.USER_NOT_FOUND));
        if (!user.isActive() || !user.isVerified()) throw new BusinessException(ApiCode.ACCOUNT_NOT_ACTIVE);
        return user;
    }

    interface ProfileStats {
        int getTotalProposedQuestions();
        int getFriendsCount();
        int getFollowersCount();
        int getFollowingCount();
        String getFriendStatus();
        boolean getTargetFollowsViewer();
        boolean getViewerFollowsTarget();
        boolean getBlocked();
    }

    @Query(value = """
            SELECT (SELECT count(*) FROM questions WHERE proposed_by = :target) AS "totalProposedQuestions",
                   (SELECT count(*) FROM friendships WHERE status = 'ACCEPTED'
                      AND (requester_id = :target OR addressee_id = :target)) AS "friendsCount",
                   (SELECT count(*) FROM follows WHERE followed_id = :target) AS "followersCount",
                   (SELECT count(*) FROM follows WHERE follower_id = :target) AS "followingCount",
                   (SELECT status FROM friendships WHERE (requester_id = :viewer AND addressee_id = :target)
                      OR (requester_id = :target AND addressee_id = :viewer)) AS "friendStatus",
                   EXISTS (SELECT 1 FROM follows WHERE follower_id = :target AND followed_id = :viewer) AS "targetFollowsViewer",
                   EXISTS (SELECT 1 FROM follows WHERE follower_id = :viewer AND followed_id = :target) AS "viewerFollowsTarget",
                   EXISTS (SELECT 1 FROM blocks WHERE (blocker_id = :viewer AND blocked_id = :target)
                      OR (blocker_id = :target AND blocked_id = :viewer)) AS "blocked"
            """, nativeQuery = true)
    ProfileStats profileStats(long viewer, long target);
}
