package vn.hust.sqb.modules.auth.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;

/**
 * Khớp schema {@code LoginRequest} trong openapi.json.
 * required: device_id, email, password, platform.
 */
public record LoginRequest(
        @NotBlank @Email String email,
        @NotBlank String password,
        @NotBlank String deviceId,
        @NotBlank String platform,
        String fid,
        String deviceName,
        String osVersion,
        String appVersion) {
}
