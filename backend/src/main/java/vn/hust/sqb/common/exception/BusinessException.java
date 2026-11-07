package vn.hust.sqb.common.exception;

import vn.hust.sqb.common.response.ApiCode;

/** Lỗi nghiệp vụ có mã phản hồi xác định. */
public class BusinessException extends RuntimeException {

    private final ApiCode apiCode;

    public BusinessException(ApiCode apiCode) {
        super(apiCode.defaultMessage());
        this.apiCode = apiCode;
    }

    public BusinessException(ApiCode apiCode, String message) {
        super(message);
        this.apiCode = apiCode;
    }

    public ApiCode getApiCode() {
        return apiCode;
    }
}
