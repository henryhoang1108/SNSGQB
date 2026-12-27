package vn.hust.sqb.modules.notification;

import java.nio.file.Files;
import java.nio.file.Path;
import java.security.KeyPairGenerator;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import static org.junit.jupiter.api.Assertions.*;

class FcmHttpV1TransportTests {
    private final ObjectMapper json = new ObjectMapper();

    @TempDir Path temp;

    private Path serviceAccount() throws Exception {
        var keys = KeyPairGenerator.getInstance("RSA");
        keys.initialize(2048);
        String pem = "-----BEGIN PRIVATE KEY-----\n"
                + Base64.getMimeEncoder(64, "\n".getBytes()).encodeToString(keys.generateKeyPair().getPrivate().getEncoded())
                + "\n-----END PRIVATE KEY-----\n";
        Path file = temp.resolve("service-account.json");
        Files.writeString(file, json.writeValueAsString(Map.of(
                "type", "service_account",
                "project_id", "demo-project",
                "client_email", "push@demo.iam.gserviceaccount.com",
                "private_key", pem,
                "token_uri", "https://oauth.example/token")));
        return file;
    }

    private record Captured(String url, Map<String, String> headers, String body) {}

    @Test
    void exchangesServiceAccountForAccessTokenAndSendsFcmV1Message() throws Exception {
        Path account = serviceAccount();
        List<Captured> calls = new ArrayList<>();
        FcmHttpV1Transport.HttpCaller caller = (url, headers, body) -> {
            calls.add(new Captured(url, Map.copyOf(headers), body));
            if (url.equals("https://oauth.example/token")) {
                return new FcmHttpV1Transport.HttpResult(200,
                        "{\"access_token\":\"access-1\",\"expires_in\":3600}");
            }
            return new FcmHttpV1Transport.HttpResult(200, "{\"name\":\"projects/demo-project/messages/1\"}");
        };
        var transport = new FcmHttpV1Transport(json, true, "", account.toString(), caller);

        assertTrue(transport.available());
        var message = new PushMessage("Câu hỏi đã được duyệt", "2 câu hỏi môn OS đã được duyệt.",
                Map.of("type", "QUESTION_APPROVED", "target_type", "SESSION", "target_id", "7"));
        assertEquals(PushTransport.Delivery.SENT, transport.send("fcm-token-1", message));
        assertEquals(PushTransport.Delivery.SENT, transport.send("fcm-token-1", message));
        assertEquals(3, calls.size());
        assertEquals(1, calls.stream().filter(call -> call.url().equals("https://oauth.example/token")).count());
        assertTrue(calls.get(0).body().contains("grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer"));
        var fcmCall = calls.get(1);
        assertEquals("https://fcm.googleapis.com/v1/projects/demo-project/messages:send", fcmCall.url());
        assertEquals("Bearer access-1", fcmCall.headers().get("Authorization"));
        JsonNode sent = json.readTree(fcmCall.body()).path("message");
        assertEquals("fcm-token-1", sent.path("token").asText());
        assertEquals("Câu hỏi đã được duyệt", sent.path("notification").path("title").asText());
        assertEquals("QUESTION_APPROVED", sent.path("data").path("type").asText());
        assertEquals("SESSION", sent.path("data").path("target_type").asText());
    }

    @Test
    void mapsUnregisteredTokenErrorsToInvalidToken() throws Exception {
        Path account = serviceAccount();
        FcmHttpV1Transport.HttpCaller caller = (url, headers, body) -> url.equals("https://oauth.example/token")
                ? new FcmHttpV1Transport.HttpResult(200, "{\"access_token\":\"access-1\",\"expires_in\":3600}")
                : new FcmHttpV1Transport.HttpResult(404,
                        "{\"error\":{\"status\":\"NOT_FOUND\",\"details\":[{\"errorCode\":\"UNREGISTERED\"}]}}");
        var transport = new FcmHttpV1Transport(json, true, "", account.toString(), caller);

        assertEquals(PushTransport.Delivery.INVALID_TOKEN,
                transport.send("stale-token", new PushMessage("T", "B", Map.of())));
        assertEquals(PushTransport.Delivery.INVALID_TOKEN,
                transport.send("", new PushMessage("T", "B", Map.of())));
        assertFalse(transport.isInvalidToken(
                "{\"error\":{\"status\":\"NOT_FOUND\",\"message\":\"Requested entity was not found.\"}}"));
        assertTrue(transport.isInvalidToken(
                "{\"error\":{\"status\":\"INVALID_ARGUMENT\",\"message\":\"The registration token is not a valid FCM registration token\"}}"));
    }

    @Test
    void staysDisabledWithoutFlagOrCredentials() {
        var disabled = new FcmHttpV1Transport(json, false, "demo-project", "unused.json",
                (url, headers, body) -> new FcmHttpV1Transport.HttpResult(500, ""));
        assertFalse(disabled.available());
        assertEquals(PushTransport.Delivery.FAILED,
                disabled.send("token", new PushMessage("T", "B", Map.of())));

        var missing = new FcmHttpV1Transport(json, true, "demo-project", temp.resolve("missing.json").toString(),
                (url, headers, body) -> new FcmHttpV1Transport.HttpResult(500, ""));
        assertFalse(missing.available());
    }
}
