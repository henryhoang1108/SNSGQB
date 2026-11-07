package vn.hust.sqb.common.security;

import javax.crypto.SecretKey;
import java.util.Date;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;

/** Sinh và kiểm tra JWT access token với claim user_id và role. */
@Component
public class JwtService {

    private final SecretKey key;
    private final long accessTokenTtlMillis;

    public JwtService(
            @Value("${app.jwt.secret}") String secret,
            @Value("${app.jwt.access-token-ttl:15m}") java.time.Duration ttl) {
        this.key = Keys.hmacShaKeyFor(secret.getBytes(java.nio.charset.StandardCharsets.UTF_8));
        this.accessTokenTtlMillis = ttl.toMillis();
    }

    public String generate(String subject, Long userId, String role) {
        Date now = new Date();
        return Jwts.builder()
                .subject(subject)
                .claim("user_id", userId)
                .claim("role", role)
                .issuedAt(now)
                .expiration(new Date(now.getTime() + accessTokenTtlMillis))
                .signWith(key)
                .compact();
    }

    public Claims parse(String token) {
        return Jwts.parser().verifyWith(key).build()
                .parseSignedClaims(token).getPayload();
    }
}
