package vn.hust.sqb.common.exception;

import java.util.stream.Collectors;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

import jakarta.validation.ConstraintViolationException;
import lombok.extern.slf4j.Slf4j;
import vn.hust.sqb.common.response.ApiCode;
import vn.hust.sqb.common.response.GlobalResponse;

/**
 * Mọi phản hồi lỗi đều bọc envelope {@link GlobalResponse} theo spec.
 * Client đọc {@code message} trong body chứ không chỉ dựa vào HTTP status.
 */
@Slf4j
@RestControllerAdvice
public class GlobalExceptionHandler {

    @ExceptionHandler(BusinessException.class)
    public ResponseEntity<GlobalResponse<Void>> handleBusiness(BusinessException ex) {
        ApiCode code = ex.getApiCode();
        return ResponseEntity.status(httpStatusFor(code))
                .body(GlobalResponse.of(code, ex.getMessage(), null));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<GlobalResponse<Void>> handleValidation(MethodArgumentNotValidException ex) {
        String detail = ex.getBindingResult().getFieldErrors().stream()
                .map(this::describe)
                .collect(Collectors.joining("; "));
        return ResponseEntity.badRequest()
                .body(GlobalResponse.of(ApiCode.INVALID_PARAMETER_VALUE, detail, null));
    }

    @ExceptionHandler(ConstraintViolationException.class)
    public ResponseEntity<GlobalResponse<Void>> handleConstraint(ConstraintViolationException ex) {
        return ResponseEntity.badRequest()
                .body(GlobalResponse.of(ApiCode.INVALID_PARAMETER_VALUE, ex.getMessage(), null));
    }

    @ExceptionHandler(MissingServletRequestParameterException.class)
    public ResponseEntity<GlobalResponse<Void>> handleMissingParam(MissingServletRequestParameterException ex) {
        return ResponseEntity.badRequest()
                .body(GlobalResponse.of(ApiCode.MISSING_REQUIRED_PARAMETER,
                        "Thiếu tham số: " + ex.getParameterName(), null));
    }

    @ExceptionHandler(MaxUploadSizeExceededException.class)
    public ResponseEntity<GlobalResponse<Void>> handleUploadSize(MaxUploadSizeExceededException ex) {
        return ResponseEntity.status(HttpStatus.PAYLOAD_TOO_LARGE)
                .body(GlobalResponse.error(ApiCode.FILE_SIZE_EXCEEDED));
    }

    @ExceptionHandler(NoResourceFoundException.class)
    public ResponseEntity<GlobalResponse<Void>> handleNotFound(NoResourceFoundException ex) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .body(GlobalResponse.error(ApiCode.RESOURCE_NOT_FOUND));
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<GlobalResponse<Void>> handleUnknown(Exception ex) {
        log.error("Unhandled exception", ex);
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(GlobalResponse.error(ApiCode.UNHANDLED_EXCEPTION));
    }

    private String describe(FieldError error) {
        return error.getField() + ": " + error.getDefaultMessage();
    }

    private HttpStatus httpStatusFor(ApiCode code) {
        return switch (code) {
            case ACCESS_DENIED, REVIEW_PERMISSION_DENIED -> HttpStatus.FORBIDDEN;
            case TOKEN_INVALID_OR_EXPIRED -> HttpStatus.UNAUTHORIZED;
            case USER_NOT_FOUND, QUESTION_NOT_FOUND, POST_NOT_FOUND, RESOURCE_NOT_FOUND,
                 SESSION_NOT_FOUND, CONVERSATION_NOT_FOUND, MESSAGE_NOT_FOUND,
                 DEVICE_NOT_FOUND, BADGE_NOT_FOUND, SUBJECT_NOT_FOUND,
                 COURSE_CLASS_NOT_FOUND -> HttpStatus.NOT_FOUND;
            case FILE_SIZE_EXCEEDED, MEDIA_LIMIT_EXCEEDED -> HttpStatus.PAYLOAD_TOO_LARGE;
            case ACTION_ALREADY_PERFORMED, USER_ALREADY_EXISTS, ALREADY_BLOCKED,
                 ALREADY_FRIENDS -> HttpStatus.CONFLICT;
            case AI_SERVICE_UNAVAILABLE, DATABASE_CONNECTION_ERROR -> HttpStatus.SERVICE_UNAVAILABLE;
            case UNHANDLED_EXCEPTION -> HttpStatus.INTERNAL_SERVER_ERROR;
            case METHOD_NOT_ALLOWED -> HttpStatus.METHOD_NOT_ALLOWED;
            default -> HttpStatus.BAD_REQUEST;
        };
    }
}
