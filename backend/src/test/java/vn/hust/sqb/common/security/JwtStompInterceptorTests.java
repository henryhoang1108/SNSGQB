package vn.hust.sqb.common.security;

import java.time.Duration;

import org.junit.jupiter.api.Test;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.security.authentication.BadCredentialsException;

import static org.junit.jupiter.api.Assertions.*;

class JwtStompInterceptorTests {
    private final JwtService jwt = new JwtService("test-secret-32-bytes-minimum-long-enough", Duration.ofMinutes(15));
    private final JwtStompInterceptor interceptor = new JwtStompInterceptor(jwt);

    @Test
    void connectAssociatesTheJwtUserWithTheSession() {
        var headers = StompHeaderAccessor.create(StompCommand.CONNECT);
        headers.setNativeHeader("Authorization", "Bearer " + jwt.generate("student", 42L, "STUDENT"));
        headers.setLeaveMutable(true);
        var message = MessageBuilder.createMessage(new byte[0], headers.getMessageHeaders());
        assertSame(message, interceptor.preSend(message, null));
        assertNotNull(headers.getUser());
        assertEquals("42", headers.getUser().getName());
    }

    @Test
    void missingOrInvalidConnectTokenAndAnonymousSubscriptionsAreRejected() {
        var headers = StompHeaderAccessor.create(StompCommand.CONNECT);
        headers.setLeaveMutable(true);
        var message = MessageBuilder.createMessage(new byte[0], headers.getMessageHeaders());
        assertThrows(BadCredentialsException.class, () -> interceptor.preSend(message, null));
        headers.setNativeHeader("Authorization", "Bearer invalid");
        assertThrows(BadCredentialsException.class, () -> interceptor.preSend(message, null));
        var subscribe = StompHeaderAccessor.create(StompCommand.SUBSCRIBE);
        subscribe.setLeaveMutable(true);
        var subscription = MessageBuilder.createMessage(new byte[0], subscribe.getMessageHeaders());
        assertThrows(BadCredentialsException.class, () -> interceptor.preSend(subscription, null));
    }
}
