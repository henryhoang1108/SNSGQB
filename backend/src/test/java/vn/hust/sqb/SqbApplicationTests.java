package vn.hust.sqb;

import java.time.Duration;

import com.fasterxml.jackson.databind.ObjectMapper;
import io.jsonwebtoken.JwtException;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.web.cors.DefaultCorsProcessor;
import vn.hust.sqb.common.config.SecurityConfig;
import vn.hust.sqb.common.response.GlobalResponse;
import vn.hust.sqb.common.security.JwtService;

import static org.junit.jupiter.api.Assertions.*;

class SqbApplicationTests {

    @Test
    void successEnvelopeKeepsStringCodeAndNullData() throws Exception {
        var mapper = new ObjectMapper();
        var json = mapper.readTree(mapper.writeValueAsString(GlobalResponse.success()));
        assertTrue(json.get("code").isTextual());
        assertEquals("0000", json.get("code").asText());
        assertTrue(json.has("data"));
        assertTrue(json.get("data").isNull());
    }

    @Test
    void jwtRejectsExpiredTokensAndAnotherSigningKey() {
        var jwt = new JwtService("test-secret-32-bytes-minimum-long-enough", Duration.ofMinutes(15));
        var claims = jwt.parse(jwt.generate("student", 42L, "STUDENT"));
        assertEquals(42L, claims.get("user_id", Long.class));
        assertEquals("STUDENT", claims.get("role", String.class));
        var expired = new JwtService("test-secret-32-bytes-minimum-long-enough", Duration.ofMinutes(-1));
        assertThrows(JwtException.class, () -> jwt.parse(expired.generate("student", 42L, "STUDENT")));
        var otherKey = new JwtService("another-test-secret-32-bytes-minimum-long-enough", Duration.ofMinutes(15));
        assertThrows(JwtException.class, () -> otherKey.parse(jwt.generate("student", 42L, "STUDENT")));
    }

    @Test
    void corsAcceptsConfiguredPreflightAndRejectsUnknownOrigin() throws Exception {
        var source = new SecurityConfig(null, new ObjectMapper())
                .corsConfigurationSource(" http://localhost:5173, http://localhost:19006 ");
        var request = new MockHttpServletRequest("OPTIONS", "/auth/login");
        request.setServerName("localhost");
        request.setServerPort(8080);
        request.addHeader("Origin", "http://localhost:5173");
        request.addHeader("Access-Control-Request-Method", "POST");
        request.addHeader("Access-Control-Request-Headers", "authorization,content-type");
        var allowed = new MockHttpServletResponse();
        assertTrue(new DefaultCorsProcessor().processRequest(source.getCorsConfiguration(request), request, allowed));
        assertEquals("http://localhost:5173", allowed.getHeader("Access-Control-Allow-Origin"));
        request.removeHeader("Origin");
        request.addHeader("Origin", "https://unlisted.example");
        var rejected = new MockHttpServletResponse();
        assertFalse(new DefaultCorsProcessor().processRequest(source.getCorsConfiguration(request), request, rejected));
        assertEquals(403, rejected.getStatus());
    }
}
