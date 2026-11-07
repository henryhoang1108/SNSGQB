package vn.hust.sqb.modules.auth.dto;

/** Khớp schema {@code RefreshTokenResponse} trong openapi.json. */
public record RefreshTokenResponse(String accessToken, String refreshToken) {
}
