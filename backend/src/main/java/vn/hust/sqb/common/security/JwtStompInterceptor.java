package vn.hust.sqb.common.security;

import java.util.List;

import lombok.RequiredArgsConstructor;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.stereotype.Component;

/** Xác thực STOMP CONNECT; phân quyền hội thoại thuộc module messaging sau này. */
@Component
@RequiredArgsConstructor
public class JwtStompInterceptor implements ChannelInterceptor {
    private final JwtService jwtService;

    @Override
    public Message<?> preSend(Message<?> message, MessageChannel channel) {
        var accessor = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);
        if (accessor == null || accessor.getCommand() == null) return message;
        if (accessor.getCommand() == StompCommand.CONNECT) {
            String authorization = accessor.getFirstNativeHeader("Authorization");
            if (authorization == null || !authorization.startsWith("Bearer ")) {
                throw new BadCredentialsException("STOMP CONNECT requires a bearer token");
            }
            try {
                var claims = jwtService.parse(authorization.substring(7));
                Long userId = claims.get("user_id", Long.class);
                String role = claims.get("role", String.class);
                if (userId == null || role == null) throw new BadCredentialsException("Missing JWT claims");
                accessor.setUser(new UsernamePasswordAuthenticationToken(userId, null,
                        List.of(new SimpleGrantedAuthority("ROLE_" + role))));
            } catch (RuntimeException exception) {
                throw new BadCredentialsException("Invalid STOMP bearer token", exception);
            }
        } else if ((accessor.getCommand() == StompCommand.SEND || accessor.getCommand() == StompCommand.SUBSCRIBE)
                && accessor.getUser() == null) {
            throw new BadCredentialsException("STOMP session is not authenticated");
        }
        return message;
    }
}
