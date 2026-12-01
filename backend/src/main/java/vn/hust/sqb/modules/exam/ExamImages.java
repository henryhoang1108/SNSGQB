package vn.hust.sqb.modules.exam;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Optional;
import java.util.concurrent.TimeUnit;
import javax.imageio.ImageIO;
import javax.imageio.stream.MemoryCacheImageInputStream;
import okhttp3.HttpUrl;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
class ExamImages {
    record Picture(byte[] bytes, int width, int height, boolean png) {}
    private static final int MAX_BYTES = 4 * 1024 * 1024;
    private final HttpUrl base;
    private final OkHttpClient http = new OkHttpClient.Builder().followRedirects(false).followSslRedirects(false)
            .callTimeout(5, TimeUnit.SECONDS).build();

    ExamImages(@Value("${app.r2.public-base-url}") String publicBase) {
        base = HttpUrl.get(publicBase.endsWith("/") ? publicBase : publicBase + "/");
    }
    Optional<Picture> read(String uri) {
        var url = HttpUrl.parse(uri);
        if (url == null || !url.username().isEmpty() || !url.password().isEmpty() || !url.scheme().equals(base.scheme())
                || !url.host().equals(base.host()) || url.port() != base.port() || !url.encodedPath().startsWith(base.encodedPath())) return Optional.empty();
        try (var response = http.newCall(new Request.Builder().url(url).get().build()).execute()) {
            var body = response.body();
            if (!response.isSuccessful() || body == null || body.contentLength() > MAX_BYTES) return Optional.empty();
            byte[] bytes = body.byteStream().readNBytes(MAX_BYTES + 1);
            if (bytes.length > MAX_BYTES) return Optional.empty();
            try (var stream = new MemoryCacheImageInputStream(new ByteArrayInputStream(bytes))) {
                var readers = ImageIO.getImageReaders(stream);
                if (!readers.hasNext()) return Optional.empty();
                var reader = readers.next();
                try {
                    reader.setInput(stream);
                    boolean png = reader.getFormatName().equalsIgnoreCase("png");
                    if (!png && !reader.getFormatName().equalsIgnoreCase("jpeg")) return Optional.empty();
                    int width = reader.getWidth(0), height = reader.getHeight(0);
                    if ((long)width * height > 16_000_000 || width <= 0 || height <= 0) return Optional.empty();
                    return Optional.of(new Picture(bytes,width,height,png));
                } finally { reader.dispose(); }
            }
        } catch (IOException | IllegalArgumentException e) {
            return Optional.empty();
        }
    }
}
