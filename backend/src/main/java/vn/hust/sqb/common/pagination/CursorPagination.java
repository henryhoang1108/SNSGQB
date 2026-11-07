package vn.hust.sqb.common.pagination;

/**
 * Khung phân trang cursor theo spec (schema {@code CursorPaginationDto}).
 * Client gửi {@code after} + {@code limit}; server trả các cờ này trong {@code data.pagination}.
 */
public record CursorPagination(Long before, Long after, boolean hasPrev, boolean hasNext) {
}
