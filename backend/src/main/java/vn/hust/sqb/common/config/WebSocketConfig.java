package vn.hust.sqb.common.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.messaging.simp.config.ChannelRegistration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;
import vn.hust.sqb.common.security.JwtStompInterceptor;

/**
 * STOMP theo spec:
 * <ul>
 *   <li>handshake: {@code /api/v1/ws} — context-path {@code /api/v1} đã được cộng sẵn, nên chỉ đăng ký {@code /ws}</li>
 *   <li>client -> server: prefix {@code /app} ({@code /app/chat.send}, {@code .read}, {@code .typing})</li>
 *   <li>server -> client: {@code /user/queue/messages}, {@code /topic/conv.{id}.typing}</li>
 * </ul>
 * Xác thực JWT khi CONNECT; handler và phân quyền hội thoại triển khai ở module messaging.
 */
@Configuration
@EnableWebSocketMessageBroker
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {

    private final JwtStompInterceptor jwtStompInterceptor;
    private final String[] allowedOrigins;

    public WebSocketConfig(JwtStompInterceptor jwtStompInterceptor,
            @Value("${app.cors.allowed-origins}") String allowedOrigins) {
        this.jwtStompInterceptor = jwtStompInterceptor;
        this.allowedOrigins = java.util.Arrays.stream(allowedOrigins.split(","))
                .map(String::trim).filter(origin -> !origin.isEmpty()).toArray(String[]::new);
    }

    @Override
    public void configureClientInboundChannel(ChannelRegistration registration) {
        registration.interceptors(jwtStompInterceptor);
    }

    @Override
    public void configureMessageBroker(MessageBrokerRegistry registry) {
        // "/user" là user-destination prefix, không phải broker prefix.
        registry.enableSimpleBroker("/topic", "/queue");
        registry.setApplicationDestinationPrefixes("/app");
        registry.setUserDestinationPrefix("/user");
    }

    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        registry.addEndpoint("/ws")
                .setAllowedOrigins(allowedOrigins);
    }
}
