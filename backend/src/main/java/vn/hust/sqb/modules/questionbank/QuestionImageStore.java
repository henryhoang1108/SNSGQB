package vn.hust.sqb.modules.questionbank;

import java.io.ByteArrayInputStream;
import java.util.concurrent.TimeUnit;
import io.minio.MinioClient;
import io.minio.PutObjectArgs;
import io.minio.RemoveObjectArgs;
import okhttp3.HttpUrl;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import vn.hust.sqb.common.exception.BusinessException;
import vn.hust.sqb.common.response.ApiCode;

@Component
class QuestionImageStore {
    static final String PREFIX = "submission-sessions/";
    private static final int MAX_BYTES = 4 * 1024 * 1024;
    private final HttpUrl publicBase;
    private final String bucket;
    private final MinioClient storage;
    private final OkHttpClient http = new OkHttpClient.Builder().followRedirects(false).followSslRedirects(false)
            .callTimeout(30, TimeUnit.SECONDS).build();

    QuestionImageStore(@Value("${app.r2.public-base-url}") String base, @Value("${app.r2.endpoint}") String endpoint,
                       @Value("${app.r2.bucket}") String bucket, @Value("${app.r2.access-key}") String access,
                       @Value("${app.r2.secret-key}") String secret) {
        this.publicBase = HttpUrl.get(base.endsWith("/") ? base : base + "/");
        this.bucket = bucket;
        this.storage = endpoint.isBlank() ? null : MinioClient.builder().endpoint(endpoint).credentials(access, secret)
                .region("us-east-1").httpClient(http).build();
    }

    String publicUrl(String key) { return publicBase + key; }

    boolean managed(String url) {
        HttpUrl candidate = HttpUrl.parse(url);
        if (candidate == null || !candidate.username().isEmpty() || !candidate.password().isEmpty()) {
            throw new BusinessException(ApiCode.INVALID_PARAMETER_VALUE, "URL ảnh không hợp lệ.");
        }
        return publicBase.scheme().equals(candidate.scheme()) && publicBase.host().equals(candidate.host())
                && publicBase.port() == candidate.port() && candidate.encodedPath().startsWith(publicBase.encodedPath());
    }

    void copyPublicImage(String url, String destination) {
        if (storage == null) throw new BusinessException(ApiCode.FILE_UPLOAD_FAILED, "Kho ảnh chưa được cấu hình.");
        // Only read the published URL. Private bucket keys and redirects never receive a privileged read.
        try (var response = http.newCall(new Request.Builder().url(url).get().build()).execute()) {
            if (response.code() == 404 || response.code() == 410) {
                throw new BusinessException(ApiCode.RESOURCE_NOT_FOUND, "Ảnh tải tạm đã hết hạn hoặc không tồn tại.");
            }
            var body = response.body();
            if (!response.isSuccessful() || body == null) throw new BusinessException(ApiCode.FILE_UPLOAD_FAILED);
            if (body.contentLength() > MAX_BYTES) throw new BusinessException(ApiCode.FILE_SIZE_EXCEEDED);
            byte[] bytes = body.byteStream().readNBytes(MAX_BYTES + 1);
            if (bytes.length > MAX_BYTES) throw new BusinessException(ApiCode.FILE_SIZE_EXCEEDED);
            if (bytes.length == 0 || body.contentType() == null || !"image".equals(body.contentType().type())) {
                throw new BusinessException(ApiCode.INVALID_PARAMETER_VALUE, "Tệp đính kèm phải là ảnh.");
            }
            storage.putObject(PutObjectArgs.builder().bucket(bucket).object(destination)
                    .stream(new ByteArrayInputStream(bytes), bytes.length, -1).contentType(body.contentType().toString()).build());
        } catch (BusinessException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new BusinessException(ApiCode.FILE_UPLOAD_FAILED);
        }
    }

    void delete(String key) throws Exception {
        storage.removeObject(RemoveObjectArgs.builder().bucket(bucket).object(key).build());
    }
}
