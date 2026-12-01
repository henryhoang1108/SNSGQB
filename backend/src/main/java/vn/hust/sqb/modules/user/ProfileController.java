package vn.hust.sqb.modules.user;

import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import vn.hust.sqb.common.response.GlobalResponse;
import vn.hust.sqb.modules.user.dto.AccountDeletionResponse;
import vn.hust.sqb.modules.user.dto.ProfileResponse;
import vn.hust.sqb.modules.user.dto.UpdateProfileRequest;

@RestController
@RequestMapping("/users")
@RequiredArgsConstructor
@Tag(name = "03. Hồ sơ người dùng (User Profile)")
public class ProfileController {
    private final ProfileService profiles;

    @GetMapping("/me")
    public GlobalResponse<ProfileResponse> getMyProfile(@AuthenticationPrincipal Long viewer) {
        return GlobalResponse.success(profiles.getMyProfile(viewer));
    }

    @PutMapping("/me")
    public GlobalResponse<ProfileResponse> updateMyProfile(@AuthenticationPrincipal Long viewer,
                                                          @Valid @RequestBody UpdateProfileRequest request) {
        return GlobalResponse.success(profiles.updateMyProfile(viewer, request));
    }

    @GetMapping("/{userId}")
    public GlobalResponse<ProfileResponse> getUserProfile(@AuthenticationPrincipal Long viewer, @PathVariable long userId) {
        return GlobalResponse.success(profiles.getUserProfile(viewer, userId));
    }

    @GetMapping("/me/deletion")
    public GlobalResponse<AccountDeletionResponse> getAccountDeletionStatus(@AuthenticationPrincipal Long viewer) {
        return GlobalResponse.success(profiles.getAccountDeletionStatus(viewer));
    }

    @DeleteMapping("/me/deletion")
    public GlobalResponse<AccountDeletionResponse> cancelAccountDeletion(@AuthenticationPrincipal Long viewer) {
        return GlobalResponse.success(profiles.cancelAccountDeletion(viewer));
    }
}
