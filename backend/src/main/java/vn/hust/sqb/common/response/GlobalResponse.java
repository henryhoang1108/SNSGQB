package vn.hust.sqb.common.response;

import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * Vỏ bọc phản hồi toàn cục theo spec (openapi.json — GlobalResponse*).
 * <pre>
 * { "code": "0000", "message": "Thành công", "data": { ... } }
 * </pre>
 * Các controller scaffold dùng "0000". API v1 công bố dùng "1000".
 */
@JsonInclude(JsonInclude.Include.ALWAYS)
public record GlobalResponse<T>(String code, String message, T data) {

    public static <T> GlobalResponse<T> success(T data) {
        return new GlobalResponse<>(ApiCode.SUCCESS.code(), ApiCode.SUCCESS.defaultMessage(), data);
    }

    public static GlobalResponse<Void> success() {
        return success(null);
    }

    /** The published v1 contract uses 1000 for success. Existing scaffold routes use 0000. */
    public static <T> GlobalResponse<T> successV1(T data) {
        return new GlobalResponse<>("1000", ApiCode.SUCCESS.defaultMessage(), data);
    }

    public static <T> GlobalResponse<T> of(ApiCode code, String message, T data) {
        return new GlobalResponse<>(code.code(), message != null ? message : code.defaultMessage(), data);
    }

    public static <T> GlobalResponse<T> error(ApiCode code) {
        return of(code, null, null);
    }

    public static <T> GlobalResponse<T> error(ApiCode code, String message) {
        return of(code, message, null);
    }
}
