package vn.hust.sqb.modules.user;

import java.time.DateTimeException;
import java.time.ZoneId;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.hust.sqb.common.exception.BusinessException;
import vn.hust.sqb.common.response.ApiCode;
import vn.hust.sqb.modules.user.dto.AccountDeletionResponse;
import vn.hust.sqb.modules.user.dto.ProfileResponse;
import vn.hust.sqb.modules.user.dto.UpdateProfileRequest;

import static vn.hust.sqb.modules.user.UserRepository.requireActive;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ProfileService {
    private final UserRepository users;

    public ProfileResponse getMyProfile(long viewer) {
        return ownProfile(requireActive(users.findById(viewer)));
    }

    public ProfileResponse getUserProfile(long viewer, long target) {
        User caller = requireActive(users.findById(viewer));
        User user = viewer == target ? caller : requireActive(users.findById(target));
        var stats = users.profileStats(viewer, target);
        if (stats.getBlocked()) throw new BusinessException(ApiCode.USER_IS_BLOCKED);
        return ProfileResponse.from(user, stats, false);
    }

    @Transactional
    public ProfileResponse updateMyProfile(long viewer, UpdateProfileRequest request) {
        User user = requireActive(users.findLockedById(viewer));
        if (request.timezone() != null) {
            try {
                ZoneId.of(request.timezone());
            } catch (DateTimeException ex) {
                throw new BusinessException(ApiCode.INVALID_PARAMETER_VALUE, "Múi giờ không hợp lệ.");
            }
            user.setTimezone(request.timezone());
        }
        if (request.fullName() != null) user.setFullName(request.fullName());
        if (request.avatarUrl() != null) user.setAvatarUrl(request.avatarUrl());
        if (request.coverUrl() != null) user.setCoverUrl(request.coverUrl());
        if (request.bio() != null) user.setBio(request.bio());
        if (request.gender() != null) user.setGender(request.gender());
        if (request.dateOfBirth() != null) user.setDateOfBirth(request.dateOfBirth());
        return ownProfile(user);
    }

    public AccountDeletionResponse getAccountDeletionStatus(long viewer) {
        User user = requireActive(users.findById(viewer));
        return AccountDeletionResponse.forSchedule(user.getDeletionScheduledFor());
    }

    @Transactional
    public AccountDeletionResponse cancelAccountDeletion(long viewer) {
        User user = requireActive(users.findLockedById(viewer));
        var status = AccountDeletionResponse.forSchedule(user.getDeletionScheduledFor());
        if (status.scheduledFor() != null && !status.canCancel()) {
            throw new BusinessException(ApiCode.ACTION_ALREADY_PERFORMED, "Đã hết thời hạn hủy yêu cầu xóa tài khoản.");
        }
        user.setDeletionScheduledFor(null);
        return AccountDeletionResponse.forSchedule(null);
    }

    private ProfileResponse ownProfile(User user) {
        return ProfileResponse.from(user, users.profileStats(user.getId(), user.getId()), true);
    }
}
