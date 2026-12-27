package vn.hust.sqb.modules.notification;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.KeyFactory;
import java.security.PrivateKey;
import java.security.Signature;
import java.security.spec.PKCS8EncodedKeySpec;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.Map;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
public class FcmHttpV1Transport implements PushTransport {
    private static final Logger log = LoggerFactory.getLogger(FcmHttpV1Transport.class);
    private static final String SCOPE = "https://www.googleapis.com/auth/firebase.messaging";
    private static final String DEFAULT_TOKEN_URI = "https://oauth2.googleapis.com/token";
    private static final String FCM_ENDPOINT = "https://fcm.googleapis.com/v1/projects/%s/messages:send";
    private static final HttpClient CLIENT = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(10)).build();

    private final ObjectMapper json;
    private final boolean enabled;
    private final String configuredProjectId;
    private final String serviceAccountPath;
    private final HttpCaller http;

    private volatile boolean accountLoaded;
    private volatile ServiceAccount account;
    private String accessToken;
    private Instant accessTokenExpiresAt = Instant.EPOCH;

    @Autowired
    public FcmHttpV1Transport(ObjectMapper json,
            @Value("${app.push.enabled:false}") boolean enabled,
            @Value("${app.push.project-id:}") String configuredProjectId,
            @Value("${app.push.service-account-path:}") String serviceAccountPath) {
        this(json, enabled, configuredProjectId, serviceAccountPath, FcmHttpV1Transport::sendHttp);
    }

    FcmHttpV1Transport(ObjectMapper json, boolean enabled, String configuredProjectId,
                       String serviceAccountPath, HttpCaller http) {
        this.json = json;
        this.enabled = enabled;
        this.configuredProjectId = configuredProjectId == null ? "" : configuredProjectId.trim();
        this.serviceAccountPath = serviceAccountPath == null ? "" : serviceAccountPath.trim();
        this.http = http;
    }

    @Override
    public boolean available() {
        return enabled && account() != null;
    }

    @Override
    public Delivery send(String token, PushMessage message) {
        if (token == null || token.isBlank()) return Delivery.INVALID_TOKEN;
        if (!available()) return Delivery.FAILED;
        ServiceAccount credentials = account;
        String bearer = accessToken(credentials);
        if (bearer == null) return Delivery.FAILED;
        try {
            String payload = json.writeValueAsString(Map.of("message", messageBody(token, message)));
            HttpResult response = http.post(FCM_ENDPOINT.formatted(credentials.projectId()),
                    Map.of("Authorization", "Bearer " + bearer, "Content-Type", "application/json"), payload);
            if (response.status() / 100 == 2) return Delivery.SENT;
            if (isInvalidToken(response.body())) return Delivery.INVALID_TOKEN;
            log.warn("FCM push rejected with HTTP {}", response.status());
            return Delivery.FAILED;
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            return Delivery.FAILED;
        } catch (IOException | RuntimeException ex) {
            log.warn("FCM push request failed: {}", ex.getClass().getSimpleName());
            return Delivery.FAILED;
        }
    }

    Map<String, Object> messageBody(String token, PushMessage message) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("token", token);
        Map<String, Object> notification = new LinkedHashMap<>();
        if (message.title() != null && !message.title().isBlank()) notification.put("title", message.title());
        if (message.body() != null && !message.body().isBlank()) notification.put("body", message.body());
        if (!notification.isEmpty()) body.put("notification", notification);
        if (!message.data().isEmpty()) body.put("data", message.data());
        body.put("android", Map.of("priority", "HIGH", "notification", Map.of("sound", "default")));
        body.put("apns", Map.of("headers", Map.of("apns-priority", "10"),
                "payload", Map.of("aps", Map.of("sound", "default"))));
        return body;
    }

    boolean isInvalidToken(String responseBody) {
        if (responseBody == null || responseBody.isBlank()) return false;
        try {
            JsonNode error = json.readTree(responseBody).path("error");
            String status = error.path("status").asText("");
            String message = error.path("message").asText("").toLowerCase();
            for (JsonNode detail : error.path("details")) {
                String code = detail.path("errorCode").asText("");
                if ("UNREGISTERED".equals(code)) return true;
            }
            return "INVALID_ARGUMENT".equals(status) && message.contains("token");
        } catch (IOException ex) {
            return false;
        }
    }

    private ServiceAccount account() {
        if (!accountLoaded) {
            synchronized (this) {
                if (!accountLoaded) {
                    account = loadAccount();
                    accountLoaded = true;
                }
            }
        }
        return account;
    }

    private ServiceAccount loadAccount() {
        if (serviceAccountPath.isEmpty()) {
            log.warn("Firebase push is enabled but app.push.service-account-path is empty; push sending is disabled.");
            return null;
        }
        try {
            JsonNode node = json.readTree(Files.readString(Path.of(serviceAccountPath)));
            String projectId = configuredProjectId.isEmpty()
                    ? requireText(node, "project_id") : configuredProjectId;
            String tokenUri = text(node, "token_uri");
            return new ServiceAccount(requireText(node, "client_email"),
                    parsePrivateKey(requireText(node, "private_key")), projectId,
                    tokenUri == null || tokenUri.isBlank() ? DEFAULT_TOKEN_URI : tokenUri);
        } catch (Exception ex) {
            log.warn("Cannot load Firebase service account ({}); push sending is disabled.",
                    ex.getClass().getSimpleName());
            return null;
        }
    }

    private String accessToken(ServiceAccount credentials) {
        synchronized (this) {
            Instant now = Instant.now();
            if (accessToken != null && now.isBefore(accessTokenExpiresAt.minusSeconds(60))) return accessToken;
            try {
                String assertion = jwtAssertion(credentials, now);
                String form = "grant_type="
                        + URLEncoder.encode("urn:ietf:params:oauth:grant-type:jwt-bearer", StandardCharsets.UTF_8)
                        + "&assertion=" + URLEncoder.encode(assertion, StandardCharsets.UTF_8);
                HttpResult response = http.post(credentials.tokenUri(),
                        Map.of("Content-Type", "application/x-www-form-urlencoded"), form);
                if (response.status() / 100 != 2) {
                    log.warn("Firebase OAuth token request failed with HTTP {}", response.status());
                    return null;
                }
                JsonNode body = json.readTree(response.body());
                String token = text(body, "access_token");
                if (token == null || token.isBlank()) return null;
                long expiresIn = body.path("expires_in").asLong(3600);
                accessToken = token;
                accessTokenExpiresAt = now.plusSeconds(Math.max(60, expiresIn));
                return token;
            } catch (InterruptedException ex) {
                Thread.currentThread().interrupt();
                return null;
            } catch (Exception ex) {
                log.warn("Firebase OAuth token request failed: {}", ex.getClass().getSimpleName());
                return null;
            }
        }
    }

    private String jwtAssertion(ServiceAccount credentials, Instant now) throws Exception {
        String header = base64Url(json.writeValueAsBytes(Map.of("alg", "RS256", "typ", "JWT")));
        long issuedAt = now.getEpochSecond();
        Map<String, Object> claims = new LinkedHashMap<>();
        claims.put("iss", credentials.email());
        claims.put("scope", SCOPE);
        claims.put("aud", credentials.tokenUri());
        claims.put("iat", issuedAt);
        claims.put("exp", issuedAt + 3600);
        String unsigned = header + "." + base64Url(json.writeValueAsBytes(claims));
        Signature signature = Signature.getInstance("SHA256withRSA");
        signature.initSign(credentials.privateKey());
        signature.update(unsigned.getBytes(StandardCharsets.US_ASCII));
        return unsigned + "." + base64Url(signature.sign());
    }

    private static PrivateKey parsePrivateKey(String pem) throws Exception {
        String encoded = pem.replace("-----BEGIN PRIVATE KEY-----", "")
                .replace("-----END PRIVATE KEY-----", "")
                .replaceAll("\\s", "");
        return KeyFactory.getInstance("RSA").generatePrivate(
                new PKCS8EncodedKeySpec(Base64.getDecoder().decode(encoded)));
    }

    private static String base64Url(byte[] value) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(value);
    }

    private static String requireText(JsonNode node, String field) {
        String value = text(node, field);
        if (value == null || value.isBlank()) throw new IllegalArgumentException("Missing " + field);
        return value;
    }

    private static String text(JsonNode node, String field) {
        JsonNode value = node.get(field);
        return value == null || value.isNull() ? null : value.asText();
    }

    private static HttpResult sendHttp(String url, Map<String, String> headers, String body)
            throws IOException, InterruptedException {
        HttpRequest.Builder request = HttpRequest.newBuilder(URI.create(url))
                .timeout(Duration.ofSeconds(10))
                .POST(HttpRequest.BodyPublishers.ofString(body, StandardCharsets.UTF_8));
        headers.forEach(request::header);
        HttpResponse<String> response = CLIENT.send(request.build(),
                HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        return new HttpResult(response.statusCode(), response.body());
    }

    @FunctionalInterface
    interface HttpCaller {
        HttpResult post(String url, Map<String, String> headers, String body)
                throws IOException, InterruptedException;
    }

    record HttpResult(int status, String body) {}

    private record ServiceAccount(String email, PrivateKey privateKey, String projectId, String tokenUri) {}
}
