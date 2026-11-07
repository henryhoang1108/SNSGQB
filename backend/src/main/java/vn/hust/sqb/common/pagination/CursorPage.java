package vn.hust.sqb.common.pagination;

import java.util.List;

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
}
