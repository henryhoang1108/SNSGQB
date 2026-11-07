package vn.hust.sqb.modules.auth.dto;

/**
 * Khớp schema {@code AuthResponse} trong openapi.json.
 */
public record AuthResponse(
        Long userId,
        String username,
        String role,
        String accessToken,
        String refreshToken,
        String avatarUrl,
        String coverUrl) {
}
