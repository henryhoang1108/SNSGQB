package vn.hust.sqb.modules.auth.dto;

import jakarta.validation.constraints.NotBlank;

/** Khớp schema {@code RefreshTokenRequest} trong openapi.json. */
public record RefreshTokenRequest(@NotBlank String refreshToken) {
}
