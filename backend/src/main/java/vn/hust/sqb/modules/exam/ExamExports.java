package vn.hust.sqb.modules.exam;

import java.io.ByteArrayInputStream;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.UUID;
import io.minio.GetPresignedObjectUrlArgs;
import io.minio.MinioClient;
import io.minio.PutObjectArgs;
import io.minio.http.Method;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import vn.hust.sqb.common.exception.BusinessException;
import vn.hust.sqb.common.response.ApiCode;
import vn.hust.sqb.modules.exam.ExamModels.DocumentData;
import vn.hust.sqb.modules.exam.ExamModels.ExportResult;

@Service
class ExamExports {
    private final ExamDocuments documents;
    private final MinioClient storage;
    private final String bucket;
    private final int ttl;
    ExamExports(ExamDocuments documents, @Value("${app.r2.endpoint}") String endpoint,
                @Value("${app.r2.access-key}") String access, @Value("${app.r2.secret-key}") String secret,
                @Value("${app.r2.export-bucket}") String bucket, @Value("${app.r2.presign-ttl-seconds}") int ttl) {
        this.documents = documents;
        this.storage = endpoint.isBlank() ? null : MinioClient.builder().endpoint(endpoint).credentials(access,secret).region("us-east-1").build();
        this.bucket = bucket;
        this.ttl = ttl;
    }
    ExportResult export(DocumentData document, String filename, String requestedFormat, boolean answers) {
        var format = ExamDocuments.Format.parse(requestedFormat);
        if (storage == null) throw new BusinessException(ApiCode.FILE_UPLOAD_FAILED,"Chưa cấu hình kho tệp xuất đề.");
        String object = "exports/" + UUID.randomUUID() + "/" + filename + "." + format.extension;
        try {
            byte[] bytes = documents.render(document,format,answers);
            storage.putObject(PutObjectArgs.builder().bucket(bucket).object(object)
                    .stream(new ByteArrayInputStream(bytes),bytes.length,-1).contentType(format.mime).build());
            var expires = OffsetDateTime.now(ZoneOffset.UTC).truncatedTo(ChronoUnit.SECONDS).plusSeconds(ttl);
            String url = storage.getPresignedObjectUrl(GetPresignedObjectUrlArgs.builder().method(Method.GET)
                    .bucket(bucket).object(object).expiry(ttl).build());
            return new ExportResult(url,bytes.length/(1024d*1024),document.questions().size(),expires);
        } catch (Exception e) {
            throw new BusinessException(ApiCode.FILE_UPLOAD_FAILED,"Không tạo hoặc lưu được tệp xuất đề.");
        }
    }
}
