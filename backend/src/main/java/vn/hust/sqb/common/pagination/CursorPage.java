package vn.hust.sqb.common.pagination;

import java.util.List;
import java.util.function.ToLongFunction;
import vn.hust.sqb.common.exception.BusinessException;
import vn.hust.sqb.common.response.ApiCode;

/**
 * Kết quả phân trang cursor — tương ứng shape {@code { items, pagination }} trong spec.
 */
public record CursorPage<T>(List<T> items, CursorPagination pagination) {

    public static <T> CursorPage<T> empty() {
        return new CursorPage<>(List.of(), new CursorPagination(null, null, false, false));
    }

    public static <T> CursorPage<T> of(List<T> items, Long before, Long after, boolean hasPrev, boolean hasNext) {
        return new CursorPage<>(items, new CursorPagination(before, after, hasPrev, hasNext));
    }

    public static void validate(Long after, int limit) {
        if ((after != null && after < 1) || limit < 1 || limit > 50) {
            throw new BusinessException(ApiCode.INVALID_PARAMETER_VALUE);
        }
    }

    /** The query reads one extra row in descending ID order to detect the next page. */
    public static <T> CursorPage<T> fromWindow(List<T> rows, int limit, boolean hasPrev, ToLongFunction<T> id) {
        if (rows.isEmpty()) return empty();
        boolean hasNext = rows.size() > limit;
        List<T> items = hasNext ? rows.subList(0, limit) : rows;
        return of(items, hasPrev ? id.applyAsLong(items.getFirst()) : null,
                hasNext ? id.applyAsLong(items.getLast()) : null, hasPrev, hasNext);
    }
}
