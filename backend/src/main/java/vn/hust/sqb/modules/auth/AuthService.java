package vn.hust.sqb.modules.auth;

import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import lombok.RequiredArgsConstructor;
import vn.hust.sqb.common.exception.BusinessException;
import vn.hust.sqb.common.response.ApiCode;
import vn.hust.sqb.common.security.JwtService;
import vn.hust.sqb.modules.auth.dto.AuthResponse;
import vn.hust.sqb.modules.auth.dto.LoginRequest;
import vn.hust.sqb.modules.auth.dto.RefreshTokenRequest;
import vn.hust.sqb.modules.auth.dto.RefreshTokenResponse;
import vn.hust.sqb.modules.user.User;
import vn.hust.sqb.modules.user.UserRepository;

/**
 * Xác thực cơ bản. TODO:
 * <ul>
 *   <li>lưu refresh token (Redis, xoay vòng mỗi lần refresh)</li>
 *   <li>đăng ký thiết bị trong {@code device_tokens} khi login</li>
 *   <li>phát hiện đăng nhập nơi khác và bắn FCM</li>
 * </ul>
 */
@Service
@RequiredArgsConstructor
public class AuthService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;

    @Transactional(readOnly = true)
    public AuthResponse login(LoginRequest request) {
        User user = userRepository.findByEmail(request.email())
                .orElseThrow(() -> new BusinessException(ApiCode.INCORRECT_IDENTIFIER));

        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            throw new BusinessException(ApiCode.INCORRECT_IDENTIFIER);
        }
        if (!user.isActive() || !user.isVerified()) {
            throw new BusinessException(ApiCode.ACCOUNT_NOT_ACTIVE);
        }

        String accessToken = jwtService.generate(user.getEmail(), user.getId(), user.getRole().name());
        String refreshToken = issueRefreshToken(user.getId()); // TODO: lưu Redis
        return new AuthResponse(
                user.getId(),
                user.getEmail(),
                user.getRole().name(),
                accessToken,
                refreshToken,
                user.getAvatarUrl(),
                user.getCoverUrl());
    }

    public RefreshTokenResponse refresh(RefreshTokenRequest request) {
        // TODO: tra Redis theo refresh token, xác thực còn hạn, xoay vòng
        throw new BusinessException(ApiCode.TOKEN_INVALID_OR_EXPIRED);
    }

    private String issueRefreshToken(Long userId) {
        return java.util.UUID.randomUUID().toString();
    }
}
