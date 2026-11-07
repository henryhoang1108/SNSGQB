package vn.hust.sqb.modules.auth;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import vn.hust.sqb.common.response.GlobalResponse;
import vn.hust.sqb.modules.auth.dto.AuthResponse;
import vn.hust.sqb.modules.auth.dto.LoginRequest;
import vn.hust.sqb.modules.auth.dto.RefreshTokenRequest;
import vn.hust.sqb.modules.auth.dto.RefreshTokenResponse;

@RestController
@RequestMapping("/auth")
@RequiredArgsConstructor
@Tag(name = "01. Xác thực (Auth)")
public class AuthController {

    private final AuthService authService;

    @PostMapping("/login")
    public ResponseEntity<GlobalResponse<AuthResponse>> login(@Valid @RequestBody LoginRequest request) {
        return ResponseEntity.ok(GlobalResponse.success(authService.login(request)));
    }

    @PostMapping("/refresh")
    public ResponseEntity<GlobalResponse<RefreshTokenResponse>> refresh(@Valid @RequestBody RefreshTokenRequest request) {
        return ResponseEntity.ok(GlobalResponse.success(authService.refresh(request)));
    }
}
