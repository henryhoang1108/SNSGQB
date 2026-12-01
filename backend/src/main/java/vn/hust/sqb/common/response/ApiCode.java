package vn.hust.sqb.common.response;

/**
 * Bộ mã phản hồi của hệ thống.
 *
 * <p>Nguồn: {@code api/v1/docs/openapi.json} (các mã xuất hiện trong mô tả response)
 * kết hợp bảng mã số trong {@code description.md} mục 7.
 *
 * <p><b>Quy ước:</b>
 * <ul>
 *   <li>{@code code} là String — client phải coi là string.</li>
 *   <li>Thành công là {@code "0000"} (theo spec), không phải {@code "1000"}.</li>
 *   <li>Mã {@code 3xxx} là <b>tạm thời</b> cho các mã chỉ xuất hiện trong spec nhưng chưa có
 *       số trong đặc tả — TODO: chốt với backend khi chốt enum chính thức.</li>
 * </ul>
 */
public enum ApiCode {

    // ===== Thành công =====
    SUCCESS("0000", "Thành công"),

    // ===== 1xxx: lỗi chung / hạ tầng / tham số =====
    DATABASE_CONNECTION_ERROR("1001", "Lỗi kết nối cơ sở dữ liệu"),
    MISSING_REQUIRED_PARAMETER("1002", "Thiếu tham số bắt buộc"),
    INVALID_PARAMETER_TYPE("1003", "Kiểu dữ liệu tham số không hợp lệ"),
    INVALID_PARAMETER_VALUE("1004", "Giá trị dữ liệu không hợp lệ"),
    UNKNOWN_SYSTEM_ERROR("1005", "Lỗi không xác định phía hệ thống"),
    FILE_SIZE_EXCEEDED("1006", "Dung lượng tệp vượt quá mức cho phép"),
    FILE_UPLOAD_FAILED("1007", "Lỗi lưu trữ tệp lên kho media"),
    MEDIA_LIMIT_EXCEEDED("1008", "Vượt số lượng ảnh quy định"),
    ACCESS_DENIED("1009", "Không có quyền thực thi"),
    ACTION_ALREADY_PERFORMED("1010", "Hành động đã được thực hiện trước đó"),
    CONTENT_VIOLATES_POLICY("1011", "Vi phạm tiêu chuẩn nội dung cộng đồng"),

    // ===== 2xxx: nghiệp vụ ngân hàng đề / nội dung =====
    QUESTION_NOT_FOUND("2001", "Không tìm thấy câu hỏi"),
    QUESTION_ALREADY_REVIEWED("2002", "Câu hỏi đã được duyệt, không thể sửa"),
    DUPLICATE_QUESTION_DETECTED("2003", "Phát hiện câu hỏi trùng lặp"),
    INVALID_QUESTION_FORMAT("2004", "Không đọc được định dạng câu hỏi"),
    FILE_CONTAINS_MALWARE("2005", "Tệp nộp chứa mã độc"),
    REVIEW_PERMISSION_DENIED("2006", "Không có quyền duyệt câu hỏi"),
    QUESTION_HIDDEN_BY_AUTHOR("2007", "Câu hỏi đã bị tác giả ẩn hoặc xóa"),
    SESSION_NOT_FOUND("2008", "Phiên đề xuất không tồn tại hoặc đã kết thúc"),
    POST_NOT_FOUND("2009", "Không tìm thấy bài viết"),

    // ===== 21xx: AI =====
    AI_SERVICE_UNAVAILABLE("2101", "Dịch vụ AI không khả dụng"),
    AI_RESPONSE_FORMAT_INVALID("2102", "AI trả về định dạng không hợp lệ"),
    HALLUCINATION_DETECTED("2103", "Phát hiện ảo giác trong nội dung sửa"),
    AI_IMAGE_MODIFICATION_NOT_SUPPORTED("2104", "Không hỗ trợ AI vẽ lại hình/biểu đồ"),
    AI_RATE_LIMIT_EXCEEDED("2105", "Vượt ngưỡng tần suất gọi AI"),

    // ===== 3xxx: mã chỉ có trong spec — số tạm thời (TODO chốt với backend) =====
    ACCOUNT_NOT_ACTIVE("3001", "Tài khoản chưa được kích hoạt"),
    INCORRECT_IDENTIFIER("3002", "Email hoặc mật khẩu không đúng"),
    USER_IS_BLOCKED("3003", "Không thể tương tác do quan hệ chặn"),
    USER_NOT_FOUND("3004", "Không tìm thấy người dùng"),
    USER_ALREADY_EXISTS("3005", "Email đã được đăng ký"),
    CANNOT_INTERACT_WITH_SELF("3006", "Không thể thao tác với chính mình"),
    RESOURCE_NOT_FOUND("3007", "Không tìm thấy tài nguyên"),
    ACTION_NOT_ALLOWED("3008", "Hành động không được phép"),
    CONVERSATION_NOT_FOUND("3009", "Không tìm thấy hội thoại"),
    MESSAGE_NOT_FOUND("3010", "Không tìm thấy tin nhắn"),
    NOT_MESSAGE_OWNER("3011", "Không phải chủ sở hữu tin nhắn"),
    ALREADY_FRIENDS("3012", "Hai người đã là bạn"),
    FRIEND_REQUEST_PENDING("3013", "Lời mời kết bạn đang chờ xử lý"),
    ALREADY_BLOCKED("3014", "Người dùng đã bị chặn"),
    DEVICE_NOT_FOUND("3015", "Không tìm thấy thiết bị"),
    BADGE_NOT_FOUND("3016", "Không tìm thấy huy hiệu"),
    BADGE_NAME_ALREADY_EXISTS("3017", "Tên huy hiệu đã tồn tại"),
    COSMETIC_NOT_OWNED("3018", "Chưa sở hữu vật phẩm"),
    COSMETIC_EXPIRED("3019", "Vật phẩm đã hết hạn"),
    NO_ACTIVE_SEMESTER("3020", "Không có học kỳ đang hoạt động"),
    SUBJECT_NOT_FOUND("3021", "Không tìm thấy môn học"),
    SUBJECT_ALREADY_EXISTS("3022", "Môn học đã tồn tại"),
    COURSE_CLASS_NOT_FOUND("3023", "Không tìm thấy lớp học phần"),
    COURSE_CLASS_ALREADY_EXISTS("3024", "Lớp học phần đã tồn tại"),
    CONSTRAINTS_UNSATISFIED("3025", "Không đáp ứng ràng buộc nghiệp vụ"),
    INVALID_PIN("3026", "Mã PIN không đúng"),
    PIN_NOT_SET("3027", "Chưa thiết lập mã PIN"),
    NO_MORE_DATA("3028", "Đã hết dữ liệu"),
    SESSION_REVIEW_FINALIZED("SESSION_REVIEW_FINALIZED", "Phiên đã chốt kết quả xét duyệt"),
    QUESTION_VERSION_MISMATCH("QUESTION_VERSION_MISMATCH", "Câu hỏi đã thay đổi. Vui lòng tải lại trước khi trả lời."),

    // ===== 9xxx: hệ thống =====
    USER_NOT_VERIFIED("9992", "Tài khoản chưa xác thực email"),
    VERIFICATION_CODE_INVALID("9993", "Mã xác thực sai hoặc đã hết hạn"),
    METHOD_NOT_ALLOWED("9997", "Phương thức HTTP không đúng"),
    TOKEN_INVALID_OR_EXPIRED("9998", "Token không hợp lệ hoặc đã hết hạn"),
    UNHANDLED_EXCEPTION("9999", "Ngoại lệ hệ thống chưa được kiểm soát");

    private final String code;
    private final String defaultMessage;

    ApiCode(String code, String defaultMessage) {
        this.code = code;
        this.defaultMessage = defaultMessage;
    }

    public String code() {
        return code;
    }

    public String defaultMessage() {
        return defaultMessage;
    }
}
